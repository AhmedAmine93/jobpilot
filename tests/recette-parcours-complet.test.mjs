// Recette JP-170 : recherche, tri, analyse, CV, dossier, dépôt déclaré, relance et retrait, d'un seul tenant sur le vrai
// serveur. Portails fictifs : ce test ne dit rien des vrais sites, qui restent à essayer avec des accès autorisés.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { startServer } from "./helpers/server.mjs";

test("JP-170/074 : de la recherche à la relance, sans dépôt ni envoi", { timeout: 90000 }, async (t) => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "jp-parcours-"));
  const log = path.join(work, "portails.txt");
  const stub = pathToFileURL(path.join(import.meta.dirname, "fixtures/portails-fictifs.mjs")).href;
  const s = await startServer({ NODE_OPTIONS: "--import=" + stub, JOBPILOT_TEST_PORTALS: log });
  t.after(async () => {
    await s.stop();
    fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });
  const send = async (method, url, body, status = 200) => {
    const r = await s.call(method, url, { body });
    assert.equal(r.status, status, method + " " + url + " : " + r.text.slice(0, 300));
    return r.data;
  };
  const get = async (url) => (await s.call("GET", url)).data;
  const asked = () => fs.readFileSync(log, "utf8").trim().split("\n");

  // 1. Profil et critères.
  await send("PATCH", "/api/profile", {
    name: "Personne Fictive",
    location: "Paris",
    cv: "Personne Fictive\nAdministration Oracle SQL pendant 4 ans.\nSupervision et sauvegardes.",
  });
  await send("POST", "/api/watch/browser", { sites: [], includeApis: true });
  await send("POST", "/api/watch/boards", {
    boards: "lever:exemple-fictif:Exemple Fictif Un\ngreenhouse:portail-protege:Portail Protégé",
  });
  await send("POST", "/api/watch/france-travail", {
    clientId: "identifiant-fictif",
    clientSecret: "valeur-fictive",
    authorized: true,
  });
  await send("POST", "/api/watch/config", {
    id: "principale",
    keywords: "SQL",
    location: "Ile de France",
    minSalary: 40000,
    maxExperience: 5,
    contract: "CDI",
    days: 14,
  });

  // 2. Recherche : salaire, expérience et zone écartent, le doublon fusionne, le site protégé n'est pas insisté.
  const found = await send("POST", "/api/watch/search", { id: "principale", import: true });
  assert.deepEqual(
    found.results.map((j) => j.title),
    ["Administrateur SQL"],
  );
  assert.equal(found.rejected, 2, "salaire trop bas et expérience trop longue");
  assert.equal(found.duplicates, 1, "même annonce sur deux sources");
  const guarded = found.sources.find((x) => /Portail Protégé/.test(x.name));
  assert.equal(guarded.status, 403);
  assert.equal(
    asked().filter((line) => line.includes("portail-protege")).length,
    1,
    "une seule demande, sans contournement",
  );
  const { jobs } = await get("/api/bootstrap");
  assert.equal(jobs.length, 1);
  const job = jobs[0];
  assert.equal(job.status, "À étudier");
  assert.ok(job.sources.length >= 2, "les deux provenances sont gardées");
  // La même annonce, ajoutée à la main, ne crée pas une deuxième offre.
  const again = await send("POST", "/api/jobs", {
    title: job.title,
    company: job.company,
    category: "Bases de données",
    url: job.url,
  });
  assert.equal(again.duplicate, true);

  // 3. Analyse et CV : seulement ce que dit le CV.
  const analysis = await get("/api/analysis/" + encodeURIComponent(job.id));
  assert.match(analysis.cv, /Oracle SQL/);
  assert.doesNotMatch(analysis.cv, /Kubernetes|certifi/i);

  // 4. Dossier : relu, approuvé, PDF figé.
  const { profile } = await get("/api/bootstrap");
  let d = await send(
    "POST",
    "/api/applications",
    { jobId: job.id, profileId: profile.id, expectedProfileVersion: profile.version },
    201,
  );
  const exact = () => ({ expectedRevision: d.revision, digest: d.digest, confirm: true });
  const record = { channel: "portal", date: job.imported, reference: "Accusé fictif lu sur le portail" };
  assert.equal(
    (await s.call("POST", "/api/applications/" + d.id + "/record", { body: { ...exact(), ...record } })).status,
    409,
  );
  d = await send("POST", "/api/applications/" + d.id + "/approve", { ...exact(), factsReviewed: true });
  assert.equal(d.state, "approved");
  assert.equal((await get("/api/bootstrap")).jobs[0].status, "À étudier", "approuver n'est pas candidater");

  // 5. Aucun compte relié : l'envoi est refusé. Le candidat dépose lui-même, puis le déclare avec sa preuve.
  assert.equal((await s.call("POST", "/api/applications/" + d.id + "/authorize", { body: exact() })).status, 403);
  d = await send("POST", "/api/applications/" + d.id + "/record", { ...exact(), ...record });
  assert.deepEqual([d.state, d.proof.state], ["recorded", "declared_by_candidate"]);
  const { jobs: after, versions } = await get("/api/bootstrap");
  assert.equal(after[0].status, "Candidature envoyée");
  assert.equal(versions.length, 1, "la version exacte du CV est liée");
  const second = await s.call("POST", "/api/applications/" + d.id + "/record", { body: { ...exact(), ...record } });
  assert.equal(second.status, 409, "pas de deuxième dépôt");

  // 6. Relance préparée quand elle est due, jamais envoyée.
  const today = new Date().toLocaleDateString("en-CA");
  await send("PATCH", "/api/jobs/" + encodeURIComponent(job.id), { nextAction: today });
  const plan = await send("POST", "/api/workshop/followup", {
    jobId: job.id,
    confirm: true,
    expectedVersion: (await get("/api/bootstrap")).profile.version,
  });
  assert.match(JSON.stringify(plan), /Brouillon uniquement/);

  // 7. Annonce retirée partout : signalée, sans effacer la candidature.
  fs.writeFileSync(log + ".retiree", "");
  const check = await send("POST", "/api/jobs/availability/check", { ids: [job.id], confirm: true });
  assert.equal(check.results[0].availability, "Retirée présumée");
  const [last] = (await get("/api/bootstrap")).jobs;
  assert.deepEqual([last.availability, last.status], ["Retirée présumée", "Candidature envoyée"]);

  // 8. Preuves : rien d'autre que des lectures et l'obtention du jeton ; aucune adresse imprévue.
  const calls = asked();
  assert.deepEqual(
    calls.filter((line) => !line.startsWith("GET ")),
    ["POST https://entreprise.francetravail.fr/connexion/oauth2/access_token"],
  );
  const trail = (await get("/api/support/audit?action=application")).entries.map((e) => e.action);
  for (const act of ["application.dossier.approved", "application.dossier.recorded"])
    assert.ok(trail.includes(act), act);
  assert.ok(!trail.includes("application.dossier.sending"), "aucun envoi");
  // Chaque étape a laissé sa trace : qui, quoi, quand.
  const { events } = await get("/api/activity?limit=200");
  const steps = events.map((e) => e.actor + " " + e.event_type);
  let at = -1;
  for (const step of [
    "hunter search.started",
    "connector offer.discovered",
    "hunter search.completed",
    "analyst cv.analysis.completed",
    "application application.dossier.prepared",
    "candidate application.dossier.approved",
    "candidate application.dossier.recorded",
    "hunter offer.availability.unavailable",
  ]) {
    const next = steps.indexOf(step);
    assert.ok(next > at, step + " à sa place");
    at = next;
  }
  for (const e of events) assert.ok(e.entity_kind && Date.parse(e.occurred_at) && e.schemaVersion === 1, e.event_type);
  assert.match(events.find((e) => e.event_type === "application.dossier.recorded").summary, /non vérifié/);
  const pdf = await s.call("GET", "/api/applications/" + d.id + "/pdf");
  assert.match(pdf.text, /^%PDF/);
  assert.match(d.pdfSha256, /^[0-9a-f]{64}$/);
});
