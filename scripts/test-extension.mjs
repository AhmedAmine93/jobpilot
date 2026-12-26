// Extension navigateur (JP-021, JP-036) : le vrai popup dans Chromium, sur des portails fictifs servis en mémoire.
// Seule l'API `chrome` est simulée : sans clic humain sur son icône, un navigateur piloté n'ouvre pas l'accès à l'onglet.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const folder = path.join(import.meta.dirname, "../extension");
const read = (name) => fs.readFileSync(path.join(folder, name), "utf8");
const POPUP = "https://extension.exemple-fictif.fr/popup.html";
const page = (body) => ({
  contentType: "text/html; charset=utf-8",
  body: '<!doctype html><html lang="fr"><head><title>Fictif</title></head><body>' + body + "</body></html>",
});
const FORM = `<form onsubmit="window.soumis=true;return false">
  <label for="a">Prénom</label><input id="a"><label>Nom<input name="last_name"></label>
  <input type="email" autocomplete="email"><input type="tel" name="phone" value="deja saisi">
  <input type="password" name="password"><input type="text" name="salaire"><input type="text" name="email" style="display:none">
  <input type="checkbox" name="conditions"><input type="file" name="cv"><button>Envoyer</button></form>`;
const SITES = {
  "https://jobs.lever.co/fictive/1": page(
    "<header>Menu</header><main><h1>DBA Oracle fictif</h1><p>Sauvegardes et reprise.</p></main>",
  ),
  "https://jobs.lever.co/fictive/1/apply": page(FORM),
  "https://jobs.lever.co/fictive/captcha": page(FORM + '<div class="g-recaptcha"></div>'),
  "https://portail-inconnu.exemple-fictif.fr/offre": page("<h1>Hors liste</h1>"),
  "https://jobs.lever.co.exemple-fictif.fr/offre": page("<h1>Adresse trompeuse</h1>"),
  // Ce site interdit les extensions : la page fictive ne doit pas être lue.
  "https://www.linkedin.com/jobs/view/1": page("<h1>Offre fictive</h1>"),
};

const manifest = JSON.parse(read("manifest.json"));
assert.equal(manifest.manifest_version, 3);
assert.deepEqual(manifest.permissions, ["activeTab", "scripting"], "accès à l'onglet seulement, et sur clic");
for (const key of ["host_permissions", "background", "content_scripts", "externally_connectable"])
  assert.equal(manifest[key], undefined, key);
assert.doesNotMatch(read("popup.js"), /fetch\(|XMLHttpRequest|\.submit\(|\.click\(\)(?!;setTimeout)|eval\(|innerHTML/);

const executablePath = process.env.JOBPILOT_BROWSER_TEST_EXECUTABLE;
const browser = await chromium.launch({ ...(executablePath ? { executablePath } : {}), chromiumSandbox: false });
try {
  const context = await browser.newContext({ acceptDownloads: true });
  const outside = [];
  await context.route("**/*", (route) => {
    const url = route.request().url();
    if (SITES[url]) return route.fulfill(SITES[url]);
    const file = url.startsWith("https://extension.") && path.basename(new URL(url).pathname);
    if (file && fs.existsSync(path.join(folder, file)))
      return route.fulfill({
        body: read(file),
        contentType:
          { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" }[path.extname(file)] +
          "; charset=utf-8",
      });
    outside.push(url);
    return route.abort();
  });
  const site = await context.newPage(),
    popup = await context.newPage();
  await popup.exposeFunction("dansOnglet", (code, args) =>
    site.evaluate("(" + code + ")(..." + JSON.stringify(args) + ")"),
  );
  await popup.exposeFunction("adresseOnglet", () => site.url());
  await popup.addInitScript(() => {
    window.chrome = {
      tabs: { query: async () => [{ id: 7, url: await window.adresseOnglet() }] },
      scripting: { executeScript: async ({ func, args }) => [{ result: await window.dansOnglet(String(func), args) }] },
    };
  });
  const status = () => popup.locator("#status").textContent(),
    says = (text) => popup.locator("#status", { hasText: text }).waitFor({ timeout: 5000 });
  const visit = async (url) => {
    await site.goto(url);
    await popup.goto(POPUP);
  };
  const fillIn = async () => {
    await popup.locator("#consent").check();
    for (const [id, value] of Object.entries({
      first: "Élodie",
      last: "Témoin",
      email: "elodie@exemple-fictif.fr",
      phone: "+33100000000",
    }))
      await popup.locator("#" + id).fill(value);
  };

  // JP-021 : rien n'est lu sans l'accord, l'annonce est relue avant l'export, les autres sites sont refusés.
  await visit("https://jobs.lever.co/fictive/1");
  await popup.locator("#capture").click();
  await says("Confirme l'autorisation");
  assert.equal(await popup.locator("#offer").inputValue(), "");
  await popup.locator("#consent").check();
  await popup.locator("#capture").click();
  await says("Complète entreprise");
  const offer = JSON.parse(await popup.locator("#offer").inputValue());
  assert.deepEqual([offer.title, offer.company], ["DBA Oracle fictif", ""]);
  assert.match(offer.description, /Sauvegardes/);
  assert.doesNotMatch(offer.description, /Menu/);
  await popup.locator("#save").click();
  await says("Titre et entreprise requis");
  await popup.locator("#offer").fill(JSON.stringify({ ...offer, company: "Société Fictive" }));
  const [download] = await Promise.all([popup.waitForEvent("download"), popup.locator("#save").click()]);
  const [saved] = JSON.parse(fs.readFileSync(await download.path(), "utf8"));
  assert.deepEqual([saved.company, saved.url], ["Société Fictive", "https://jobs.lever.co/fictive/1"]);
  for (const url of [
    "https://portail-inconnu.exemple-fictif.fr/offre",
    "https://www.linkedin.com/jobs/view/1",
    "https://jobs.lever.co.exemple-fictif.fr/offre",
  ]) {
    await visit(url);
    await popup.locator("#consent").check();
    await popup.locator("#capture").click();
    await says("Ce site n'autorise pas");
  }
  console.log("ok - annonce lue après accord, relue, exportée ; sites hors liste refusés");

  // JP-036 : seuls les champs de contact vides et visibles, après relecture, sans jamais soumettre.
  await visit("https://jobs.lever.co/fictive/1/apply");
  await fillIn();
  await popup.locator("#preview").click();
  await popup.locator("#fields", { hasText: "familyName : Témoin" }).waitFor();
  assert.deepEqual(
    (await popup.locator("#fields").innerText()).split("\n").map((l) => l.split(" : ")[0]),
    ["givenName", "familyName", "email"],
  );
  await popup.locator("#fill").click();
  await says("confirme");
  assert.equal(await site.locator("#a").inputValue(), "", "aucune saisie avant la confirmation");
  await popup.locator("#confirm").check();
  await popup.locator("#fill").click();
  await says("3 champs complétés");
  const values = await site.evaluate(() =>
    Object.fromEntries([...document.querySelectorAll("input")].map((e, i) => [e.name || i, e.value])),
  );
  assert.deepEqual(
    [values[0], values.last_name, values.phone, values.password, values.salaire],
    ["Élodie", "Témoin", "deja saisi", "", ""],
  );
  assert.equal(
    await site.evaluate(() => document.querySelector("[name=conditions]").checked || Boolean(window.soumis)),
    false,
  );

  // Formulaire modifié entre la relecture et la saisie, puis CAPTCHA : rien n'est rempli.
  await visit("https://jobs.lever.co/fictive/1/apply");
  await fillIn();
  await popup.locator("#preview").click();
  await popup.locator("#fields", { hasText: "givenName" }).waitFor();
  await site.evaluate(() => document.querySelector("#a").remove());
  await popup.locator("#confirm").check();
  await popup.locator("#fill").click();
  await says("Formulaire ou valeurs modifiés");
  assert.equal(await site.locator("[name=last_name]").inputValue(), "");
  await visit("https://jobs.lever.co/fictive/captcha");
  await fillIn();
  await popup.locator("#preview").click();
  await says("CAPTCHA détecté");
  assert.ok(await status());
  assert.deepEqual(outside, [], "aucune demande vers un autre site");
  console.log("ok - champs de contact relus puis remplis, aucun envoi ; formulaire modifié ou protégé laissé intact");
} finally {
  await browser.close();
}
