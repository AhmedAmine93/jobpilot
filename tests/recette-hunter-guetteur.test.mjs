// Lot 04 : sites carrières, sites à ouvrir soi-même, sources du Guetteur et entreprises qui recrutent.
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { assistedSearches, careerSites } from "../lib/career-sites.mjs";
import { recruiterWatch } from "../lib/recruiter-watch.mjs";
import { SOURCE_REGISTRY } from "../lib/recruitment-tools.mjs";
import { hiringCompanies } from "../server/modules/watch/companies.mjs";
import { publicationCollector } from "../server/modules/watch/publications.mjs";

const DAY = 86400000;
const activity = { emit() {} };
const plain = { seal: JSON.stringify, unseal: JSON.parse };
const job = (n) => ({
  title: "Support N" + n,
  company: "Société Alpha",
  url: "https://carrieres.example.org/emploi/" + n,
  description: "Support applicatif et SQL, annonce fictive.",
  published: new Date().toISOString(),
});
const posting = (n) => ({
  title: "Offre",
  body: "",
  links: [],
  jsonld: [
    JSON.stringify({
      "@type": "JobPosting",
      title: job(n).title,
      hiringOrganization: { name: job(n).company },
      description: job(n).description,
      datePosted: job(n).published,
    }),
  ],
});

test("Sites carrières : une ligne par site, accord requis, sites interdits et adresses privées refusés", () => {
  const list = careerSites({
    sites: "Société Alpha | https://carrieres.example.org/jobs\n\nBêta | https://beta.example.org/",
    authorized: true,
  });
  assert.deepEqual(
    list.map((s) => s.company),
    ["Société Alpha", "Bêta"],
  );
  assert.notEqual(list[0].id, list[1].id);
  const refuse = (sites, authorized = true) =>
    assert.throws(
      () => careerSites({ sites, authorized }),
      (e) => [400, 403].includes(e.status),
    );
  refuse("Alpha | https://carrieres.example.org/jobs", false);
  for (const url of [
    "https://www.linkedin.com/company/x/jobs",
    "https://fr.indeed.com/cmp/x",
    "https://www.hellowork.com/x",
    "https://www.welcometothejungle.com/fr/companies/x",
    "http://exemple.org",
    "https://192.168.1.10/jobs",
    "https://poste.local/jobs",
  ])
    refuse("Alpha | " + url);
  refuse(Array.from({ length: 11 }, (_, i) => `S${i} | https://s${i}.example.org/`).join("\n"));
  assert.deepEqual(careerSites({ sites: "" }), [], "liste vide : plus aucun site");
});

test("Sites interdits aux robots : un lien prêt à ouvrir, jamais une source automatique", () => {
  const links = assistedSearches({ keywords: "DBA Oracle", location: "Paris" });
  assert.deepEqual(
    links.map((l) => l.id),
    ["linkedin", "indeed", "hellowork", "wttj", "apec"],
  );
  for (const { url, name } of links) {
    assert.match(decodeURIComponent(url), /DBA Oracle/);
    const { hostname } = new URL(url),
      source = SOURCE_REGISTRY.find(
        (s) => s.url && hostname.endsWith(new URL(s.url).hostname.replace(/^(www|fr)\./, "")),
      );
    assert.equal(source?.automatic, false, name + " reste interdit à la lecture automatique dans le registre");
  }
  assert.deepEqual(assistedSearches({ keywords: "  " }), []);
});

function watcherFixture({ fetchFeed = async () => [], open } = {}) {
  const db = new DatabaseSync(":memory:");
  let time = Date.parse("2026-12-30T10:00:00Z");
  const clock = () => time,
    offers = [];
  const importOffer = (rows) => {
    const fresh = rows.filter((r) => !offers.some((o) => o.url === r.url));
    offers.push(...fresh);
    return { added: fresh.length, duplicates: rows.length - fresh.length };
  };
  const watcher = recruiterWatch(db, {
    ...plain,
    activity,
    importOffer,
    accounts: { list: () => [] },
    profile: () => ({}),
    clock,
    fetchFeed,
  });
  const publications = publicationCollector(db, { watcher, activity, external: true, open, importOffer, clock });
  return { db, watcher, publications, offers, tick: (ms) => (time += ms), now: clock };
}

test("Guetteur : un flux en quota est mis en pause seul, avec son heure ; les autres sont lus", async () => {
  const asked = [];
  const x = watcherFixture({
    fetchFeed: async (url) => {
      asked.push(new URL(url).hostname);
      if (url.includes("alpha"))
        throw Object.assign(Error("Flux : HTTP 429"), { status: 429, retryAt: x.now() + 2 * DAY });
      return [
        {
          url: "https://beta.example.org/p/1",
          title: "Nous recrutons un support SQL",
          summary: "Postulez",
          published: "",
        },
      ];
    },
  });
  for (const name of ["alpha", "beta"])
    x.watcher.addFeed("p1", {
      url: `https://${name}.example.org/rss.xml`,
      company: name,
      auto: true,
      confirmAuthorized: true,
    });
  const first = await x.watcher.collect("p1");
  assert.equal(first.collected, 1);
  const alpha = first.report.find((r) => r.name.startsWith("alpha"));
  assert.deepEqual(
    [alpha.state, alpha.kind, alpha.resumeAt],
    ["paused", "quota", new Date(x.now() + 2 * DAY).toISOString()],
  );
  assert.equal(first.report.find((r) => r.name.startsWith("beta")).state, "ok");
  x.tick(DAY);
  asked.length = 0;
  const second = await x.watcher.collect("p1");
  assert.deepEqual(asked, ["beta.example.org"], "la pause est respectée au-delà des six heures habituelles");
  assert.equal(second.report.find((r) => r.name.startsWith("alpha")).state, "paused", "et elle reste affichée");
  x.db.close();
});

test("Guetteur : l'annonce structurée d'un site devient une offre sans doublon, avec sa provenance", async () => {
  const open = async () => ({
    visit: async (url) =>
      url.endsWith("/jobs")
        ? {
            title: "",
            body: "",
            jsonld: [],
            links: ["https://carrieres.example.org/emploi/1", "https://carrieres.example.org/emploi/2"],
          }
        : posting(url.at(-1)),
    close: async () => {},
  });
  const x = watcherFixture({ open });
  x.publications.add("p1", {
    platform: "careers",
    url: "https://carrieres.example.org/jobs",
    company: "Société Alpha",
    auto: true,
    authorized: true,
  });
  const r = await x.publications.collect("p1");
  assert.deepEqual([r.imported, r.collected, r.report[0].state, r.report[0].found], [2, 2, "ok", 2]);
  assert.equal(x.offers[0].source, "Guetteur · Société Alpha · Page carrières");
  assert.equal(x.watcher.scan("p1").processed, 0, "déjà des offres : plus rien à confirmer à la main");
  x.tick(DAY);
  assert.equal((await x.publications.collect("p1")).imported, 0);
  assert.equal(x.offers.length, 2);
  x.db.close();
});

test("Guetteur : refus du site affiché, et seul un geste du candidat permet de relire", async () => {
  let refuse = 403;
  const open = async () => {
    if (refuse)
      throw Object.assign(Error("Contrôle d’accès détecté. Intervention manuelle nécessaire."), { status: refuse });
    return { visit: async () => posting(1), close: async () => {} };
  };
  const x = watcherFixture({ open });
  x.publications.add("p1", {
    platform: "careers",
    url: "https://carrieres.example.org/jobs",
    company: "Alpha",
    auto: true,
    authorized: true,
  });
  const [line] = (await x.publications.collect("p1")).report;
  assert.deepEqual([line.state, line.kind, line.resumeAt], ["refused", "access", null]);
  x.tick(DAY);
  refuse = 0;
  assert.equal((await x.publications.collect("p1")).sources, 0, "pas de nouvel essai automatique pendant sept jours");
  const [{ id }] = x.publications.list("p1");
  assert.equal(x.publications.lift("p2", id), false, "un autre profil n'y touche pas");
  assert.equal(x.publications.lift("p1", id), true);
  assert.equal((await x.publications.collect("p1")).imported, 1);
  x.db.close();
});

test("Entreprises qui recrutent : provenances gardées, idées à relire, oppositions et dossiers respectés", () => {
  const at = Date.parse("2026-12-30T10:00:00Z"),
    recent = new Date(at - 2 * DAY).toISOString();
  const rows = hiringCompanies({
    clock: () => at,
    jobs: [
      {
        company: "Alpha",
        title: "Support N2",
        url: "https://a.example/1",
        published: recent,
        source: "Greenhouse · Alpha",
      },
      { company: "ALPHA ", title: "Support N3", url: "https://a.example/2", published: recent, source: "Lever" },
      { company: "Vieille", title: "X", published: new Date(at - 200 * DAY).toISOString() },
      { company: "Déjà", title: "Y", published: recent, source: "Adzuna" },
    ],
    publications: [{ company: "Bêta", state: "lead", published: recent, url: "https://b.example/p" }],
    firms: [{ name: "Cabinet", opposed: true, followedSince: recent }],
    contacts: [{ company: "alpha", blocked: false }],
    dossiers: [{ company: "déjà" }],
    wanted: "support applicatif",
  });
  assert.deepEqual(
    rows.map((r) => [r.company, r.offers, r.publications, r.contacts]),
    [
      ["Alpha", 2, 0, 1],
      ["Bêta", 0, 1, 0],
      ["Déjà", 1, 0, 0],
      ["Cabinet", 0, 0, 0],
    ].sort((a, b) => rows.findIndex((r) => r.company === a[0]) - rows.findIndex((r) => r.company === b[0])),
  );
  const by = Object.fromEntries(rows.map((r) => [r.company, r]));
  assert.deepEqual(by.Alpha.sources, ["Greenhouse · Alpha", "Lever"]);
  assert.match(by.Alpha.suggestion.reason, /Support N2/);
  assert.equal(by["Bêta"].suggestion.url, "https://b.example/p");
  assert.equal(by["Déjà"].suggestion, null, "un dossier existe déjà");
  assert.equal(by.Cabinet.suggestion, null, "opposition respectée");
});
