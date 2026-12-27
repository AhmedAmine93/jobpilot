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
async function browserWith(authority) {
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
  return chromium.launch({ env: { ...process.env, HOME: home } });
}
const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const steps = [];
let failed = 0;
async function step(name, run) {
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
          .slice(0, 6)
          .join("\n      "),
    );
  }
}
const until = async (check, what) => {
  for (let i = 0; i < 100; i++) {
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
