// Endurance : l'équipe complète travaille des heures sur des données fictives, avec des redémarrages, pendant que la
// mémoire, la carte graphique, la base, les erreurs et les doublons sont relevés. Rien ne sort du PC ; tes données ne
// sont pas touchées : tout se passe dans un dossier temporaire, sur un autre port.
//
//   node scripts/endurance.mjs --heures 24
//   node scripts/endurance.mjs --heures 72 --modele gpt-oss:20b
//   node scripts/endurance.mjs --minutes 10 --passage 1 --redemarrage 3 --releve 10
//
// Ctrl+C arrête proprement et écrit le rapport de ce qui a été fait.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startServer } from "../tests/helpers/server.mjs";

const HELP =
  "Options : --heures N | --minutes N, --offres N, --passage MIN, --redemarrage MIN (0 : aucun), --releve S, --modele NOM";
const options = { heures: 24, offres: 1000, passage: 60, redemarrage: 120, releve: 60 };
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i += 2) {
  const name = args[i].replace(/^--/, ""),
    value = args[i + 1];
  if (
    !["heures", "minutes", "offres", "passage", "redemarrage", "releve", "modele"].includes(name) ||
    value === undefined
  )
    throw Error(HELP);
  options[name] = name === "modele" ? value : Number(value);
  if (name !== "modele" && !(options[name] >= 0)) throw Error(HELP);
}
const total = (options.minutes ? options.minutes / 60 : options.heures) * 3600000;
const LIMITS = { rssMiB: 1536, diskMiB: 2048, errors: 5 };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-endurance-"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Mémoire du serveur, en Mio, lue par le système : /proc sous Linux, tasklist sous Windows, ps ailleurs. */
function memory(pid) {
  try {
    if (process.platform === "linux")
      return Math.round(Number(/VmRSS:\s+(\d+)/.exec(fs.readFileSync(`/proc/${pid}/status`, "utf8"))[1]) / 1024);
    if (process.platform === "win32") {
      const line = execFileSync("tasklist", ["/FI", "PID eq " + pid, "/FO", "CSV", "/NH"], { encoding: "utf8" });
      return Math.round(Number(line.trim().split('","').at(-1).replace(/\D/g, "")) / 1024);
    }
    return Math.round(Number(execFileSync("ps", ["-o", "rss=", "-p", String(pid)], { encoding: "utf8" })) / 1024);
  } catch {
    return null;
  }
}
const folderMiB = () =>
  Math.round(
    fs
      .readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile())
      .reduce((n, f) => {
        try {
          return n + fs.statSync(path.join(f.parentPath, f.name)).size;
        } catch {
          return n;
        }
      }, 0) / 1048576,
  );

const samples = [],
  events = [],
  problems = [];
let server = null,
  serverErrors = 0,
  passes = 0,
  restarts = 0,
  asked = 0,
  answered = 0,
  stop = "";
const call = async (method, url, body, { slow = false } = {}) => {
  const from = performance.now(),
    r = await server.call(method, url, body === undefined ? {} : { body });
  if (r.status >= 500) {
    serverErrors++;
    problems.push({ at: new Date().toISOString(), url, status: r.status });
  }
  if (!slow && performance.now() - from > 3000)
    problems.push({ at: new Date().toISOString(), url, ms: Math.round(performance.now() - from) });
  return r.data ?? r.text;
};
const start = async () =>
  (server = await startServer({
    realLoad: true,
    JOBPILOT_DATA: dir,
    JOBPILOT_API_PER_MINUTE: "100000",
    JOBPILOT_ENCRYPT: "0",
  }));

const offer = (i) => ({
  title: ["DBA Oracle", "Support SQL", "Développeur Node", "Testeur QA", "Administrateur Linux"][i % 5] + " " + i,
  company: "Société fictive " + (i % 200),
  category: ["Bases de données", "Support / SI", "QA / Test / DevOps"][i % 3],
  location: ["Paris", "Lyon", "Lille", "Nantes"][i % 4],
  description: "Offre fictive : SQL, Oracle, Linux, supervision et documentation. ".repeat(6) + i,
  url: "https://example.invalid/offre/" + i,
});
async function prepare() {
  await start();
  const { profile } = await call("GET", "/api/bootstrap");
  await call("PATCH", "/api/profile", {
    id: profile.id,
    expectedVersion: profile.version,
    name: "Camille Fictive",
    cv: "Camille Fictive\nAdministration Oracle et support SQL sous Linux pendant quatre ans en production.",
  });
  for (let i = 0; i < options.offres; i += 500)
    await call(
      "POST",
      "/api/jobs/import",
      {
        jobs: Array.from({ length: Math.min(500, options.offres - i) }, (_, k) => offer(i + k)),
      },
      { slow: true },
    );
  const { settings } = await call("GET", "/api/workshop/resources");
  if (settings) await call("POST", "/api/workshop/resources", { ...settings, tasksPerDay: 1000 });
  if (!options.modele) return;
  await call("POST", "/api/inference/config", { mode: "local", model: options.modele });
  const model = (await call("GET", "/api/inference/engine")).components.find((c) => c.name === options.modele);
  if (!model) throw Error("Modèle introuvable dans Ollama : " + options.modele);
  await call("POST", "/api/components/approve", { id: model.id, digest: model.digest, confirm: true });
}
async function sample() {
  const queue = await call("GET", "/api/queue"),
    engine = options.modele ? await call("GET", "/api/inference/engine", undefined, { slow: true }) : null,
    loaded = engine?.loaded?.[0];
  samples.push({
    minutes: Math.round((Date.now() - began) / 6000) / 10,
    rssMiB: memory(server.pid),
    freeMiB: Math.round(os.freemem() / 1048576),
    dataMiB: folderMiB(),
    running: queue.counts?.running ?? 0,
    queued: queue.counts?.queued ?? 0,
    failed: queue.counts?.failed ?? 0,
    vramMiB: loaded?.vramMiB ?? null,
    gpuPercent: loaded?.gpuPercent ?? null,
  });
  const last = samples.at(-1),
    disk = fs.statfsSync(dir);
  if (last.rssMiB > LIMITS.rssMiB) stop = "Mémoire du serveur : " + last.rssMiB + " Mio";
  if ((disk.bavail * disk.bsize) / 1048576 < LIMITS.diskMiB) stop = "Disque presque plein";
  if (serverErrors >= LIMITS.errors) stop = serverErrors + " erreurs du serveur";
}
async function pass() {
  passes++;
  const r = await call("POST", "/api/team/start", { confirm: true });
  if (r?.error) problems.push({ at: new Date().toISOString(), url: "/api/team/start", error: r.error });
  if (!options.modele) return;
  const { id } = await call("POST", "/api/assistant/conversations", {});
  asked++;
  await call(
    "POST",
    "/api/assistant/conversations/" + id + "/messages",
    { text: "Qu’est-ce que l’équipe a fait ?" },
    { slow: true },
  );
  const { messages } = await call("GET", "/api/assistant/conversations/" + id);
  if (/ollama|modèle|gpt|qwen|llama/i.test(messages?.at(-1)?.engine ?? "")) answered++;
}
async function restart() {
  // Une fois sur deux, coupure nette : comme une panne de courant du processus.
  const hard = restarts++ % 2 === 1;
  if (hard) await server.kill();
  else await server.stop();
  const from = performance.now();
  await start();
  events.push({
    at: new Date().toISOString(),
    restart: hard ? "coupure" : "arrêt propre",
    ms: Math.round(performance.now() - from),
  });
}
/** À la fin : rien de rejoué deux fois, rien en double, rien d'oublié en route. */
async function verdict() {
  for (let i = 0; i < 60; i++) {
    const { counts = {} } = await call("GET", "/api/queue");
    if (!counts.running && !counts.queued) break;
    await wait(1000);
  }
  const { jobs } = await call("GET", "/api/bootstrap", undefined, { slow: true }),
    { executions } = await call("GET", "/api/executions"),
    settled = samples.filter((s) => s.minutes >= Math.min(60, total / 60000 / 3) && s.rssMiB),
    half = Math.floor(settled.length / 2),
    mean = (rows) => rows.reduce((n, s) => n + s.rssMiB, 0) / (rows.length || 1),
    growth = settled.length > 3 ? Math.round(mean(settled.slice(half)) - mean(settled.slice(0, half))) : null,
    drift =
      settled.length > 3 ? Math.round((mean(settled.slice(half)) / mean(settled.slice(0, half)) - 1) * 100) : null;
  const checks = [
    ["Durée prévue atteinte", !stop, stop || Math.round((Date.now() - began) / 60000) + " min"],
    ["Aucune erreur du serveur (5xx)", serverErrors === 0, String(serverErrors)],
    ["Aucune offre perdue ni doublée", jobs.length === options.offres, jobs.length + " / " + options.offres],
    ["Aucune tâche restée bloquée", !executions.some((x) => ["queued", "running"].includes(x.state)), ""],
    [
      "Mémoire stable (hausse de 10 % ou de 50 Mio au plus)",
      drift === null ? null : drift <= 10 || growth <= 50,
      drift === null ? "trop court pour conclure" : drift + " %, " + growth + " Mio",
    ],
    ...(options.modele ? [["Réponses du modèle", answered === asked, answered + " / " + asked]] : []),
  ];
  return { checks, drift };
}
function report({ checks }) {
  const peak = (k) => Math.max(...samples.map((s) => s[k] ?? 0));
  const line = ([name, ok, note]) => `| ${name} | ${ok === null ? "non conclu" : ok ? "réussi" : "ÉCHEC"} | ${note} |`;
  return `# Endurance JobPilot\n\nPC : ${os.platform()} ${os.arch()}, ${os.cpus().length} processeurs, ${Math.round(os.totalmem() / 1073741824)} Go. Node ${process.version}. Modèle : ${options.modele ?? "aucun, règles seules"}.\nDonnées fictives : ${options.offres} offres. ${passes} passages de l'équipe, ${restarts} redémarrages.\n\n| Contrôle | Résultat | Mesure |\n|---|---|---|\n${checks.map(line).join("\n")}\n\n| Relevé | Départ | Fin | Maximum |\n|---|---|---|---|\n${[
    ["Mémoire du serveur (Mio)", "rssMiB"],
    ["Données (Mio)", "dataMiB"],
    ["Mémoire graphique (Mio)", "vramMiB"],
  ]
    .map(([name, k]) => `| ${name} | ${samples[0]?.[k] ?? "—"} | ${samples.at(-1)?.[k] ?? "—"} | ${peak(k) || "—"} |`)
    .join(
      "\n",
    )}\n\nRedémarrages : ${events.map((e) => e.restart + " " + e.ms + " ms").join(", ") || "aucun"}.\nÀ noter : ${
    problems.length
      ? problems
          .slice(0, 10)
          .map((p) => JSON.stringify(p))
          .join(" ")
      : "rien"
  }.\n`;
}

const began = Date.now();
process.on("SIGINT", () => (stop ||= "Arrêt demandé"));
let failed = true;
try {
  await prepare();
  console.log("Endurance lancée pour " + Math.round(total / 60000) + " min. Dossier temporaire, aucune donnée réelle.");
  let nextPass = 0,
    nextRestart = Date.now() + options.redemarrage * 60000;
  while (!stop && Date.now() - began < total) {
    if (Date.now() >= nextPass) {
      await pass();
      nextPass = Date.now() + options.passage * 60000;
    }
    if (options.redemarrage && Date.now() >= nextRestart) {
      await restart();
      nextRestart = Date.now() + options.redemarrage * 60000;
    }
    await sample();
    const s = samples.at(-1);
    console.log(
      `${s.minutes} min · serveur ${s.rssMiB} Mio · données ${s.dataMiB} Mio · en cours ${s.running}, en file ${s.queued}${s.gpuPercent === null ? "" : " · carte " + s.gpuPercent + " %"}`,
    );
    await wait(options.releve * 1000);
  }
  const result = await verdict();
  const name = "endurance-" + new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  fs.writeFileSync(name + ".md", report(result));
  fs.writeFileSync(
    name + ".json",
    JSON.stringify({ options, samples, events, problems, checks: result.checks }, null, 1),
  );
  console.log("\n" + report(result) + "\nRapport : " + name + ".md");
  failed = result.checks.some(([, ok]) => ok === false);
} finally {
  await server?.stop();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
process.exit(failed ? 1 : 0);
