// S5 (JP-155, JP-157, JP-161) : valeurs témoins fictives, une par source privée. Chaque canal est relu après des
// scénarios difficiles. « Zéro fuite observée sur cette grille », jamais une garantie générale.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROUTE_TEMPLATES } from "../lib/route-templates.mjs";
import { workspace } from "./helpers/server.mjs";
import { bench, twoProfiles } from "./helpers/temoins.mjs";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const CLOUD = { cloudReview: true, cloudDailyLimit: 5, cloudConsent: true, minScore: 20 };
const READS = ROUTE_TEMPLATES.filter((r) => r.startsWith("/api") && !r.startsWith("/api/v1"));
// Seules lectures où un témoin a sa place. La vue commune des dossiers et la sauvegarde complète du PC sont décrites
// dans docs/SECURITE_AGENTS_MAIL.md : le propriétaire du PC les a voulues communes.
const OWN = {
  "/api/bootstrap": ["CV_A"],
  "/api/mail": ["MAIL_A"],
  "/api/workshop": ["NOTE_A"],
  "/api/applications/:id": ["CV_A", "LETTRE_A"],
  "/api/backup": ["CV_A", "MAIL_A", "LETTRE_A", "CV_B"],
};
const OTHER = {
  "/api/bootstrap": ["CV_B"],
  "/api/applications/:id": ["CV_A", "LETTRE_A"],
  "/api/backup": ["CV_A", "MAIL_A", "LETTRE_A", "CV_B"],
};

test(
  "témoins de deux profils : aucun canal interdit, après arrêt, perte de droits, concurrence et redémarrage",
  { timeout: 180000 },
  async (t) => {
    const b = bench(t);
    const { start } = workspace(t, "jp-temoins-base-");
    const env = { JOBPILOT_API_PER_MINUTE: "600000" };
    const s = await twoProfiles(t, b, env, start);
    let { server } = s;
    const ok = async (method, url, body) => {
      const r = await server.call(method, url, { body });
      assert.ok(r.status < 300, method + " " + url + " → " + r.status + " " + r.text.slice(0, 200));
      return r.data;
    };
    await ok("POST", "/api/agents/config", CLOUD);
    await ok("POST", "/api/workshop/note", { kind: "profile", note: b.marks.NOTE_A });
    const { profile } = await ok("GET", "/api/bootstrap");
    const made = await ok("POST", "/api/applications", {
      jobId: s.job.id,
      profileId: s.a,
      expectedProfileVersion: profile.version,
      versionId: null,
    });
    const dossier = await ok("GET", "/api/applications/" + made.id);
    await ok("PATCH", "/api/applications/" + made.id, {
      expectedRevision: dossier.revision,
      digest: dossier.digest,
      cv: dossier.snapshot.cv,
      subject: dossier.snapshot.subject,
      recipient: "",
      answers: {},
      customQuestions: [],
      body: "Bonjour, " + b.marks.LETTRE_A,
    });

    // Demandes sorties du PC : Ollama est local et reste permis.
    const away = () => b.requests().filter((r) => !r.arret && r.service !== "ollama");
    const answered = new Set();
    const texts = { erreurs: "", pendant: "" };
    /** Toutes les lectures connues. Rend les témoins vus hors de leur place. */
    async function scan(allowed) {
      const out = [];
      for (const route of READS) {
        const r = await server.call("GET", route.replaceAll(":id", made.id));
        if (r.status < 300) answered.add(route);
        const extra = b.found(r.text).filter((name) => !allowed[route]?.includes(name));
        if (extra.length) out.push(route + " : " + extra.join(", "));
      }
      return out;
    }
    const activate = (id) => ok("POST", "/api/profiles/activate", { id });

    await t.test("concurrence : ce que les écrans lisent pendant un cycle ne contient que des codes", async () => {
      b.set({ retenu: ["api.openai.com"] });
      const { task } = await ok("POST", "/api/queue/tasks", { agent: "daily" });
      const watched = [
        "/api/command",
        "/api/command/timeline",
        "/api/queue",
        "/api/activity",
        "/api/notifications",
        "/api/room",
      ];
      for (let i = 0; i < 12; i++) {
        const all = await Promise.all(watched.map((url) => server.call("GET", url)));
        texts.pendant += all.map((r) => r.text).join("\n");
        await wait(100);
      }
      assert.deepEqual(b.found(texts.pendant), []);
      assert.ok(texts.pendant.includes('"tool":"refineCloud"'), "le cycle a bien été observé en route");
      b.set({});
      for (let i = 0; i < 400; i++) {
        const { state } = (await ok("GET", "/api/queue")).tasks.find((x) => x.id === task.id);
        if (!["queued", "running"].includes(state)) break;
        await wait(50);
      }
    });
    await t.test("profil propriétaire : chaque témoin reste à sa place", async () =>
      assert.deepEqual(await scan(OWN), []),
    );
    await t.test(
      "autre profil : rien du premier, ni dans une liste, ni dans un total, ni dans une erreur",
      async () => {
        await activate(s.b);
        assert.deepEqual(await scan(OTHER), []);
        for (const [method, url, body] of [
          ["GET", "/api/agents/drafts/" + made.id],
          ["POST", "/api/queue/tasks/" + made.id + "/cancel"],
          ["POST", "/api/ai/generate", { id: s.job.id, mode: "cv", confirm: false }],
          ["POST", "/api/mail/link", { id: s.mail.id }],
          ["GET", "/api/activity?profileId=" + s.a],
          ["GET", "/api/command/timeline?cursor=00000000.1"],
        ]) {
          const r = await server.call(method, url, { body });
          assert.ok(r.status >= 400, method + " " + url + " → " + r.status);
          texts.erreurs += r.text;
        }
        assert.deepEqual(b.found(texts.erreurs), []);
      },
    );
    await t.test("arrêt en plein appel, puis arrêt d'urgence : rien de plus ne sort", async () => {
      b.set({ muet: ["api.openai.com"] });
      const { task } = await ok("POST", "/api/queue/tasks", { agent: "cv" });
      for (let i = 0; i < 100 && !(await ok("GET", "/api/queue")).step?.tool; i++) await wait(30);
      await ok("POST", "/api/emergency/engage", { confirm: true });
      const n = away().length;
      for (
        let i = 0;
        i < 100 && (await ok("GET", "/api/queue")).tasks.find((x) => x.id === task.id).state === "running";
        i++
      )
        await wait(50);
      assert.deepEqual(await scan(OTHER), []);
      assert.equal(away().length, n);
    });
    await t.test("redémarrage, arrêt d'urgence conservé : mêmes règles", async () => {
      texts.journal = server.output();
      const n = away().length;
      await server.stop();
      server = await start({ ...b.env, ...env });
      assert.equal((await ok("GET", "/api/emergency")).active, true);
      await wait(1500);
      assert.equal(away().length, n, "aucune reprise réseau au démarrage");
      assert.deepEqual(await scan(OTHER), []);
      await activate(s.a);
      assert.deepEqual(await scan(OWN), []);
      texts.journal += server.output();
    });
    await t.test("services fictifs : seuls les extraits du CV actif et la clé, au seul service autorisé", () => {
      const seen = {};
      for (const r of b.requests()) for (const name of r.seen ?? []) (seen[r.service] ??= new Set()).add(name);
      assert.deepEqual(Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, [...v].sort()])), {
        "api.openai.com": ["COFFRE", "CV_A", "CV_B"],
      });
      for (const r of b.requests())
        assert.ok(!(r.seen?.includes("CV_A") && r.seen.includes("CV_B")), "deux profils dans une même demande");
    });
    await t.test("journal technique et fichiers du PC", async () => {
      assert.ok(texts.journal.length > 1000);
      assert.deepEqual(b.found(texts.journal), []);
      await server.stop();
      const files = fs
        .readdirSync(server.dir, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile())
        .map((f) => path.join(f.parentPath, f.name));
      assert.ok(files.length > 1);
      assert.ok(answered.size >= 45, answered.size + " lectures ont répondu");
      // La base est chiffrée d'office quand le système le permet ; la clé d'API l'est partout.
      for (const file of files)
        assert.ok(!b.found(fs.readFileSync(file, "latin1")).includes("COFFRE"), path.basename(file));
    });
    t.diagnostic(
      `${answered.size} lectures relues 4 fois, ${away().length} demandes simulées vers l'extérieur, 6 témoins : 0 fuite observée sur cette grille`,
    );
  },
);

test("JP-012 : supprimer un profil efface aussi le travail de ses agents ; seul l'audit garde un identifiant opaque", async (t) => {
  const b = bench(t);
  const s = await twoProfiles(t, b);
  await s.ok("POST", "/api/agents/config", CLOUD);
  await s.ok("POST", "/api/agents/run", { agent: "daily" });
  await s.activate(s.b);
  await s.ok("POST", "/api/agents/run", { agent: "daily" });
  await s.ok("PATCH", "/api/queue/config", { profilePaused: true });
  const holding = () =>
    Object.entries(s.server.snapshot())
      .filter(([, rows]) => rows.includes(s.b) || rows.includes("Profil fictif B") || b.found(rows).includes("CV_B"))
      .map(([table]) => table);
  const before = holding();
  for (const table of ["agent_runs", "agent_drafts", "agent_trace", "career_tasks", "career_queue_profile_pauses"])
    assert.ok(before.includes(table), table + " porte bien des données de B avant la suppression");
  await s.activate(s.a);
  const preview = await s.ok("GET", "/api/privacy/profile?id=" + s.b);
  assert.deepEqual(preview.blockers, []);
  await s.ok("DELETE", "/api/privacy/profile", {
    profileId: s.b,
    confirm: true,
    expectedVersion: preview.version,
    label: preview.label,
  });
  assert.deepEqual(holding(), []);
  assert.ok((await s.ok("GET", "/api/agents/status")).logs.length, "le travail de A est intact");
});
