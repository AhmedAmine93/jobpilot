// JP-112, JP-136 : un cycle d'agent sur beaucoup d'offres ne fige pas l'interface.
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { agentEngine } from "../lib/agents.mjs";
import { certificationRepository } from "../lib/certifications.mjs";
import { workspace } from "./helpers/server.mjs";

test("analyse : une seule transaction pour toutes les offres, et rien si elle échoue", async (t) => {
  const db = new DatabaseSync(":memory:"),
    kept = new Map(),
    profile = { id: "p1", label: "Test", version: 1, cv: "Personne fictive\nSQL et traitement des incidents" },
    jobs = Array.from({ length: 50 }, (_, i) => ({ id: "j" + i, title: "SQL " + i, company: "F", status: "À étudier" }));
  t.after(() => db.close());
  db.exec("CREATE TABLE essai(type TEXT)");
  let alone = 0,
    broken = false;
  const engine = agentEngine(db, {
    get: (k, d = null) => kept.get(k) ?? d,
    set: (k, v) => kept.set(k, v),
    allJobs: () => jobs,
    jobById: (id) => jobs.find((j) => j.id === id),
    profiles: { all: () => [profile], active: () => profile, requireProfile: () => profile },
    certifications: certificationRepository(db),
    activity: {
      emit(type, { entityId }) {
        if (broken && entityId === "j49") throw Error("journal fictif en panne");
        if (type.endsWith("analyzed") && !db.isTransaction) alone++;
        db.prepare("INSERT INTO essai VALUES(?)").run(type);
      },
    },
  });
  const written = () => db.prepare("SELECT COUNT(*) AS n FROM essai WHERE type='offer.analyzed'").get().n;
  await engine.run("analyst");
  assert.deepEqual([alone, written()], [0, 50]);
  broken = true;
  await assert.rejects(engine.run("analyst"), /en panne/);
  assert.equal(written(), 50, "une analyse coupée ne laisse pas la moitié de ses traces");
});

test("base chiffrée, 2 000 offres : l'interface répond pendant l'analyse", { timeout: 120000 }, async (t) => {
  const { start } = workspace(t, "jp-volume-"),
    server = await start({ JOBPILOT_ENCRYPT: "1" });
  for (let i = 0; i < 2000; i += 1000) {
    const jobs = Array.from({ length: 1000 }, (_, k) => ({
      title: "Support " + (i + k),
      company: "Société fictive " + (i + k),
      category: "Support / SI",
      description: "SQL et incidents " + (i + k),
      url: "https://example.invalid/" + (i + k),
    }));
    assert.ok((await server.call("POST", "/api/jobs/import", { body: { jobs } })).status < 300);
  }
  await server.call("PATCH", "/api/profile", { body: { name: "Personne fictive", cv: "Personne fictive\nSQL, incidents" } });
  const started = Date.now();
  const { status, data } = await server.call("POST", "/api/agents/run", { body: { agent: "analyst" } });
  assert.deepEqual([status, data.result.ranked], [200, 2000]);
  // Environ 1 s ici ; 10 à 20 s quand chaque offre avait sa transaction.
  assert.ok(Date.now() - started < 8000, Date.now() - started + " ms");
});
