// Compagnon mobile dans un vrai Chromium, en HTTPS, avec l'autorité créée par JobPilot. Données fictives.
// Ce n'est pas un téléphone : Android, iOS et leurs réglages de confiance restent à essayer à la main.
// Prérequis : npm run setup:browser, et certutil (paquet libnss3-tools) sous Linux.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { wav } from "../lib/voice.mjs";
import { startServer } from "../tests/helpers/server.mjs";

const { chromium } = await import("playwright");
const work = fs.mkdtempSync(path.join(os.tmpdir(), "jp-mobile-"));
const data = path.join(work, "donnees");
fs.mkdirSync(data);
const probe = net.createServer().listen(0, "127.0.0.1");
await once(probe, "listening");
const { port } = probe.address();
await new Promise((resolve) => probe.close(resolve));

/** Profil de navigateur neuf ; l'autorité n'y est approuvée que si elle est donnée. */
async function browserWith(authority, args = []) {
  const home = fs.mkdtempSync(path.join(work, "home-")),
    store = path.join(home, ".pki", "nssdb");
  fs.mkdirSync(store, { recursive: true });
  const nss = (...args) => execFileSync("certutil", ["-d", "sql:" + store, ...args], { stdio: "ignore" });
  nss("-N", "--empty-password");
  if (authority) {
    const file = path.join(home, "autorite.crt");
    fs.writeFileSync(file, authority);
    nss("-A", "-t", "C,,", "-n", "JobPilot", "-i", file);
  }
  const executablePath = process.env.JOBPILOT_BROWSER_TEST_EXECUTABLE;
  return chromium.launch({ args, env: { ...process.env, HOME: home }, ...(executablePath ? { executablePath } : {}) });
}
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const steps = [];
let failed = 0;
async function step(name, run) {
  if (process.env.ONLY && !new RegExp(process.env.ONLY).test(name)) return;
  try {
    await run();
    steps.push(name);
    console.log("ok    " + name);
  } catch (e) {
    failed++;
    console.log(
      "ÉCHEC " +
        name +
        "\n      " +
        String(e.stack || e.message)
          .split("\n")
          .slice(0, 16)
          .join("\n      "),
    );
  }
}
const until = async (check, what, seconds = 20) => {
  for (let i = 0; i < seconds * 5; i++) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw Error("Attente dépassée : " + what);
};

let server = await startServer({ JOBPILOT_DATA: data });
const created = await server.call("POST", "/api/mobile/certificate", {
  body: { confirm: true, host: "127.0.0.1", port },
});
assert.equal(created.status, 201, created.text);
await server.stop();
const start = () => startServer({ JOBPILOT_DATA: data, JOBPILOT_MOBILE: "1" });
server = await start();
const authority = (await server.call("GET", "/api/mobile/authority")).text;
const url = "https://127.0.0.1:" + port + "/";
// Le compagnon ne montre que les offres liées au profil : une version de CV fait ce lien.
async function addJob(title) {
  const post = async (path, body) => {
    const r = await server.call("POST", path, { body });
    assert.equal(r.status, 201, r.text);
    return r.data;
  };
  await post("/api/jobs", { title, company: "Société fictive", category: "Support / SI", description: "SQL" });
  const { jobs } = (await server.call("GET", "/api/bootstrap")).data;
  const jobId = jobs.find((j) => j.title === title).id;
  await post("/api/versions", { jobId, label: "CV fictif", text: "CV fictif SQL", profileId: "principal" });
}
await addJob("Offre fictive initiale");

let trusted, stranger;
try {
  await step("sans l'autorité installée, le navigateur refuse la connexion", async () => {
    stranger = await browserWith(null);
    const page = await stranger.newPage();
    await assert.rejects(page.goto(url), /ERR_CERT_AUTHORITY_INVALID/);
  });
  trusted = await browserWith(authority);
  const context = await trusted.newContext(phone);
  const page = await context.newPage();
  page.on("dialog", (d) => d.accept());
  const text = () => page.locator("body").innerText();
  const pair = async (target, scopes) => {
    const invite = await server.call("POST", "/api/mobile/invite", {
      body: { confirm: true, profileId: server.profile.id, scopes },
    });
    assert.equal(invite.status, 201, invite.text);
    await target.getByLabel("Nom de l’appareil").fill("Téléphone fictif");
    await target.getByLabel("Code d’invitation").fill(invite.data.secret);
    await target.getByRole("button", { name: "Demander l’association" }).click();
    const code = (await target.locator(".comparison").innerText()).trim();
    const { pending } = (await server.call("GET", "/api/mobile/status")).data;
    const ok = await server.call("POST", "/api/mobile/confirm", {
      body: { confirm: true, id: pending[0].id, comparison: code },
    });
    assert.equal(ok.status, 200, ok.text);
    await target.getByText("Ton suivi en direct").waitFor({ timeout: 15000 });
  };
  await step("avec l'autorité installée : page chargée, association confirmée par le code", async () => {
    await page.goto(url);
    await pair(page, ["activity", "career", "control", "profile"]);
  });
  await step("rien de privé dans les caches, le stockage du navigateur ni un cookie lisible", async () => {
    await page.getByRole("button", { name: "Offres" }).click();
    await page.getByText("Offre fictive initiale").first().waitFor();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    const kept = await page.evaluate(async () => {
      const urls = [],
        bodies = [];
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        for (const request of await cache.keys()) {
          urls.push(new URL(request.url).pathname);
          bodies.push(await (await cache.match(request)).text());
        }
      }
      return {
        urls,
        bodies: bodies.join("\n"),
        storage: { ...localStorage, ...sessionStorage },
        cookie: document.cookie,
        databases: (await indexedDB.databases()).length,
      };
    });
    assert.ok(kept.urls.length > 5 && kept.urls.every((u) => !u.startsWith("/api/")), kept.urls.join(" "));
    assert.ok(!kept.bodies.includes("Offre fictive initiale"));
    assert.deepEqual(Object.keys(kept.storage), ["jobpilot-rotated"]);
    assert.deepEqual([kept.cookie, kept.databases], ["", 0]);
    const [cookie] = await context.cookies(url);
    assert.deepEqual([cookie.httpOnly, cookie.secure, cookie.sameSite], [true, true, "Strict"]);
  });
  await step("hors ligne : informations signalées obsolètes, aucune action gardée pour plus tard", async () => {
    await context.setOffline(true);
    await page.getByText("peut-être obsolètes").waitFor({ timeout: 15000 });
    await page.getByRole("button", { name: "Agents" }).click();
    await page.getByText("PC inaccessible").waitFor();
    assert.match(await text(), /Offre fictive initiale/);
  });
  await step("rechargement hors ligne : l'application s'ouvre sans aucune donnée", async () => {
    await page.reload();
    await page.getByRole("heading", { name: "PC inaccessible" }).waitFor();
    assert.doesNotMatch(await text(), /Offre fictive/);
  });
  await step("retour du réseau : reprise seule, informations relues sur le PC", async () => {
    await context.setOffline(false);
    await page.getByText("Ton suivi en direct").waitFor({ timeout: 15000 });
    await page.getByRole("button", { name: "Offres" }).click();
    await page.getByText("Offre fictive initiale").first().waitFor();
    await context.setOffline(true);
    await page.getByText("peut-être obsolètes").waitFor({ timeout: 15000 });
    await addJob("Offre arrivée pendant la coupure");
    await context.setOffline(false);
    await page.getByText("Offre arrivée pendant la coupure").first().waitFor({ timeout: 15000 });
    assert.equal(await page.locator("#stale").isVisible(), false);
  });
  await step("arrêt et redémarrage du PC : la session reprend sans nouvelle association", async () => {
    await server.stop();
    await page.getByText("peut-être obsolètes").waitFor({ timeout: 15000 });
    server = await start();
    await until(() => page.locator("#stale").isHidden(), "reconnexion");
    assert.match(await text(), /Offre arrivée pendant la coupure/);
  });
  await step("quinze minutes sans contact : l'écran est effacé, puis tout est relu", async () => {
    await context.setOffline(true);
    await page.getByText("peut-être obsolètes").waitFor({ timeout: 15000 });
    await page.evaluate(() => {
      const real = Date.now;
      Date.now = () => real() + 16 * 60000;
      window.restoreClock = () => (Date.now = real);
    });
    await page.getByRole("heading", { name: "PC inaccessible" }).waitFor({ timeout: 15000 });
    assert.doesNotMatch(await text(), /Offre/);
    await page.evaluate(() => window.restoreClock());
    await context.setOffline(false);
    await page.getByText("Ton suivi en direct").waitFor({ timeout: 15000 });
  });
  await step("texte non enregistré : effacé aussi à l'échéance, annoncé avant, jamais envoyé au retour", async () => {
    await page.getByRole("button", { name: "Plus" }).click();
    await page.getByRole("button", { name: "Profil" }).click();
    await page.getByLabel("Métiers / mots-clés").fill("Texte privé fictif");
    await context.setOffline(true);
    await page.getByText(/tout est effacé de ce téléphone à \d+:\d+, y compris un texte non enregistré/).waitFor();
    assert.equal(await page.getByLabel("Métiers / mots-clés").inputValue(), "Texte privé fictif");
    await page.evaluate(() => {
      const real = Date.now;
      Date.now = () => real() + 16 * 60000;
      window.restoreClock = () => (Date.now = real);
    });
    await page.getByText("Ton texte non enregistré a été effacé aussi").waitFor({ timeout: 15000 });
    const left = await page.evaluate(() => [...document.querySelectorAll("input,textarea")].map((e) => e.value));
    assert.ok(!left.includes("Texte privé fictif"));
    const writes = [];
    page.on("request", (r) => r.method() !== "GET" && writes.push(r.method() + " " + new URL(r.url()).pathname));
    await page.evaluate(() => window.restoreClock());
    await context.setOffline(false);
    await page.getByText("Ton suivi en direct").waitFor({ timeout: 15000 });
    await page.getByRole("button", { name: "Plus" }).click();
    await page.getByRole("button", { name: "Profil" }).click();
    assert.equal(await page.getByLabel("Métiers / mots-clés").inputValue(), "");
    assert.deepEqual(writes, []);
  });
  await step("ouverture : limite, refus et panne se lisent différemment, puis tout reprend", async () => {
    let status = 429;
    const answer = (route) =>
      status
        ? route.fulfill({ status, contentType: "application/json", body: '{"error":"Refus fictif"}' })
        : route.continue();
    await page.route("**/api/v1/session", answer);
    for (const [code, title, label] of [
      [429, "Le PC limite les demandes", "synchronisation limitée"],
      [403, "Le PC refuse l’accès", "Accès refusé par le PC"],
      [503, "PC inaccessible", "Hors ligne"],
    ]) {
      status = code;
      await page.reload();
      await page.getByRole("heading", { name: title }).waitFor({ timeout: 15000 });
      assert.match(await page.locator("#connection").innerText(), new RegExp(label));
      assert.equal(await page.getByLabel("Code d’invitation").count(), 0, "pas de nouvelle association demandée");
    }
    status = 0;
    await page.getByRole("button", { name: "Réessayer" }).click();
    await page.getByText("Ton suivi en direct").waitFor({ timeout: 15000 });
    await page.unroute("**/api/v1/session", answer);
  });
  // Équipe, Reporting et appel : un second appareil, avec ses propres droits.
  const voice = (await server.call("GET", "/api/voice")).data;
  let sound = null;
  if (voice.ready && voice.say) {
    await server.call("PATCH", "/api/voice", { body: { enabled: true } });
    const said = await server.call("POST", "/api/voice/say", { body: { text: "Lance le guetteur, s'il te plaît." } });
    const spoken = Buffer.from(said.data.audio, "base64"),
      rate = spoken.readUInt32LE(24),
      pcm = new Int16Array(spoken.buffer.slice(spoken.byteOffset + 44, spoken.byteOffset + spoken.length));
    const track = new Float32Array(rate * 60);
    pcm.forEach((v, n) => (track[rate * 6 + n] = v / 32768));
    sound = path.join(work, "micro.wav");
    fs.writeFileSync(sound, wav(track, rate));
  }
  const talker = await browserWith(authority, [
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
    ...(sound ? ["--use-file-for-fake-audio-capture=" + sound + "%noloop"] : []),
  ]);
  try {
    const pocket = await talker.newContext({ ...phone, viewport: { width: 440, height: 956 } }),
      tab = await pocket.newPage();
    const errors = [];
    tab.on("pageerror", (e) => errors.push(e.message));
    tab.on("dialog", (d) => d.accept());
    const every = ["activity", "career", "profile", "control", "approvals", "applications", "learning", "interview"];
    await step("nouvel appareil : équipe et Reporting accordés à part", async () => {
      await tab.goto(url);
      await pair(tab, [...every, "negotiation", "watcher", "team", "assistant"]);
      await tab.getByText(/Téléphone associé à/).waitFor();
    });
    await step("équipe : démarrage, état de chaque agent, suspension, arrêt", async () => {
      await tab.locator("#nav").getByRole("button", { name: "Équipe" }).click();
      await tab.getByRole("button", { name: "Démarrer l’équipe" }).click();
      await tab.getByRole("heading", { name: "Équipe active" }).waitFor();
      assert.equal(await tab.locator("[data-agent]").count(), 22);
      const agent = tab.locator('[data-agent="antifraud"]');
      await agent.locator("summary").click();
      await agent.getByRole("button", { name: "Suspendre" }).click();
      await agent.getByText("Suspendu", { exact: true }).waitFor();
      assert.equal(await agent.evaluate((x) => x.open), true, "la fiche ouverte le reste");
      const { agents } = (await server.call("GET", "/api/team")).data;
      assert.equal(agents.find((a) => a.role === "antifraud").enabled, false);
      await tab.getByRole("button", { name: "Tout arrêter" }).click();
      await tab.getByRole("heading", { name: "Équipe en pause" }).waitFor();
    });
    await step("Reporting par écrit : question, action faite, conversation gardée sur le PC", async () => {
      await tab.locator("#nav").getByRole("button", { name: "Reporting" }).click();
      await tab.getByLabel("Message à Reporting").fill("Lance le Guetteur");
      await tab.getByRole("button", { name: "Envoyer", exact: true }).click();
      await tab.getByText("✓ Fait : Lancer Guetteur").waitFor();
      const { conversations } = (await server.call("GET", "/api/assistant")).data;
      assert.equal(conversations[0].title, "Lance le Guetteur");
    });
    if (!sound) console.log("NON EXÉCUTÉ : appel depuis le téléphone, module de voix absent du PC");
    else {
      const bar = tab.getByRole("region", { name: "Appel avec Reporting" });
      await step(
        "appel : micro signalé, phrase transcrite sur le PC, ordre répété avant d'agir, réponse lue",
        async () => {
          const runs = async () => (await server.call("GET", "/api/executions?role=watcher")).data.executions.length,
            before = await runs();
          await tab.getByRole("button", { name: "Appeler", exact: true }).click();
          await bar.getByText(/Je t’écoute · micro ouvert/).waitFor({ timeout: 40000 });
          // La phrase est dite six secondes après l'ouverture du micro, puis transcrite par le PC, qui peut être occupé.
          let seen = "";
          await until(
            async () => /Toi : .*guetteur/i.test((seen = await bar.innerText())),
            "phrase transcrite",
            60,
          ).catch((e) => {
            throw Error(e.message + " ; affiché : " + seen.replace(/\s+/g, " "));
          });
          await bar.getByText(/Reporting parle/).waitFor({ timeout: 40000 });
          await until(async () => /je le fais/.test(await bar.innerText()), "ordre répété");
          assert.equal(await runs(), before, "rien n'est lancé sans un « oui »");
          await bar.getByText(/Je t’écoute · micro ouvert/).waitFor({ timeout: 40000 });
        },
      );
      await step("appel : coupure du réseau, l'appel reste ouvert et reprend seul", async () => {
        await pocket.setOffline(true);
        await tab.getByText("peut-être obsolètes").waitFor({ timeout: 20000 });
        assert.match(await bar.innerText(), /Raccrocher/);
        await pocket.setOffline(false);
        await until(() => tab.locator("#stale").isHidden(), "reconnexion");
        assert.match(await bar.innerText(), /micro ouvert/);
      });
      await step("appel : micro coupé, puis raccroché ; aucun son gardé", async () => {
        await bar.getByRole("button", { name: "Couper le micro" }).click();
        await bar.getByText(/micro fermé/).waitFor();
        await bar.getByRole("button", { name: "Raccrocher" }).click();
        await bar.getByText(/Appel terminé/).waitFor();
        await bar.getByRole("button", { name: "Fermer" }).click();
        assert.equal(await bar.isVisible(), false);
        const kept = fs.readdirSync(data, { recursive: true }).filter((f) => /\.(wav|pcm|webm|ogg|mp3)$/i.test(f));
        assert.deepEqual(kept, []);
      });
    }
    await step("aucun débordement horizontal, de 320 à 440 points, textes longs compris", async () => {
      const wide = [];
      for (const width of [320, 375, 390, 402, 440]) {
        await tab.setViewportSize({ width, height: 860 });
        const labels = await tab.evaluate(() =>
          [...document.querySelectorAll("#nav button")].map((b) => b.lastChild.textContent),
        );
        for (const label of [...new Set(labels)].filter((l) => l !== "Plus")) {
          const entry = tab.locator("#nav").getByRole("button", { name: label, exact: true });
          if (!(await entry.isVisible())) await tab.locator("#nav").getByRole("button", { name: "Plus" }).click();
          await entry.click();
          await tab.waitForTimeout(120);
          await tab.locator("details").evaluateAll((all) => all.forEach((x) => (x.open = true)));
          // Une adresse ou un mot très long ne doit pas élargir l'écran.
          await tab.evaluate(() =>
            document
              .querySelectorAll("main p, main strong")
              .forEach((p, i) => i < 6 && p.append(" " + "x".repeat(140))),
          );
          const over = await tab.evaluate(() => {
            const w = document.documentElement.clientWidth,
              out = [...document.querySelectorAll("body *")].filter((e) => {
                const r = e.getBoundingClientRect();
                return (
                  r.width &&
                  r.right > w + 1 &&
                  getComputedStyle(e).position !== "fixed" &&
                  !e.closest("pre, .nav-sheet, [hidden]")
                );
              });
            return document.documentElement.scrollWidth > w + 1 || out.length
              ? out.slice(0, 2).map((e) => e.tagName + "." + e.className)
              : null;
          });
          if (!over) continue;
          wide.push(width + " " + label + " : " + over.join(", "));
          await tab.reload();
          await tab.getByText("Ton suivi en direct").waitFor();
        }
      }
      assert.deepEqual(wide, []);
    });
    assert.deepEqual(errors, [], "erreurs JavaScript sur le téléphone");
  } finally {
    await talker.close();
  }
  await step("deux appareils, deux profils : aucun ne voit l'autre", async () => {
    const other = await server.call("POST", "/api/profiles", {
      body: { label: "Second profil fictif", family: "", cv: "" },
    });
    assert.ok(other.status < 300, other.text);
    const second = await trusted.newContext(phone),
      tab = await second.newPage();
    await tab.goto(url);
    const before = server.profile.id;
    server.profile.id = other.data.id;
    await pair(tab, ["activity", "profile"]);
    server.profile.id = before;
    // Une invitation se crée depuis le profil qu'elle ouvre : la suite se passe de nouveau dans le premier.
    await server.call("POST", "/api/profiles/activate", { body: { id: before } });
    assert.match(await tab.locator("body").innerText(), /Second profil fictif/);
    assert.doesNotMatch(await text(), /Second profil fictif/);
    const refused = await tab.evaluate(() => fetch("/api/v1/career").then((r) => r.status));
    assert.equal(refused, 403);
    await second.close();
  });
  await step("révocation pendant une coupure : tout disparaît au premier contact", async () => {
    await page.getByRole("button", { name: "Offres" }).click();
    await page.getByText("Offre fictive initiale").first().waitFor();
    await context.setOffline(true);
    await page.getByText("peut-être obsolètes").waitFor({ timeout: 15000 });
    for (const device of (await server.call("GET", "/api/mobile/status")).data.devices)
      await server.call("DELETE", "/api/mobile/devices/" + device.id, { body: { confirm: true } });
    await context.setOffline(false);
    await page.getByText("expiré ou a été révoquée").waitFor({ timeout: 15000 });
    assert.doesNotMatch(await text(), /Offre fictive|Offre arrivée/);
  });
  await step("déconnexion volontaire : cookie, caches et stockage effacés", async () => {
    await page.reload();
    await pair(page, ["activity", "career"]);
    await page.getByRole("button", { name: "Plus" }).click();
    await page.getByRole("button", { name: "Compte" }).click();
    await page.getByRole("button", { name: /Déconnecter|Dissocier/ }).click();
    await page.getByLabel("Code d’invitation").waitFor();
    assert.deepEqual(await context.cookies(url), []);
    assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), []);
  });
} finally {
  await trusted?.close();
  await stranger?.close();
  await server.stop();
  fs.rmSync(work, { recursive: true, force: true });
}
console.log(failed ? failed + " parcours mobile en échec." : steps.length + " parcours mobiles réussis dans Chromium.");
process.exitCode = failed ? 1 : 0;
