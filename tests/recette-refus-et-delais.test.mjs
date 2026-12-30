// CR15-04 et 05 : un délai demandé est lu à un seul endroit, un refus d'accès dure jusqu'au geste du candidat.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { openPublicSite, searchBrowser } from "../lib/browser-search.mjs";
import { searchCareerSite } from "../lib/career-sites.mjs";
import { retryAfter } from "../lib/deferral.mjs";
import { franceTravailClient } from "../lib/france-travail.mjs";
import { mailAccountRepository } from "../lib/mail-accounts.mjs";
import { checkBoardReference, verificationContext, verifyJobAvailability } from "../lib/offer-health.mjs";
import { graphRequest } from "../lib/outlook.mjs";
import { providerPauses } from "../lib/provider-pauses.mjs";
import { recruiterWatch } from "../lib/recruiter-watch.mjs";
import { searchBoard, searchSources } from "../lib/sources.mjs";
import { searchAdzuna } from "../lib/watch.mjs";
import { publicationCollector } from "../server/modules/watch/publications.mjs";
import { startServer } from "./helpers/server.mjs";

const DAY = 86400000,
  HOUR = 3600000,
  NOW = Date.parse("2026-12-30T10:00:00Z");
const http = (ms) => new Date(ms).toUTCString();
/** Ce qu'un service peut écrire, et la reprise attendue : un délai valide est respecté en entier, jamais raccourci. */
const HEADERS = [
  [null, "secours"],
  ["", "secours"],
  ["bientôt", "secours"],
  ["essai 1", "secours"],
  ["1e3", "secours"],
  ["-20", "secours"],
  ["0", 60000],
  ["120", 120000],
  ["3600", HOUR],
  [String(10 * 86400), 10 * DAY],
  [String(45 * 86400), 45 * DAY],
  [http(NOW - 5 * DAY), 60000],
  [http(NOW + 2 * HOUR), 2 * HOUR],
  [http(NOW + 30 * DAY), 30 * DAY],
  ["999999999999999999999", 7 * DAY],
  ["9".repeat(400), 7 * DAY],
  ["Mon, 01 Jan 9999 00:00:00 GMT", 7 * DAY],
];

test("Délai demandé : tableau unique, valeur valide respectée même longue, valeur impossible bornée", () => {
  for (const [header, wanted] of HEADERS)
    assert.equal(
      retryAfter(header, { now: NOW, fallbackMs: HOUR }) - NOW,
      wanted === "secours" ? HOUR : wanted,
      String(header).slice(0, 40),
    );
});

const refused = (status, header) =>
  new Response("{}", { status, headers: header === null ? {} : { "Retry-After": header } });
const query = { keywords: "sql", location: "", days: 30, pages: 1 };
const board = { provider: "greenhouse", slug: "fictive", company: "Alpha" };
/** Un site sans navigateur : chaque page rend la réponse voulue. */
const launchWith = (answer) => async () => {
  let at = "";
  const page = {
    addInitScript: async () => {},
    url: () => at,
    goto: async (u) => ((at = u), answer(u)),
    evaluate: async () => ({ title: "", body: "", links: [], jsonLd: [] }),
  };
  return {
    newContext: async () => ({ routeWebSocket: async () => {}, route: async () => {}, newPage: async () => page }),
    close: async () => {},
  };
};
const answer = (status, header = null, body = "") => ({
  status: () => status,
  ok: () => status === 200,
  text: async () => body,
  headers: () => (header === null ? {} : { "retry-after": header }),
});
const robots = (then) => (u) => (u.endsWith("/robots.txt") ? answer(200, null, "User-agent: *\nAllow: /") : then(u));
const READERS = {
  "tableau d'entreprise": (h) => searchBoard(board, query, { fetcher: async () => refused(429, h) }),
  Adzuna: (h) => searchAdzuna({ appId: "a", appKey: "b" }, query, { fetcher: async () => refused(429, h) }),
  "France Travail": (h) =>
    franceTravailClient({
      credentials: () => ({ clientId: "a", clientSecret: "b" }),
      fetcher: async () => refused(429, h),
    }).search(query),
  "vérification d'une offre": async (h) => {
    const r = await checkBoardReference(
      { provider: "greenhouse", board: "fictive", externalId: "1" },
      { fetcher: async () => refused(429, h) },
    );
    throw Object.assign(Error(r.reason), { status: r.httpStatus, retryAt: r.retryAt });
  },
  navigateur: (h) =>
    searchBrowser("francetravail", query, { launch: launchWith(robots(() => answer(429, h))), wait: async () => {} }),
  "page carrières": async (h) => {
    const open = (origin, o) =>
      openPublicSite(origin, { ...o, launch: launchWith(robots(() => answer(429, h))), wait: async () => {} });
    return searchCareerSite({ company: "Alpha", url: "https://carrieres.example.org/emplois" }, query, { open });
  },
  "Microsoft Graph": (h) =>
    graphRequest(
      "/me/messages",
      {},
      { fetcher: async () => refused(429, h), token: async () => "t", sleep: async () => {} },
    ),
};
test("Tous les lecteurs rendent la même reprise, sans erreur technique, pour chaque délai possible", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  for (const [name, read] of Object.entries(READERS))
    for (const [header, wanted] of HEADERS) {
      const label = name + " · " + String(header).slice(0, 40);
      const e = await read(header).then(
        () => assert.fail(label + " : aucune erreur"),
        (e) => e,
      );
      assert.equal(e.status, 429, label + " : " + e.stack);
      const wait = e.retryAt - NOW;
      assert.ok(Number.isFinite(wait), label + " : reprise illisible");
      if (wanted === "secours") assert.ok(wait >= 60000 && wait <= DAY, label + " : " + wait);
      else assert.equal(wait, wanted, label);
    }
});

test("Délai impossible sur le vrai chemin : recherche reportée, et le candidat est prévenu", async () => {
  const db = new DatabaseSync(":memory:"),
    pauses = providerPauses(db);
  const search = (header) =>
    searchSources({ boards: [board], query, providerPause: pauses, fetcher: async () => refused(429, header) });
  const e = await search("999999999999999999999").catch((x) => x);
  assert.equal(e.code, "deferred", e.stack);
  assert.ok(e.until - Date.now() <= 7 * DAY);
  assert.match(e.message, /délai annoncé est impossible/);
  assert.match(e.message, /vérifie/i);
  assert.equal(pauses.list().length, 1);
  // Seul ce cas-là se lève à la main : un vrai quota, non.
  assert.equal(pauses.lift("greenhouse"), true);
  await search("3600").catch(() => {});
  assert.equal(pauses.lift("greenhouse"), false, "un quota normal se respecte");
  db.close();
});

test("Aucun autre fichier n'interprète Retry-After lui-même", () => {
  const files = ["lib", "server"].flatMap((dir) =>
    fs
      .readdirSync(dir, { recursive: true })
      .filter((f) => String(f).endsWith(".mjs"))
      .map((f) => path.join(dir, String(f))),
  );
  for (const file of files.filter((f) => f !== path.join("lib", "deferral.mjs")))
    for (const line of fs.readFileSync(file, "utf8").split("\n"))
      if (/headers\S*\(?\[?["'`]retry-after/i.test(line.replaceAll("?.", ".")))
        assert.match(
          line,
          /retryAfter\(|quotaReached\(|readDelay\(|retryAfter:|"retry-after": res/,
          file + " : " + line.trim().slice(0, 120),
        );
});

/** Une source, sa façon d'appeler le service, et combien d'appels sont partis. */
const SOURCES = {
  "tableau Greenhouse": (status, calls) => ({
    boards: [board],
    fetcher: async () => (calls.push(1), refused(status(), null)),
  }),
  Adzuna: (status, calls) => ({
    credentials: { appId: "a", appKey: "b" },
    fetcher: async () => (calls.push(1), refused(status(), null)),
  }),
  "France Travail": (status, calls) => ({
    franceTravail: franceTravailClient({
      credentials: () => ({ clientId: "a", clientSecret: "b" }),
      fetcher: async () => (calls.push(1), refused(status(), null)),
    }),
  }),
  "page carrières": (status, calls) => ({
    careerSites: [{ id: "s1", company: "Alpha", url: "https://carrieres.example.org/emplois" }],
    careerSearch: async () => {
      calls.push(1);
      throw Object.assign(Error("Contrôle d’accès détecté."), { status: status() });
    },
  }),
  navigateur: (status, calls) => ({
    browserSites: ["francetravail"],
    browserSearch: async () => {
      calls.push(1);
      throw Object.assign(Error("Contrôle d’accès détecté."), { status: status() });
    },
  }),
};
test("Hunter : un refus 401 ou 403 dure, même après un mois et un redémarrage, jusqu'au geste du candidat", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  for (const [name, source] of Object.entries(SOURCES))
    for (const status of [401, 403]) {
      const db = new DatabaseSync(":memory:"),
        calls = [];
      let pauses = providerPauses(db);
      const run = () => searchSources({ ...source(() => status, calls), query, providerPause: pauses }).catch((e) => e);
      const first = await run();
      assert.equal(first.code, "needs_user", name + " : " + first.stack);
      const n = calls.length;
      assert.ok(n >= 1);
      for (const later of [61 * 60000, 25 * HOUR, 8 * DAY, 30 * DAY]) {
        t.mock.timers.setTime(NOW + later);
        pauses = providerPauses(db);
        const again = await run();
        assert.equal(again.code, "needs_user", name);
        assert.equal(calls.length, n, name + " " + status + " : aucune nouvelle demande après " + later / HOUR + " h");
        assert.match(again.sources[0].error, /refus|accès|HTTP/i);
        assert.equal(again.sources[0].resumeAt, null, "aucune heure de reprise inventée");
      }
      const [held] = pauses.list();
      assert.deepEqual([held.kind, held.until], ["access", null], name);
      assert.equal(pauses.lift(held.provider), true);
      await run();
      assert.ok(calls.length > n, name + " : le candidat a vérifié, une demande repart");
      t.mock.timers.setTime(NOW);
      db.close();
    }
});

test("Hunter : un refus en cours de route est gardé aussi, avec ce qui a déjà été lu", async () => {
  const db = new DatabaseSync(":memory:"),
    pauses = providerPauses(db),
    calls = [];
  const lever = { provider: "lever", slug: "fictive", company: "Bêta" };
  const page = (from) =>
    Array.from({ length: 100 }, (_, i) => ({
      id: "l" + (from + i),
      text: "Support SQL",
      hostedUrl: "https://jobs.lever.co/fictive/l" + (from + i),
      categories: { location: "Paris, France" },
      descriptionPlain: "Support SQL fictif.",
    }));
  const fetcher = async (url) => {
    calls.push(url);
    return url.includes("skip=100") ? refused(403, null) : Response.json(page(0));
  };
  const run = () => searchSources({ boards: [lever], query: { ...query, pages: 2 }, providerPause: pauses, fetcher });
  const found = await run();
  assert.ok(found.results.length > 0, "le début de la lecture est gardé");
  assert.deepEqual([found.sources[0].state, found.sources[0].kind], ["partial", "access"]);
  const e = await run().catch((x) => x);
  assert.equal(e.code, "needs_user", "le refus tient à la recherche suivante");
  assert.equal(calls.length, 2);
  db.close();
});

test("Un tableau refusé n'arrête pas les autres entreprises du même service ; un quota, si", async () => {
  const pauses = providerPauses(new DatabaseSync(":memory:")),
    calls = [];
  const boards = [board, { ...board, slug: "autre", company: "Bêta" }];
  let status = 403;
  const fetcher = async (url) => {
    calls.push(url);
    return url.includes("/fictive/") ? refused(status, "3600") : Response.json({ jobs: [] });
  };
  const run = () => searchSources({ boards, query, providerPause: pauses, fetcher });
  await run();
  await run();
  assert.equal(calls.filter((u) => u.includes("/fictive/")).length, 1);
  assert.equal(calls.filter((u) => u.includes("/autre/")).length, 2);
  pauses.lift("greenhouse:fictive");
  status = 429;
  calls.length = 0;
  await run().catch(() => {});
  assert.equal(calls.length, 1, "quota : le service entier attend");
});

test("Vérification des offres : un accès refusé n'est pas redemandé au lot suivant", async () => {
  const pauses = providerPauses(new DatabaseSync(":memory:"));
  let calls = 0;
  const job = {
    source: "Greenhouse · Alpha",
    sourceId: "fictive:1",
    providerRef: { provider: "greenhouse", board: "fictive", externalId: "1" },
    url: "https://boards.greenhouse.io/fictive/jobs/1",
  };
  const check = () =>
    verifyJobAvailability(job, {
      boards: [board],
      fetcher: async () => (calls++, refused(403, null)),
      context: verificationContext(8, pauses),
    });
  await check();
  assert.equal(calls, 1);
  await check();
  assert.equal(calls, 1, "le refus dure entre deux lots");
  assert.equal(pauses.list()[0].kind, "access");
});

const seals = { seal: JSON.stringify, unseal: JSON.parse };
test("Guetteur, flux : un refus dure et se dit ; seule la réactivation du candidat relance une lecture", async () => {
  const db = new DatabaseSync(":memory:");
  let now = NOW,
    calls = 0,
    status = 403;
  const make = () =>
    recruiterWatch(db, {
      ...seals,
      clock: () => now,
      fetchFeed: async () => {
        calls++;
        if (status) throw Object.assign(Error("Flux : HTTP " + status), { status });
        return [];
      },
    });
  let w = make();
  const { id } = w.addFeed("p", {
    url: "https://publications.example.com/feed.xml",
    company: "Alpha",
    auto: true,
    confirmAuthorized: true,
  });
  assert.equal(w.due("p"), true);
  await w.collect("p", true);
  for (const later of [7 * HOUR, 8 * DAY, 60 * DAY]) {
    now = NOW + later;
    w = make();
    assert.equal(w.due("p"), false, "rien de prévu");
    for (const scheduled of [true, false]) {
      const { report } = await w.collect("p", scheduled);
      assert.deepEqual([report[0].state, report[0].kind, report[0].resumeAt], ["refused", "access", null]);
    }
  }
  assert.equal(calls, 1);
  assert.throws(() => w.reopenFeed("p", id, {}), { status: 400 }, "accord requis");
  assert.throws(() => w.reopenFeed("autre", id, { confirm: true }), { status: 404 }, "pas le flux d'un autre profil");
  w.reopenFeed("p", id, { confirm: true });
  status = 0;
  assert.equal(w.due("p"), true);
  assert.equal((await w.collect("p", true)).report[0].state, "ok");
  assert.equal(calls, 2);
  // Une panne n'est pas un refus : elle, elle repart seule. Et une erreur 429 sans date ne casse rien.
  now += 7 * HOUR;
  status = 500;
  assert.equal((await w.collect("p", true)).report[0].state, "failed");
  now += 7 * HOUR;
  assert.equal(w.due("p"), true);
  status = 429;
  assert.equal((await w.collect("p", true)).report[0].state, "paused");
  assert.throws(() => w.reopenFeed("p", id, { confirm: true }), { status: 409 }, "un quota se respecte");
  db.close();
});

test("Guetteur, pages publiques : même règle, après une semaine comme après un redémarrage", async () => {
  const db = new DatabaseSync(":memory:");
  let now = NOW,
    opened = 0;
  const watcher = recruiterWatch(db, { ...seals, clock: () => now });
  const make = () =>
    publicationCollector(db, {
      watcher,
      activity: { emit() {} },
      external: true,
      clock: () => now,
      resolve: async () => ["93.184.216.34"],
      open: async () => {
        opened++;
        throw Object.assign(Error("Contrôle d’accès détecté."), { status: 403 });
      },
    });
  let c = make();
  c.add("p", {
    platform: "careers",
    url: "https://carrieres.example.org/emplois",
    company: "Alpha",
    auto: true,
    authorized: true,
  });
  await c.collect("p", true);
  for (const later of [7 * HOUR, 8 * DAY, 60 * DAY]) {
    now = NOW + later;
    c = make();
    assert.equal(c.due("p"), false);
    for (const scheduled of [true, false]) {
      const { report } = await c.collect("p", scheduled);
      assert.deepEqual([report[0].state, report[0].resumeAt], ["refused", null]);
    }
  }
  assert.equal(opened, 1);
  const [source] = c.list("p");
  assert.equal(source.refused, true);
  assert.equal(c.lift("p", source.id), true);
  assert.equal(c.due("p"), true);
  await c.collect("p", true);
  assert.equal(opened, 2);
  db.close();
});

test("Messagerie : un mot de passe ou un accès refusé arrête la lecture automatique, pas la lecture à la main", async () => {
  const db = new DatabaseSync(":memory:");
  let now = NOW,
    calls = 0,
    status = 401;
  const accounts = mailAccountRepository(db, {
    ...seals,
    profiles: { requireProfile: () => ({ version: 1 }) },
    origin: "http://localhost",
    attachment: () => null,
    clock: () => now,
    fetcher: async () => {
      calls++;
      return status
        ? new Response("{}", { status })
        : Response.json({ value: [], "@odata.deltaLink": "https://graph.microsoft.com/v1.0/me/x" });
    },
  });
  const { id } = accounts.create("p", {
    provider: "outlook",
    confirm: true,
    label: "Boîte fictive",
    clientId: "12345678-1234-1234-1234-123456789012",
    auto: true,
  });
  const token = { access: "a", refresh: "r", expires: NOW + 365 * DAY };
  db.prepare("UPDATE mailbox_accounts SET token=?,identity='camille@example.com' WHERE id=?").run(
    JSON.stringify(token),
    id,
  );
  await accounts.autoSync();
  const first = calls;
  assert.ok(first >= 1);
  for (let i = 1; i < 20; i++) {
    now += 6 * 60000;
    await accounts.autoSync();
  }
  assert.equal(calls, first, "aucune nouvelle connexion avec un accès refusé");
  assert.match(accounts.list("p")[0].refused, /refus/i, "et l'écran le dit");
  status = 0;
  await accounts.sync("p", id, { confirm: true });
  const manual = calls;
  now += 6 * 60000;
  await accounts.autoSync();
  assert.ok(calls > manual, "une lecture réussie à la main réactive l'automatique");
  assert.equal(accounts.list("p")[0].refused, null);
  db.close();
});

test(
  "Écran Veille : le refus est affiché avec sa raison, et « J'ai vérifié » est le seul moyen de repartir",
  {
    timeout: 90000,
  },
  async (t) => {
    const box = fs.mkdtempSync(path.join(os.tmpdir(), "jp-refus-")),
      plan = path.join(box, "plan.json"),
      say = (next) => fs.writeFileSync(plan, JSON.stringify(next));
    say({ greenhouse: { status: 403 } });
    const s = await startServer({
      JP_FOURNISSEURS: plan,
      NODE_OPTIONS: "--import=" + pathToFileURL(path.resolve("tests/fixtures/sources-pilotees.mjs")).href,
    });
    t.after(async () => {
      await s.stop();
      fs.rmSync(box, { recursive: true, force: true });
    });
    const calls = () =>
      fs.existsSync(plan + ".appels")
        ? fs
            .readFileSync(plan + ".appels", "utf8")
            .trim()
            .split("\n")
        : [];
    await s.call("POST", "/api/watch/boards", { body: { boards: "greenhouse:fictive:Société Alpha" } });
    const { id } = (
      await s.call("POST", "/api/watch/config", { body: { keywords: "support", location: "France", days: 30 } })
    ).data;
    // Dix secondes entre deux recherches : règle de JobPilot, respectée ici pour lire le vrai motif.
    const search = async () => {
      const r = await s.call("POST", "/api/watch/search", { body: { id } });
      if (!/dix secondes/.test(r.data?.error ?? "")) return r;
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return search();
    };
    for (let i = 0; i < 2; i++) {
      const r = await search();
      assert.equal(r.status, 403, r.text);
      assert.match(r.data.error, /Société Alpha.*403/);
    }
    assert.equal(calls().length, 1);
    const [held] = (await s.call("GET", "/api/bootstrap")).data.watch.pauses;
    assert.deepEqual([held.kind, held.until, held.name], ["access", null, "Greenhouse · Société Alpha"]);
    const reopen = (body) => s.call("POST", "/api/watch/reopen", { body });
    assert.equal((await reopen({ source: held.provider })).status, 400, "accord explicite");
    assert.equal((await reopen({ source: "inconnue", confirm: true })).status, 404);
    say({ greenhouse: { titles: ["Support SQL"] } });
    assert.equal(calls().length, 1);
    assert.equal((await reopen({ source: held.provider, confirm: true })).status, 200);
    assert.equal(calls().length, 1, "réactiver ne lance rien tout seul");
    assert.equal((await search()).status, 200);
    assert.equal(calls().length, 2);
  },
);
