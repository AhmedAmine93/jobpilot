// S6 et S8 (JP-122, JP-136, JP-157) : arrêter vraiment. Services fictifs, aucune sortie du PC.
import test from "node:test";
import assert from "node:assert/strict";
import { bench, twoProfiles } from "./helpers/temoins.mjs";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, what, tries = 200, pause = 50) {
  for (let i = 0; i < tries; i++) {
    const value = await check();
    if (value) return value;
    await wait(pause);
  }
  throw Error("Jamais arrivé : " + what);
}
const CLOUD = {
  auto: false,
  intervalHours: 24,
  maxDrafts: 5,
  minScore: 20,
  cloudReview: true,
  cloudDailyLimit: 3,
  cloudConsent: true,
};
/** Un cycle qui attend la réponse d'un service lent ; rend la tâche en cours. */
async function busy(s, b, agent = "cv") {
  const { task } = await s.ok("POST", "/api/queue/tasks", { agent });
  await until(() => b.requests().some((r) => !r.arret), "première demande au service fictif");
  return task.id;
}
const taskOf = async (s, id) => (await s.ok("GET", "/api/queue")).tasks.find((t) => t.id === id);

test("arrêt d'urgence pendant un cycle : l'appel en cours est coupé, aucun autre ne part, la tâche le dit", async (t) => {
  const b = bench(t);
  b.set({ muet: ["api.openai.com"] });
  const s = await twoProfiles(t, b);
  await s.ok("POST", "/api/agents/config", CLOUD);
  const id = await busy(s, b);
  const stop = await s.ok("POST", "/api/emergency/engage", { confirm: true });
  assert.deepEqual([stop.active, stop.stoppedTasks, stop.cutConnections], [true, 1, 1]);
  const at = Date.now();
  const done = await until(async () => {
    const task = await taskOf(s, id);
    return task.state !== "running" && task;
  }, "arrêt confirmé");
  assert.deepEqual([done.state, done.error_code], ["canceled", "emergency"]);
  b.set({});
  // Tous les chemins qui sortiraient : reformulation, génération, recherche, vérification, annuaire, reprise de tâche.
  const { drafts } = await s.ok("GET", "/api/agents/status");
  const calls = [
    ["/api/agents/drafts/" + drafts[0].id + "/rewrite", { confirm: true }],
    ["/api/ai/generate", { id: s.job.id, mode: "cv", confirm: true }],
    ["/api/agents/run", { agent: "cv" }],
  ];
  for (const [url, body] of calls) {
    const r = await s.server.call("POST", url, { body });
    assert.ok(r.status >= 400, url + " → " + r.status);
  }
  await wait(400);
  const later = b.requests().filter((r) => !r.arret && r.at > at);
  assert.deepEqual(later, [], "aucune demande après la confirmation du serveur");
  // Les fonctions locales restent utilisables.
  assert.equal((await s.server.call("GET", "/api/bootstrap")).status, 200);
  assert.equal((await s.server.call("POST", "/api/cv/pdf", { body: { text: "CV fictif" } })).status, 200);
  // Lever l'arrêt ne relance rien.
  await s.ok("POST", "/api/emergency/release", { confirm: true });
  await wait(1200);
  assert.deepEqual(
    b.requests().filter((r) => !r.arret && r.at > at),
    [],
  );
});

test("arrêt demandé par l'utilisateur : « demandé » puis « confirmé », jamais confondus", async (t) => {
  const b = bench(t);
  b.set({ muet: ["api.openai.com"] });
  const s = await twoProfiles(t, b);
  await s.ok("POST", "/api/agents/config", CLOUD);
  const id = await busy(s, b);
  const asked = await s.ok("POST", "/api/queue/tasks/" + id + "/cancel");
  assert.deepEqual([asked.state, asked.stopping], ["running", true], "le clic n'est pas l'arrêt");
  const done = await until(async () => {
    const task = await taskOf(s, id);
    return task.state !== "running" && task;
  }, "arrêt confirmé");
  assert.deepEqual([done.state, done.error_code], ["canceled", "stopped"]);
  assert.ok(done.stop_requested_at <= done.finished_at);
  // Le travail local déjà fini reste ; la file continue avec la suite.
  assert.equal((await s.ok("GET", "/api/agents/status")).pending, 1);
  b.set({});
  await s.ok("POST", "/api/agents/run", { agent: "analyst" });
  assert.equal((await s.server.call("POST", "/api/queue/tasks/" + id + "/cancel")).status, 409);
});

test("file suspendue pendant un cycle : le travail local se termine, aucune nouvelle sortie", async (t) => {
  const b = bench(t);
  b.set({ attente: { ollama: 700 } });
  const s = await twoProfiles(t, b);
  await s.ok("POST", "/api/agents/config", CLOUD);
  const { task } = await s.ok("POST", "/api/queue/tasks", { agent: "daily" });
  await s.ok("PATCH", "/api/queue/config", { paused: true });
  await wait(1500);
  const state = await until(async () => {
    const now = (await taskOf(s, task.id)).state;
    return now !== "running" && now;
  }, "travail local terminé");
  assert.ok(["queued", "succeeded"].includes(state), state);
  if (state === "queued") assert.deepEqual(b.requests(), [], "rien n'est parti");
  const n = b.requests().length;
  await wait(1200);
  assert.equal(b.requests().length, n);
});

test("profil figé pendant un cycle : ni changement, ni modification ; l'autre profil n'est jamais lu", async (t) => {
  const b = bench(t);
  b.set({ retenu: ["api.openai.com"] });
  const s = await twoProfiles(t, b);
  await s.ok("POST", "/api/agents/config", CLOUD);
  const { task } = await s.ok("POST", "/api/queue/tasks", { agent: "daily" });
  await until(() => b.requests().length > 0, "appel en cours");
  const { profile } = await s.ok("GET", "/api/bootstrap");
  const change = { id: s.a, headline: "Titre corrigé", expectedVersion: profile.version };
  assert.equal((await s.server.call("POST", "/api/profiles/activate", { body: { id: s.b } })).status, 409);
  assert.equal((await s.server.call("PATCH", "/api/profile", { body: change })).status, 409);
  b.set({});
  const done = await until(async () => {
    const found = await taskOf(s, task.id);
    return !["running", "queued"].includes(found.state) && found;
  }, "cycle terminé");
  assert.equal(done.state, "succeeded");
  assert.ok(b.requests().every((r) => !r.seen?.includes("CV_B")));
  await s.activate(s.b);
  const mine = await s.ok("GET", "/api/agents/status");
  assert.deepEqual([mine.drafts, mine.logs, mine.pending], [[], [], 0]);
});

test("CR-02 : offre archivée depuis l'interface, son brouillon n'est plus à jour et ne coûte rien", async (t) => {
  const b = bench(t);
  const s = await twoProfiles(t, b);
  await s.ok("POST", "/api/agents/config", { minScore: 20 });
  const made = await s.ok("POST", "/api/agents/run", { agent: "cv" });
  const url = "/api/agents/drafts/" + made.result.ids[0];
  assert.deepEqual([(await s.ok("GET", url)).stale, (await s.ok("GET", url)).closed], [false, false]);
  await s.ok("PATCH", "/api/jobs/" + s.job.id, { status: "Archivée" });
  const { stale, closed, text } = await s.ok("GET", url);
  assert.deepEqual([stale, closed], [true, true]);
  const refused = await s.server.call("POST", url + "/approve", { body: { confirm: true, text } });
  assert.deepEqual([refused.status, /plus à traiter/.test(refused.data.error)], [409, true]);
  await s.ok("POST", "/api/agents/config", CLOUD);
  const next = await s.ok("POST", "/api/agents/run", { agent: "cv" });
  assert.deepEqual([next.result.created, next.result.cloud.attempted, b.requests().length], [0, 0, 0]);
  // La reformulation à la demande est refusée aussi.
  assert.ok((await s.server.call("POST", url + "/rewrite", { body: { confirm: true } })).status >= 400);
  assert.deepEqual(b.requests(), []);
});

test("services arrêtés ou réponses invalides : repli local, une seule dépense comptée, aucun autre fournisseur", async (t) => {
  for (const settings of [{ refus: ["api.openai.com"] }, { reponse: { openai: "pas du JSON" } }]) {
    const b = bench(t);
    b.set(settings);
    const s = await twoProfiles(t, b);
    await s.ok("POST", "/api/agents/config", CLOUD);
    const run = await s.ok("POST", "/api/agents/run", { agent: "cv" });
    assert.deepEqual([run.result.created, run.result.cloud.failed, run.result.cloud.improved], [1, 1, 0]);
    assert.deepEqual(
      b.requests().map((r) => r.service),
      ["api.openai.com"],
    );
  }
});

test("arrêt d'urgence pendant un long classement : le serveur répond et le classement s'arrête", async (t) => {
  const b = bench(t);
  const s = await twoProfiles(t, b, { JOBPILOT_API_PER_MINUTE: "600000" });
  for (let i = 0; i < 6; i++)
    await s.ok("POST", "/api/jobs/import", {
      jobs: Array.from({ length: 1000 }, (_, k) => ({
        title: "Support SQL " + i + "-" + k,
        company: "Société fictive " + (k % 90),
        category: "Support / SI",
        description: "SQL, Oracle, Linux, supervision et sauvegarde. ".repeat(12) + i + "-" + k,
        url: "https://example.invalid/offre/" + i + "-" + k,
      })),
    });
  const { task } = await s.ok("POST", "/api/queue/tasks", { agent: "analyst" });
  await until(
    async () => (await s.ok("GET", "/api/queue")).step?.tool === "rank",
    "classement observé en cours",
    5000,
    1,
  );
  const stop = await s.ok("POST", "/api/emergency/engage", { confirm: true });
  assert.equal(stop.stoppedTasks, 1, "arrêt reçu avant la fin du classement");
  const done = await until(async () => {
    const found = await taskOf(s, task.id);
    return found.state !== "running" && found;
  }, "arrêt confirmé");
  assert.deepEqual([done.state, done.error_code], ["canceled", "emergency"]);
  assert.equal((await s.ok("GET", "/api/agents/status")).ranking, null, "aucun classement partiel publié");
});
