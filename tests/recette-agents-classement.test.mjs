// CR-01 et CR-02 de la contre-revue de la PR 39 (JP-027, JP-068, JP-101) : une offre change pendant un classement.
// Le classement rend la main au serveur entre deux lots ; chaque essai agit exactement à ces instants.
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { activityRepository } from "../lib/activity.mjs";
import { agentEngine, fingerprint } from "../lib/agents.mjs";
import { createRun } from "../lib/agent-runtime.mjs";
import { certificationRepository } from "../lib/certifications.mjs";
import { withRun } from "../lib/run-context.mjs";

const offer = (i, more = {}) => ({
  id: "j" + i,
  title: "Support SQL " + String(i).padStart(5, "0"),
  company: "Société fictive",
  category: "Support / SI",
  description: "SQL et Oracle exigés pour ce poste fictif.",
  status: "À étudier",
  location: "Paris",
  ...more,
});
function bench(t, count, deps = {}) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const settings = new Map([["agentSettings", { minScore: 20, maxDrafts: 3 }]]);
  const jobs = new Map(Array.from({ length: count }, (_, i) => ["j" + i, offer(i)]));
  const profile = {
    id: "a",
    label: "Profil fictif",
    version: 1,
    cv: "Personne fictive\nSQL, Oracle, Linux et Docker au quotidien.",
  };
  const activity = activityRepository(db);
  const engine = agentEngine(db, {
    get: (k, d = null) => settings.get(k) ?? d,
    set: (k, v) => settings.set(k, v),
    // Comme la base : chaque lecture rend un nouvel objet.
    allJobs: () => [...jobs.values()].map((j) => structuredClone(j)),
    jobById: (id) => (jobs.has(id) ? structuredClone(jobs.get(id)) : null),
    profiles: { active: () => profile, all: () => [profile], requireProfile: () => profile },
    certifications: certificationRepository(db),
    hunt: async () => ({ results: [] }),
    saveVersion: () => "v1",
    activity,
    ...deps,
  });
  const change = (i, more) => jobs.set("j" + i, { ...jobs.get("j" + i), ...more });
  const analysed = (runId, type = "offer.analyzed") =>
    db
      .prepare("SELECT entity_id AS id FROM career_activity WHERE run_id=? AND event_type=?")
      .all(runId, type)
      .map((r) => r.id)
      .sort();
  return { db, engine, jobs, change, analysed, settings };
}
/** Appelle `act(n)` chaque fois que l'agent rend la main, avant qu'il ne reprenne. */
async function between(act, work) {
  const real = globalThis.setImmediate;
  let pauses = 0;
  globalThis.setImmediate = (fn, ...args) =>
    real(() => {
      act(pauses++);
      fn(...args);
    });
  try {
    return { value: await work(), pauses };
  } finally {
    globalThis.setImmediate = real;
  }
}
const open = (jobs) => [...jobs.values()].filter((j) => j.status === "À étudier");
/** Le résultat, ses compteurs et le journal parlent du même ensemble d'offres : celui de la fin du classement. */
function coherent(f, { id, result }, label) {
  const now = open(f.jobs),
    ids = now.map((j) => j.id).sort();
  assert.equal(result.considered, now.length, label + " : offres considérées");
  assert.equal(result.ranked, now.length, label + " : offres classées");
  assert.equal(result.atTarget, now.length, label + " : offres à l'objectif");
  assert.deepEqual(f.analysed(id), ids, label + " : journal des offres");
  assert.deepEqual(f.analysed(id, "cv.analysis.completed"), ids, label + " : journal des CV");
  assert.ok(
    result.shortlist.every((row) => f.jobs.get(row.jobId)?.title === row.title && ids.includes(row.jobId)),
    label + " : liste publiée",
  );
}

test("CR-01 : offres archivées, supprimées, ajoutées ou modifiées entre deux lots de 250", async (t) => {
  const f = bench(t, 800);
  const { value, pauses } = await between(
    (n) => {
      if (n === 0) {
        f.change(10, { status: "Archivée" }); // déjà classée
        f.change(700, { status: "Archivée" }); // pas encore classée
      }
      if (n === 1) {
        f.jobs.delete("j20");
        f.jobs.delete("j710");
        f.jobs.set("j900", offer(900, { title: "Aaa Support SQL ajouté" }));
      }
      if (n === 2) f.change(0, { title: "Bbb Support SQL modifié" });
    },
    () => f.engine.run("analyst"),
  );
  assert.ok(pauses >= 3, pauses + " pauses");
  coherent(f, value, "800 offres");
  assert.deepEqual(
    value.result.shortlist.slice(0, 2).map((r) => r.jobId),
    ["j900", "j0"],
    "l'ordre tient compte des offres ajoutées et modifiées",
  );
});

test("CR-01 : un changement à n'importe quelle pause, au-delà de 2 500 offres, laisse tout cohérent", async (t) => {
  const { pauses } = await between(
    () => {},
    () => bench(t, 2600).engine.run("analyst"),
  );
  for (let at = 0; at < pauses; at++) {
    const f = bench(t, 2600);
    const { value } = await between(
      (n) => {
        if (n !== at) return;
        for (const i of [0, 249, 250, 2499, 2500, 2599]) f.change(i, { status: "Archivée" });
      },
      () => f.engine.run("analyst"),
    );
    coherent(f, value, "pause " + at);
  }
});

test("CR-01 : un import massif pendant le classement est pris en compte, sans tourner sans fin", async (t) => {
  const f = bench(t, 600);
  let next = 1000;
  const { value } = await between(
    () => {
      // Un import à chaque pause : le classement doit conclure quand même.
      if (next < 9000) for (let k = 0; k < 400; k++, next++) f.jobs.set("j" + next, offer(next));
    },
    () => f.engine.run("analyst"),
  );
  coherent(f, value, "import continu");
});

test("CR-01 : arrêté à n'importe quelle pause, un classement ne laisse ni résultat ni compteur partiel", async (t) => {
  const { pauses } = await between(
    () => {},
    () => bench(t, 2600).engine.run("analyst"),
  );
  assert.ok(pauses >= 10);
  for (let at = 0; at < pauses; at++) {
    const f = bench(t, 2600),
      run = createRun({ role: "analyst", profileId: "a" });
    await assert.rejects(
      between(
        (n) => n === at && run.stop("stopped"),
        () => withRun(run, () => f.engine.run("analyst")),
      ),
      (e) => e.code === "stopped",
    );
    const { id } = f.engine.status().logs[0];
    assert.deepEqual([f.analysed(id).length, f.engine.status().ranking], [0, null], "pause " + at);
  }
});

test("CR-01 : l'objectif changé pendant le classement s'applique à l'ordre et au compteur, ou à aucun", async (t) => {
  const f = bench(t, 600);
  // Quatre compétences sur cinq : mieux placée à l'indice, mais sous l'objectif de départ.
  f.change(599, { description: "SQL, Oracle, Linux, Docker et Terraform exigés." });
  const { value } = await between(
    (n) => n === 0 && f.engine.configure({ targetCoverage: 70 }),
    () => f.engine.run("analyst"),
  );
  const { targetCoverage, atTarget, shortlist } = value.result;
  assert.deepEqual([targetCoverage, atTarget, shortlist[0].jobId], [70, 600, "j599"]);
});

test("CR-02 : offre archivée pendant le classement, ou pendant l'avis payant : aucun brouillon", async (t) => {
  const f = bench(t, 600);
  const { value } = await between(
    (n) => n === 0 && ["j0", "j1"].forEach((id) => f.jobs.set(id, { ...f.jobs.get(id), status: "Archivée" })),
    () => f.engine.run("cv"),
  );
  const drafted = f.engine.listDrafts().map((d) => d.jobId);
  assert.equal(value.result.created, 3);
  assert.deepEqual(drafted.sort(), ["j2", "j3", "j4"], "les suivantes prennent la place");

  const g = bench(t, 5, {
    inference: {
      settings: () => ({ mode: "rules" }),
      status: () => null,
      // L'avis stratégique prend plusieurs secondes : l'utilisateur archive, supprime et corrige pendant ce temps.
      supervise: async () => {
        g.change(0, { status: "Archivée" });
        g.jobs.delete("j1");
        g.change(2, { status: "Candidature envoyée" });
        g.change(3, { title: "Support SQL corrigé" });
        return null;
      },
    },
  });
  await g.engine.run("daily");
  const kept = g.engine.listDrafts();
  assert.deepEqual(kept.map((d) => d.jobId).sort(), ["j3", "j4"]);
  const corrected = g.engine.draftDetail(kept.find((d) => d.jobId === "j3").id);
  assert.deepEqual([corrected.title, corrected.stale], ["Support SQL corrigé", false], "écrit pour l'offre actuelle");
  assert.match(corrected.text, /OBJECTIF : Support SQL corrigé/);
  assert.equal(
    corrected.fingerprint,
    fingerprint(g.jobs.get("j3"), {
      id: "a",
      version: 1,
      cv: "Personne fictive\nSQL, Oracle, Linux et Docker au quotidien.",
    }),
  );
});

test("CR-02 : offre archivée après coup : le brouillon n'est plus à jour, ni validé d'un clic, ni envoyé à un modèle", async (t) => {
  let calls = 0;
  const f = bench(t, 1, { aiAvailable: () => true, aiRewrite: async () => (calls++, "Texte fictif") });
  await f.engine.run("cv");
  const [{ id }] = f.engine.listDrafts();
  assert.deepEqual([f.engine.draftDetail(id).stale, f.engine.draftDetail(id).closed], [false, false]);
  for (const status of ["Archivée", "Refus", "Candidature envoyée", "Offre reçue"]) {
    f.change(0, { status });
    const d = f.engine.draftDetail(id);
    assert.deepEqual([d.stale, d.closed], [true, true], status);
    assert.throws(() => f.engine.approve(id, { confirm: true, text: d.text }), /plus à traiter/);
  }
  f.engine.configure({ cloudReview: true, cloudDailyLimit: 3, cloudConsent: true });
  await f.engine.run("cv");
  assert.equal(calls, 0, "aucun appel payant pour une offre close");
  // Rouverte sans autre changement : le brouillon redevient valable.
  f.change(0, { status: "À préparer" });
  assert.equal(f.engine.draftDetail(id).stale, false);
  f.engine.approve(id, { confirm: true, text: "CV fictif relu" });
  // Une fois validé, l'état de l'offre ne le remet pas en cause.
  f.change(0, { status: "Candidature envoyée" });
  assert.equal(f.engine.draftDetail(id).stale, false);
});
