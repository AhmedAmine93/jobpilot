// Recette JP-173 : panne de l'outbox, corrélation et expurgation sur un vrai serveur. Données fictives.
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { DEFAULT_NOTIFICATIONS } from "../lib/notifications.mjs";
import { openData, startServer, workspace } from "./helpers/server.mjs";

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const events = (output, name) =>
  output
    .split("\n")
    .filter((l) => l.startsWith("{"))
    .map((l) => JSON.parse(l))
    .filter((e) => e.event === name);

test(
  "JP-173 : panne de l'outbox, rien n'est perdu ni répété, la cause reste sans texte privé",
  { timeout: 60000 },
  async (t) => {
    const { dir, start } = workspace(t, "jp-outbox-");
    // La panne est posée dans la base elle-même : elle doit rester lisible par l'essai.
    const env = { JOBPILOT_ENCRYPT: "0", JOBPILOT_METRICS: "1", JOBPILOT_METRICS_PORT: "19465" };
    const sql = (text) => {
      const db = new DatabaseSync(path.join(dir, "jobpilot.sqlite"));
      try {
        return text.startsWith("SELECT") ? db.prepare(text).all() : db.exec(text);
      } finally {
        db.close();
      }
    };
    // Chaque événement est routé : c'est le débit complet qui est éprouvé, pas le tri par défaut.
    const first = await start(env);
    await first.call("PATCH", "/api/notifications/preferences", { body: { ...DEFAULT_NOTIFICATIONS, mode: "all" } });
    await first.stop();
    sql(`CREATE TRIGGER panne_fictive BEFORE INSERT ON career_notifications
    BEGIN SELECT RAISE(ABORT,'contenu prive fictif'); END`);
    let server = await start(env);
    for (const title of ["DBA", "Support"])
      await server.call("POST", "/api/jobs", {
        body: { title, company: "Fictif", category: "Bases de données", description: "SQL" },
      });
    await server.call("PATCH", "/api/queue/config", { body: { paused: true } });
    await pause(11000);
    const failures = events(server.output(), "outbox.route_failed");
    assert.equal(failures.length, 1, "une ligne au début de la panne, pas une par essai");
    assert.doesNotMatch(server.output(), /contenu prive|DBA|Fictif/);
    const metrics = await (await fetch("http://127.0.0.1:19465/metrics")).text();
    assert.match(metrics, /jobpilot_outbox_pending [1-9]/);
    assert.match(metrics, /jobpilot_outbox_oldest_seconds (?:[5-9]|1\d)\b/);
    assert.equal((await server.call("GET", "/api/bootstrap")).status, 200, "le reste de l'application continue");
    await server.stop();
    const waiting = sql("SELECT event_id FROM career_activity_outbox WHERE state='pending'").map((r) => r.event_id);
    assert.ok(waiting.length >= 1);
    sql("DROP TRIGGER panne_fictive");
    server = await start(env);
    await pause(6500);
    await server.stop();
    assert.deepEqual(sql("SELECT 1 FROM career_activity_outbox WHERE state='pending'"), []);
    const delivered = sql("SELECT event_id FROM career_notifications").map((r) => r.event_id);
    for (const id of waiting) assert.equal(delivered.filter((d) => d === id).length, 1, "remis une seule fois");
  },
);

test(
  "JP-173 : un appel se suit du navigateur au journal et à l'audit par le même identifiant",
  { timeout: 40000 },
  async (t) => {
    const server = await startServer();
    t.after(server.stop);
    const secret = "jeton-fictif-a-ne-pas-ecrire";
    const ok = await server.call("PATCH", "/api/queue/config", {
      body: { paused: true },
      headers: { Authorization: secret },
    });
    const bad = await server.call("POST", "/api/jobs?cle=" + secret, {
      body: { title: "Titre prive fictif", company: "" },
    });
    assert.ok(ok.status < 300 && bad.status >= 400);
    await pause(200);
    const lines = events(server.output(), "http.request");
    for (const res of [ok, bad]) {
      const line = lines.find((l) => l.requestId === res.headers["x-request-id"]);
      assert.deepEqual([line.status, line.level], [res.status, res.status >= 400 ? "warn" : "info"]);
    }
    assert.doesNotMatch(server.output(), new RegExp(secret + "|Titre prive"));
    const db = openData(server.dir);
    const trace = db
      .prepare("SELECT action,state FROM audit_log WHERE request_id=? ORDER BY seq")
      .all(ok.headers["x-request-id"]);
    db.close();
    assert.deepEqual({ ...trace.at(-1) }, { action: "PATCH /api/queue/config", state: "accepted" });
  },
);
