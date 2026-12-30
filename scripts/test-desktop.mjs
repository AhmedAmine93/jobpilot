// Parcours dans l'interface Angular (/app/), dans un vrai navigateur, sur les données fictives de la démonstration.
// Chaque action est vérifiée sur le serveur, pas seulement à l'écran.
// Prérequis : npm run desktop:build puis npm run setup:browser
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "../tests/helpers/server.mjs";

const playwright = await import("playwright");
// JOBPILOT_E2E_BROWSER : chromium (par défaut), firefox ou webkit. JOBPILOT_E2E_ONLY : étapes dont le nom contient ce texte (« | » pour plusieurs).
const engine = playwright[process.env.JOBPILOT_E2E_BROWSER || "chromium"];
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const port = Number(process.env.JOBPILOT_E2E_PORT || 4392);
const base = "http://localhost:" + port;
const menu = fs.readFileSync(path.join(root, "desktop-ui/src/app/core/menu.ts"), "utf8");
const screens = [...menu.matchAll(/^\s+id: '(\w+)'/gm)].map((m) => m[1]);

const axe = fs.readFileSync(path.join(root, "desktop-ui/node_modules/axe-core/axe.min.js"), "utf8");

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
  browser = await engine.launch(executablePath ? { executablePath } : {});
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on(
    "console",
    (message) => message.type() === "error" && errors.push(message.text() + " " + message.location().url),
  );
  let answer = "";
  const questions = [];
  let refuse = false;
  page.on("dialog", (d) => {
    questions.push(d.message() || d.type());
    if (refuse) return d.dismiss();
    return d.type() === "prompt" ? d.accept(answer) : d.accept();
  });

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
    if (process.env.JOBPILOT_E2E_ONLY && !process.env.JOBPILOT_E2E_ONLY.split("|").some((x) => name.includes(x)))
      return;
    errors.length = 0;
    try {
      await start();
      await run();
      assert.deepEqual(errors, [], "erreurs dans la console");
      console.log("ok    " + name);
    } catch (error) {
      failed++;
      console.log(
        "ÉCHEC " + name + "\n      " + error.message.split("\n").filter(Boolean).slice(0, 8).join("\n      "),
      );
    }
  };

  assert.equal(screens.length, 41, "le menu doit lister les 41 écrans");
  for (const screen of screens)
    await step("écran " + screen, async () => {
      await open(screen);
      const content = main.locator("router-outlet + *");
      for (let i = 0; i < 40 && (await content.innerText()).trim().length < 80; i++) await page.waitForTimeout(50);
      assert.ok((await content.innerText()).trim().length >= 80, "écran vide");
      assert.equal(await main.getByRole("button", { name: "Réessayer" }).count(), 0, "chargement en échec");
    });

  // Accessibilité : règles WCAG A et AA vérifiables automatiquement, défauts graves refusés.
  const audit = async (name, target = page) => {
    await target.evaluate(axe);
    const { violations } = await target.evaluate(() =>
      window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"], resultTypes: ["violations"] }),
    );
    const serious = violations.filter((v) => ["serious", "critical"].includes(v.impact));
    assert.deepEqual(
      serious.map((v) => v.id + " : " + v.nodes.length + " × " + v.nodes[0].html.slice(0, 160)),
      [],
      name,
    );
  };
  for (const theme of ["clair", "sombre"])
    await step("accessibilité des écrans, thème " + theme, async () => {
      if (theme === "sombre") await page.getByRole("button", { name: "Changer le thème" }).click();
      const problems = [];
      for (const screen of screens) {
        await open(screen);
        await audit(screen).catch((error) => problems.push(error.message.replace(/\s+/g, " ").slice(0, 700)));
      }
      if (theme === "sombre") await page.getByRole("button", { name: "Changer le thème" }).click();
      assert.equal(problems.length, 0, problems.join("\n      "));
    });
  await step("accessibilité et clavier dans une fenêtre", async () => {
    await open("jobs");
    const opener = button("DBA SQL — exemple fictif");
    await opener.focus();
    await page.keyboard.press("Enter");
    await dialog.waitFor();
    for (const tab of ["Fiche & suivi", "CV & analyse", "Candidater / relancer", "Historique"]) {
      await dialog.getByRole("tab", { name: tab }).click();
      await audit(tab);
    }
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press("Tab");
      const inside = await page.evaluate(() => !!document.activeElement.closest("[role=dialog]"));
      assert.ok(inside, "le clavier sort de la fenêtre");
    }
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    assert.equal(await opener.evaluate((e) => e === document.activeElement), true, "le focus revient au bouton");
  });

  // --- Onglets concurrents, conflits et pannes (revue A01 à A03) ---
  const second = async (run) => {
    const other = await context.newPage();
    other.on("dialog", (d) => d.accept());
    try {
      await other.goto(base + "/app/#/cv");
      await other.getByLabel("Titre").waitFor();
      await run(other);
    } finally {
      await other.close();
    }
  };
  await step("modifié dans un autre onglet : rien n’est écrasé, l’utilisateur choisit", async () => {
    await open("cv");
    await main.getByLabel("Titre").fill("Saisie du premier onglet");
    await second(async (other) => {
      await other.getByLabel("Titre").fill("Titre du second onglet");
      await other.getByRole("button", { name: "Enregistrer le CV" }).click();
      await other.getByText("CV mis à jour. Indices recalculés.").waitFor();
    });
    await button("Enregistrer le CV").click();
    await main.getByRole("alert").waitFor();
    assert.equal((await get("/api/bootstrap")).profile.headline, "Titre du second onglet");
    assert.equal(await main.getByLabel("Titre").inputValue(), "Saisie du premier onglet");
    await button("Garder ma saisie").click();
    await button("Enregistrer le CV").click();
    await toast("CV mis à jour.");
    assert.equal((await get("/api/bootstrap")).profile.headline, "Saisie du premier onglet");
    errors.length = 0; // Refus 409 attendu.
  });
  await step("profil changé dans un autre onglet : l’onglet se bloque et garde la saisie", async () => {
    const first = (await get("/api/bootstrap")).profile;
    await open("cv");
    await main.getByLabel("Titre").fill("Saisie à garder");
    await second(async (other) => {
      await other.getByRole("button", { name: "+ Nouveau profil" }).click();
      await other.getByLabel("Nom du profil *").fill("Profil concurrent");
      await other.getByRole("button", { name: "Créer le profil" }).click();
      await other.getByText("Profil CV créé.").waitFor();
    });
    await button("Enregistrer le CV").click();
    const alert = page.getByRole("alertdialog");
    await alert.getByText("« Profil concurrent »").first().waitFor();
    await audit("profil changé");
    await alert.getByRole("button", { name: /^Revenir à/ }).click();
    await alert.waitFor({ state: "detached" });
    assert.equal(await main.getByLabel("Titre").inputValue(), "Saisie à garder");
    const now = await get("/api/bootstrap");
    assert.equal(now.profile.id, first.id);
    assert.equal(now.profile.headline, first.headline, "rien n’a été écrit pendant le blocage");
    errors.length = 0; // Refus 409 attendus.
  });
  await step("quitter une saisie demande un accord, retour arrière compris", async () => {
    await open("jobs");
    await open("cv");
    await main.getByLabel("Titre").fill("Saisie non enregistrée");
    refuse = true;
    questions.length = 0;
    await page.locator('nav [data-nav="jobs"]').click();
    await page.waitForTimeout(200);
    await page.goBack();
    await page.waitForTimeout(300);
    assert.equal(questions.length, 2);
    assert.match(page.url(), /#\/cv$/);
    assert.equal(await main.getByLabel("Titre").inputValue(), "Saisie non enregistrée");
    refuse = false;
    await open("jobs");
    assert.equal(questions.length, 3);
    await open("cv");
    assert.notEqual(await main.getByLabel("Titre").inputValue(), "Saisie non enregistrée");
  });
  await step("serveur coupé : lecture réessayée, écriture jamais rejouée, saisie gardée", async () => {
    await open("cv");
    await main.getByLabel("Titre").fill("Pendant la panne");
    let writes = 0;
    await page.route("**/api/profile", (route) => {
      writes++;
      return route.abort();
    });
    await button("Enregistrer le CV").click();
    await toast("JobPilot ne répond pas");
    await page.waitForTimeout(800);
    assert.equal(writes, 1);
    assert.equal(await main.getByLabel("Titre").inputValue(), "Pendant la panne");
    await page.unroute("**/api/profile");
    await button("Enregistrer le CV").click();
    await toast("CV mis à jour.");
    errors.length = 0; // Coupure volontaire.
  });
  await step("aucune donnée du candidat dans le stockage du navigateur", async () => {
    const stored = await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]);
    assert.deepEqual(stored, ["jobpilot-theme"]);
    assert.deepEqual(await context.cookies(), []);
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
  await step("comparer le CV ciblé au CV source", async () => {
    await open("jobs");
    await button("Poste de parcours").click();
    await dialog.getByRole("tab", { name: /CV/ }).click();
    const changes = dialog.locator("jp-changes");
    await changes.locator("summary").click();
    await changes.getByText("OBJECTIF : Poste de parcours").waitFor();
    await dialog.getByLabel("CV ciblé").fill("Une seule ligne");
    await changes.getByText("Une seule ligne").waitFor();
    assert.ok((await changes.locator(".pill.rose").count()) >= 1, "les lignes retirées sont montrées");
    await page.keyboard.press("Escape");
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
    // PC lent : le deuxième clic arrive avant la fin de la réunion. Il attend son tour, il n'est pas perdu.
    const slow = "**/api/incidents/*/meeting";
    await page.route(slow, async (route) => {
      await new Promise((r) => setTimeout(r, 700));
      await route.continue();
    });
    await button("Ouvrir la réunion maintenant").click();
    await button("Simuler avec les critères actuels").click();
    await main.getByText(/Le même cas/).waitFor();
    await page.unroute(slow);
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
    assert.ok((await get("/api/bootstrap")).profiles.some((p) => p.label === "Second profil"));
  });
  await step("comparer avec le CV d’un autre profil se lit, puis se travaille en l’activant", async () => {
    const { profiles, profile } = await get("/api/bootstrap");
    const second = profiles.find((p) => p.label === "Second profil");
    await open("jobs");
    await button("Poste de parcours").click();
    await dialog.getByRole("tab", { name: /CV/ }).click();
    await button("Enregistrer cette version", dialog).waitFor();
    await dialog.locator(".list-grid > *").filter({ hasText: "Second profil" }).getByRole("button").click();
    await dialog.getByText("Tu compares avec « Second profil »").waitFor();
    assert.equal(await button("Enregistrer cette version", dialog).count(), 0);
    assert.ok(await button("CV IA ciblé", dialog).isDisabled());
    assert.equal((await get("/api/bootstrap")).profile.id, profile.id, "comparer n’active rien");
    await button("Activer ce profil", dialog).click();
    await toast("Profil activé.");
    assert.equal((await get("/api/bootstrap")).profile.id, second.id);
    await dialog.getByLabel("CV ciblé").fill("Personne fictive, CV du second profil");
    await button("Enregistrer cette version", dialog).click();
    await toast("Version enregistrée.");
    assert.equal((await get("/api/bootstrap")).versions[0].profile_id, second.id);
    await page.keyboard.press("Escape");
    // Une invitation de téléphone s'ouvre pour le profil actif, sans choix d'un autre.
    await open("mobile");
    await panel("Nouvelle invitation").getByText("Second profil").waitFor();
    await open("cv");
    const first = main.locator(".preset-card").filter({ hasText: profile.label });
    await first.getByRole("button", { name: "Activer" }).click();
    await toast("Profil activé.");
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
    await main.getByLabel("Message à Reporting").fill("Combien de candidatures cette semaine ?");
    await page.keyboard.press("Enter");
    await main.locator(".bubble.mine").waitFor();
    await main
      .locator(".bubble:not(.mine):not([aria-busy])")
      .getByText(/^Règles · /)
      .waitFor();
    const { conversations } = await get("/api/assistant");
    assert.equal((await get("/api/assistant/conversations/" + conversations[0].id)).messages.length, 2);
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
  await step("corriger un contact, exporter le carnet puis effacer", async () => {
    await open("watcher");
    const form = panel("Enregistrer un canal professionnel");
    await form.getByLabel("Entreprise").fill("Société corrigée");
    await form.getByLabel("Fonction professionnelle").fill("RH");
    await form.getByLabel("Page où le canal est publié").fill("https://example.com/rh");
    await form.getByLabel(/^Adresse unique/).fill("contact@example.com");
    await button("Enregistrer le contact").click();
    await button("Préparer un contact").first().waitFor();
    await open("contacts");
    const row = main.locator(".task-card", { hasText: "Société corrigée" });
    await button("Corriger", row).click();
    await main.getByLabel("Fonction professionnelle").fill("Directrice du recrutement");
    await button("Enregistrer la correction").click();
    await main.getByText("Directrice du recrutement").waitFor();
    const [file] = await Promise.all([page.waitForEvent("download"), button("Exporter en CSV").click()]);
    const csv = fs.readFileSync(await file.path(), "utf8");
    assert.match(csv, /"Société corrigée";"";"Directrice du recrutement"/);
    await button("Effacer", row).click();
    await main.getByText("Société corrigée").waitFor({ state: "detached" });
    // Le contact opposé, effacé lui aussi, ne laisse que l'empreinte de son canal.
    await button("Effacer").first().click();
    await main.getByText("Aucun contact enregistré.").waitFor();
    assert.deepEqual((await get("/api/watcher")).contacts, []);
  });
  await step("ajouter une page carrières, suivre un cabinet puis s'y opposer", async () => {
    await open("watcher");
    const pages = panel("Pages publiques lues par le navigateur");
    await pages.getByLabel("Où chercher").selectOption("careers");
    await pages.getByLabel("Page carrières (HTTPS)").fill("https://example.com/jobs");
    await pages.getByLabel("Entreprise recherchée").fill("Société carrières");
    await button("Ajouter cette source", pages).click();
    await button("Retirer Société carrières", pages).waitFor();
    const firms = panel("Cabinets et chasseurs");
    await firms.getByLabel("Département").fill("93");
    await button("Chercher des cabinets", firms).click();
    await button("Suivre CABINET FICTIF RECRUT", firms).click();
    await button("Ne plus contacter", firms).click();
    await firms.locator(".pill", { hasText: "Ne plus contacter" }).waitFor();
    const state = await get("/api/watcher");
    assert.deepEqual([state.sources.length, state.firms[0].opposed], [1, true]);
  });
  await step("lire l'état du moteur, changer un réglage puis revenir en arrière", async () => {
    await open("engine");
    await main.locator("#engine-state").getByText("Aucun modèle local choisi : les règles répondent.").waitFor();
    await main.locator(".pill", { hasText: "Hypothèse" }).first().waitFor();
    await panel("Modes selon la mémoire").getByText("ce PC").waitFor();
    await open("agents");
    const before = (await get("/api/agents/status")).settings.minScore;
    await main
      .getByLabel(/Score minimum|Index minimum|minimum/i)
      .first()
      .fill("55");
    await button("Enregistrer").first().click();
    await open("configuration");
    await panel("Historique des changements").getByText("Agents automatiques").first().waitFor();
    await button("Revenir à l’ancienne valeur").first().click();
    await toast("Réglage restauré.");
    assert.equal((await get("/api/agents/status")).settings.minScore, before);
  });
  for (const [label, width, height] of [
    ["téléphone", 390, 844],
    ["tablette", 820, 1180],
    ["petit portable", 1100, 700],
  ])
    await step("tous les écrans tiennent en largeur : " + label, async () => {
      const wide = [];
      try {
        await page.setViewportSize({ width, height });
        for (const screen of screens) {
          await page.evaluate((id) => (location.hash = "/" + id), screen);
          // Firefox ignore les changements d'adresse au-delà de 200 en 10 secondes : aucun humain n'y arrive, ce test si.
          await page.waitForTimeout(process.env.JOBPILOT_E2E_BROWSER === "firefox" ? 150 : 0);
          await page.locator('nav [data-nav="' + screen + '"][aria-current="page"]').waitFor({ state: "attached" });
          await main.getByText("Chargement…").first().waitFor({ state: "detached" });
          const over = await page.evaluate(() => {
            const extra = document.documentElement.scrollWidth - innerWidth;
            if (extra <= 1) return "";
            const wide = [...document.querySelectorAll("main *")].filter(
              (e) => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest(".table-wrap"),
            );
            return extra + " px : " + wide.slice(0, 3).map((e) => e.tagName + "." + e.className);
          });
          if (over) wide.push(screen + " : " + over);
        }
      } finally {
        await page.setViewportSize({ width: 1280, height: 800 });
      }
      assert.deepEqual(wide, []);
    });
  await step("barre du haut et menu : rien ne se coupe, l'entrée ouverte est visible", async () => {
    const wrong = [];
    for (const screen of screens) {
      await page.evaluate((id) => (location.hash = "/" + id), screen);
      await page.waitForTimeout(process.env.JOBPILOT_E2E_BROWSER === "firefox" ? 150 : 0);
      const active = page.locator('nav [data-nav="' + screen + '"][aria-current="page"]');
      await active.waitFor();
      const seen = await active.evaluate((e) => {
        const [item, nav] = [e.getBoundingClientRect(), e.closest("nav").getBoundingClientRect()];
        return item.top >= nav.top - 1 && item.bottom <= nav.bottom + 1;
      });
      if (!seen) wrong.push(screen + " : entrée du menu cachée");
      if ((await page.locator(".top-search").boundingBox()).height > 46)
        wrong.push(screen + " : recherche sur deux lignes");
    }
    assert.deepEqual(wrong, []);
  });
  await step("thème sombre : la salle des agents et les pastilles suivent", async () => {
    await page.getByRole("button", { name: "Changer le thème" }).click();
    try {
      const light = (locator) =>
        locator.evaluateAll(
          (all) =>
            all
              .map((e) =>
                getComputedStyle(e)
                  .backgroundColor.match(/[\d.]+/g)
                  .map(Number),
              )
              .filter(([r, g, b, a = 1]) => a > 0.5 && (r + g + b) / 3 > 160).length,
        );
      await open("room");
      await main.locator(".jr-agent").first().waitFor();
      assert.equal(await light(main.locator(".jr-overview-item,.jr-panel,.jr-agent,.jr-message,.jr-room input")), 0);
      await open("queue");
      assert.equal(await light(main.locator(".metric-icon")), 0);
    } finally {
      await page.getByRole("button", { name: "Changer le thème" }).click();
    }
  });
  await step("tout faire au clavier : menu, écran, action", async () => {
    const reach = async (target) => {
      for (let i = 0; i < 120; i++) {
        await page.keyboard.press("Tab");
        if (await target.evaluate((e) => e === document.activeElement)) return;
      }
      throw Error("Élément jamais atteint au clavier.");
    };
    await reach(page.locator('nav [data-nav="queue"]'));
    const outline = await page.evaluate(() => {
      const s = getComputedStyle(document.activeElement);
      return s.outlineStyle !== "none" || s.boxShadow !== "none";
    });
    assert.equal(outline, true, "le focus doit se voir");
    await page.keyboard.press("Enter");
    await page.locator('nav [data-nav="queue"][aria-current="page"]').waitFor();
    const refresh = main.getByRole("button").first();
    await refresh.waitFor();
    await reach(refresh);
  });
  await step("capturer une publication : lue par le Guetteur, entreprise repérée, états en français", async () => {
    await open("watcher");
    await main.getByLabel("Lien public HTTPS").fill("https://exemple.invalid/annonce");
    await main.getByLabel("Entreprise (si indiquée)").fill("Société Fictive G");
    await main
      .getByLabel("Texte public à analyser")
      .fill("Société Fictive G recrute un technicien support applicatif à Paris, en CDI. SQL et incidents.");
    await button("Ajouter à la file").click();
    await main.locator(".pill").getByText("À lire par le Guetteur").first().waitFor();
    await button("Lancer le guetteur").click();
    await main.locator("jp-companies").getByText("Société Fictive G").first().waitFor({ timeout: 20000 });
  });
  await step("aucun code interne n'apparaît à l'écran", async () => {
    const codes =
      /(?<![\w-])(?:pending|queued|running|succeeded|failed|cancell?ed|interrupted|scheduled|manual|accepted|declared|uncertain|idle|quarantine|promoted|(?:task|worker)_[a-z]+)(?![\w-])/;
    const seen = [];
    for (const screen of screens) {
      await open(screen);
      await page.waitForTimeout(250);
      const text = await main.evaluate((root) => {
        const copy = root.cloneNode(true);
        for (const x of copy.querySelectorAll("code, pre, textarea, script, style")) x.remove();
        for (const x of copy.querySelectorAll("*")) x.append(" ");
        return copy.textContent;
      });
      const found = codes.exec(text);
      if (found) seen.push(screen + " : " + text.slice(Math.max(0, found.index - 40), found.index + 30).trim());
    }
    assert.deepEqual(seen, []);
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
  await step("compagnon mobile : créer le certificat et télécharger l'autorité", async () => {
    await open("mobile");
    const box = panel("Certificat et confiance du téléphone");
    // Une machine sans réseau privé ne peut pas en créer : le bouton est alors inactif.
    if (await box.getByRole("button", { name: "Créer le certificat" }).isDisabled()) return;
    await box.getByRole("button", { name: "Créer le certificat" }).click();
    await toast("Certificat créé.");
    await box.getByText(/^https:\/\/[\d.]+:4376$/).waitFor();
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      box.getByRole("link", { name: "Télécharger l’autorité" }).click(),
    ]);
    const text = fs.readFileSync(await file.path(), "utf8");
    assert.match(text, /BEGIN CERTIFICATE/);
    assert.doesNotMatch(text, /PRIVATE/);
  });
  await step("mot de passe local : activer, refuser, confirmer, puis exporter et retirer", async () => {
    await open("security");
    const box = panel("Mot de passe local");
    await box.getByLabel(/^Nouveau mot de passe local/).fill("phrase locale fictive");
    await box.getByLabel("Répète-le").fill("phrase locale fictive");
    await button("Activer le mot de passe").click();
    await toast("Mot de passe enregistré.");
    await open("settings");
    await button("Sauvegarde JSON").click();
    const ask = page.getByRole("dialog", { name: "Mot de passe local" });
    await ask.getByLabel(/exporter toutes tes données/).fill("faux");
    await ask.getByRole("button", { name: "Continuer" }).click();
    await ask.getByRole("alert").filter({ hasText: "Mot de passe incorrect" }).waitFor();
    await audit("demande de mot de passe");
    await ask.getByLabel(/exporter toutes tes données/).fill("phrase locale fictive");
    const download = page.waitForEvent("download");
    await ask.getByRole("button", { name: "Continuer" }).click();
    assert.match((await download).suggestedFilename(), /sauvegarde/);
    await ask.waitFor({ state: "detached" });
    errors.length = 0; // Les refus 403 attendus.
    // Un nouvel onglet doit le redemander ; annuler n'exporte rien.
    await start();
    await open("settings");
    await button("Sauvegarde JSON").click();
    await ask.waitFor();
    await page.keyboard.press("Escape");
    await toast("Action annulée");
    await open("security");
    await box.getByLabel("Mot de passe actuel").fill("phrase locale fictive");
    await button("Retirer le mot de passe").click();
    await toast("Mot de passe retiré.");
    errors.length = 0;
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
  await step("limites du jour : baisser les envois autorisés, puis les relire", async () => {
    await open("workshop");
    const box = panel("Budgets et ressources des agents");
    await box.getByLabel(/^Envois par jour/).fill("7");
    await box.getByRole("button", { name: "Enregistrer les limites" }).click();
    await open("ops");
    await panel("Limites du jour").getByText("envois : 0 / 7").waitFor();
  });
  await step(
    "installation neuve : le mot de passe est choisi à la première action sensible, puis elle part",
    async () => {
      // Un vrai serveur vide, sans mode démonstration : c'est là que le mot de passe est obligatoire.
      const fresh = await startServer();
      const tab = await browser.newPage();
      try {
        tab.on("dialog", (d) => d.accept());
        await tab.goto(fresh.origin + "/app/#/settings");
        await tab.getByRole("button", { name: "Sauvegarde JSON", exact: true }).click();
        const box = tab.getByRole("dialog", { name: "Mot de passe local" });
        await box.getByRole("heading", { name: "Choisis un mot de passe local" }).waitFor();
        await audit("choix du mot de passe", tab);
        const fill = async (first, again) => {
          await box.getByLabel(/^Nécessaire pour exporter/).fill(first);
          await box.getByLabel("Répète-le").fill(again);
          await box.getByRole("button", { name: "Continuer" }).click();
        };
        await fill("phrase locale fictive", "une autre");
        await box.getByRole("alert").filter({ hasText: "différents" }).waitFor();
        await fill("qwertyuiop", "qwertyuiop");
        await box.getByRole("alert").filter({ hasText: "fuites publiques" }).waitFor();
        const download = tab.waitForEvent("download");
        await fill("phrase locale fictive", "phrase locale fictive");
        assert.match((await download).suggestedFilename(), /sauvegarde/);
        await tab.goto(fresh.origin + "/app/#/security");
        await tab.getByRole("button", { name: "Changer le mot de passe" }).waitFor();
        assert.equal(await tab.getByRole("button", { name: "Retirer le mot de passe" }).count(), 0);
        await tab.getByText("Chiffrés", { exact: true }).waitFor();
      } finally {
        await tab.close();
        await fresh.stop();
      }
    },
  );
  await step("mode support : l'espace du candidat se ferme partout, seul son mot de passe le rouvre", async () => {
    const secret = "phrase locale fictive";
    await open("security");
    const box = panel("Mot de passe local");
    await box.getByLabel(/^Nouveau mot de passe local/).fill(secret);
    await box.getByLabel("Répète-le").fill(secret);
    await button("Activer le mot de passe").click();
    await toast("Mot de passe enregistré.");
    const other = await page.context().newPage();
    await other.goto(base + "/app/#/jobs");
    await other.locator("main").getByText("exemple fictif").first().waitFor();

    await open("assist");
    await panel("Mode support")
      .getByLabel(/^Ton mot de passe local/)
      .fill(secret);
    await button("Ouvrir le mode support").click();
    await page.getByText("JobPilot · mode support").waitFor();
    for (const [tab, heading] of [
      ["Santé et incidents", "Support & exploitation"],
      ["Diagnostic et aide", "Assistance"],
      ["Journaux", "Journal d’audit"],
    ]) {
      await button(tab, page).click();
      await page.getByRole("heading", { name: heading }).waitFor();
      await page.waitForLoadState("networkidle");
      await audit("mode support, " + tab);
      assert.doesNotMatch(await page.locator("body").innerText(), /exemple fictif|Candidat fictif/, tab);
    }
    // Un onglet resté sur les offres se ferme à son premier appel : ce clic, ou la relève périodique si elle passe avant.
    await other
      .locator('[data-nav="mail"]')
      .first()
      .click({ timeout: 2000 })
      .catch(() => {});
    await other.getByText("JobPilot · mode support").waitFor();
    assert.doesNotMatch(await other.locator("body").innerText(), /exemple fictif/);
    await other.close();

    const field = page.getByLabel("Mot de passe local du candidat");
    await field.fill("faux");
    await button("Rendre JobPilot au candidat").click();
    await toast("Mot de passe incorrect.");
    await field.fill(secret);
    await button("Rendre JobPilot au candidat").click();
    await page.locator('[data-nav="security"]').first().waitFor();
    await open("security");
    await box.getByLabel("Mot de passe actuel").fill(secret);
    await button("Retirer le mot de passe").click();
    await toast("Mot de passe retiré.");
    errors.length = 0; // Les refus 403 attendus.
  });
  await step("battement : changer la cadence, puis arrêter JobPilot depuis l'écran", async () => {
    await open("ops");
    const box = panel("Battement et arrêts");
    await box.getByLabel(/^Battement/).fill("30");
    await button("Enregistrer ces réglages").click();
    await toast("Réglages du service enregistrés.");
    await box.getByText("En cours", { exact: true }).waitFor();
    const exited = new Promise((resolve) => server.once("exit", resolve));
    await button("Arrêter JobPilot").click();
    await toast("JobPilot s’arrête.");
    assert.equal(await exited, 0);
  });
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    const stopped = new Promise((resolve) => server.once("exit", resolve));
    server.kill();
    await stopped;
  }
}
console.log(failed ? failed + " parcours en échec." : "Tous les parcours réussissent.");
process.exitCode = failed ? 1 : 0;
