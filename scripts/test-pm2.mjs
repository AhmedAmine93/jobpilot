// JobPilot sous un vrai PM2 : rotation des journaux, coupure, arrêt demandé, démarrage impossible. Données fictives.
// Prérequis : JOBPILOT_TEST_PM2=<chemin de l'exécutable pm2>. Rien n'est installé dans le compte de l'utilisateur.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

const root = path.dirname(import.meta.dirname),
  bin = process.env.JOBPILOT_TEST_PM2 || "pm2",
  work = fs.mkdtempSync(path.join(os.tmpdir(), "jp-pm2-")),
  PORT = "45375",
  METRICS = "45464",
  secret = "sk-" + "jeton-fictif-a-ne-jamais-journaliser";
const env = { ...process.env, PM2_HOME: path.join(work, "pm2"), PM2_DISABLE_VERSION_CHECK: "true", CI: "1" };
const pm2 = (...args) => execFileSync(bin, args, { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const app = () => JSON.parse(pm2("jlist").slice(pm2("jlist").indexOf("["))).find((p) => p.name === "jobpilot");
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(check, what, seconds = 40) {
  for (let i = 0; i < seconds * 4; i++) {
    try {
      const value = await check();
      if (value) return value;
    } catch {
      // Pas encore prêt.
    }
    await pause(250);
  }
  throw Error("Attente dépassée : " + what);
}
const call = (method, url, headers = {}, body = undefined) =>
  new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: "localhost",
        port: PORT,
        method,
        path: url,
        agent: false,
        headers: { Host: "localhost:" + PORT, ...headers },
      },
      (res) => {
        let text = "";
        res.on("data", (c) => (text += c));
        res.on("end", () => resolve({ status: res.statusCode, text }));
      },
    );
    req.on("error", reject);
    req.end(body);
  });
const healthy = async () => (await call("GET", "/healthz")).status === 200;

// Le fichier livré, avec un port et un dossier de données à part.
const config = createRequire(import.meta.url)(path.join(root, "ecosystem.config.cjs"));
Object.assign(config.apps[0], { cwd: root, interpreter: process.execPath });
Object.assign(config.apps[0].env, { PORT, JOBPILOT_DATA: path.join(work, "donnees"), JOBPILOT_METRICS_PORT: METRICS });
const file = path.join(work, "ecosystem.config.cjs");
const write = () => fs.writeFileSync(file, "module.exports=" + JSON.stringify(config));

try {
  write();
  pm2("install", "pm2-logrotate");
  for (const [key, value] of [
    ["max_size", "20K"],
    ["retain", "3"],
    ["workerInterval", "2"],
    ["compress", "false"],
    ["rotateModule", "false"],
  ])
    pm2("set", "pm2-logrotate:" + key, value);
  pm2("start", file);
  await until(healthy, "démarrage");

  const logs = path.join(env.PM2_HOME, "logs");
  const rotated = () => fs.readdirSync(logs).filter((n) => /^jobpilot-out.*__/.test(n));
  for (let round = 0; round < 12; round++) {
    for (let i = 0; i < 120; i++) await call("GET", "/api/ops?token=" + secret, { "X-Private": secret });
    await pause(2200);
  }
  assert.ok(rotated().length >= 1 && rotated().length <= 3, "fichiers gardés : " + rotated().join(" "));
  let lines = 0;
  for (const name of fs.readdirSync(logs).filter((n) => n.startsWith("jobpilot-out"))) {
    const text = fs.readFileSync(path.join(logs, name), "utf8");
    assert.ok(!text.includes(secret), "aucun jeton dans " + name);
    for (const line of text.split("\n").filter((l) => l.startsWith("{"))) {
      assert.ok(JSON.parse(line).ts, name);
      lines++;
    }
  }
  console.log(
    "ok    rotation réelle : " + rotated().length + " fichier(s) gardé(s), " + lines + " lignes JSON, aucun jeton",
  );

  const first = app();
  process.kill(first.pid, "SIGKILL");
  await until(async () => app().pid !== first.pid && app().pm2_env.status === "online" && (await healthy()), "relance");
  console.log("ok    processus tué : relancé par PM2, verrou repris, service sain");

  const { csrf } = JSON.parse((await call("GET", "/api/bootstrap")).text);
  const headers = { Origin: "http://localhost:" + PORT, "X-Jobpilot-CSRF": csrf, "Content-Type": "application/json" };
  assert.equal((await call("POST", "/api/ops/service/stop", headers, '{"confirm":true}')).status, 202);
  await until(() => app().pm2_env.status === "stopped", "arrêt demandé");
  await pause(4000);
  assert.equal(app().pm2_env.status, "stopped");
  console.log("ok    arrêt demandé dans l'application : PM2 ne la relance pas");

  config.apps[0].env.JOBPILOT_BIND = "203.0.113.1";
  config.apps[0].exp_backoff_restart_delay = 100;
  write();
  pm2("delete", "jobpilot");
  pm2("start", file);
  await until(() => app().pm2_env.status === "errored", "abandon après des échecs répétés", 90);
  assert.ok(app().pm2_env.restart_time <= 5, "relances : " + app().pm2_env.restart_time);
  console.log("ok    démarrage impossible : abandon après " + app().pm2_env.restart_time + " relance(s)");
} finally {
  try {
    pm2("kill");
  } catch {
    // Déjà arrêté.
  }
  fs.rmSync(work, { recursive: true, force: true });
}
console.log("PM2 réel : tous les contrôles réussissent.");
