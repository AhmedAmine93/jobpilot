// Mesure reproductible de l'interface Angular avec beaucoup d'offres et de candidatures fictives. Rien n'est envoyé hors du PC.
// Usage : node scripts/benchmark-desktop.mjs [1000 10000]   (prérequis : desktop:build et setup:browser)
import os from "node:os";
import { startServer } from "../tests/helpers/server.mjs";

const { chromium } = await import("playwright");
const sizes = process.argv.slice(2).map(Number).filter(Number.isInteger);
const TITLES = [
  "DBA Oracle",
  "Support SQL",
  "Développeur Node",
  "Testeur QA",
  "Chef de projet",
  "Administrateur Linux",
];
const CITIES = ["Paris", "Lyon", "Lille", "Nantes", "Créteil"];
const CATEGORIES = ["Bases de données", "Support / SI", "QA / Test / DevOps"];
const offer = (i) => ({
  title: TITLES[i % 6] + " " + i,
  company: "Société fictive " + (i % 400),
  category: CATEGORIES[i % 3],
  location: CITIES[i % 5],
  contract: i % 2 ? "CDI" : "CDD",
  description: "Offre fictive : SQL, Oracle, Linux, supervision, sauvegarde et documentation. ".repeat(8) + i,
  url: "https://example.invalid/offre/" + i,
});
const timed = async (run) => {
  const start = performance.now();
  await run();
  return Math.round(performance.now() - start);
};

console.log("Machine : " + os.cpus()[0].model + " · " + os.availableParallelism() + " cœurs · Node " + process.version);
const rows = [];
for (const size of sizes.length ? sizes : [1000, 10000]) {
  // Le banc envoie en une minute ce qu'une personne envoie en un mois : sans cela, un PC rapide bute sur la limite.
  const server = await startServer({ JOBPILOT_API_PER_MINUTE: "600000" });
  const browser = await chromium.launch();
  try {
    for (let i = 0; i < size; i += 1000) {
      const jobs = Array.from({ length: Math.min(1000, size - i) }, (_, k) => offer(i + k));
      const res = await server.call("POST", "/api/jobs/import", { body: { jobs } });
      if (res.status !== 200 && res.status !== 201) throw Error(res.text);
    }
    // Des dossiers complets : CV adapté, lettre et réponses, comme après des mois de recherche.
    const DOSSIERS = Math.min(1000, size / 2);
    const cv = "Personne fictive\nAdministration Oracle SQL et Linux pendant 4 ans.\nSupervision et sauvegardes.";
    await server.call("PATCH", "/api/profile", { body: { name: "Personne fictive", cv } });
    const { jobs, profile } = (await server.call("GET", "/api/bootstrap")).data;
    const creating = await timed(async () => {
      for (const job of jobs.slice(0, DOSSIERS)) {
        const body = { jobId: job.id, profileId: profile.id, expectedProfileVersion: profile.version };
        const r = await server.call("POST", "/api/applications", { body });
        if (r.status !== 201) throw Error(r.text);
      }
    });
    const patches = [];
    for (const job of jobs.slice(0, 40))
      patches.push(await timed(() => server.call("PATCH", "/api/jobs/" + job.id, { body: { status: "À préparer" } })));
    let bytes = 0;
    await server.call("GET", "/api/bootstrap");
    const bootstrap = await timed(async () => (bytes = (await server.call("GET", "/api/bootstrap")).text.length));
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const poll = [];
    page.on("requestfinished", (r) => {
      if (/\/api\/(activity|notifications)/.test(r.url())) poll.push(r.timing().responseEnd);
    });
    const first = await timed(async () => {
      await page.goto(server.origin + "/app/#/jobs");
      await page.getByText("1–20 sur " + size).waitFor({ timeout: 60000 });
    });
    const box = page.getByRole("searchbox", { name: "Rechercher", exact: true });
    // Temps de blocage de la page pour une frappe, mesuré dans le navigateur.
    const typing = await box.evaluate(async (input) => {
      const times = [];
      for (const text of ["d", "db", "dba", "dba c", "dba cr"]) {
        const start = performance.now();
        input.value = text;
        input.dispatchEvent(new Event("input", { bubbles: true }));
        await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
        times.push(performance.now() - start);
      }
      return Math.round(Math.max(...times));
    });
    await box.fill("");
    const screens = {};
    for (const [screen, ready] of [
      ["activity", "Filtres du journal"],
      ["mail", "Corriger une association"],
      ["dashboard", "Pipeline de recrutement"],
      ["pipeline", "Dossiers de candidature"],
    ])
      screens[screen] = await timed(async () => {
        await page.locator('nav [data-nav="' + screen + '"]').click();
        await page.getByRole("heading", { name: ready }).waitFor();
      });
    await page.waitForTimeout(8500);
    const heap = await page.evaluate(() => Math.round(performance.memory.usedJSHeapSize / 1048576));
    rows.push({
      offres: size,
      dossiers: DOSSIERS,
      "créer un dossier (ms)": +(creating / DOSSIERS).toFixed(1),
      "changer un statut (ms)": patches.sort((a, b) => a - b)[patches.length >> 1],
      "bootstrap (ms)": bootstrap,
      "bootstrap (Mo)": +(bytes / 1048576).toFixed(1),
      "ouverture (ms)": first,
      "frappe (ms)": typing,
      "activité (ms)": screens.activity,
      "messagerie (ms)": screens.mail,
      "tableau de bord (ms)": screens.dashboard,
      "candidatures (ms)": screens.pipeline,
      "mémoire (Mo)": heap,
      "actualisation, pire (ms)": Math.round(Math.max(...poll)),
    });
  } finally {
    await browser.close();
    await server.stop();
  }
}
console.table(rows);

// Seuils : environ trois fois les mesures relevées le 26/12/2026 sur 2 cœurs à 2,3 GHz. Au-delà, l'usage se dégrade.
const LIMITS = {
  "créer un dossier (ms)": 80,
  "changer un statut (ms)": 80,
  "bootstrap (ms)": 1000,
  "ouverture (ms)": 2000,
  "frappe (ms)": 150,
  "activité (ms)": 1500,
  "messagerie (ms)": 800,
  "tableau de bord (ms)": 800,
  "candidatures (ms)": 800,
  "mémoire (Mo)": 100,
  "actualisation, pire (ms)": 150,
};
const over = rows.flatMap((row) =>
  Object.entries(LIMITS)
    .filter(([name, limit]) => row[name] > limit)
    .map(([name, limit]) => row.offres + " offres, " + name + " : " + row[name] + " (seuil " + limit + ")"),
);
console.log(over.length ? "Au-dessus du seuil :\n" + over.join("\n") : "Toutes les mesures sont sous leur seuil.");
process.exitCode = over.length ? 1 : 0;
