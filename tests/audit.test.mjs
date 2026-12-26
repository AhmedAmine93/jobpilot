import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { atomically, auditLog } from "../lib/audit.mjs";
import { observeRequest } from "../lib/http-observe.mjs";
import { taskQueue } from "../lib/task-queue.mjs";
import { activityRepository } from "../lib/activity.mjs";
import { withRequest } from "../lib/logger.mjs";

const entry = { actor: "local", profileId: "principal", action: "POST /api/jobs", state: "accepted" };

test("audit : ajout seul, chaîne vérifiable, aucun texte privé", () => {
  const db = new DatabaseSync(":memory:");
  const audit = auditLog(db, { version: "1.0" });
  audit.record({ ...entry, actorId: "Camille Exemple", target: "camille@exemple.test" });
  audit.record(entry);
  audit.record(entry);
  assert.equal(audit.rows()[0].actor_id, null);
  assert.equal(audit.rows()[0].target, null);
  assert.throws(() => audit.record({ ...entry, state: "envoyé" }), /invalide/);
  assert.throws(() => db.exec("UPDATE audit_log SET state='refused'"), /ajout seul/);
  assert.throws(() => db.exec("DELETE FROM audit_log"), /ajout seul/);
  assert.equal(audit.verify().ok, true);
  db.exec("DROP TRIGGER audit_log_no_delete; DELETE FROM audit_log WHERE seq=2");
  assert.deepEqual(audit.verify(), { ok: false, count: 1, brokenAt: 3 });
  db.close();
});

test("audit : écritures HTTP tracées avec leur résultat, lectures ordinaires ignorées", async () => {
  const db = new DatabaseSync(":memory:");
  const audit = auditLog(db);
  const server = http.createServer((req, res) =>
    observeRequest(req, res, { audit, actor: "local", profileId: "principal" }, () => {
      res.statusCode = req.url.startsWith("/api/refus") ? 403 : 200;
      res.end("{}");
    }),
  );
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + server.address().port;
  const ids = [];
  for (const [method, url] of [
    ["POST", "/api/applications/secret1234/approve?secret=abc"],
    ["GET", "/api/jobs"],
    ["DELETE", "/api/refus"],
    ["GET", "/api/backup"],
  ]) {
    const res = await fetch(base + url, { method });
    ids.push(res.headers.get("x-request-id"));
    await res.text();
  }
  await new Promise((r) => server.close(r));
  const rows = audit.rows();
  assert.deepEqual(
    rows.map((r) => [r.action, r.state]),
    [
      ["POST /api/applications/:id/approve", "accepted"],
      ["DELETE /api/unknown", "refused"],
      ["GET /api/backup", "accepted"],
    ],
  );
  assert.equal(rows[0].target, null);
  assert.equal(rows[0].request_id, ids[0]);
  assert.ok(!JSON.stringify(rows).includes("secret"));
  db.close();
});

test("audit : le cycle d'une tâche d'agent est attribué à l'agent", async () => {
  const db = new DatabaseSync(":memory:");
  const audit = auditLog(db);
  const queue = taskQueue(db, {
    audit,
    run: async () => {
      throw Error("échec");
    },
  });
  await queue.execute(queue.enqueue("cv").task.id);
  assert.deepEqual(
    audit.rows().map((r) => [r.actor, r.actor_id, r.action, r.state]),
    [
      ["agent", "cv", "task.queued", "queued"],
      ["agent", "cv", "task.started", "started"],
      ["agent", "cv", "task.failed", "failed"],
    ],
  );
  db.close();
});

test("audit : un acte métier partage la transaction et porte la version de l'acte", () => {
  const db = new DatabaseSync(":memory:");
  const audit = auditLog(db);
  const activity = activityRepository(db, { audit });
  db.exec("CREATE TABLE dossier(state TEXT); INSERT INTO dossier VALUES('draft')");
  const approve = () => {
    db.exec("BEGIN");
    try {
      db.exec("UPDATE dossier SET state='approved'");
      activity.emit("application.dossier.approved", {
        actor: "candidate",
        profileId: "principal",
        entityKind: "job",
        entityId: "job-1",
        version: 3,
      });
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  };
  withRequest("req-1", approve, { actor: "mobile", actorId: "appareil-1" });
  const [row] = audit.rows();
  assert.deepEqual(
    [row.actor, row.actor_id, row.target, row.target_version, row.state, row.request_id],
    ["mobile", "appareil-1", "job-1", "3", "completed", "req-1"],
  );
  db.exec("UPDATE dossier SET state='draft'; DROP TABLE audit_log");
  assert.throws(approve, /audit_log/);
  assert.equal(db.prepare("SELECT state FROM dossier").get().state, "draft");
  db.close();
});

test("audit : si la trace échoue à la suppression d'un profil, le profil et son PDF restent", () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "jobpilot-audit-"));
  const script = `
    const fs = await import("node:fs");
    const { compose } = await import("./server/composition.mjs");
    const app = await compose({ isListening: () => false });
    const profile = app.profiles.create({ label: "Profil fictif" });
    const pdf = app.profiles.pdfPath(profile.id);
    fs.writeFileSync(pdf, "pdf-fictif");
    const request = { profileId: profile.id, expectedVersion: profile.version, label: profile.label, confirm: true };
    app.db.exec("CREATE TRIGGER refus BEFORE INSERT ON audit_log BEGIN SELECT RAISE(ABORT,'panne fictive'); END");
    let refused = false;
    try { app.privacy.deleteProfile(request); } catch { refused = true; }
    const kept = refused && fs.existsSync(pdf) && !!app.profiles.requireProfile(profile.id);
    app.db.exec("DROP TRIGGER refus");
    app.privacy.deleteProfile(request);
    console.log(JSON.stringify({ kept, removed: !fs.existsSync(pdf) && !fs.existsSync(pdf + ".suppression") }));
    process.exit(0);
  `;
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
    env: { ...process.env, JOBPILOT_DATA: data, JOBPILOT_LOG: "off" },
    encoding: "utf8",
    timeout: 60000,
  });
  assert.deepEqual(
    JSON.parse(result.stdout.trim().split("\n").at(-1) || "null"),
    { kept: true, removed: true },
    result.stderr,
  );
  fs.rmSync(data, { recursive: true, force: true });
});

test("audit : panne d'audit après un envoi accepté : aucun état accepté sans trace, aucun second envoi", () => {
  const db = new DatabaseSync(":memory:");
  const audit = auditLog(db);
  const activity = activityRepository(db, { audit });
  db.exec("CREATE TABLE intent(state TEXT); INSERT INTO intent VALUES('sending')");
  db.exec("CREATE TRIGGER refus BEFORE INSERT ON audit_log BEGIN SELECT RAISE(ABORT,'panne fictive'); END");
  assert.throws(() =>
    atomically(db, () => {
      db.exec("UPDATE intent SET state='accepted'");
      activity.emit("mail.account.accepted", { actor: "connector", entityKind: "send", entityId: "envoi-1" });
    }),
  );
  assert.equal(db.prepare("SELECT state FROM intent").get().state, "sending");
  db.close();
});

test("suppression de profil : au redémarrage, PDF restauré, détruit ou signalé, jamais perdu en silence", () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "jobpilot-reprise-"));
  const script = `
    const fs = await import("node:fs");
    const path = await import("node:path");
    const { compose } = await import("./server/composition.mjs");
    const { privacyRepository } = await import("./lib/privacy.mjs");
    const app = await compose({ isListening: () => false });
    const events = [];
    const restart = () =>
      privacyRepository(app.db, { profiles: app.profiles, get: app.get, set: app.set, log: { error: (e) => events.push(e) } });
    const pdf = app.profiles.pdfPath(app.profiles.create({ label: "Profil fictif" }).id);
    const gone = path.join(path.dirname(pdf), "cv-profil-supprime.pdf");
    fs.writeFileSync(pdf + ".suppression", "pdf-fictif");
    fs.writeFileSync(gone + ".suppression", "pdf-fictif");
    restart();
    const restored = fs.readFileSync(pdf, "utf8") === "pdf-fictif" && !fs.existsSync(pdf + ".suppression");
    const destroyed = !fs.existsSync(gone) && !fs.existsSync(gone + ".suppression");
    // Échecs : deux versions pour un profil existant ; nettoyage impossible (dossier non vide).
    fs.writeFileSync(pdf + ".suppression", "ancienne-version");
    fs.mkdirSync(gone + ".suppression");
    fs.writeFileSync(path.join(gone + ".suppression", "x"), "x");
    restart();
    const kept =
      fs.readFileSync(pdf, "utf8") === "pdf-fictif" &&
      fs.readFileSync(pdf + ".suppression", "utf8") === "ancienne-version" &&
      fs.existsSync(gone + ".suppression");
    fs.rmSync(pdf);
    fs.rmSync(gone + ".suppression", { recursive: true });
    restart();
    const recovered = fs.readFileSync(pdf, "utf8") === "ancienne-version";
    console.log(JSON.stringify({ restored, destroyed, kept, recovered, events }));
    process.exit(0);
  `;
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
    env: { ...process.env, JOBPILOT_DATA: data, JOBPILOT_LOG: "off" },
    encoding: "utf8",
    timeout: 60000,
  });
  assert.deepEqual(
    JSON.parse(result.stdout.trim().split("\n").at(-1) || "null"),
    {
      restored: true,
      destroyed: true,
      kept: true,
      recovered: true,
      events: ["privacy.file_pending", "privacy.file_pending"],
    },
    result.stderr,
  );
  fs.rmSync(data, { recursive: true, force: true });
});
