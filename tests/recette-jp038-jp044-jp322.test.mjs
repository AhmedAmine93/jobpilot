// Recette JP-038 (preuves de dépôt), JP-044 (Gmail et SMTP TLS) et JP-322 (envoi mail approuvé).
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mailAccountRepository } from "../lib/mail-accounts.mjs";
import { dossiers } from "./helpers/send.mjs";

test("JP-038 : sans preuve le dossier reste incertain, sans doublon après relance", async () => {
  const f = dossiers({
    transport: async () => {
      throw Error("panne fictive");
    },
  });
  const d = f.approved();
  const a = f.repo.prepareSend(d.id, { ...f.expected(d), confirm: true });
  const result = await f.repo.execute(d.id, { authorizationId: a.authorizationId, digest: a.digest, confirm: true });
  assert.equal(result.state, "uncertain");
  assert.equal(result.proof.state, "uncertain");
  assert.equal(f.recorded.length, 0);
  const again = f.restart();
  assert.equal(again.detail(d.id).state, "uncertain");
  const deposit = { ...f.expected(result), confirm: true, date: "2026-12-21" };
  assert.throws(() => again.record(d.id, { ...deposit, channel: "portal", reference: "x" }), /messagerie/);
  assert.throws(() => again.record(d.id, { ...deposit, channel: "email", reference: "" }), /invalide/);
  const proven = again.record(d.id, { ...deposit, channel: "email", reference: "Éléments envoyés vérifiés" });
  assert.equal(proven.proof.state, "declared_by_candidate");
  assert.throws(() => again.record(d.id, { ...deposit, channel: "email", reference: "bis" }), /déjà/);
  assert.throws(() => again.prepareSend(d.id, { ...f.expected(proven), confirm: true }));
  assert.equal(again.create({ jobId: "j1", profileId: "p1", expectedProfileVersion: 1 }).id, d.id);
  assert.equal(f.calls.length, 1);
  assert.equal(f.recorded.length, 1);
});

const configs = {
  gmail: { provider: "gmail", clientId: "fictif.apps.googleusercontent.com", clientSecret: "secret-fictif" },
  outlook: { provider: "outlook", clientId: "00000000-0000-0000-0000-000000000000" },
  smtp465: { provider: "imap", host: "yahoo", user: "personne@example.invalid", password: "mot-de-passe-fictif" },
  smtp587: {
    provider: "imap",
    host: "yahoo",
    user: "personne@example.invalid",
    password: "mot-de-passe-fictif",
    smtpPort: 587,
  },
};

// Gmail et Outlook passent par fetch, SMTP par un transport nodemailer fictif.
function account(kind, { send = true } = {}) {
  const db = new DatabaseSync(":memory:");
  let time = Date.parse("2026-12-21T10:00:00Z");
  const calls = [];
  const transports = [];
  const repo = mailAccountRepository(db, {
    seal: JSON.stringify,
    unseal: JSON.parse,
    profiles: { requireProfile: (id) => ({ id, version: 1 }) },
    origin: "http://localhost:4317",
    attachment: (profile, versionId) => Buffer.from(profile + ":" + versionId),
    clock: () => time,
    fetcher: async (url, init) => {
      calls.push({ url: String(url), body: String(init.body) });
      return new Response(JSON.stringify({ id: "reference-fictive" }));
    },
    mailer: async () => ({
      createTransport: (options) => {
        transports.push(options);
        return {
          sendMail: async (message) => {
            calls.push(message);
            return { accepted: [message.to], messageId: "<fictif@example.invalid>" };
          },
          close() {},
        };
      },
    }),
  });
  const { id } = repo.create("p1", { ...configs[kind], label: "Compte fictif", send, confirm: true });
  if (configs[kind].provider !== "imap") {
    const scope = kind === "gmail" ? "https://www.googleapis.com/auth/gmail.send" : "Mail.Send";
    db.prepare("UPDATE mailbox_accounts SET identity=?,token=? WHERE id=?").run(
      "personne@example.invalid",
      JSON.stringify({ access: "jeton-fictif", refresh: "r", scope, expires: time + 86400000 }),
      id,
    );
  }
  const message = {
    to: "recruteur@example.invalid",
    subject: "Candidature fictive",
    body: "Bonjour",
    versionId: "v1",
    expectedVersion: 1,
    confirm: true,
  };
  return { db, repo, id, calls, transports, message, tick: (ms) => (time += ms) };
}

for (const kind of Object.keys(configs)) {
  test("JP-044/322 " + kind + " : destinataire et pièce choisis, résultat tracé, une seule fois", async () => {
    const f = account(kind);
    const intent = f.repo.prepare("p1", f.id, f.message);
    assert.equal(f.calls.length, 0);
    const approval = { digest: intent.digest, confirm: true };
    const result = await f.repo.execute("p1", f.id, intent.id, approval);
    assert.equal(result.state, "accepted");
    assert.match(result.notice, /livraison non garantie/);
    assert.equal(f.calls.length, 1);
    const file = Buffer.from("p1:v1").toString("base64");
    const sent = f.calls[0];
    if (kind === "gmail") {
      const mime = Buffer.from(JSON.parse(sent.body).raw, "base64url").toString();
      assert.match(mime, /recruteur@example\.invalid/);
      assert.ok(mime.includes(file));
    } else if (kind === "outlook") {
      const { message } = JSON.parse(sent.body);
      assert.equal(message.toRecipients[0].emailAddress.address, f.message.to);
      assert.equal(message.attachments[0].contentBytes, file);
    } else {
      assert.equal(sent.to, f.message.to);
      assert.equal(sent.attachments[0].content.toString(), "p1:v1");
      const [options] = f.transports;
      assert.equal(options.secure, kind === "smtp465");
      assert.equal(options.requireTLS, kind === "smtp587");
      assert.equal(options.tls.rejectUnauthorized, true);
      assert.equal(options.disableFileAccess && options.disableUrlAccess, true);
    }
    assert.equal(f.repo.intents("p1", f.id)[0].state, "accepted");
    await assert.rejects(f.repo.execute("p1", f.id, intent.id, approval), /périmée|valide/);
    assert.throws(() => f.repo.prepare("p1", f.id, f.message), /déjà été préparé/);
    assert.equal(f.calls.length, 1);
  });

  test("JP-044/322 " + kind + " : sans consentement d'envoi, hors profil ou expiré, rien ne part", async () => {
    const readOnly = account(kind, { send: false });
    assert.throws(() => readOnly.repo.prepare("p1", readOnly.id, readOnly.message), /Autorisation/);
    const f = account(kind);
    for (const to of ["a@b.fr,c@d.fr", "pas-une-adresse"])
      assert.throws(() => f.repo.prepare("p1", f.id, { ...f.message, to }), /Destinataire/);
    assert.throws(() => f.repo.prepare("p2", f.id, f.message), { status: 404 });
    const intent = f.repo.prepare("p1", f.id, f.message);
    const approval = { digest: intent.digest, confirm: true };
    await assert.rejects(f.repo.execute("p2", f.id, intent.id, approval), { status: 404 });
    f.tick(5 * 60000);
    await assert.rejects(f.repo.execute("p1", f.id, intent.id, approval), /périmée/);
    assert.equal(readOnly.calls.length + f.calls.length, 0);
  });
}
