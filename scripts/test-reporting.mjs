// Reporting, l'équipe et l'appel vocal dans l'interface Angular, avec un vrai Chromium et un vrai serveur.
// Le modèle est simulé (tests/fixtures/ollama-pilote.mjs) ; la voix est réelle : le micro joue une phrase de synthèse, que
// ce PC transcrit. Sans module de voix, l'appel est annoncé « non exécuté », jamais « réussi ».
// Prérequis : npm run desktop:build, npm run setup:browser et, pour l'appel, npm run setup -- voice.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { wav } from "../lib/voice.mjs";
import { startServer } from "../tests/helpers/server.mjs";

const executablePath = process.env.JOBPILOT_BROWSER_TEST_EXECUTABLE;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-reporting-"));
const model = path.join(dir, "ollama.json");
const plan = (value) => fs.writeFileSync(model, JSON.stringify(value));
plan({ reply: "D’accord." });
const s = await startServer({
  JP_OLLAMA: model,
  NODE_OPTIONS: "--import=" + pathToFileURL(path.resolve("tests/fixtures/ollama-pilote.mjs")).href,
});
let failed = 0,
  skipped = 0;
const step = async (name, run) => {
  try {
    await run();
    console.log("ok    " + name);
  } catch (e) {
    failed++;
    console.log("ÉCHEC " + name + "\n      " + String(e.message).split("\n").slice(0, 8).join("\n      "));
  }
};
const browsers = [];
/** Une page, avec le micro donné. `sound` : fichier joué une fois par le micro de Chromium. */
async function open(sound) {
  const browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    chromiumSandbox: false,
    args: [
      "--no-proxy-server",
      "--autoplay-policy=document-user-activation-required",
      ...(sound
        ? [
            "--use-fake-ui-for-media-stream",
            "--use-fake-device-for-media-stream",
            "--use-file-for-fake-audio-capture=" + sound + "%noloop",
          ]
        : []),
    ],
  });
  browsers.push(browser);
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  const errors = [];
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text() + " " + m.location().url));
  page.on("dialog", (d) => d.accept());
  await page.goto(s.origin + "/app/#/report");
  await page.getByRole("heading", { level: 1, name: "Reporting" }).waitFor();
  return { page, errors };
}
const say = async (page, text) => {
  await page.getByLabel("Message à Reporting").fill(text);
  await page.getByRole("button", { name: "Envoyer", exact: true }).click();
};
const last = (page) => page.locator(".chat-feed .bubble:not(.mine):not([aria-busy])").last();

try {
  const { profile } = (await s.call("GET", "/api/bootstrap")).data;
  await s.call("PATCH", "/api/profile", {
    body: { id: profile.id, expectedVersion: profile.version, name: "Camille Test", cv: "Support SQL et ITIL." },
  });
  const { page, errors } = await open();

  await step("premier lancement : l'accord manquant est expliqué, puis donné en un clic", async () => {
    await s.call("POST", "/api/inference/config", { body: { mode: "local", model: "gpt-oss:20b" } });
    await page.goto(s.origin + "/app/#/engine");
    const state = page.locator("#engine-state");
    await state.getByRole("button", { name: "Approuver gpt-oss:20b" }).click();
    await state.getByText("est prêt").waitFor();
  });
  await step("conversation libre : réponse au fil de l'eau, suivi, puis arrêt en cours de route", async () => {
    await page.goto(s.origin + "/app/#/report");
    plan({ reply: "Salut Camille, je suis là. On regarde quoi ensemble ?", delay: 40 });
    // Relecture lente : la question, déjà enregistrée, ne doit pas s'ajouter à celle qui est affichée.
    const slow = /\/api\/assistant\/conversations\/[^/]+$/;
    await page.route(slow, async (route) => {
      await new Promise((r) => setTimeout(r, 250));
      await route.continue();
    });
    // Tout ce qui passe à l'écran est noté : l'essai ne dépend pas d'un texte visible un cinquième de seconde.
    await page.evaluate(() => {
      window.mostMine = 0;
      window.live = [];
      const look = () => {
        window.mostMine = Math.max(window.mostMine, document.querySelectorAll(".bubble.mine").length);
        const text = document.querySelector('.bubble[aria-busy="true"]')?.innerText.trim();
        if (text && text !== window.live.at(-1)) window.live.push(text);
      };
      new MutationObserver(look).observe(document.body, { childList: true, subtree: true, characterData: true });
    });
    await say(page, "Salut, tu vas bien ?");
    await last(page).getByText("On regarde quoi ensemble").waitFor();
    const live = await page.evaluate(() => window.live);
    assert.match(live[0], /réfléchit/);
    assert.ok(
      live.some((t) => t.includes("Salut Camille") && !t.includes("On regarde quoi")),
      "le début s'affiche avant la fin : " + live.join(" / "),
    );
    assert.equal(await page.evaluate(() => window.mostMine), 1, "la question n'apparaît qu'une fois");
    await page.unroute(slow);
    await last(page).getByText("Avis du modèle").waitFor();
    plan({ reply: "Relis ta lettre à voix haute. ".repeat(60), delay: 60 });
    await say(page, "Raconte-moi tout");
    await page.locator('.bubble[aria-busy="true"]').getByText("Relis ta lettre").waitFor();
    await page.getByRole("button", { name: "Arrêter", exact: true }).click();
    await page.getByRole("button", { name: "Envoyer", exact: true }).waitFor();
  });
  await step("action demandée : exécutée, prouvée sur le serveur, affichée « Fait »", async () => {
    plan({ reply: "C’est parti." });
    await say(page, "Lance le Guetteur");
    await last(page).getByText("Fait", { exact: true }).waitFor();
    const { executions } = (await s.call("GET", "/api/executions?role=watcher")).data;
    assert.equal(executions.length, 1);
  });
  await step("action interdite : refusée, rien ne part", async () => {
    plan({ reply: "J’ai envoyé ta candidature." });
    const before = (await s.call("GET", "/api/executions")).data.executions.length;
    await say(page, "Envoie ma candidature à Alpha");
    await page.waitForFunction(() => !document.querySelector('.bubble[aria-busy="true"]'));
    assert.doesNotMatch(await last(page).innerText(), /J’ai envoyé/);
    assert.equal((await s.call("GET", "/api/executions")).data.executions.length, before);
  });
  await step("le modèle ment : rien à l'écran, à aucun moment ; l'application répond avec ses faits", async () => {
    plan({ reply: "Ton dossier est désormais chez le recruteur. Relis ta lettre au calme.", delay: 20 });
    await page.evaluate(() => (window.live = []));
    await say(page, "Où en sont mes candidatures ?");
    await last(page).getByText("Relis ta lettre au calme").waitFor();
    const seen = (await page.evaluate(() => window.live)).join(" ") + (await last(page).innerText());
    assert.doesNotMatch(seen, /chez le recruteur/);
    assert.match(seen, /Aucune candidature envoyée[\s\S]*Avis du modèle[\s\S]*Relis ta lettre au calme/);
  });
  await step("question sur l'arrêt d'urgence, puis ordre général : rien sans accord, une seule fois avec", async () => {
    await say(page, "Explique-moi ce que signifie arrêt d'urgence.");
    await last(page).getByText("coupe tout d’un coup").waitFor();
    assert.equal((await s.call("GET", "/api/emergency")).data.active, false);
    const runs = async () => (await s.call("GET", "/api/team")).data.runs.length,
      already = await runs();
    await say(page, "Lance toute l'équipe");
    const yes = last(page).getByRole("button", { name: /^Oui : Lancer toute l’équipe/ });
    await yes.waitFor();
    assert.equal((await s.call("GET", "/api/team")).data.active, false, "rien avant l'accord");
    await yes.dblclick();
    await page.getByText(/agents sur 22 sont lancés/).waitFor();
    await page.getByRole("button", { name: "Lancer toute l’équipe · fait" }).waitFor();
    assert.equal(await runs(), already + 1, "un double-clic ne lance qu'une équipe");
    await s.call("POST", "/api/team/stop", { body: { confirm: true, cancel: true } });
  });
  await step("équipe : démarrage, agents visibles un par un, fréquence, suspension, arrêt", async () => {
    await page.locator('nav [data-nav="team"]').click();
    await page.getByRole("button", { name: "Démarrer l’équipe" }).click();
    await page.getByRole("button", { name: "Mettre en pause" }).waitFor();
    assert.equal(await page.locator("[data-agent]").count(), 22);
    const hunter = page.locator('[data-agent="hunter"]');
    await hunter.getByText("Aucune source de recherche activée").waitFor();
    const antifraud = page.locator('[data-agent="antifraud"]');
    await antifraud.getByLabel("Fréquence de Anti-arnaque").selectOption("60");
    await page.waitForTimeout(400);
    await antifraud.getByRole("button", { name: "Suspendre Anti-arnaque" }).click();
    await antifraud.getByText("Suspendu", { exact: true }).waitFor();
    const agent = (await s.call("GET", "/api/team")).data.agents.find((a) => a.role === "antifraud");
    assert.deepEqual([agent.enabled, agent.everyMinutes], [false, 60]);
    await page.getByRole("button", { name: "Tout arrêter" }).click();
    await page.getByRole("button", { name: "Démarrer l’équipe" }).waitFor();
    assert.equal((await s.call("GET", "/api/team")).data.active, false);
  });
  await step("exécutions : résultat, moteur réellement utilisé et détail des étapes", async () => {
    await page.locator('nav [data-nav="executions"]').click();
    await page.getByRole("button", { name: "Détail" }).first().click();
    await page.getByRole("dialog").getByText("Réponse donnée par").waitFor();
    await page.keyboard.press("Escape");
  });
  assert.deepEqual(errors, [], "erreurs dans la console");

  const voice = (await s.call("GET", "/api/voice")).data;
  if (!voice.ready || !voice.say) {
    skipped++;
    console.log("NON EXÉCUTÉ : appel vocal, module de voix absent (" + voice.missing.join(", ") + ")");
  } else {
    await s.call("PATCH", "/api/voice", { body: { enabled: true } });
    // Deux phrases entre des silences : l'ordre, puis le « oui » que Reporting demande avant d'agir.
    let track, rate;
    for (const [text, at] of [
      ["Lance le guetteur, s'il te plaît.", 6],
      ["Oui, fais-le.", 45],
    ]) {
      const { audio } = (await s.call("POST", "/api/voice/say", { body: { text } })).data,
        spoken = Buffer.from(audio, "base64"),
        pcm = new Int16Array(spoken.buffer.slice(spoken.byteOffset + 44, spoken.byteOffset + spoken.length));
      rate = spoken.readUInt32LE(24);
      track ??= new Float32Array(rate * 120);
      pcm.forEach((v, i) => (track[rate * at + i] = v / 32768));
    }
    const sound = path.join(dir, "micro.wav");
    fs.writeFileSync(sound, wav(track, rate));
    await s.call("PATCH", "/api/voice", { body: { enabled: false } });
    plan({ reply: "Je m’en occupe tout de suite." });
    const call = await open(sound);
    const bar = call.page.getByRole("region", { name: "Appel avec Reporting" }),
      before = (await s.call("GET", "/api/executions?role=watcher")).data.executions.length;
    // En cas d'échec, dire ce que le PC a entendu : une phrase mal comprise n'est pas une phrase perdue.
    const opened = Date.now(),
      heard = [];
    call.page.on("response", async (r) => {
      if (/\/api\/voice\/(?:hear|warm)$/.test(r.url()))
        heard.push(Date.now() - opened + " ms " + r.status() + " " + (await r.text().catch(() => "")).slice(0, 120));
    });
    await step(
      "appel : micro signalé ouvert, phrase transcrite sur ce PC, action répétée puis faite sur un « oui », voix lue",
      async () => {
        await call.page.getByRole("button", { name: "Appeler", exact: true }).click();
        await bar.getByText(/Je t’écoute · micro ouvert/).waitFor({ timeout: 30000 });
        await bar
          .getByText(/guetteur/i)
          .first()
          .waitFor({ timeout: 40000 });
        await bar.getByText(/Reporting parle/).waitFor({ timeout: 40000 });
        await bar.getByText(/je le fais/).waitFor({ timeout: 40000 });
        const done = async () => (await s.call("GET", "/api/executions?role=watcher")).data.executions.length;
        assert.equal(await done(), before, "rien avant le « oui »");
        await bar.getByText(/Le Guetteur est lancé/).waitFor({ timeout: 80000 });
        assert.equal(await done(), before + 1);
        await bar.getByText(/Je t’écoute · micro ouvert/).waitFor({ timeout: 40000 });
      },
    );
    await step("appel : l'écran change, l'appel continue ; micro coupé puis rouvert", async () => {
      await call.page.locator('nav [data-nav="team"]').click();
      await bar.getByRole("button", { name: "Couper le micro" }).click();
      await bar.getByText(/Micro coupé · micro fermé/).waitFor();
      await bar.getByRole("button", { name: "Rouvrir le micro" }).click();
      await bar.getByText(/micro ouvert/).waitFor();
    });
    await step("appel : raccrocher ferme le micro et garde la transcription, pas le son", async () => {
      await bar.getByRole("button", { name: "Raccrocher" }).click();
      await bar.getByText(/Appel terminé · micro fermé/).waitFor();
      const [first] = (await s.call("GET", "/api/assistant")).data.conversations,
        { messages } = (await s.call("GET", "/api/assistant/conversations/" + first.id)).data;
      assert.deepEqual(
        messages.map((m) => m.author),
        ["candidate", "reporting", "candidate", "reporting", "call"],
      );
      assert.match(messages[0].text, /guetteur/i);
      assert.equal(messages[1].action, null, "l'ordre est d'abord répété");
      assert.equal(messages[3].action?.ok, true, JSON.stringify(messages[3]));
      const kept = fs.readdirSync(s.dir, { recursive: true }).filter((f) => /\.(wav|pcm|webm|ogg|mp3)$/i.test(f));
      assert.deepEqual(kept, []);
    });
    if (failed) console.log("      Entendu : " + (heard.join(" | ") || "rien"));
    assert.deepEqual(call.errors, [], "erreurs dans la console pendant l'appel");
  }
} finally {
  for (const browser of browsers) await browser.close();
  await s.stop();
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(
  failed
    ? failed + " étape(s) en échec"
    : "Reporting : toutes les étapes exécutées sont passées" + (skipped ? ", " + skipped + " non exécutée" : ""),
);
process.exit(failed ? 1 : 0);
