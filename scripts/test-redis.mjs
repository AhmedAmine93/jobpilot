// Vrai Redis : battement, absence, coupure, mot de passe refusé, vidage du cache et retour. Données fictives.
// JOBPILOT_TEST_REDIS : chemin de redis-server. La file SQLite doit continuer dans tous les cas.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { redisRoundtrip } from "../lib/ops-runtime.mjs";
import { startServer } from "../tests/helpers/server.mjs";

const PORT = 16399,
  KEY = "jobpilot:ops:heartbeat",
  password = "mot-de-passe-fictif";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-redis-"));
const local = { host: "127.0.0.1", port: PORT, tls: false, password };
const ask = (...command) => redisRoundtrip(local, [command]).then(([reply]) => reply);
let redis;
async function until(check, what) {
  for (let i = 0; i < 100; i++) {
    if (await Promise.resolve(check()).catch(() => false)) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw Error("Attente dépassée : " + what);
}
async function up() {
  // Les mêmes réglages que compose.yaml : rien sur le disque, mémoire bornée, clés évincées.
  const options = [
    "--port",
    PORT,
    "--bind",
    "127.0.0.1",
    "--requirepass",
    password,
    "--save",
    "",
    "--appendonly",
    "no",
  ];
  redis = spawn(
    process.env.JOBPILOT_TEST_REDIS,
    [...options, "--maxmemory", "64mb", "--maxmemory-policy", "allkeys-lru"],
    {
      cwd: dir,
      stdio: "ignore",
    },
  );
  await until(async () => (await ask("PING")) === "PONG", "Redis prêt");
}
async function down() {
  const gone = new Promise((resolve) => redis.once("exit", resolve));
  redis.kill("SIGKILL");
  await gone;
}
const calm = "--import=" + new URL("../tests/fixtures/calm-load.mjs", import.meta.url).href;
const env = { JOBPILOT_OPS_EVERY_MS: "1000", NODE_OPTIONS: calm };
const url = (secret) => "redis://:" + secret + "@127.0.0.1:" + PORT;
const servers = [];
const start = async (more) => (servers.push(await startServer({ ...env, ...more })), servers.at(-1));
const ops = async (s) => (await s.call("GET", "/api/ops")).data;
const incident = async (s) => (await ops(s)).incidents.find((i) => i.code === "redis_unreachable");
async function work(s, title) {
  await s.call("POST", "/api/jobs", { body: { title, company: "Société Fictive", category: "Bases de données" } });
  const run = await s.call("POST", "/api/agents/run", { body: { agent: "daily" } });
  assert.equal(run.status, 200, run.text);
  const { tasks } = (await s.call("GET", "/api/queue")).data;
  assert.ok(tasks.length && tasks.every((t) => t.state === "succeeded"), title);
  return tasks.length;
}
try {
  const alone = await start({});
  await work(alone, "sans Redis");
  assert.equal((await ops(alone)).redis.enabled, false);
  assert.equal(await incident(alone), undefined);
  console.log("ok    sans Redis : tout fonctionne, aucune alerte");

  await up();
  const s = await start({ JOBPILOT_REDIS_URL: url(password) });
  await until(async () => (await ops(s)).redis.reachable, "Redis joignable");
  await until(async () => (await ask("EXISTS", KEY)) === "1", "battement écrit");
  assert.equal(await ask("DBSIZE"), "1", "une seule clé");
  const ttl = Number(await ask("TTL", KEY));
  assert.ok(ttl > 0 && ttl <= 45, "clé périssable");
  assert.ok(Number(await ask("STRLEN", KEY)) < 400, "des compteurs, aucune donnée du candidat");
  let done = await work(s, "avec Redis");
  console.log("ok    avec Redis : un battement et des compteurs, périmés après 45 s");

  await ask("FLUSHALL");
  await until(async () => (await ask("EXISTS", KEY)) === "1", "battement réécrit");
  console.log("ok    cache vidé : le battement revient seul, rien à restaurer");

  await down();
  await until(async () => (await incident(s))?.state === "open", "incident ouvert");
  const during = await work(s, "Redis coupé");
  assert.ok(during > done);
  assert.equal((await s.call("GET", "/healthz")).status, 200);
  done = during;
  console.log("ok    coupure : incident ouvert, la file SQLite continue");

  await up();
  await until(async () => (await ops(s)).redis.reachable, "reconnexion");
  await until(async () => (await incident(s)).state === "resolved", "incident refermé");
  assert.ok((await work(s, "Redis revenu")) > done);
  console.log("ok    retour : reconnexion et incident refermé sans intervention");

  const refused = await start({ JOBPILOT_REDIS_URL: url("mauvais") });
  await until(async () => (await incident(refused))?.state === "open", "mot de passe refusé signalé");
  await work(refused, "mot de passe refusé");
  assert.ok(!refused.output().includes("mauvais"), "le mot de passe n'est jamais journalisé");
  console.log("ok    mot de passe refusé : signalé sans l'afficher, sans bloquer");
} finally {
  for (const s of servers) await s.stop();
  if (redis?.exitCode === null && redis.signalCode === null) await down();
  fs.rmSync(dir, { recursive: true, force: true });
}
