// Recette JP-155 : vue commune des candidatures, aucune modification ni envoi depuis un autre profil.
import test from "node:test";
import assert from "node:assert/strict";
import { startServer } from "./helpers/server.mjs";

test("JP-155 : deux profils, identifiants croisés, compteurs, dossiers, versions, exports, mails", async (t) => {
  const server = await startServer();
  t.after(server.stop);
  const call = (method, url, body) => server.call(method, url, { body });
  const ok = async (method, url, body) => {
    const res = await call(method, url, body);
    assert.ok(res.status < 300, url + " → " + res.status + " " + res.text);
    return res.data;
  };
  const activate = (id) => ok("POST", "/api/profiles/activate", { id });
  const cv = "Personne fictive\nEXPÉRIENCE\nAdministration SQL et Oracle en production.";
  const first = (await ok("GET", "/api/bootstrap")).profile;
  await ok("PATCH", "/api/profile", { id: first.id, cv, expectedVersion: first.version });
  await ok("POST", "/api/jobs", {
    title: "DBA fictif",
    company: "Entreprise fictive",
    category: "Bases de données",
    description: "SQL Oracle",
    url: "https://example.invalid/dba",
  });
  const job = (await ok("GET", "/api/bootstrap")).jobs.find((j) => j.title === "DBA fictif");
  const version = await ok("POST", "/api/versions", { jobId: job.id, profileId: first.id, text: cv });
  const profile = (await ok("GET", "/api/bootstrap")).profiles.find((p) => p.id === first.id);
  const dossier = await ok("POST", "/api/applications", {
    jobId: job.id,
    profileId: first.id,
    expectedProfileVersion: profile.version,
    versionId: null,
  });
  const mail = await ok("POST", "/api/mail/import", {
    subject: "Entretien fictif",
    address: "recruteur@example.invalid",
    preview: "Nous vous proposons un entretien.",
  });
  const draft = await ok("POST", "/api/replies", { mailId: mail.id });
  // Même CV pour le second profil : le cloisonnement ne dépend pas du contenu.
  const second = await ok("POST", "/api/profiles", { label: "Profil fictif B", cv });
  await activate(second.id);
  await ok("GET", "/api/backup"); // Choisit le mot de passe local avant la photo des données.
  await ok("GET", "/api/room"); // La salle suit le journal toutes les trois secondes : elle est à jour avant la photo.
  const before = server.snapshot();
  const path = "/api/applications/" + dossier.id;
  const expected = { expectedRevision: dossier.revision, digest: dossier.digest, confirm: true };

  await t.test("la liste et la consultation restent communes, avec le profil affiché", async () => {
    const listed = (await ok("GET", "/api/applications")).dossiers;
    assert.deepEqual(
      listed.map((d) => [d.id, d.profileId]),
      [[dossier.id, first.id]],
    );
    assert.equal((await ok("GET", path)).profileLabel, profile.label);
  });
  await t.test("toute écriture et tout envoi depuis l'autre profil sont refusés", async () => {
    const writes = [["PATCH", path]];
    for (const op of ["approve", "regenerate", "reopen", "record", "authorize", "send", "outcome"])
      writes.push(["POST", path + "/" + op]);
    for (const [method, url] of writes) {
      const res = await call(method, url, { ...expected, profileId: first.id });
      assert.equal(res.status, 403, url);
      assert.match(res.data.error, /Active le profil/);
    }
    const creation = { jobId: job.id, profileId: first.id, expectedProfileVersion: profile.version };
    assert.equal((await call("POST", "/api/applications", creation)).status, 403);
    const zip = await call("POST", "/api/workshop/dossier-zip", { ...expected, id: dossier.id });
    assert.equal(zip.status, 404);
  });
  await t.test("mails et brouillons du profil principal invisibles et intouchables", async () => {
    assert.deepEqual((await ok("GET", "/api/mail")).messages, []);
    assert.deepEqual((await ok("GET", "/api/replies")).drafts, []);
    for (const [method, url, body] of [
      ["GET", "/api/replies/" + draft.id],
      ["POST", "/api/replies/" + draft.id + "/send", { confirm: true }],
      ["POST", "/api/replies", { mailId: mail.id }],
      ["POST", "/api/mail/content", { mailId: mail.id }],
      ["POST", "/api/mail/link", { mailId: mail.id, jobId: job.id }],
      ["GET", "/api/workshop/mail-thread?id=" + mail.id],
      ["POST", "/api/workshop/mail-link", { mailId: mail.id }],
    ])
      assert.equal((await call(method, url, body)).status, 403, url);
  });
  await t.test("compteurs et export limités au profil demandé", async () => {
    const counts = await ok("POST", "/api/agents/message", { role: "reporting", message: "combien de candidatures" });
    assert.equal(counts.result.dossiers, 0);
    const exported = await ok("POST", "/api/privacy/profile/export", { profileId: second.id, confirm: true });
    const text = JSON.stringify(exported);
    for (const id of [dossier.id, version.id, mail.id, draft.id]) assert.ok(!text.includes(id), id);
  });
  assert.deepEqual(server.snapshot(), before);
  await t.test("le profil du dossier garde la main", async () => {
    await activate(first.id);
    assert.equal((await ok("GET", "/api/replies")).drafts.length, 1);
    const redone = await ok("POST", path + "/regenerate", expected);
    assert.equal(redone.revision, 2);
  });
});
