// Parcours utilisateur dans un vrai navigateur, sur les données fictives du mode démonstration.
// Filet de sécurité pour la migration du front : on vise ce que voit l'utilisateur, pas le code.
// Prérequis : npm run setup:browser
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const { chromium } = await import("playwright");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const port = Number(process.env.JOBPILOT_E2E_PORT || 4391);
const base = "http://localhost:" + port;

async function startDemo() {
  const child = spawn(process.execPath, ["server.mjs", "--demo"], {
    cwd: root,
    env: { ...process.env, PORT: String(port) },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise((resolve, reject) => {
    child.stdout.once("data", resolve);
    child.once("exit", () => reject(Error("Le serveur de démonstration ne démarre pas.")));
  });
  return child;
}

const VIEWS = [
  "dashboard", "jobs", "watch", "pipeline", "calendar", "tasks", "candidate", "cv", "mail", "replies",
  "activity", "notifications", "mobile", "queue", "watcher", "room", "agents", "negotiation", "interviews",
  "certifications", "ops", "settings", "pilotage", "workshop", "accounts", "workers",
  "report", "messenger", "contacts", "security", "plugins", "workflow", "incidents", "assist", "command", "prepare",
];

const server = await startDemo();
let browser;
let failed = 0;
try {
  const executablePath = process.env.JOBPILOT_BROWSER_TEST_EXECUTABLE;
  browser = await chromium.launch(executablePath ? { executablePath } : {});
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));

  const main = page.locator("main");
  const dialog = page.getByRole("dialog");
  const open = async (view) => {
    await page.locator('[data-nav="' + view + '"]').first().click();
    await main.getByRole("heading").first().waitFor();
    await page.waitForLoadState("networkidle");
  };
  const step = async (name, run) => {
    errors.length = 0;
    try {
      await run();
      assert.deepEqual(errors, [], "erreurs dans la console");
      console.log("ok   " + name);
    } catch (error) {
      failed++;
      console.log("ÉCHEC " + name + "\n      " + error.message.split("\n")[0]);
    }
    // Chaque parcours repart d'une page saine.
    await page.goto(base + "/");
    await main.getByRole("heading").first().waitFor();
  };

  await page.goto(base + "/");
  await main.getByRole("heading").first().waitFor();

  for (const view of VIEWS)
    await step("écran " + view, async () => {
      await open(view);
      await main.getByText("Chargement de l’écran…").waitFor({ state: "detached" });
      assert.ok((await main.innerText()).trim().length > 40, "écran vide");
    });

  await step("rechercher une offre", async () => {
    await open("jobs");
    await main.getByRole("searchbox").or(page.locator("#job-search")).first().fill("DBA");
    await main.getByText("Support SQL — exemple fictif").waitFor({ state: "detached" });
    await main.getByText("DBA SQL — exemple fictif").first().waitFor();
  });

  await step("ajouter une offre à la main et la retrouver après rechargement", async () => {
    await open("dashboard");
    await page.getByRole("button", { name: /Ajouter une offre/ }).first().click();
    await dialog.locator("#new-title").fill("Poste de parcours");
    await dialog.locator("#new-company").fill("Entreprise fictive");
    await dialog.getByRole("button", { name: /Ajouter|Enregistrer/ }).last().click();
    await dialog.getByRole("heading", { name: "Poste de parcours" }).waitFor();
    await page.reload();
    await open("jobs");
    await main.getByText("Poste de parcours").first().waitFor();
  });

  await step("préparer un dossier depuis une offre", async () => {
    await open("jobs");
    await main.getByRole("button", { name: "DBA SQL — exemple fictif" }).first().click();
    await dialog.getByRole("button", { name: "Candidater / relancer" }).click();
    await dialog.getByRole("button", { name: /Préparer un dossier|Ouvrir le dossier/ }).click();
    await dialog.getByRole("button", { name: /Créer|Préparer/ }).last().click();
    await dialog.getByRole("button", { name: /Enregistrer/ }).first().waitFor();
    await page.reload();
    await open("pipeline");
    await main.getByRole("heading", { name: "Dossiers de candidature" }).waitFor();
    await main.getByRole("button", { name: "Ouvrir", exact: true }).first().waitFor();
  });

  await step("modifier le CV et le relire après rechargement", async () => {
    await open("cv");
    await page.locator("#cv-headline").fill("Intitulé modifié par le parcours");
    await page.getByRole("button", { name: "Enregistrer le CV" }).click();
    await page.getByText("CV mis à jour. Indices recalculés.").waitFor();
    await page.reload();
    await open("cv");
    assert.equal(await page.locator("#cv-headline").inputValue(), "Intitulé modifié par le parcours");
  });
} finally {
  await browser?.close();
  const stopped = new Promise((resolve) => server.once("exit", resolve));
  server.kill();
  await stopped;
}
console.log(failed ? failed + " parcours en échec." : "Tous les parcours réussissent.");
process.exitCode = failed ? 1 : 0;
