// Recette du pilotage local : état des services, réglages selon la machine, journal, deux profils et données gardées.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { HARDWARE_PRESETS, hardwareInfo } from "../lib/hardware.mjs";
import { predictiveRepository } from "../lib/predictive.mjs";
import { recruiterWatch } from "../lib/recruiter-watch.mjs";
import { startServer } from "./helpers/server.mjs";

// La charge de la machine d'essai ne doit pas mettre les agents en attente.
const calm = { NODE_OPTIONS: "--import=" + new URL("./fixtures/calm-load.mjs", import.meta.url).href };
const client = (s) => async (method, url, body) => {
  const r = await s.call(method, url, body && { body });
  assert.ok(r.status < 300, method + " " + url + " : " + r.text.slice(0, 300));
  return r.data;
};

test("JP-002/003 : chaque service manquant propose une action, chaque connecteur dit son état, sans secret", async (t) => {
  const s = await startServer();
  t.after(s.stop);
  const ok = client(s);
  const secret = "cle-tres-secrete-fictive";
  await ok("POST", "/api/watch/france-travail", { clientId: "identifiant", clientSecret: secret, authorized: true });
  const { checks } = await ok("GET", "/api/diagnostics");
  for (const id of ["Node.js", "SQLite", "Données", "Ollama", "Poppler", "IMAP", "Compagnon HTTPS"])
    assert.ok(
      checks.some((c) => c.id === id),
      id,
    );
  for (const c of checks) {
    assert.ok(c.detail, c.id);
    if (!c.ok) assert.ok(c.action, c.id + " : une action est proposée");
  }
  const boot = await s.call("GET", "/api/bootstrap");
  for (const text of [boot.text, JSON.stringify(checks), JSON.stringify(await ok("GET", "/api/support/diagnostic"))])
    assert.ok(!text.includes(secret));
  // Le candidat retire l'accès depuis l'écran, sans fichier à modifier.
  await ok("POST", "/api/watch/france-travail", { remove: true });
});

test("JP-105/107/108 : mode proposé selon la machine, limites appliquées, réglage incompatible expliqué", async (t) => {
  const gib = 1073741824,
    advise = (total, free) =>
      hardwareInfo({ totalBytes: total * gib, freeBytes: free * gib, cores: 4, gpu: "Non détecté" }).recommended;
  assert.deepEqual(
    [advise(4, 3), advise(8, 5), advise(16, 9), advise(64, 40), advise(64, 2)],
    ["ultra-light", "light", "balanced", "powerful", "ultra-light"],
    "la mémoire libre compte autant que la mémoire totale",
  );
  const s = await startServer();
  t.after(s.stop);
  const ok = client(s);
  for (const preset of ["ultra-light", "light"]) {
    await ok("POST", "/api/hardware/preset", { preset });
    const { inference } = await ok("GET", "/api/bootstrap");
    assert.equal(inference.settings.context, HARDWARE_PRESETS[preset].context);
    assert.equal(inference.settings.localLimit, HARDWARE_PRESETS[preset].localLimit);
  }
  for (const body of [{ preset: "inconnu" }, {}]) {
    const refused = await s.call("POST", "/api/hardware/preset", { body });
    assert.equal(refused.status, 400);
    assert.ok(refused.data.error.length > 10, "le refus est expliqué");
  }
  const huge = await s.call("POST", "/api/inference/config", { body: { mode: "local", model: "x".repeat(500) } });
  assert.ok(huge.status >= 400 && huge.data.error);
});

test("JP-076/078 : journal filtré, lu page par page, rejouable sans perte ni doublon", async (t) => {
  const s = await startServer();
  t.after(s.stop);
  const ok = client(s),
    { id: profileId } = s.profile;
  const jobs = Array.from({ length: 25 }, (_, i) => ({
    title: "Offre " + i,
    company: "Société " + i,
    category: "Bases de données",
    url: "https://emploi.exemple-fictif.fr/offre/" + i,
  }));
  await ok("POST", "/api/jobs/import", { jobs });
  const page = (after, limit, more = "") =>
    ok("GET", "/api/activity?profileId=" + profileId + "&after=" + after + "&limit=" + limit + more);
  const read = async (limit) => {
    const seen = [];
    for (let after = 0; ;) {
      const p = await page(after, limit, "&type=offer.discovered");
      seen.push(...p.events.map((e) => e.event_id));
      after = p.cursor;
      if (!p.hasMore) return seen;
    }
  };
  const all = await read(7);
  assert.equal(all.length, 25);
  assert.equal(new Set(all).size, 25, "aucun doublon entre les pages");
  assert.deepEqual(await read(200), all, "une relecture complète donne la même suite");
  const [first] = (await page(0, 1)).events;
  const { events } = await page(0, 50, "&entityId=" + encodeURIComponent(first.entity_id));
  assert.ok(events.length && events.every((e) => e.entity_id === first.entity_id));
  for (const query of ["actor=pirate", "type=inconnu", "limit=0", "limit=5000", "after=-1"])
    assert.equal((await s.call("GET", "/api/activity?" + query)).status, 400, query);
  // Reprise après coupure : on repart du dernier numéro reçu.
  const half = await page(0, 10);
  await ok("POST", "/api/jobs", { ...jobs[0], title: "Nouvelle", url: "https://emploi.exemple-fictif.fr/offre/neuve" });
  const rest = await page(half.cursor, 200);
  assert.ok(rest.events.every((e) => e.sequence > half.cursor));
});

test("JP-094 : deux profils donnent deux recherches et deux analyses différentes sur la même offre", async (t) => {
  const s = await startServer();
  t.after(s.stop);
  const ok = client(s);
  const define = async (id, cv, keywords, skill) => {
    await ok("POST", "/api/profiles/activate", { id });
    await ok("PATCH", "/api/profile", { id, cv });
    const { version, candidate } = await ok("GET", "/api/candidate?profileId=" + id);
    const value = {
      ...candidate,
      skills: [{ id: "s1", name: skill, level: 3 }],
      target: { ...candidate.target, keywords, location: "Paris" },
    };
    const saved = await ok("PATCH", "/api/candidate", { profileId: id, expectedVersion: version, candidate: value });
    return saved.version;
  };
  const second = (await ok("POST", "/api/profiles", { label: "Hôtellerie", cv: "CV" })).id;
  const versions = {
    [s.profile.id]: await define(s.profile.id, "Personne Fictive\nAdministration Oracle SQL", "dba oracle", "Oracle"),
    [second]: await define(second, "Personne Fictive\nRéception et accueil client", "réception", "Relation client"),
  };
  const { id: jobId } = await ok("POST", "/api/jobs", {
    title: "Administrateur Oracle",
    company: "Société Fictive",
    description: "Oracle obligatoire. Relation client appréciée. Kubernetes requis.",
    category: "Bases de données",
  });
  const results = {};
  for (const [id, version] of Object.entries(versions)) {
    await ok("POST", "/api/profiles/activate", { id });
    const search = await ok("POST", "/api/candidate/search", { profileId: id, expectedVersion: version });
    const a = await ok("GET", "/api/analysis/" + jobId + "?profileId=" + id);
    results[id] = {
      search: JSON.stringify(search),
      matched: a.matched,
      gaps: a.gaps,
      level: a.skillEvidence[0]?.level,
    };
  }
  const [one, two] = [results[s.profile.id], results[second]];
  assert.match(one.search, /dba oracle/);
  assert.match(two.search, /réception/);
  assert.deepEqual(one.matched, ["Oracle"]);
  assert.deepEqual(two.matched, ["Relation client"]);
  for (const r of [one, two]) {
    assert.ok(r.gaps.includes("Kubernetes"), "l'écart commun reste visible");
    assert.equal(r.level, 3);
  }
});

test("JP-326/331 : signaux sans identité, valeur absente dite inconnue, agrégat recalculé après un effacement", () => {
  const db = new DatabaseSync(":memory:"),
    clock = () => Date.UTC(2026, 11, 20);
  const watch = recruiterWatch(db, { seal: JSON.stringify, unseal: JSON.parse, clock });
  const model = predictiveRepository(db, { clock, recruiterFeatures: watch.features });
  const profile = { id: "p1", version: 1, cv: "Personne Secrète\nOracle SQL", candidate: null };
  const job = { id: "j1", title: "DBA Oracle", company: "Société Fictive", description: "Oracle", status: "À étudier" };
  const score = () => model.score(job, profile),
    signal = (id) => score().signals.find((x) => x.id === id).value;
  assert.equal(signal("recruiterChannel"), null, "aucun contact connu : inconnu, pas zéro");
  const contact = {
    company: "Société Fictive",
    role: "RH",
    sourceUrl: "https://societe.exemple-fictif.fr/equipe",
    channel: "email",
    destination: "secret@exemple-fictif.fr",
    confirmProfessional: true,
  };
  const { id } = watch.addContact("p1", contact);
  assert.equal(signal("recruiterChannel"), 1);
  const text = JSON.stringify(score());
  assert.doesNotMatch(text, /secret@|Personne Secrète/, "ni adresse ni identité dans les signaux");
  for (const { source } of score().signals) assert.ok(source, "chaque signal nomme sa source");
  assert.ok(Number.isInteger(score().featureVersion));
  watch.eraseContact("p1", id, { confirm: true });
  assert.equal(signal("recruiterChannel"), null, "le signal disparaît avec le contact");
  watch.addContact("p1", contact);
  const second = watch.list("p1").contacts[0].id;
  watch.record("p1", second, { confirm: true });
  watch.eraseContact("p1", second, { confirm: true });
  assert.equal(signal("recruiterChannel"), null, "même quand l'historique d'envoi est gardé");
  assert.equal(watch.features("p1", "Société Fictive").contactSample, 0);
});

test("JP-333 : Redis absent ou en panne, aucune tâche ni donnée perdue", async (t) => {
  const s = await startServer({ ...calm, JOBPILOT_REDIS_URL: "redis://127.0.0.1:1" });
  t.after(s.stop);
  const ok = client(s);
  await ok("POST", "/api/jobs", { title: "Offre", company: "Société", category: "Bases de données" });
  await ok("POST", "/api/agents/run", { agent: "daily" });
  const { tasks } = await ok("GET", "/api/queue");
  assert.ok(tasks.length && tasks.every((x) => x.state === "succeeded"), JSON.stringify(tasks.map((x) => x.state)));
  assert.equal((await s.call("GET", "/healthz")).status, 200);
});
