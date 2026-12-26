import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createLogger, errorFields, routeOf, withRequest } from "../lib/logger.mjs";
import { taskQueue } from "../lib/task-queue.mjs";

const capture = (options = {}) => {
  const lines = [];
  return { lines, log: createLogger({ write: (l) => lines.push(JSON.parse(l)), level: "info", ...options }) };
};

test("journaux : seuls les champs et formats autorisés sont écrits", () => {
  const { lines, log } = capture();
  log.info("demo.event", {
    status: 200,
    role: "cv",
    message: "CV de Camille Exemple",
    token: "sk-abcdefghijklmnop",
    code: "texte libre avec espaces",
    errorName: "Error: mot de passe=1234",
    durationMs: "12",
  });
  log.info("texte libre interdit");
  assert.deepEqual(Object.keys(lines[0]).sort(), ["event", "level", "role", "status", "ts"]);
  assert.equal(lines.length, 1);
});

test("journaux : routes anonymisées, erreurs sans message, niveau et corrélation", async () => {
  assert.equal(routeOf("/api/jobs/6f1c2a9e-1111-2222-3333-444455556666/dossier"), "/api/jobs/:id/dossier");
  assert.equal(routeOf("/api/contacts/camille@exemple.test"), "/api/contacts/:id");
  assert.equal(routeOf("/camille.pdf"), "static");
  const fields = errorFields(new TypeError("secret=abc pour Camille"));
  assert.equal(fields.errorName, "TypeError");
  assert.ok(!JSON.stringify(fields).includes("Camille"));
  const quiet = capture({ level: "error" });
  quiet.log.info("demo.info");
  quiet.log.error("demo.error", fields);
  assert.equal(quiet.lines.length, 1);
  const { lines, log } = capture();
  await withRequest("req-1", async () => {
    await null;
    log.info("demo.in");
  });
  log.info("demo.out");
  assert.equal(lines[0].requestId, "req-1");
  assert.equal(lines[1].requestId, undefined);
  assert.doesNotThrow(() =>
    createLogger({
      level: "info",
      write: () => {
        throw Error("disque plein");
      },
    }).info("demo.event"),
  );
});

test("journaux : la file trace succès et échec sans le contenu de l'erreur", async () => {
  const { lines, log } = capture();
  const db = new DatabaseSync(":memory:");
  const queue = taskQueue(db, {
    log,
    run: async () => {
      throw Error("mail privé de Camille");
    },
  });
  await queue.execute(queue.enqueue("cv").task.id);
  assert.deepEqual(
    lines.map((l) => l.event),
    ["task.queued", "task.started", "task.error", "task.failed"],
  );
  assert.equal(lines[2].code, "internal");
  assert.ok(!JSON.stringify(lines).includes("Camille"));
  db.close();
});

test("journaux : le serveur écrit une ligne corrélée par appel API, sans donnée de la requête", async () => {
  const probe = net.createServer();
  await new Promise((r) => probe.listen(0, "127.0.0.1", r));
  const port = probe.address().port;
  await new Promise((r) => probe.close(r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jobpilot-log-"));
  const child = spawn(process.execPath, ["server.mjs"], {
    cwd: new URL("..", import.meta.url),
    env: { ...process.env, PORT: String(port), JOBPILOT_DATA: dir, JOBPILOT_LOG: "info" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  let errors = "";
  child.stderr.on("data", (b) => (errors += b));
  child.stdout.on("data", (b) => (output += b));
  const until = async (match) => {
    for (let i = 0; i < 1200; i++) {
      if (match()) return;
      await new Promise((r) => setTimeout(r, 25));
    }
    assert.fail("Journal attendu absent : " + output + errors);
  };
  try {
    await until(() => output.includes("JobPilot : "));
    const res = await fetch("http://localhost:" + port + "/api/inconnu/camille@exemple.test?token=sk-abcdefghijklmnop");
    const id = res.headers.get("x-request-id");
    await until(() => output.includes(id));
    const line = JSON.parse(output.split("\n").find((l) => l.includes(id)));
    assert.deepEqual(
      [line.event, line.status, line.route, line.level],
      ["http.request", 404, "/api/inconnu/:id", "warn"],
    );
    assert.ok(!/camille|sk-abc|token/i.test(output));
  } finally {
    const closed = new Promise((r) => child.once("exit", r));
    child.kill();
    await closed;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
