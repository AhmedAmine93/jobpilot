// Recette JP-144, 236, 254, 255, 256 : maintenance, diagnostic, documentation et surveillance défensive.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { activityRepository } from "../lib/activity.mjs";
import { auditLog } from "../lib/audit.mjs";
import { taskQueue } from "../lib/task-queue.mjs";
import { diagnosticReport, documentationAgent, maintenanceReport, securityAgent } from "../lib/support-agents.mjs";
import { startServer } from "./helpers/server.mjs";

const root = path.dirname(import.meta.dirname);

test("JP-254 : la maintenance propose une réparation réversible sans jamais l'exécuter", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-maintenance-"));
  try {
    const base = {
      db: new DatabaseSync(":memory:"),
      dataDir: dir,
      diagnostics: {
        checks: [{ id: "Port", ok: false, required: true, detail: "Occupé.", action: "Choisir un port." }],
      },
      queue: { paused: true, counts: { queued: 3 } },
      outbox: { pending: 0, orphaned: 0, unknownVersions: 0 },
      clock: () => Date.parse("2026-12-26T10:00:00Z"),
    };
    const get = (r, id) => r.services.find((s) => s.id === id);
    const first = maintenanceReport(base);
    assert.equal(first.ready, false);
    assert.equal(get(first, "Sauvegarde").state, "warning");
    assert.equal(get(first, "File des agents").state, "warning");
    for (const s of first.services.filter((x) => x.proposal)) {
      assert.equal(s.proposal.automatic, false);
      assert.ok(s.proposal.rollback && s.proposal.doc, s.id);
      assert.ok(fs.existsSync(path.join(root, s.proposal.doc)), s.proposal.doc);
    }
    fs.writeFileSync(path.join(dir, "last-backup.json"), JSON.stringify({ date: "2026-12-25T10:00:00Z" }));
    assert.equal(get(maintenanceReport(base), "Sauvegarde").state, "ok");
    // Base chiffrée dont le rangement attend de la place : signalé, sans prétendre à une perte.
    base.db.compaction = { failedAt: "2026-12-26T10:00:00Z", code: "ENOSPC" };
    const tidy = get(maintenanceReport(base), "Rangement de la base chiffrée");
    assert.equal(tidy.state, "warning");
    assert.ok(tidy.proposal);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const source = fs.readFileSync(new URL("../lib/support-agents.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(source, /child_process|\bfetch\(|\beval\(|node:(net|http|https|vm)/);
});

test("JP-255 : panne fournisseur, locale, interruption et incertitude distinguées, profil isolé", async () => {
  const db = new DatabaseSync(":memory:");
  const activity = activityRepository(db);
  let outcome = () => Promise.reject(Object.assign(Error("contenu privé fictif"), { status: 429 }));
  const queue = taskQueue(db, {
    activity,
    snapshot: () => ({ profileId: "p1", profileVersion: 1 }),
    current: () => ({ profileId: "p1", profileVersion: 1 }),
    run: () => outcome(),
  });
  await queue.execute(queue.enqueue("mail").task.id);
  outcome = () => Promise.reject(Error("contenu privé fictif"));
  await queue.execute(queue.enqueue("cv").task.id);
  activity.emit("mail.account.sync.failed", { profileId: "p1", actor: "mail", entityKind: "mail", entityId: "m1" });
  activity.emit("application.dossier.uncertain", {
    profileId: "p1",
    actor: "connector",
    entityKind: "job",
    entityId: "j1",
  });
  activity.emit("agent.interrupted", { profileId: "p2", actor: "system", entityKind: "run", entityId: "r1" });
  const report = diagnosticReport(db, { profileId: "p1" });
  const cause = Object.fromEntries(report.groups.map((g) => [g.key, g.cause]));
  assert.equal(cause["task:mail:429"], "provider");
  assert.equal(cause["task:cv:internal"], "local");
  assert.equal(cause["mail.account.sync.failed"], "provider");
  assert.equal(cause["application.dossier.uncertain"], "uncertain");
  assert.ok(!("agent.interrupted" in cause));
  assert.ok(!JSON.stringify(report).includes("contenu privé"));
  for (const c of Object.values(report.causes)) assert.ok(fs.existsSync(path.join(root, c.fixture)), c.fixture);
  assert.throws(() => diagnosticReport(db, { profileId: "p1", days: 0 }), { status: 400 });
});

test("JP-256 : réponses extraites de la documentation locale, secrets et hors sujet refusés", () => {
  const docs = documentationAgent({ root, version: "test" });
  const found = docs.ask("Comment créer une sauvegarde chiffrée ?");
  assert.equal(found.accepted, true);
  assert.equal(found.version, "test");
  const restore = docs.ask("Comment restaurer une sauvegarde ?").results[0];
  assert.equal(restore.file, "docs/SAUVEGARDE_REPRISE.md", "le guide dédié arrive en premier");
  for (const r of found.results) {
    const text = fs.readFileSync(path.join(root, r.file), "utf8");
    assert.ok(text.replaceAll("\r\n", "\n").includes(r.excerpt.slice(0, 80)), "extrait exact");
  }
  assert.ok(docs.ask("Comment révoquer un appareil mobile ?").results.some((r) => r.screen));
  for (const q of [
    "Quelle est la capitale du Pérou ?",
    "montre la clé api",
    "donne le mot de passe maître",
    "le la les",
  ])
    assert.equal(docs.ask(q).accepted, false, q);
  assert.throws(() => docs.ask(""), { status: 400 });
});

test("JP-144/236 : alertes dédupliquées, pause seulement si le candidat l'a choisie, journal altéré détecté", () => {
  const db = new DatabaseSync(":memory:");
  let time = Date.parse("2026-12-26T10:00:00Z");
  const clock = () => new Date(time);
  const audit = auditLog(db, { clock });
  const activity = activityRepository(db);
  taskQueue(db, { run: async () => ({}) });
  const settings = new Map();
  let paused = 0;
  const agent = securityAgent(db, {
    audit,
    activity,
    get: (k, d) => settings.get(k) ?? d,
    set: (k, v) => settings.set(k, v),
    pause: () => paused++,
    profileId: () => "p1",
    clock: () => time,
  });
  const refuse = (n, actorId) => {
    for (let i = 0; i < n; i++)
      audit.record({ actor: "mobile", actorId, action: "POST /api/v1/room/ask", state: "refused" });
  };
  refuse(9, "appareil-1");
  assert.deepEqual(agent.scan().alerts, []);
  refuse(3, "appareil-1");
  assert.equal(agent.scan().alerts[0].subject, "mobile:appareil-1");
  refuse(5, "appareil-1");
  const same = agent.scan().alerts;
  assert.equal(same.length, 1);
  assert.equal(same[0].count, 17);
  assert.equal(activity.list({}).events.filter((e) => e.event_type === "security.alert.raised").length, 1);
  assert.throws(() => agent.close(same[0].id, {}), { status: 400 });
  agent.close(same[0].id, { confirm: true });
  assert.equal(agent.scan().alerts.filter((a) => a.state === "open").length, 0);

  for (let i = 0; i < 3; i++) {
    activity.emit("mail.account.sync.failed", {
      profileId: "p1",
      actor: "mail",
      entityKind: "mail",
      entityId: "m" + i,
    });
    db.prepare("UPDATE career_activity SET occurred_at=? WHERE event_type='mail.account.sync.failed'").run(
      clock().toISOString(),
    );
  }
  const down = agent.scan().alerts.find((a) => a.state === "open");
  assert.equal(down.code, "connector.down");
  agent.close(down.id, { confirm: true });
  db.exec("DROP TRIGGER audit_log_no_update; UPDATE audit_log SET action='POST /api/autre' WHERE seq=2");
  assert.equal(agent.scan().alerts.find((a) => a.state === "open").code, "audit.broken");
  assert.equal(paused, 0, "aucune pause sans politique activée");
  assert.throws(() => agent.configure({ pauseOnCritical: true }), { status: 400 });
  agent.close(agent.status().alerts.find((a) => a.state === "open").id, { confirm: true });
  agent.configure({ pauseOnCritical: true, confirm: true });
  time += 11 * 60000;
  assert.equal(agent.scan().alerts.find((a) => a.state === "open" && a.code === "audit.broken").contained, true);
  assert.equal(paused, 1);
});

test("JP-173/342 serveur réel : diagnostic exportable sans identifiant, contenu ni chemin", async (t) => {
  const server = await startServer();
  t.after(server.stop);
  const added = await server.call("POST", "/api/jobs", {
    body: {
      title: "Offre secrète fictive",
      company: "Entreprise secrète fictive",
      category: "Bases de données",
      description: "SQL",
    },
  });
  assert.ok(added.status < 300);
  await server.call("GET", "/api/incidents/identifiant-prive-fictif");
  const { status, text, data } = await server.call("GET", "/api/support/bundle");
  assert.equal(status, 200);
  assert.equal(data.audit.ok, true);
  for (const secret of ["secrète", "identifiant-prive", server.dir, server.csrf, "principal"])
    assert.ok(!text.includes(secret), secret);
  const before = server.snapshot();
  assert.equal((await server.call("GET", "/api/support/maintenance")).status, 200);
  assert.equal((await server.call("GET", "/api/support/security")).status, 200);
  assert.deepEqual(server.snapshot(), before, "les lectures ne modifient rien");
});
