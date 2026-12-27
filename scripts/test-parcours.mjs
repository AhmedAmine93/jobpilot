// Parcours utilisateur dans un vrai navigateur, sur les données fictives du mode démonstration.
// Filet de sécurité pour la migration du front : on vise ce que voit l'utilisateur, pas le code.
// Prérequis : npm run setup:browser
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

import fs from "node:fs";
import os from "node:os";
const { chromium } = await import("playwright");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const port = Number(process.env.JOBPILOT_E2E_PORT || 4391);
const base = "http://localhost:" + port;

async function startDemo(args = ["--demo"], env = {}) {
  const child = spawn(process.execPath, ["server.mjs", ...args], {
    cwd: root,
    env: { ...process.env, PORT: String(port), ...env },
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

const stop = async (child) => {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const stopped = new Promise((resolve) => child.once("exit", resolve));
  child.kill();
  await stopped;
};
let server = await startDemo();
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

  await step("comparer avec le CV d’un autre profil se lit, puis se travaille en l’activant", async () => {
    await open("cv");
    await page.getByRole("button", { name: "+ Nouveau profil" }).click();
    await dialog.locator("#new-profile-label").fill("Second profil");
    await dialog.locator("#copy-profile").check();
    await dialog.getByRole("button", { name: /Créer/ }).click();
    await main.locator(".preset-card, .task-card").filter({ hasText: "CV fictif" }).getByRole("button", { name: "Activer" }).first().click();
    await page.getByText("Profil activé").first().waitFor();
    await open("jobs");
    await main.getByRole("button", { name: "Poste de parcours" }).first().click();
    await dialog.getByRole("button", { name: "CV & analyse" }).click();
    page.once("dialog", (d) => d.accept());
    await dialog.locator(".task-card").filter({ hasText: "Second profil" }).getByRole("button", { name: "Utiliser" }).click();
    await dialog.getByText("Tu compares avec « Second profil »").waitFor();
    assert.equal(await dialog.getByRole("button", { name: "Enregistrer cette version" }).count(), 0);
    await dialog.getByRole("button", { name: "Activer ce profil" }).click();
    await dialog.getByRole("button", { name: "Enregistrer cette version" }).click();
    await page.getByText("Version enregistrée.").waitFor();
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
  await step("un oubli d'échappement reste inerte", async () => {
    const result = await page.evaluate(async () => {
      const { mount } = await import("/mount.mjs"),
        box = document.body.appendChild(document.createElement("div"));
      window.piege = 0;
      mount(
        box,
        `<p title="ok">Texte</p><img src="/x.png" onerror="window.piege=1"><script>window.piege=2</script>
         <svg><script>window.piege=3</script></svg><a href=" java\tscript:alert(1)">a</a><a href="https://exemple-fictif.fr">b</a>
         <iframe srcdoc="<script>parent.piege=4</script>"></iframe><form action="javascript:alert(2)"><button formaction="data:x">c</button></form>`,
      );
      await new Promise((resolve) => setTimeout(resolve, 200));
      const html = box.innerHTML;
      box.remove();
      return { html, piege: window.piege };
    });
    errors.length = 0; // L'image fictive absente s'écrit dans la console.
    assert.equal(result.piege, 0);
    assert.doesNotMatch(result.html, /script|onerror|iframe|svg|data:/i);
    assert.match(result.html, /<p title="ok">Texte<\/p>/);
    assert.match(result.html, /href="https:\/\/exemple-fictif\.fr"/);
  });

  // Hors démonstration, sur une installation neuve : le mot de passe est choisi ici, puis l'action reprend.
  await stop(server);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-parcours-"));
  server = await startDemo([], { JOBPILOT_DATA: dir });
  try {
    await page.goto(base + "/");
    await step("installation neuve : mot de passe choisi, sauvegarde téléchargée, puis redemandé", async () => {
      const backup = () => page.locator('[data-action="backup"]').first().click();
      const box = page.locator("dialog.password-box");
      await page.goto(base + "/#settings");
      await backup();
      await box.getByText("Choisis un mot de passe local").waitFor();
      await box.locator("input").fill("trop court");
      await box.getByRole("button", { name: "Annuler" }).click();
      await box.waitFor({ state: "detached" });
      errors.length = 0; // Le refus du serveur, attendu, s'écrit dans la console.
      await backup();
      await box.locator("input").fill("phrase locale des essais");
      const [file] = await Promise.all([page.waitForEvent("download"), box.getByRole("button", { name: "Continuer" }).click()]);
      assert.match(file.suggestedFilename(), /sauvegarde/);
      await page.reload();
      await page.goto(base + "/#settings");
      await backup();
      await box.getByRole("heading", { name: "Mot de passe local", exact: true }).waitFor();
      await box.getByRole("button", { name: "Annuler" }).click();
      errors.length = 0;
    });
  } finally {
    await stop(server);
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
} finally {
  await browser?.close();
  await stop(server);
}
console.log(failed ? failed + " parcours en échec." : "Tous les parcours réussissent.");
process.exitCode = failed ? 1 : 0;
