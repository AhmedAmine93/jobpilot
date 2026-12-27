// Centre de commandement dans un vrai navigateur : délai réel entre un événement et son affichage, arrêt confirmé,
// coupure, onglet suspendu, autre profil, clavier, thèmes et petit écran. Profils et services fictifs, rien ne sort du PC.
// Prérequis : npm run desktop:build puis npm run setup:browser
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bench, twoProfiles } from "../tests/helpers/temoins.mjs";

const { chromium } = await import("playwright");
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const axe = fs.readFileSync(path.join(root, "desktop-ui/node_modules/axe-core/axe.min.js"), "utf8");
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const cleanups = [],
  t = { after: (fn) => cleanups.unshift(fn) };
const b = bench(t);
const s = await twoProfiles(t, b, { JOBPILOT_API_PER_MINUTE: "600000" });
await s.ok("POST", "/api/agents/config", { cloudReview: true, cloudDailyLimit: 20, cloudConsent: true, minScore: 20 });

// JOBPILOT_E2E_OFFRES : même parcours avec beaucoup d'offres fictives.
const extra = Number(process.env.JOBPILOT_E2E_OFFRES || 0);
for (let i = 0; i < extra; i += 1000)
  await s.ok("POST", "/api/jobs/import", {
    jobs: Array.from({ length: Math.min(1000, extra - i) }, (_, k) => ({
      title: "Support SQL " + (i + k),
      company: "Société fictive " + ((i + k) % 400),
      category: "Support / SI",
      description: "SQL, Oracle, Linux, supervision et sauvegarde. ".repeat(8) + (i + k),
      url: "https://example.invalid/offre/" + (i + k),
    })),
  });

let failed = 0;
const step = async (name, run) => {
  try {
    const note = await run();
    console.log("ok    " + name + (note ? "\n      " + note : ""));
  } catch (error) {
    failed++;
    console.log("ÉCHEC " + name + "\n      " + error.message.split("\n").filter(Boolean).slice(0, 8).join("\n      "));
  }
};
const at = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)];
/** Processeur consommé par le serveur, en millisecondes (Linux seulement). */
const cpu = () => {
  try {
    const f = fs.readFileSync(`/proc/${s.server.pid}/stat`, "utf8").split(") ")[1].split(" ");
    return (Number(f[11]) + Number(f[12])) * 10;
  } catch {
    return null;
  }
};

const executablePath = process.env.JOBPILOT_BROWSER_TEST_EXECUTABLE;
const browser = await chromium.launch(executablePath ? { executablePath } : {});
try {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const broken = [];
  page.on("pageerror", (error) => broken.push(error.message));
  page.on("dialog", (d) => d.accept());
  let polls = 0;
  page.on("request", (r) => r.url().includes("/api/command/timeline") && polls++);
  const main = page.locator("main");
  const live = page.locator("#command-live");
  const button = (name) => main.getByRole("button", { name, exact: true });
  const open = async () => {
    await page.goto(s.server.origin + "/app/#/command");
    await page.reload();
    await live.getByText("En direct").waitFor();
  };
  /** Note l'instant où chaque ligne apparaît, vu par la page elle-même. */
  const watch = () =>
    page.evaluate(() => {
      window.seen = {};
      window.said = [];
      const note = () => {
        const now = Date.now();
        for (const row of document.querySelectorAll("[data-seq]")) (window.seen[row.dataset.seq] ??= []).push(now);
        const text = document.querySelector("#command-running [role=status]")?.textContent.trim();
        if (text && window.said.at(-1) !== text) window.said.push(text);
      };
      note();
      window.before = Object.keys(window.seen).map(Number);
      new MutationObserver(note).observe(document.querySelector("main"), {
        subtree: true,
        childList: true,
        characterData: true,
      });
    });
  const rows = () => page.locator("[data-seq]").evaluateAll((all) => all.map((r) => Number(r.dataset.seq)));
  const events = async () => (await s.ok("GET", "/api/command/timeline?limit=200")).events;
  const settled = async () => {
    for (let i = 0; i < 4000; i++) {
      const q = await s.ok("GET", "/api/queue");
      if (!q.running && !q.counts.queued) return;
      await wait(50);
    }
    throw Error("la file ne se vide pas");
  };
  const audit = async (name) => {
    await page.evaluate(axe);
    const { violations } = await page.evaluate(() =>
      window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"], resultTypes: ["violations"] }),
    );
    assert.deepEqual(
      violations
        .filter((v) => ["serious", "critical"].includes(v.impact))
        .map((v) => v.id + " " + v.nodes[0].html.slice(0, 120)),
      [],
      name,
    );
  };

  await step("S9 : délai entre un événement du serveur et son affichage, sur 100 événements au moins", async () => {
    await open();
    await watch();
    const roles = ["analyst", "skills", "performance", "mail"];
    const first = (await events()).at(-1)?.seq ?? 0;
    for (let i = 0; i < 80 && ((await events()).at(-1)?.seq ?? 0) < first + 112; i++) {
      await s.server.call("POST", "/api/queue/tasks", { body: { agent: roles[i % 4] } });
      await wait(700 + (i % 5) * 137);
    }
    await settled();
    await wait(2500);
    const { seen, before } = await page.evaluate(() => ({ seen: window.seen, before: window.before }));
    const sent = (await events()).filter((e) => !before.includes(e.seq));
    const delays = sent
      .filter((e) => seen[e.seq])
      .map((e) => seen[e.seq][0] - Date.parse(e.at))
      .sort((x, y) => x - y);
    assert.ok(sent.length >= 100, sent.length + " événements");
    assert.equal(delays.length, sent.length, "événements jamais affichés : " + (sent.length - delays.length));
    const shown = await rows();
    assert.equal(new Set(shown).size, shown.length, "ligne en double");
    assert.deepEqual(
      shown,
      [...shown].sort((x, y) => y - x),
      "ordre",
    );
    const p95 = at(delays, 0.95);
    assert.ok(p95 <= 2000, "p95 " + p95 + " ms");
    return `${sent.length} événements · p50 ${at(delays, 0.5)} ms · p95 ${p95} ms · max ${delays.at(-1)} ms · 0 doublon`;
  });

  await step("coût de l'écran ouvert, sans activité", async () => {
    if (cpu() === null) return "non mesuré sur ce système";
    const spend = async () => {
      const from = cpu();
      await wait(10000);
      return (cpu() - from) / 100;
    };
    const withView = await spend();
    await page.goto("about:blank");
    const without = await spend();
    await open();
    // Avec des milliers d'offres, le serveur range encore les alertes de l'import : mesure donnée, sans seuil.
    assert.ok(extra || withView - without < 5, withView + " % contre " + without + " %");
    return `processeur du serveur : ${withView.toFixed(1)} % d'un cœur écran ouvert, ${without.toFixed(1)} % écran fermé`;
  });

  await step("arrêt au clavier : « demandé », puis « confirmé » par le serveur, focus gardé", async () => {
    b.set({ muet: ["api.openai.com"] });
    await open();
    await watch();
    const { task } = await s.ok("POST", "/api/queue/tasks", { agent: "cv" });
    await main.getByText("Reformulation OpenAI · depuis").waitFor();
    await button("Arrêter").focus();
    await page.keyboard.press("Enter");
    await main.getByText("Arrêt confirmé par le serveur.").waitFor();
    const state = (await s.ok("GET", "/api/queue")).tasks.find((x) => x.id === task.id);
    assert.deepEqual([state.state, state.error_code], ["canceled", "stopped"]);
    assert.deepEqual(await page.evaluate(() => window.said), ["Arrêt demandé.", "Arrêt confirmé par le serveur."]);
    assert.equal(await page.evaluate(() => document.activeElement.id), "command-running");
    b.set({});
  });

  await step(
    "connexion coupée : vue déclarée périmée après deux battements, puis reprise sans trou ni doublon",
    async () => {
      await open();
      await page.route("**/api/command/timeline*", (route) => route.abort());
      const from = Date.now();
      await live.getByText("Vue périmée").waitFor();
      const late = Date.now() - from;
      assert.ok(late <= 5000, late + " ms");
      await s.ok("POST", "/api/queue/tasks", { agent: "analyst" });
      await settled();
      const last = (await events()).at(-1).seq;
      assert.ok(!(await rows()).includes(last));
      await page.unroute("**/api/command/timeline*");
      await page.locator(`[data-seq="${last}"]`).waitFor({ timeout: 20000 });
      await live.getByText("En direct").waitFor();
      const shown = await rows();
      assert.equal(new Set(shown).size, shown.length);
      assert.deepEqual(
        shown.slice(0, 10),
        Array.from({ length: 10 }, (_, i) => last - i),
        "aucun trou",
      );
      return "périmée affichée après " + late + " ms";
    },
  );

  await step("onglet suspendu : aucune lecture ; au retour, tout est rattrapé", async () => {
    await open();
    const hide = (value) =>
      page.evaluate((hidden) => {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
        document.dispatchEvent(new Event("visibilitychange"));
      }, value);
    await hide(true);
    await wait(1500);
    const n = polls;
    await s.ok("POST", "/api/queue/tasks", { agent: "skills" });
    await settled();
    await wait(4000);
    assert.equal(polls, n, "lectures onglet masqué");
    const last = (await events()).at(-1).seq;
    await hide(false);
    await page.locator(`[data-seq="${last}"]`).waitFor({ timeout: 2000 });
    const shown = await rows();
    assert.equal(new Set(shown).size, shown.length);
  });

  await step("états distincts, filtre par agent, contenus privés absents de l'écran et des réponses", async () => {
    await open();
    await main.locator('label:has-text("Agent") select').selectOption("cv");
    const roles = await page.locator("#command-timeline tbody tr td:nth-child(2)").allInnerTexts();
    assert.ok(roles.length && roles.every((r) => r.startsWith("CV Optimizer")));
    assert.match(await page.locator("#command-timeline").innerText(), /Annulée\s+arrêtée à ta demande/);
    await main.locator('label:has-text("Agent") select').selectOption("");
    const texts = [await main.innerHTML()];
    for (const url of ["/api/command", "/api/command/timeline?limit=200", "/api/queue"])
      texts.push((await s.server.call("GET", url)).text);
    assert.deepEqual(b.found(texts.join("\n")), []);
  });

  for (const theme of ["clair", "sombre"])
    await step("accessibilité avec une chronologie remplie, thème " + theme, async () => {
      if (theme === "sombre") await page.getByRole("button", { name: "Changer le thème" }).click();
      await audit(theme);
      if (process.env.JOBPILOT_CAPTURES)
        await page.screenshot({
          path: path.join(process.env.JOBPILOT_CAPTURES, "commandement-" + theme + ".png"),
          fullPage: true,
        });
      if (theme === "sombre") await page.getByRole("button", { name: "Changer le thème" }).click();
    });

  await step("petit écran : la page tient en largeur, le tableau défile seul", async () => {
    await page.setViewportSize({ width: 390, height: 800 });
    await wait(600); // Le menu finit de se ranger.
    const [content, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(content <= screen, content + " > " + screen);
    if (process.env.JOBPILOT_CAPTURES)
      await page.screenshot({ path: path.join(process.env.JOBPILOT_CAPTURES, "commandement-mobile.png") });
    await page.setViewportSize({ width: 1280, height: 900 });
  });

  await step(
    "arrêt d'urgence depuis l'écran : confirmé, plus aucune sortie, fonctions locales disponibles",
    async () => {
      b.set({ muet: ["api.openai.com"] });
      await s.ok("POST", "/api/jobs", {
        title: "DBA fictif",
        company: "Société Fictive",
        category: "Bases de données",
        description: "SQL et Oracle exigés.",
        url: "https://example.invalid/dba",
      });
      await s.ok("POST", "/api/queue/tasks", { agent: "cv" });
      await main.getByText("Reformulation OpenAI · depuis").waitFor();
      await button("Tout arrêter").click();
      await page.getByRole("status").filter({ hasText: "Arrêt confirmé : 1 tâche(s) arrêtée(s)" }).waitFor();
      const from = Date.now();
      await main.getByText(/aucun envoi n’est possible, aucune sortie/).waitFor();
      if (process.env.JOBPILOT_CAPTURES)
        await page.screenshot({ path: path.join(process.env.JOBPILOT_CAPTURES, "commandement-arret.png") });
      b.set({});
      await s.server.call("POST", "/api/agents/run", { body: { agent: "cv" } });
      await wait(1500);
      assert.deepEqual(
        b.requests().filter((r) => !r.arret && r.service !== "ollama" && r.at > from),
        [],
      );
      assert.equal((await s.server.call("POST", "/api/cv/pdf", { body: { text: "CV fictif" } })).status, 200);
      // La levée demande le mot de passe local : ce chemin est dans test-desktop.mjs.
      await s.ok("POST", "/api/emergency/release", { confirm: true });
      await button("Actualiser").click();
      await button("Tout arrêter").waitFor();
      await button("Reprendre la file").click();
      await button("Suspendre la file").waitFor();
    },
  );

  await step("autre profil activé ailleurs : la lecture s'arrête ; après rechargement, rien du premier", async () => {
    await open();
    await s.activate(s.b);
    await wait(2500);
    const n = polls;
    await wait(2500);
    assert.ok(polls - n <= 1, "lectures après la perte du profil : " + (polls - n));
    await open();
    assert.deepEqual(await rows(), []);
    await s.activate(s.a);
  });
  assert.deepEqual(broken, [], "erreurs de la page");
} finally {
  await browser.close();
  for (const fn of cleanups) await fn();
}
if (failed) {
  console.log(failed + " étape(s) en échec");
  process.exitCode = 1;
}
