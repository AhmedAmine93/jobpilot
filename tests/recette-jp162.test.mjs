// Recette JP-162 : aucune action sensible sans consentement exact, simulation préalable.
import test from "node:test";
import assert from "node:assert/strict";
import { accounts, direct, dossiers, replies } from "./helpers/send.mjs";
import { startServer } from "./helpers/server.mjs";

const refused =
  /Autorisation|autorisation|Confirm|confirm|Approbation|expir|modifi|Validation|permission|non autorisé|non validé/;

test("JP-162 dossier : la préparation et la validation n'envoient rien", () => {
  const f = dossiers();
  const d = f.approved();
  assert.equal(f.repo.pdf(d.id).subarray(0, 4).toString(), "%PDF");
  f.repo.prepareSend(d.id, { ...f.expected(d), confirm: true });
  assert.equal(f.calls.length, 0);
  assert.equal(f.recorded.length, 0);
});

test("JP-162 dossier : révision, compte, pièce, digest, expiration et confirmation", async () => {
  const f = dossiers();
  let d = f.approved();
  const authorize = () => f.repo.prepareSend(d.id, { ...f.expected(d), confirm: true });
  const send = (a, patch = {}) =>
    f.repo.execute(d.id, { authorizationId: a.authorizationId, digest: a.digest, confirm: true, ...patch });
  assert.throws(() => f.repo.prepareSend(d.id, f.expected(d)), refused);
  assert.throws(() => f.repo.prepareSend(d.id, { ...f.expected(d), digest: "0".repeat(64), confirm: true }), refused);
  assert.throws(() => f.repo.prepareSend(d.id, { expectedRevision: 1, digest: d.digest, confirm: true }), refused);
  let a = authorize();
  await assert.rejects(send(a, { confirm: false }), refused);
  await assert.rejects(send(a, { digest: "0".repeat(64) }), refused);
  await assert.rejects(send(a, { authorizationId: "inconnue" }), refused);
  f.switchAccount("autre-compte");
  await assert.rejects(send(a), refused);
  f.switchAccount("compte-fictif");
  a = authorize();
  f.tick(5 * 60000);
  await assert.rejects(send(a), /expirée/);
  a = authorize();
  const { pdf_hash: hash } = f.db.prepare("SELECT pdf_hash FROM career_applications WHERE id=?").get(d.id);
  f.db.prepare("UPDATE career_applications SET pdf_hash=? WHERE id=?").run("0".repeat(64), d.id);
  await assert.rejects(send(a), /PDF|Autorisation/);
  f.db.prepare("UPDATE career_applications SET pdf_hash=? WHERE id=?").run(hash, d.id);
  const reopened = f.repo.reopen(d.id, { ...f.expected(d), confirm: true });
  d = f.repo.approve(d.id, { ...f.expected(reopened), confirm: true, factsReviewed: true });
  await assert.rejects(send(a), refused);
  a = authorize();
  const again = f.repo.reopen(d.id, { ...f.expected(d), confirm: true });
  const other = f.repo.edit(d.id, {
    ...f.expected(again),
    cv: again.snapshot.cv,
    subject: again.snapshot.subject,
    body: again.snapshot.body,
    recipient: "autre@example.invalid",
    answers: Object.fromEntries(again.snapshot.answers.map((q) => [q.id, q.answer])),
    customQuestions: again.snapshot.customQuestions,
  });
  d = f.repo.approve(d.id, { ...f.expected(other), confirm: true, factsReviewed: true });
  await assert.rejects(send(a), refused);
  assert.equal(f.calls.length, 0);
});

test("JP-162 dépôt déclaré : jamais sans confirmation ni référence", () => {
  const f = dossiers();
  const d = f.approved();
  const deposit = { ...f.expected(d), channel: "portal", date: "2026-12-21", reference: "Accusé fictif consulté" };
  assert.throws(() => f.repo.record(d.id, deposit), refused);
  assert.throws(() => f.repo.record(d.id, { ...deposit, confirm: true, reference: "" }), /invalide/);
  assert.equal(f.recorded.length, 0);
});

test("JP-162 réponse : révision, compte, message source, digest, expiration et confirmation", async () => {
  const f = replies();
  let d = f.repo.create("m1");
  const approve = () => f.repo.approval(d.id, { expectedRevision: d.revision, digest: d.digest });
  const send = (a, patch = {}) =>
    f.repo.execute(d.id, { approvalId: a.approvalId, digest: a.draft.digest, confirm: true, ...patch });
  let a = approve();
  await assert.rejects(send(a, { confirm: false }), refused);
  await assert.rejects(send(a, { digest: "0".repeat(64) }), refused);
  f.tick(5 * 60000);
  await assert.rejects(send(a), refused);
  a = approve();
  d = f.repo.edit(d.id, { expectedRevision: d.revision, subject: "Re: fictif", body: "Texte modifié" });
  await assert.rejects(send(a), refused);
  a = approve();
  f.switchAccount("autre-compte");
  await assert.rejects(send(a), refused);
  f.switchAccount("compte-fictif");
  f.mail.address = "autre@example.invalid";
  await assert.rejects(send(a), refused);
  assert.equal(f.calls.length, 0);
});

test("JP-162 compte relié : aperçu sans envoi, puis digest, pièce, version, expiration et confirmation", async () => {
  const f = accounts();
  assert.throws(() => f.repo.prepare("p1", f.id, { ...f.message, confirm: false }), refused);
  const intent = f.repo.prepare("p1", f.id, f.message);
  assert.equal(intent.payload.to, f.message.to);
  assert.ok(intent.payload.attachmentHash);
  const send = (patch = {}) =>
    f.repo.execute("p1", f.id, intent.id, { digest: intent.digest, confirm: true, ...patch });
  await assert.rejects(send({ confirm: false }), refused);
  await assert.rejects(send({ digest: "0".repeat(64) }), refused);
  f.changeAttachment("autre pièce");
  await assert.rejects(send(), refused);
  f.changeAttachment("pièce fictive");
  f.profile.version = 2;
  await assert.rejects(send(), refused);
  f.profile.version = 1;
  f.tick(5 * 60000);
  await assert.rejects(send(), refused);
  assert.equal(f.calls.length, 0);
});

test("JP-162 envoi direct : sans confirmation explicite, rien ne part", async () => {
  const f = direct();
  for (const confirm of [undefined, false, "true", 1]) await assert.rejects(f.send({ ...f.message, confirm }), refused);
  assert.equal(f.calls.length, 0);
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM sends").get().n, 0);
});

test("JP-162 serveur réel : les routes d'envoi et de dépôt refusent une demande sans consentement", async (t) => {
  const server = await startServer();
  t.after(server.stop);
  const before = server.snapshot();
  const paths = [
    "/api/outlook/send",
    "/api/applications/inconnu/send",
    "/api/applications/inconnu/authorize",
    "/api/applications/inconnu/record",
    "/api/replies/inconnu/send",
    "/api/replies/inconnu/approval",
    "/api/accounts/inconnu/send",
    "/api/calendar/sync",
  ];
  for (const url of paths) {
    const result = await server.call("POST", url, { body: {} });
    assert.ok(result.status >= 400 && result.status < 500, url + " → " + result.status);
  }
  assert.deepEqual(server.snapshot(), before);
});
