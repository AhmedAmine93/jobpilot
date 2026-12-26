// Parcours dans l'interface Angular (/app/), dans un vrai navigateur, sur les données fictives de la démonstration.
// Chaque action est vérifiée sur le serveur, pas seulement à l'écran.
// Prérequis : npm run desktop:build puis npm run setup:browser
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = await import("playwright");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const port = Number(process.env.JOBPILOT_E2E_PORT || 4392);
const base = "http://localhost:" + port;
const menu = fs.readFileSync(path.join(root, "desktop-ui/src/app/core/menu.ts"), "utf8");
const screens = [...menu.matchAll(/^\s+id: '(\w+)'/gm)].map((m) => m[1]);

const server = spawn(process.execPath, ["server.mjs", "--demo"], {
  cwd: root,
  env: { ...process.env, PORT: String(port) },
  stdio: ["ignore", "pipe", "inherit"],
});
await new Promise((resolve, reject) => {
  server.stdout.once("data", resolve);
  server.once("exit", () => reject(Error("Le serveur de démonstration ne démarre pas.")));
});

let browser;
let failed = 0;
try {
  const executablePath = process.env.JOBPILOT_BROWSER_TEST_EXECUTABLE;
  browser = await chromium.launch(executablePath ? { executablePath } : {});
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  let answer = "";
  page.on("dialog", (d) => (d.type() === "prompt" ? d.accept(answer) : d.accept()));

  const main = page.locator("main");
  const dialog = page.getByRole("dialog");
  const toast = (text) => page.getByRole("status").filter({ hasText: text }).waitFor();
  const button = (name, scope = main) => scope.getByRole("button", { name, exact: true });
  const panel = (title) => main.locator("section.panel").filter({ has: page.getByRole("heading", { name: title }) });
  const open = async (screen) => {
    await page.locator('nav [data-nav="' + screen + '"]').click();
    await page.locator('nav [data-nav="' + screen + '"][aria-current="page"]').waitFor();
    await main.locator("h1").first().waitFor();
    await main.getByText("Chargement…").first().waitFor({ state: "detached" });
  };
  const get = async (url) => (await page.request.get(base + url)).json();
  const start = async () => {
    await page.goto("about:blank");
    await page.goto(base + "/app/");
    await main.locator("h1").first().waitFor();
  };
  const step = async (name, run) => {
    errors.length = 0;
    try {
      await start();
      await run();
      assert.deepEqual(errors, [], "erreurs dans la console");
      console.log("ok    " + name);
    } catch (error) {
      failed++;
      console.log("ÉCHEC " + name + "\n      " + error.message.split("\n").slice(0, 4).join("\n      "));
    }
  };

  assert.equal(screens.length, 36, "le menu doit lister les 36 écrans");
  for (const screen of screens)
    await step("écran " + screen, async () => {
      await open(screen);
      const content = main.locator("router-outlet + *");
      for (let i = 0; i < 40 && (await content.innerText()).trim().length < 80; i++) await page.waitForTimeout(50);
      assert.ok((await content.innerText()).trim().length >= 80, "écran vide");
      assert.equal(await main.getByRole("button", { name: "Réessayer" }).count(), 0, "chargement en échec");
    });

  // --- Navigation ---
  await step("un ancien lien #settings ouvre le bon écran", async () => {
    await page.goto("about:blank");
    await page.goto(base + "/app/#settings");
    await main.getByRole("heading", { name: "Paramètres", level: 1 }).waitFor();
  });
  await step("Ctrl+K place le curseur dans la recherche d’offres", async () => {
    await page.keyboard.press("Control+k");
    await main.getByRole("searchbox", { name: "Rechercher" }).waitFor();
    await page.keyboard.type("DBA");
    await main.getByText("Support SQL — exemple fictif").waitFor({ state: "detached" });
    await main.getByText("1–1 sur 1 offres").waitFor();
  });
  await step("une fenêtre se ferme avec Échap et en changeant d’écran", async () => {
    await open("jobs");
    for (const close of [() => page.keyboard.press("Escape"), () => page.goBack()]) {
      await button("DBA SQL — exemple fictif").click();
      await dialog.waitFor();
      await close();
      await dialog.waitFor({ state: "detached" });
    }
  });
  await step("le thème choisi est gardé", async () => {
    await page.getByRole("button", { name: "Changer le thème" }).click();
    await page.locator("body.dark").waitFor();
    await page.reload();
    await page.locator("body.dark").waitFor();
    await page.getByRole("button", { name: "Changer le thème" }).click();
  });

  // --- Offres et candidatures ---
  await step("ajouter une offre", async () => {
    await button("+ Ajouter une offre", page).click();
    await dialog.getByLabel("Poste *").fill("Poste de parcours");
    await dialog.getByLabel("Entreprise *").fill("Entreprise fictive");
    await button("Ajouter à ma base", dialog).click();
    await dialog.getByRole("heading", { name: "Poste de parcours" }).waitFor();
    assert.ok((await get("/api/bootstrap")).jobs.some((j) => j.title === "Poste de parcours"));
  });
  await step("mettre à jour le suivi d’une offre", async () => {
    await open("jobs");
    await button("Poste de parcours").click();
    await dialog.getByLabel("Date de relance").fill("2020-01-02");
    await dialog.getByLabel("Notes, conditions à vérifier").fill("Note de parcours");
    await button("Enregistrer les modifications", dialog).click();
    await toast("Modifications enregistrées.");
    const job = (await get("/api/bootstrap")).jobs.find((j) => j.title === "Poste de parcours");
    assert.deepEqual([job.nextAction, job.notes], ["2020-01-02", "Note de parcours"]);
    await page.keyboard.press("Escape");
    await open("tasks");
    await main.getByText("À traiter").waitFor();
  });
  await step("importer des offres depuis un CSV", async () => {
    await open("jobs");
    await button("Importer JSON / CSV").click();
    const csv = 'title;company;location\n"Import; un";Société A;Lyon\nImport deux;Société B;Paris\n';
    await dialog
      .getByLabel("Fichier d’offres")
      .setInputFiles({ name: "o.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    await button("Importer les offres", dialog).click();
    await toast("2 ajoutées");
    await main.getByText("Import; un").waitFor();
  });
  await step("préparer, corriger puis valider un dossier, et déclarer le dépôt", async () => {
    await open("jobs");
    await button("DBA SQL — exemple fictif").click();
    await dialog.getByRole("tab", { name: "Candidater / relancer" }).click();
    await button("Préparer un dossier", dialog).click();
    await button("Préparer le dossier", dialog).click();
    await toast("Dossier préparé localement.");
    await dialog.getByLabel(/^Disponibilité/).fill("Un mois de préavis");
    await button("Valider cette révision", dialog).click();
    await toast("Enregistre d’abord les modifications.");
    await button("Enregistrer une révision", dialog).click();
    await toast("Révision enregistrée.");
    await dialog.getByLabel(/J’ai vérifié le CV/).check();
    await button("Valider cette révision", dialog).click();
    await toast("Dossier validé.");
    await dialog.getByLabel(/Référence \/ description/).fill("Accusé fictif du parcours");
    await button("Déclarer la candidature déposée", dialog).click();
    await toast("Dépôt déclaré.");
    const [dossier] = (await get("/api/bootstrap")).applications;
    assert.equal(dossier.state, "recorded");
  });
  await step("déplacer une candidature dans le tableau", async () => {
    await open("pipeline");
    const card = main.locator(".kanban-card").filter({ hasText: "DBA SQL" });
    await card.getByLabel("Changer le statut").selectOption("Réponse reçue");
    await toast("Statut mis à jour.");
    const job = (await get("/api/bootstrap")).jobs.find((j) => j.title.startsWith("DBA"));
    assert.equal(job.status, "Réponse reçue");
  });
  await step("lancer une recherche et importer le résultat", async () => {
    await open("watch");
    await main.getByLabel("Mots-clés").fill("QA");
    await button("Rechercher maintenant").click();
    await toast("1 résultat(s).");
    assert.equal((await get("/api/bootstrap")).watch.keywords, "QA");
    await button("Tout sélectionner").click();
    await button("Importer la sélection").click();
    await toast("1 doublon(s)");
  });
  await step("ouvrir un incident, simuler puis clôturer", async () => {
    await open("incidents");
    await main.getByLabel("Ce qui ne va pas (10 caractères minimum)").fill("Salaire inadapté au profil");
    await button("Ouvrir l’incident").click();
    await button("Ouvrir la réunion maintenant").click();
    await button("Simuler avec les critères actuels").click();
    await main.getByText(/Le même cas/).waitFor();
    await main.getByLabel("Conclusion (10 caractères minimum)").fill("Critères revus par le parcours");
    const risk = main.getByLabel("J’accepte que ce cas puisse se reproduire");
    if (await risk.count()) await risk.check();
    await button("Clôturer et reprendre les envois").click();
    await panel("Simulation et reprise").getByText("Critères revus par le parcours").first().waitFor();
    assert.equal((await get("/api/incidents")).incidents[0].state, "resolved");
  });
  await step("ajouter puis retirer un créneau", async () => {
    await open("calendar");
    const form = panel("Créneau local ou entretien");
    await form.getByLabel("Libellé privé").fill("Créneau de parcours");
    await form.getByLabel("Début").fill("2030-01-10T10:00");
    await form.getByLabel("Fin").fill("2030-01-10T11:00");
    await button("Enregistrer le créneau").click();
    await main.getByText("Créneau de parcours").waitFor();
    await button("Retirer").click();
    await main.getByText("Aucun créneau").waitFor();
    assert.equal((await get("/api/calendar")).blocks.length, 0);
  });

  // --- Profil et carrière ---
  await step("modifier le CV", async () => {
    await open("cv");
    await main.getByLabel("Titre").fill("Intitulé modifié");
    await button("Enregistrer le CV").click();
    await toast("CV mis à jour. Indices recalculés.");
    assert.equal((await get("/api/bootstrap")).profile.headline, "Intitulé modifié");
  });
  await step("créer un profil sans perdre une saisie par accident", async () => {
    await open("cv");
    await button("+ Nouveau profil").click();
    await dialog.getByLabel("Nom du profil *").fill("Second profil");
    await button("Créer le profil", dialog).click();
    await toast("Profil CV créé.");
    await main
      .locator(".preset-card")
      .filter({ hasText: "CV fictif" })
      .getByRole("button", { name: "Activer" })
      .click();
    await toast("Profil activé.");
    assert.equal((await get("/api/bootstrap")).profiles.length, 2);
  });
  await step("ajouter une compétence au profil", async () => {
    await open("candidate");
    await panel("Compétences").getByRole("button", { name: "+ Ajouter" }).click();
    const row = panel("Compétences").locator(".candidate-row").nth(2);
    await row.getByLabel("Compétence").fill("Redis");
    await row.getByLabel("Niveau").selectOption("2");
    await button("Enregistrer le profil").first().click();
    await toast("Profil enregistré.");
    const { skills } = (await get("/api/bootstrap")).profile.candidate;
    assert.ok(skills.some((s) => s.name === "Redis" && s.level === 2));
  });
  await step("importer un message et préparer une réponse", async () => {
    await open("mail");
    await button("Importer un message").click();
    await dialog.getByLabel("Expéditeur").fill("Recruteur parcours");
    await dialog.getByLabel("Adresse mail").fill("r@example.invalid");
    await dialog.getByLabel("Objet").fill("Invitation à un entretien");
    await dialog.getByLabel("Contenu du message").fill("Nous vous proposons un entretien pour le poste.");
    await button("Importer et analyser", dialog).click();
    await main.getByRole("button", { name: /Recruteur parcours/ }).click();
    await button("Préparer une réponse").click();
    await dialog.getByLabel("Objet").fill("Re : entretien");
    await button("Enregistrer", dialog).click();
    await toast("Brouillon enregistré.");
    assert.ok((await get("/api/replies")).drafts.some((d) => d.subject === "Re : entretien"));
  });
  await step("s’entraîner à un entretien", async () => {
    await open("jobs");
    await button("Support SQL — exemple fictif").click();
    await button("Préparer un entretien", dialog).click();
    await main.getByText("Nouvelle séance").waitFor();
    assert.ok(await main.getByLabel("Offre ciblée (facultatif)").inputValue(), "l’offre d’origine doit être choisie");
    await button("Créer ma séance").click();
    await main.getByText("Question suivante").waitFor();
    const quiz = main.locator('input[type="radio"]').first();
    if (await quiz.count()) await quiz.check();
    else await main.locator("textarea").fill("Situation, action et résultat du parcours.");
    await button("Enregistrer et voir le retour").click();
    await main.getByText("Retour sur la dernière réponse").waitFor();
  });
  await step("enregistrer et comparer une proposition", async () => {
    await open("negotiation");
    await button("Nouvelle proposition").click();
    await main.getByLabel("Poste").fill("Offre reçue de parcours");
    await main.getByLabel("Entreprise").fill("Société fictive");
    await main.getByLabel("Contrat").selectOption("CDI");
    await main.getByLabel("Unité de rémunération").selectOption("annual");
    await main.getByLabel("Montant (€)").fill("42000");
    await button("Enregistrer localement").click();
    await toast("Proposition enregistrée.");
    await main
      .getByText(/42.000,00/)
      .first()
      .waitFor();
    await button("Mes propositions").click();
    await main.getByLabel("Fixe annuel brut minimum (€)").fill("40000");
    await button("Enregistrer mes critères").click();
    await toast("Critères enregistrés.");
    await main.getByText("Respecté").first().waitFor();
  });
  await step("suivre une certification et calculer un plan", async () => {
    await open("certifications");
    await panel("Catalogue de programmes").getByRole("button", { name: "Suivre" }).first().click();
    await dialog.getByLabel("Statut").selectOption("À préparer");
    await button("Enregistrer le suivi", dialog).click();
    await toast("Suivi de certification enregistré.");
    await button("Calculer le plan").click();
    await main.getByText("Aperçu à confirmer").waitFor();
    await button("Enregistrer ce plan").click();
    await toast("Plan enregistré.");
  });
  await step("ajouter une échéance dans l’atelier", async () => {
    await open("workshop");
    await panel("Échéances et relances").getByLabel("Intitulé").fill("Échéance de parcours");
    await panel("Échéances et relances").getByLabel("Date").fill("2030-02-01");
    await button("Ajouter une échéance").click();
    await main.getByText("Échéance de parcours").waitFor();
    await button("Terminer").click();
    await button("Rouvrir").waitFor();
  });
  await step("préparer une fiche d’entretien", async () => {
    await open("prepare");
    await button("Préparer la fiche").click();
    await main.getByText("Rendez-vous").waitFor();
  });

  // --- Pilotage ---
  await step("interroger Reporting", async () => {
    await open("report");
    await main.getByLabel("Question à Reporting").fill("Combien de candidatures cette semaine ?");
    await page.keyboard.press("Enter");
    await main.locator(".bubble.mine").waitFor();
    await main.getByText(/^Reporting · /).waitFor();
  });
  await step("tout arrêter puis reprendre", async () => {
    await open("command");
    await button("Tout arrêter").click();
    await main.getByText(/aucun envoi n’est possible/).waitFor();
    assert.equal((await get("/api/command")).emergency.active, true);
    await button("Lever l’arrêt").click();
    await button("Tout arrêter").waitFor();
    if ((await get("/api/command")).queue.paused) await button("Reprendre la file").click();
  });
  await step("filtrer le suivi et déclarer un canal", async () => {
    await open("pilotage");
    answer = "portail";
    // Un dépôt déclaré garde son propre canal : on choisit une offre sans dossier.
    await main
      .locator(".task-card")
      .filter({ hasText: "Testeur QA" })
      .getByRole("button", { name: "Canal / motif" })
      .click();
    await panel("Suivi et performance").getByLabel("Canal").selectOption("portail");
    await button("Filtrer").click();
    await main.getByRole("heading", { name: "1 dossiers / offres" }).waitFor();
  });
  await step("enregistrer une préférence de notification sans perdre la saisie", async () => {
    await open("notifications");
    await main.getByLabel("Mode").selectOption("important");
    await page.waitForTimeout(4500);
    assert.equal(await main.getByLabel("Mode").inputValue(), "important", "l’actualisation a effacé la saisie");
    await button("Enregistrer les préférences").click();
    await toast("Préférences enregistrées.");
    assert.equal((await get("/api/notifications")).preferences.mode, "important");
  });
  await step("marquer l’activité comme lue", async () => {
    await open("activity");
    await button("Tout marquer comme lu").click();
    await main.getByText(/^. ?0 événement\(s\) non lu\(s\)/).waitFor();
  });

  // --- Équipe et système ---
  await step("exécuter un agent et suivre la file", async () => {
    await open("agents");
    await main
      .locator(".preset-card")
      .filter({ hasText: "Job Analyst" })
      .getByRole("button", { name: "Exécuter" })
      .click();
    await main.getByRole("heading", { name: "File des agents" }).waitFor();
    await main
      .getByRole("row", { name: /Job Analyst/ })
      .getByText("Terminée")
      .waitFor({ timeout: 20000 });
  });
  await step("parler à un agent", async () => {
    await open("messenger");
    await button("rapport").click();
    await main.locator(".bubble.mine").first().waitFor();
  });
  await step("quitter la Salle des agents arrête son actualisation", async () => {
    await open("room");
    await main.getByText("Équipe en direct").waitFor();
    await open("plugins");
    let calls = 0;
    page.on("request", (r) => r.url().endsWith("/api/room") && calls++);
    await page.waitForTimeout(3500);
    assert.equal(calls, 0);
  });
  await step("enregistrer un contact, préparer un message puis bloquer", async () => {
    await open("watcher");
    const form = panel("Enregistrer un canal professionnel");
    await form.getByLabel("Entreprise").fill("Société contact");
    await form.getByLabel("Fonction professionnelle").fill("Recruteuse");
    await form.getByLabel("Page où le canal est publié").fill("https://example.com/equipe");
    await form.getByLabel(/^Adresse unique/).fill("rh@example.com");
    await button("Enregistrer le contact").click();
    await button("Préparer un contact").click();
    await main.getByLabel("Message à relire").waitFor();
    await button("Bloquer / opposition").click();
    await panel("Carnet des recruteurs").locator(".pill", { hasText: "Opposition" }).waitFor();
    assert.equal((await get("/api/watcher")).contacts[0].blocked, true);
  });
  await step("chercher dans la documentation et analyser la sécurité", async () => {
    await open("assist");
    await main.getByLabel("Ta question sur JobPilot").fill("Comment restaurer une sauvegarde ?");
    await button("Chercher").click();
    await main
      .getByText(/· version /)
      .first()
      .waitFor();
    await button("Analyser maintenant").click();
  });
  await step("ouvrir puis clôturer un incident technique", async () => {
    await open("ops");
    await button("Ouvrir un incident").click();
    await button("Clôturer").click();
    await main.getByText("Aucun incident.").waitFor();
  });
  await step("lancer le diagnostic et télécharger la sauvegarde", async () => {
    await open("settings");
    await button("Lancer le diagnostic").click();
    await main.getByText(/Dernier contrôle/).waitFor();
    const download = page.waitForEvent("download");
    await button("Sauvegarde JSON").click();
    assert.match((await download).suggestedFilename(), /^JobPilot_sauvegarde_.*\.json$/);
  });
  await step("une action refusée affiche le message du serveur", async () => {
    await open("settings");
    await panel("Analyse IA optionnelle").getByRole("button", { name: "Enregistrer la configuration" }).click();
    await toast("Fonction externe désactivée en démonstration");
    errors.length = 0; // Le navigateur signale lui-même la réponse 403 attendue.
  });
} finally {
  await browser?.close();
  const stopped = new Promise((resolve) => server.once("exit", resolve));
  server.kill();
  await stopped;
}
console.log(failed ? failed + " parcours en échec." : "Tous les parcours réussissent.");
process.exitCode = failed ? 1 : 0;
