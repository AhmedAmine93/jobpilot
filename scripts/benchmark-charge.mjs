// Temps de réponse, mémoire et processeur du serveur selon le nombre d'offres fictives. Rien ne sort du PC.
// Usage : node scripts/benchmark-charge.mjs [1000 10000 20000]
import fs from "node:fs";
import os from "node:os";
import { startServer } from "../tests/helpers/server.mjs";

const sizes = process.argv.slice(2).map(Number).filter(Number.isInteger);
const TITLES = [
  "DBA Oracle",
  "Support SQL",
  "Développeur Node",
  "Testeur QA",
  "Chef de projet",
  "Administrateur Linux",
];
const CATEGORIES = ["Bases de données", "Support / SI", "QA / Test / DevOps"];
const offer = (i) => ({
  title: TITLES[i % 6] + " " + i,
  company: "Société fictive " + (i % 400),
  category: CATEGORIES[i % 3],
  location: ["Paris", "Lyon", "Lille", "Nantes", "Créteil"][i % 5],
  description: "Offre fictive : SQL, Oracle, Linux, supervision, sauvegarde et documentation. ".repeat(8) + i,
  url: "https://example.invalid/offre/" + i,
});
const at = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)];
const memory = (pid) => {
  try {
    const status = fs.readFileSync(`/proc/${pid}/status`, "utf8");
    return ["VmRSS", "VmHWM"].map((k) => Math.round(Number(new RegExp(k + ":\\s+(\\d+)").exec(status)[1]) / 1024));
  } catch {
    return [null, null];
  }
};

const rows = [];
for (const size of sizes.length ? sizes : [1000, 10000, 20000]) {
  const server = await startServer({ JOBPILOT_API_PER_MINUTE: "600000" });
  const ok = async (method, url, body) => {
    const r = await server.call(method, url, { body });
    if (r.status >= 300) throw Error(method + " " + url + " → " + r.status + " " + r.text.slice(0, 200));
    return r.data;
  };
  const sample = async (name, n, run) => {
    const times = [];
    for (let i = 0; i < n; i++) {
      const from = performance.now();
      await run(i);
      times.push(performance.now() - from);
    }
    times.sort((a, b) => a - b);
    row[name] = { n, p50: Math.round(at(times, 0.5)), p95: Math.round(at(times, 0.95)) };
  };
  const row = { offers: size };
  try {
    for (let i = 0; i < size; i += 1000)
      await ok("POST", "/api/jobs/import", {
        jobs: Array.from({ length: Math.min(1000, size - i) }, (_, k) => offer(i + k)),
      });
    const { profile } = await ok("GET", "/api/bootstrap");
    await ok("PATCH", "/api/profile", {
      id: profile.id,
      cv: "Personne fictive\nAdministration Oracle SQL et Linux pendant 4 ans.\nSupervision et sauvegardes.",
      expectedVersion: profile.version,
    });
    const { jobs } = await ok("GET", "/api/bootstrap");
    await sample("espace", 10, () => ok("GET", "/api/bootstrap"));
    await sample("modifier une offre", 40, (i) => ok("PATCH", "/api/jobs/" + jobs[i].id, { status: "À préparer" }));
    await sample("classement complet", 5, () => ok("POST", "/api/agents/run", { agent: "analyst" }));
    await sample("commandement", 40, () => ok("GET", "/api/command"));
    await sample("file", 40, () => ok("GET", "/api/queue"));
    // Pendant un classement, combien de temps un arrêt d'urgence attendrait-il sa réponse ?
    let ranking = true;
    const cycle = ok("POST", "/api/agents/run", { agent: "analyst" }).finally(() => (ranking = false));
    const waits = [];
    while (ranking) {
      const from = performance.now();
      await ok("GET", "/api/emergency");
      waits.push(performance.now() - from);
    }
    await cycle;
    row["attente max pendant un classement"] = Math.round(Math.max(...waits));
    [row["mémoire Mio"], row["mémoire max Mio"]] = memory(server.pid);
  } finally {
    await server.stop();
  }
  rows.push(row);
}
console.log(
  JSON.stringify(
    {
      machine:
        os.cpus()[0].model +
        ", " +
        os.availableParallelism() +
        " cœurs, " +
        Math.round(os.totalmem() / 2 ** 30) +
        " Gio",
      node: process.version,
      unit: "millisecondes",
      rows,
    },
    null,
    1,
  ),
);
