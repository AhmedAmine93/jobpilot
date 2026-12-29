// Recette du service navigateur avec un vrai Chromium : fenêtre visible, pause, reprise, fermeture, contrôle d'accès,
// arrêt d'urgence. Le site est fictif et servi par l'essai : aucune requête ne sort.
// Variables : JOBPILOT_BROWSER_TEST_EXECUTABLE (autre Chromium), JOBPILOT_BROWSER_TEST_HEADLESS=1 (sans écran).
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { chromium } from "playwright";
import { haltWhen, cutOutgoing } from "../lib/agent-runtime.mjs";
import { browserService, detectEngines } from "../lib/browser-service.mjs";
import { searchBrowser } from "../lib/browser-search.mjs";
import { readCareers, searchCareerSite } from "../lib/career-sites.mjs";

const headless = process.env.JOBPILOT_BROWSER_TEST_HEADLESS === "1";
const executablePath = process.env.JOBPILOT_BROWSER_TEST_EXECUTABLE;
const offer = (title, extra = {}) =>
  `<html><head><title>${title}</title><script type="application/ld+json">${JSON.stringify({
    "@type": "JobPosting",
    title,
    hiringOrganization: { name: "Société Fictive" },
    description: "Support applicatif, SQL et ITIL. Annonce fictive servie par l’essai, assez longue pour être lue.",
    jobLocation: { address: { addressLocality: "Paris", postalCode: "75001", addressCountry: "FR" } },
    employmentType: "CDI",
    datePosted: new Date().toISOString(),
    baseSalary: { currency: "EUR", value: { unitText: "YEAR", minValue: 42000, maxValue: 48000 } },
    ...extra,
  })}</script></head><body><main><h1>${title}</h1></main></body></html>`;
let guarded = false;
const pages = (url) => {
  const u = new URL(url);
  if (u.pathname === "/robots.txt") return ["text/plain", "User-agent: *\nAllow: /\n"];
  if (guarded) return ["text/html", "<title>Vérification</title><body>Vérifiez que vous êtes humain</body>"];
  if (u.pathname === "/offres/recherche")
    return [
      "text/html",
      `<title>Résultats</title><body>${[1, 2, 3].map((n) => `<a href="/offres/recherche/detail/A${n}">Offre ${n}</a>`).join("")}</body>`,
    ];
  if (u.pathname.startsWith("/offres/recherche/detail/"))
    return ["text/html", offer("Support SQL " + u.pathname.at(-1))];
  if (u.pathname === "/carrieres")
    return [
      "text/html",
      '<title>Carrières</title><body><a href="/emploi/1">Un</a><a href="/emploi/2">Deux</a><a href="/apropos">Nous</a></body>',
    ];
  if (u.pathname === "/emploi/1") return ["text/html", offer("Support N2 SQL")];
  if (u.pathname === "/emploi/2")
    return ["text/html", offer("Comptable", { description: "Comptabilité générale, annonce fictive." })];
  return ["text/html", "<title>404</title>"];
};
/** Le vrai navigateur, dont les réponses viennent de `pages` au lieu du réseau. */
const opened = [],
  browsers = [];
const launch = async (options) => {
  opened.push(options);
  const browser = await chromium.launch({
    headless: headless || options.headless,
    ...(executablePath ? { executablePath } : {}),
    chromiumSandbox: false,
    // Rien ne sort, même les services de fond de Chromium.
    args: ["--no-proxy-server", "--host-resolver-rules=MAP * ~NOTFOUND"],
  });
  browsers.push(browser);
  const context = browser.newContext.bind(browser);
  browser.newContext = async (o) => {
    const c = await context(o),
      route = c.route.bind(c);
    c.route = (pattern, handler) =>
      route(pattern, (r) => {
        r.fetch = async () => {
          const [type, body] = pages(r.request().url());
          return { status: () => 200, body: async () => Buffer.from(body), type, text: body, dispose: async () => {} };
        };
        const fulfill = r.fulfill.bind(r);
        r.fulfill = (o) =>
          o.response
            ? fulfill({ status: 200, contentType: o.response.type + "; charset=utf-8", body: o.response.text })
            : fulfill(o);
        return handler(r);
      });
    return c;
  };
  return browser;
};
const transport = async (u) => {
  const [type, body] = pages(u.href);
  return { status: 200, contentType: type + "; charset=utf-8", body: Buffer.from(body) };
};
const db = new DatabaseSync(":memory:"),
  settings = new Map(),
  engines = [{ id: "msedge", label: "Microsoft Edge", installed: true }];
const service = browserService(db, {
  get: (k, d) => settings.get(k) ?? d,
  set: (k, v) => settings.set(k, v),
  launch,
  engines,
  screen: () => true,
});
const query = { keywords: "support SQL", location: "Paris", days: 14, pages: 1 };
const open = (more = {}) =>
  service.open({
    profileId: "p1",
    agent: "hunter",
    sourceKey: "browser:francetravail",
    source: "France Travail",
    ...more,
  });
const last = () => service.list("p1")[0];
const until = async (check) => {
  for (let i = 0; i < 400; i++) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw Error("Délai dépassé : " + check + " " + JSON.stringify(last()));
};
let passed = 0;
async function step(name, work) {
  await work();
  passed++;
  console.log("OK  " + name);
}

await step("Fenêtre visible : recherche, trois fiches lues et retenues, progression suivie", async () => {
  const session = await open(),
    seen = [];
  const watch = setInterval(() => seen.push(last().kept), 20);
  const r = await searchBrowser("francetravail", query, { session, wait: async () => {} });
  clearInterval(watch);
  assert.equal(r.results.length, 3);
  assert.equal(r.results[0].salary, "42000–48000 €/an");
  assert.equal(r.results[0].contract, "CDI");
  assert.match(r.results[0].url, /candidat\.francetravail\.fr\/offres\/recherche\/detail\/A1$/);
  const s = last();
  assert.deepEqual([s.state, s.seen, s.kept, s.visible, s.engine], ["done", 3, 3, true, "Microsoft Edge"]);
  assert.equal(s.pages, 5, "règles du site, résultats et trois fiches");
  assert.ok(new Set(seen).size > 1, "la progression bouge pendant la lecture");
  assert.deepEqual(opened.at(-1), { headless: false, channel: "msedge" });
});
await step("Pause puis reprise : la lecture attend, ne perd rien et ne relit rien", async () => {
  const session = await open(),
    run = searchBrowser("francetravail", query, { session, wait: async () => {} });
  await until(() => last().pages >= 2);
  assert.equal(service.pause("p1", session.id).state, "paused");
  await new Promise((r) => setTimeout(r, 700));
  const frozen = last().pages;
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(last().pages, frozen, "aucune page pendant la pause");
  assert.equal(service.resume("p1", session.id).ended, false);
  assert.equal((await run).results.length, 3);
  assert.equal(last().pages, 5);
});
await step("Fermeture par le candidat : la session le dit, le navigateur est fermé", async () => {
  const session = await open(),
    run = searchBrowser("francetravail", query, { session, wait: () => new Promise((r) => setTimeout(r, 300)) });
  run.catch(() => {});
  await until(() => last().pages >= 2);
  await service.close("p1", session.id);
  await assert.rejects(run, (e) => e.code === "session_closed" && e.byUser === true);
  assert.deepEqual([last().state, last().reason], ["closed", "Fermée par toi."]);
  assert.equal(service.liveCount(), 0);
});
await step("Contrôle d'accès : la fenêtre attend ; le candidat agit dedans, puis la lecture reprend", async () => {
  guarded = true;
  const session = await open(),
    run = searchBrowser("francetravail", query, { session, wait: async () => {} });
  await until(() => last().state === "waiting");
  assert.deepEqual(last().actions, ["resume", "close"]);
  // Le candidat fait la vérification lui-même : ici le site l'accepte et la page se recharge.
  guarded = false;
  await browsers.at(-1).contexts()[0].pages()[0].reload();
  service.resume("p1", session.id);
  assert.equal((await run).results.length, 3);
  assert.equal(last().state, "done");
});
await step("Contrôle toujours affiché : aucune insistance, la source est bloquée et le dit", async () => {
  guarded = true;
  const session = await open(),
    run = searchBrowser("francetravail", query, { session, wait: async () => {} });
  await until(() => last().state === "waiting");
  service.resume("p1", session.id);
  await assert.rejects(run, /Contrôle d’accès/);
  assert.equal(last().state, "blocked");
  assert.deepEqual(last().actions, ["resume"], "seul le candidat peut relancer");
  assert.equal(service.resume("p1", session.id).ended, true);
  guarded = false;
});
await step("Site carrières : annonces structurées seulement, puis filtre de la recherche", async () => {
  const site = { id: "x", company: "Société Fictive", url: "https://exemple-fictif.fr/carrieres" };
  const options = { page: (u) => transport(u), resolve: async () => ["93.184.216.34"] };
  const session = await open({ agent: "watcher", sourceKey: "page:x", source: "Société Fictive" });
  const { openPublicSite } = await import("../lib/browser-search.mjs");
  const quick = (origin, o) => openPublicSite(origin, { ...o, wait: async () => {} });
  const { found } = await readCareers(site, { ...options, open: quick, session });
  session.end();
  assert.deepEqual(found.map((j) => j.title).sort(), ["Comptable", "Support N2 SQL"]);
  assert.equal(last().agent, "watcher");
  const other = await open({ sourceKey: "careers:x", source: "Société Fictive" });
  const r = await searchCareerSite(site, query, { ...options, open: quick, session: other });
  other.end();
  assert.deepEqual(
    r.results.map((j) => [j.title, j.source]),
    [["Support N2 SQL", "Société Fictive · Page carrières"]],
  );
});
await step("Arrêt d'urgence pendant une lecture : la fenêtre se ferme, la suite est refusée", async () => {
  const session = await open(),
    run = searchBrowser("francetravail", query, { session, wait: () => new Promise((r) => setTimeout(r, 300)) });
  run.catch(() => {});
  await until(() => last().pages >= 2);
  haltWhen(() => true);
  assert.equal(cutOutgoing().cut, 1);
  await assert.rejects(run);
  session.end();
  assert.equal(service.liveCount(), 0);
  await assert.rejects(
    searchBrowser("francetravail", query, { session: await open(), wait: async () => {} }),
    /Arrêt d’urgence/,
  );
  haltWhen(() => false);
});
await step("Redémarrage : une fenêtre ouverte au moment de l'arrêt est marquée interrompue", async () => {
  await open();
  const again = browserService(db, { get: (k, d) => settings.get(k) ?? d, set: () => {}, launch, engines });
  assert.equal(again.list("p1").filter((s) => !s.endedAt).length, 0);
  assert.match(again.list("p1")[0].reason, /arrêté pendant la lecture/);
  assert.throws(() => again.pause("p2", again.list("p1")[0].id), /introuvable/, "un autre profil ne la voit pas");
});
await step("Repérage : Edge et Chrome sous Windows, Chromium livré à part", async () => {
  process.env["ProgramFiles(x86)"] ??= "C:\\Program Files (x86)";
  const found = detectEngines({ platform: "win32", exists: (f) => /msedge/.test(f) });
  assert.deepEqual(
    found.map((e) => [e.id, e.installed]),
    [
      ["chrome", false],
      ["msedge", true],
      ["chromium", false],
    ],
  );
});
console.log(passed + " réussis, 0 en échec");
process.exit(0);
