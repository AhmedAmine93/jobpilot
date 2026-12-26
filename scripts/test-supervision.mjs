// Prometheus et Alertmanager réels branchés sur un JobPilot réel : collecte, seuil franchi, incident, retour à la normale.
// Prérequis : JOBPILOT_TEST_PROMETHEUS et JOBPILOT_TEST_ALERTMANAGER, chemins des exécutables. Données fictives.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startServer } from "../tests/helpers/server.mjs";

const root = path.dirname(import.meta.dirname),
  work = fs.mkdtempSync(path.join(os.tmpdir(), "jp-supervision-")),
  data = path.join(work, "donnees"),
  tokenFile = path.join(work, "jeton"),
  infra = (name) => fs.readFileSync(path.join(root, "infra/prometheus", name), "utf8");
fs.mkdirSync(data);
fs.writeFileSync(tokenFile, randomBytes(32).toString("base64url"));
const PROM = "http://127.0.0.1:19090",
  ALERT = "http://127.0.0.1:19093",
  children = [];
const json = async (url) => (await fetch(url)).json();
async function until(check, what, seconds = 60) {
  for (let i = 0; i < seconds * 2; i++) {
    try {
      const value = await check();
      if (value) return value;
    } catch {
      // Pas encore prêt.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw Error("Attente dépassée : " + what);
}
// Les fichiers livrés ; seuls les adresses et les délais sont raccourcis pour l'essai, jamais les seuils.
const write = (name, text) => (fs.writeFileSync(path.join(work, name), text), path.join(work, name));
write("alerts.yml", infra("alerts.yml").replace(/for: \d+[mh]/g, "for: 1s"));
const prometheus = write(
  "prometheus.yml",
  infra("prometheus.yml")
    .replace("scrape_interval: 15s", "scrape_interval: 1s")
    .replace("evaluation_interval: 30s", "evaluation_interval: 1s")
    .replace("/etc/prometheus/alerts.yml", path.join(work, "alerts.yml"))
    .replace("alertmanager:9093", "127.0.0.1:19093")
    .replace("jobpilot:9464", "127.0.0.1:19464"),
);
const alertmanager = write(
  "alertmanager.yml",
  infra("alertmanager.yml")
    .replace("jobpilot:9464", "127.0.0.1:19464")
    .replace("/run/secrets/alert_token", tokenFile)
    .replace("group_wait: 10s", "group_wait: 1s")
    .replace("group_interval: 1m", "group_interval: 2s"),
);
const run = (bin, ...args) => children.push(spawn(bin, args, { cwd: work, stdio: "ignore" }));
const env = {
  JOBPILOT_DATA: data,
  JOBPILOT_METRICS: "1",
  JOBPILOT_METRICS_PORT: "19464",
  JOBPILOT_ALERT_TOKEN_FILE: tokenFile,
};
const firing = async () =>
  (await json(PROM + "/api/v1/alerts")).data.alerts.filter((a) => a.state === "firing").map((a) => a.labels.alertname);

let server = await startServer(env);
try {
  run(
    process.env.JOBPILOT_TEST_ALERTMANAGER,
    "--config.file=" + alertmanager,
    "--storage.path=" + path.join(work, "am"),
    "--web.listen-address=127.0.0.1:19093",
    "--cluster.listen-address=",
  );
  run(
    process.env.JOBPILOT_TEST_PROMETHEUS,
    "--config.file=" + prometheus,
    "--storage.tsdb.path=" + path.join(work, "tsdb"),
    "--web.listen-address=127.0.0.1:19090",
  );
  await until(
    async () => (await json(PROM + "/api/v1/query?query=up")).data.result[0]?.value[1] === "1",
    "première collecte",
  );
  const known = (await json(PROM + "/api/v1/label/__name__/values")).data.filter((n) => n.startsWith("jobpilot_"));
  // Chaque métrique citée par une règle ou le tableau de bord existe vraiment, sauf celles qui attendent un premier fait.
  const cited = new Set(
    (infra("alerts.yml") + fs.readFileSync(path.join(root, "infra/grafana/dashboards/jobpilot.json"), "utf8")).match(
      /jobpilot_[a-z0-9_]+/g,
    ),
  );
  const later = [
    "jobpilot_backup_age_seconds",
    "jobpilot_egress_calls_today",
    "jobpilot_egress_refused_today",
    "jobpilot_ai_calls_today",
  ];
  assert.deepEqual(
    [...cited].filter((n) => !known.includes(n) && !later.includes(n)),
    [],
  );
  assert.deepEqual(await firing(), [], "aucune alerte au repos");
  console.log("ok    collecte réelle : " + known.length + " métriques, aucune alerte au repos");

  const limits = (minFreeDiskMiB) =>
    server.call("POST", "/api/workshop/resources", { body: { confirm: true, minFreeDiskMiB } });
  const incidents = async () => (await server.call("GET", "/api/ops")).data.incidents;
  const { freeMiB } = (await server.call("GET", "/api/ops")).data.limits.disk;
  assert.ok(freeMiB < 102400, "essai prévu pour un disque de moins de 100 Gio libres");
  assert.equal((await limits(102400)).status, 200);
  const opened = await until(
    async () => (await incidents()).find((i) => i.code === "disk_low" && i.state === "open"),
    "incident ouvert",
  );
  assert.equal(opened.source, "alertmanager");
  assert.ok((await firing()).includes("JobPilotDiskLow"));
  console.log("ok    seuil franchi : alerte Prometheus, passage par Alertmanager, incident dans JobPilot");
  assert.equal((await limits(512)).status, 200);
  await until(
    async () => (await incidents()).find((i) => i.code === "disk_low")?.state === "resolved",
    "incident refermé",
    120,
  );
  assert.equal((await incidents()).length, 1, "un seul incident, sans doublon");
  console.log("ok    retour à la normale : incident refermé tout seul, sans doublon");

  await server.kill();
  await until(async () => (await firing()).includes("JobPilotMetricsUnavailable"), "service absent signalé");
  await until(
    async () => (await json(ALERT + "/api/v2/alerts")).some((a) => a.labels.alertname === "JobPilotMetricsUnavailable"),
    "alerte reçue",
  );
  server = await startServer(env);
  await until(async () => !(await firing()).includes("JobPilotMetricsUnavailable"), "service revenu");
  console.log("ok    service coupé puis relancé : absence signalée, puis levée");
} finally {
  for (const child of children) child.kill();
  await server.stop();
  await new Promise((resolve) => setTimeout(resolve, 1000));
  fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log("Supervision réelle : tous les contrôles réussissent.");
