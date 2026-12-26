// Recette JP-137 : battement, arrêt contrôlé, arrêts brutaux, démarrages en boucle, tâches conservées.
import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { opsRuntime } from "../lib/ops-runtime.mjs";
import { runtimeLock } from "../lib/runtime-lock.mjs";
import { serviceHealth, serviceSettings } from "../lib/service-health.mjs";
import { taskQueue } from "../lib/task-queue.mjs";
import { openData, startServer } from "./helpers/server.mjs";

const T0 = Date.parse("2026-12-26T10:00:00Z");
function bench(db = new DatabaseSync(":memory:")) {
  const kept = {},
    acts = [];
  let now = T0;
  const create = () =>
    serviceHealth(db, {
      get: (k, d) => kept[k] ?? d,
      set: (k, v) => (kept[k] = v),
      version: "test",
      audit: { act: (a) => acts.push(a) },
      clock: () => now,
    });
  return { db, acts, create, wait: (ms) => (now += ms) };
}

test("JP-137 : battement régulier, perdu après trois absences", () => {
  const b = bench(),
    health = b.create();
  assert.deepEqual([health.status().alive, health.status().ageSeconds], [true, 0]);
  b.wait(45000);
  assert.equal(health.status().alive, true);
  b.wait(1000);
  assert.deepEqual([health.status().alive, health.status().ageSeconds], [false, 46]);
  health.beat();
  assert.equal(health.status().alive, true);
  assert.throws(() => health.configure({ heartbeatSeconds: 60 }), /Confirme/);
  for (const wrong of [{ heartbeatSeconds: 1 }, { drainSeconds: 500 }, { taskMinutes: "5" }, { autre: 1 }])
    assert.throws(() => health.configure({ confirm: true, ...wrong }), /invalide/, JSON.stringify(wrong));
  assert.equal(health.configure({ confirm: true, heartbeatSeconds: 60 }).settings.heartbeatSeconds, 60);
  assert.deepEqual(serviceSettings({ heartbeatSeconds: 9999, autre: 1 }), {
    heartbeatSeconds: 15,
    drainSeconds: 20,
    taskMinutes: 15,
  });
  health.stopped("user");
});

test("JP-137 : cinq démarrages ratés de suite sont reconnus, une vraie session non", () => {
  const b = bench();
  let health;
  for (let i = 0; i < 5; i++) {
    health = b.create();
    assert.equal(health.looping, false, "démarrage " + (i + 1));
    b.wait(4000);
  }
  health = b.create();
  assert.equal(health.looping, true);
  assert.equal(health.status().unclean24h, 5);
  assert.ok(b.acts.includes("service.restart_loop"));
  // Une session d'une heure, même coupée brutalement, n'est pas une boucle.
  b.wait(3600000);
  health.beat();
  health = b.create();
  assert.equal(health.looping, false);
  health.stopped("signal");
  assert.equal(b.create().status().runs[1].reason, "signal");
  // Arrêts propres et rapprochés : jamais une boucle.
  const clean = bench();
  for (let i = 0; i < 8; i++) {
    const h = clean.create();
    assert.equal(h.looping, false);
    h.stopped("user");
  }
});

test("JP-137 : l'arrêt laisse finir la tâche en cours, n'en lance plus, puis abandonne au délai", async () => {
  const b = bench(),
    health = b.create();
  let finish;
  const queue = taskQueue(b.db, {
    run: () => new Promise((resolve) => (finish = () => resolve({ status: "terminé", checked: 1, skipped: 0 }))),
    draining: () => health.stopping(),
  });
  queue.enqueue("availability");
  const running = queue.execute();
  const drained = health.drain(() => queue.busy());
  queue.enqueue("skills");
  setTimeout(() => finish(), 60);
  assert.equal(await drained, true);
  await running;
  assert.equal(await queue.execute(), null, "aucune tâche nouvelle pendant l'arrêt");
  assert.deepEqual(queue.status().counts, { queued: 1, succeeded: 1 });
  assert.equal(health.status().alive, false);
  const slow = b.create();
  slow.configure({ confirm: true, drainSeconds: 0 });
  assert.equal(await slow.drain(() => true), false, "le délai est respecté");
});

const free = async (env, dir) => startServer({ JOBPILOT_DATA: dir, ...env });
test(
  "JP-137 : vrai serveur coupé net puis relancé, tâches conservées, arrêt brutal noté",
  { timeout: 60000 },
  async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-service-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    let server = await free({}, dir);
    await server.call("PATCH", "/api/queue/config", { body: { paused: true } });
    const queued = await server.call("POST", "/api/queue/tasks", { body: { agent: "skills" } });
    assert.equal(queued.status, 202, queued.text);
    await server.kill();
    server = await free({}, dir);
    const { health, queue, paused } = (await server.call("GET", "/api/ops")).data;
    assert.deepEqual([health.unclean24h, health.runs[1].reason, paused, queue.queued], [1, "unclean", true, 1]);
    // Arrêt demandé depuis l'écran : identique sur les trois systèmes.
    assert.equal((await server.call("POST", "/api/ops/service/stop", { body: {} })).status, 400);
    const exit = server.exited();
    assert.equal((await server.call("POST", "/api/ops/service/stop", { body: { confirm: true } })).status, 202);
    assert.equal(await exit, 0);
    assert.deepEqual(
      fs.readdirSync(dir).filter((n) => n.endsWith(".lock")),
      [],
      "verrou rendu",
    );
    const db = openData(dir);
    assert.equal(db.prepare("SELECT reason FROM service_runs ORDER BY id DESC LIMIT 1").get().reason, "user");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM career_tasks WHERE state='queued'").get().n, 1);
    db.close();
  },
);

test("JP-137 : verrou d'un processus disparu repris, d'un processus vivant ou d'une autre machine respecté", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-verrou-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, ".jobpilot.lock"),
    put = (content, minutes = 0) => {
      fs.writeFileSync(file, content);
      const at = new Date(Date.now() - minutes * 60000);
      fs.utimesSync(file, at, at);
    },
    lock = (pid, host = os.hostname()) => JSON.stringify({ pid, host, id: "x" });
  const release = runtimeLock(dir);
  assert.throws(() => put("x") || runtimeLock(dir), { code: "EEXIST" }, "ancien format, récent");
  release();
  assert.ok(fs.existsSync(file), "un verrou qui n'est plus le nôtre n'est pas effacé");
  const gone = spawnSync(process.execPath, ["-e", "0"]).pid;
  for (const [content, minutes] of [
    [lock(gone), 0],
    [lock(process.pid), 0], // conteneur relancé : même numéro, processus différent
    ["4242", 30], // ancienne version, silencieuse depuis trente minutes
    [lock(1, "autre-machine"), 30],
  ]) {
    put(content, minutes);
    const free = runtimeLock(dir);
    free.touch();
    free();
    assert.ok(!fs.existsSync(file), content);
  }
  for (const [content, minutes] of [
    [lock(process.ppid), 0],
    [lock(process.ppid), 600], // vivant mais muet : jamais repris de force
    [lock(1, "autre-machine"), 10],
    ["", 1],
  ]) {
    put(content, minutes);
    assert.throws(() => runtimeLock(dir), { code: "EEXIST", message: /déjà ouvert/ }, content);
    assert.equal(fs.readFileSync(file, "utf8"), content);
  }
  assert.deepEqual(fs.readdirSync(dir), [".jobpilot.lock"], "aucun reste");
});

test("JP-137 : boucle de démarrages réelle, l'interface s'ouvre mais la file attend", { timeout: 90000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-boucle-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (let i = 0; i < 5; i++) await (await free({}, dir)).kill();
  const server = await free({}, dir);
  t.after(server.stop);
  const { health, paused, incidents } = (await server.call("GET", "/api/ops")).data;
  assert.deepEqual([health.looping, paused, incidents.map((i) => i.code)], [true, true, ["restart_loop"]]);
  assert.equal((await server.call("GET", "/healthz")).status, 200, "le superviseur ne relance pas en boucle");
});

test("JP-137 : une boucle bloquée est vue par la sonde", { timeout: 40000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-fige-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  // Le même serveur, dont les battements échouent après le démarrage : base devenue impossible à écrire.
  const preload = path.join(dir, "panne.mjs");
  fs.writeFileSync(
    preload,
    `import { DatabaseSync } from "node:sqlite";
     const real = DatabaseSync.prototype.prepare;
     DatabaseSync.prototype.prepare = function (sql) {
       if (sql.startsWith("UPDATE service_runs SET beat=? WHERE")) throw Error("disque fictif en panne");
       return real.call(this, sql);
     };`,
  );
  const data = path.join(dir, "donnees");
  fs.mkdirSync(data);
  const server = await free(
    { NODE_OPTIONS: "--import=" + new URL("file://" + preload).href, JOBPILOT_ENCRYPT: "0" },
    data,
  );
  t.after(server.stop);
  await server.call("PATCH", "/api/ops/service", { body: { confirm: true, heartbeatSeconds: 5 } });
  assert.equal((await server.call("GET", "/healthz")).status, 200);
  await new Promise((resolve) => setTimeout(resolve, 17000));
  const probe = await server.call("GET", "/healthz");
  assert.deepEqual([probe.status, probe.data], [503, { ok: false }]);
});

test(
  "JP-137 : signal du système, deuxième demande, port libéré",
  { skip: process.platform === "win32" && "signaux absents sous Windows", timeout: 40000 },
  async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-signal-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const run = async (signal) => {
      const child = spawn(process.execPath, ["server.mjs"], {
        cwd: new URL("..", import.meta.url),
        env: { ...process.env, PORT: "0", JOBPILOT_DATA: dir, JOBPILOT_MOBILE: "0" },
        stdio: ["ignore", "pipe", "ignore"],
      });
      await once(child.stdout, "data");
      child.kill(signal);
      return (await once(child, "exit"))[0];
    };
    assert.deepEqual([await run("SIGTERM"), await run("SIGINT")], [0, 0]);
    const db = openData(dir);
    assert.deepEqual(
      db
        .prepare("SELECT reason FROM service_runs")
        .all()
        .map((r) => r.reason),
      ["signal", "signal"],
    );
    db.close();
  },
);

test("JP-336 : alertes reçues avec le bon jeton seulement, ouvertes puis refermées sans doublon", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-alertes-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const token = "jeton-fictif-de-supervision",
    file = path.join(dir, "jeton");
  const db = new DatabaseSync(":memory:");
  taskQueue(db, { run: async () => ({}) });
  const start = async (env) => {
    const ops = opsRuntime(db, {
      dataDir: dir,
      env: { JOBPILOT_METRICS: "1", JOBPILOT_METRICS_PORT: env.port, ...env },
    });
    const stop = ops.start();
    await new Promise((resolve) => setTimeout(resolve, 100));
    return { ops, stop };
  };
  const send = (port, alerts, bearer = token) =>
    fetch("http://127.0.0.1:" + port + "/alerts", {
      method: "POST",
      headers: { Authorization: "Bearer " + bearer },
      body: typeof alerts === "string" ? alerts : JSON.stringify({ alerts }),
    }).then((r) => r.status);
  const closed = await start({ port: "9471" });
  assert.equal(await send(9471, []), 404, "réception fermée sans fichier de jeton");
  closed.stop();
  fs.writeFileSync(file, token + "\n");
  const { ops, stop } = await start({ port: "9472", JOBPILOT_ALERT_TOKEN_FILE: file });
  t.after(stop);
  const alert = (status, incident) => ({
    status,
    labels: { incident, alertname: "x" },
    annotations: { summary: "<b>texte ignoré</b>" },
  });
  assert.equal(await send(9472, [alert("firing", "disk_low")], "mauvais"), 401);
  assert.equal(await send(9472, "{"), 400);
  assert.equal(await send(9472, "x".repeat(200000)), 413);
  assert.deepEqual(ops.summary().incidents, []);
  for (let i = 0; i < 3; i++)
    assert.equal(await send(9472, [alert("firing", "disk_low"), alert("firing", "inconnu")]), 200);
  const open = () =>
    ops
      .summary()
      .incidents.filter((i) => i.state !== "resolved")
      .map((i) => i.code);
  assert.deepEqual(open(), ["disk_low"]);
  assert.doesNotMatch(JSON.stringify(ops.summary()), /texte ignoré/);
  // Un incident ouvert à la main ne se referme pas tout seul.
  ops.incident("agent_issue");
  await send(9472, [alert("resolved", "disk_low"), alert("resolved", "agent_issue")]);
  assert.deepEqual(open(), ["agent_issue"]);
});
