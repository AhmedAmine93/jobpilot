import { extractPosting } from "../lib/browser-search.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { activityRepository } from "../lib/activity.mjs";
import { recruiterWatch } from "../lib/recruiter-watch.mjs";
import {
  MANUAL_PLATFORMS,
  PLATFORMS,
  publicationCollector,
  withoutPersonalData,
} from "../server/modules/watch/publications.mjs";
import { firmWatch, readFirm } from "../server/modules/watch/firms.mjs";
import { startServer } from "./helpers/server.mjs";

const HOUR = 3600000;
function setup({ open, fetcher } = {}) {
  const db = new DatabaseSync(":memory:");
  let now = Date.parse("2026-12-20T10:00:00Z");
  const clock = () => now,
    activity = activityRepository(db);
  let firms;
  const watcher = recruiterWatch(db, {
    seal: JSON.stringify,
    unseal: JSON.parse,
    activity,
    importOffer: () => ({ added: 0, duplicates: 0 }),
    accounts: {},
    profile: () => ({ name: "Personne fictive" }),
    clock,
    companyOpposed: (p, company) => firms.opposed(p, company),
  });
  firms = firmWatch(db, { watcher, demo: false, fetcher, clock });
  // Le lecteur Mastodon est suspendu dans l'application : ces essais l'activent pour continuer à le vérifier.
  const publications = publicationCollector(db, {
    watcher,
    activity,
    external: true,
    open,
    clock,
    platforms: PLATFORMS,
  });
  watcher.config("p1", { keywords: "Support SQL", location: "Paris" });
  return { db, watcher, firms, publications, tick: (ms) => (now += ms) };
}
const refusedWith = (status) => async () => {
  throw Object.assign(Error("refus"), { status });
};

test("JP-313 : coordonnées et comptes de personnes retirés, le reste du texte est gardé", () => {
  const text = withoutPersonalData(
    "Nous recrutons un DBA SQL à Paris (75001), 38 000 € par an. Écris à jeanne.fictive@example.org, @jeanne@piaille.fr ou +33 6 12 34 56 78 / 06 12 34 56 78.",
  );
  assert.doesNotMatch(text, /jeanne|example\.org|12 34 56/);
  assert.match(text, /DBA SQL à Paris \(75001\), 38 000 € par an/);
});

test("JP-313 : publication d'un réseau ouvert, triée ensuite par les règles du Guetteur", async () => {
  const visits = [];
  const x = setup({
    open: async (origin, { permit }) => {
      assert.equal(origin, "https://mastodon.social");
      assert.ok(permit("https://mastodon.social/tags/supportsql"));
      assert.equal(permit("https://autre.example/tags/x"), null);
      assert.equal(permit("https://mastodon.social/@personne"), null, "aucun profil de personne visité");
      return {
        visit: async (url) => {
          visits.push(url);
          return {
            posts: [
              {
                url: "https://mastodon.social/@societe/1",
                published: "2026-12-19T10:00:00Z",
                text: "Nous recrutons : support SQL. Contact rh@example.org",
              },
              { url: "https://ailleurs.example/2", published: "", text: "Lien hors plateforme" },
            ],
          };
        },
        close: async () => {},
      };
    },
  });
  x.publications.add("p1", { platform: "mastodon", auto: false, authorized: true });
  const first = await x.publications.collect("p1");
  assert.deepEqual([first.collected, first.sources, first.report[0].state], [1, 1, "ok"]);
  assert.deepEqual(visits, ["https://mastodon.social/tags/supportsql"]);
  assert.deepEqual(x.watcher.scan("p1").leads, 1);
  const [post] = x.watcher.list("p1").publications;
  assert.doesNotMatch(JSON.stringify(post), /rh@example\.org/);
  // Six heures entre deux lectures de la même source.
  assert.equal((await x.publications.collect("p1")).sources, 0);
  x.tick(6 * HOUR);
  const second = await x.publications.collect("p1");
  assert.deepEqual([second.collected, second.sources], [0, 1], "pas de doublon");
  assert.equal((await x.publications.collect("p2")).sources, 0, "autre profil : aucune source");
});

test("JP-313 : connexion demandée ou CAPTCHA, la source s'arrête sans insister", async () => {
  let opened = 0;
  for (const [status, state, pause] of [
    [403, "acces-refuse", 7 * 24],
    [429, "trop-de-requetes", 24],
  ]) {
    const x = setup({ open: (...a) => (opened++, refusedWith(status)(...a)) });
    x.publications.add("p1", { platform: "piaille", auto: true, authorized: true });
    await x.publications.collect("p1");
    assert.equal(x.publications.list("p1")[0].lastState, state);
    const before = opened;
    x.tick((pause - 1) * HOUR);
    assert.equal(x.publications.due("p1"), false);
    await x.publications.collect("p1");
    assert.equal(opened, before, "aucune nouvelle tentative pendant la pause");
    x.tick(2 * HOUR);
    // Un quota a une fin ; un refus attend le candidat (CR15-05 : avant, la source repartait seule après sept jours).
    assert.equal(x.publications.due("p1"), status === 429);
    if (status === 403) x.publications.reopen("p1", x.publications.list("p1")[0].id, { confirm: true });
    assert.equal(x.publications.due("p1"), true);
  }
});

test("JP-313 : page carrières, offre structurée et non expirée seulement", () => {
  const doc = (job) => ({ jsonld: [JSON.stringify({ "@type": "JobPosting", ...job })] });
  const found = extractPosting(
    "https://example.com/jobs/1",
    doc({ title: "Support SQL", description: "<p>Oracle &amp; SQL</p>", datePosted: "2026-12-01" }),
    "Société fictive",
  );
  assert.equal(found.company, "Société fictive");
  assert.equal(found.title, "Support SQL");
  assert.match(found.description, /Oracle & SQL/);
  assert.equal(
    extractPosting("https://example.com/2", doc({ title: "X", description: "Y", validThrough: "2020-01-01" }), "S"),
    null,
  );
  assert.equal(
    extractPosting("https://example.com/3", { jsonld: [] }, "S"),
    null,
    "une page sans offre explicite n'est pas devinée",
  );
});

test("JP-313 : sources refusées : sans accord, adresse privée, réseau à compte, plus de dix", () => {
  const x = setup();
  const careers = { platform: "careers", company: "Société fictive", auto: false, authorized: true };
  assert.throws(() => x.publications.add("p1", { platform: "mastodon", auto: false }), /autorise/);
  for (const url of [
    "http://example.com/jobs",
    "https://127.0.0.1/jobs",
    "https://localhost/jobs",
    "https://pc.local/jobs",
    "https://example.com:8443/jobs",
    "https://u:p@example.com/jobs",
  ])
    assert.throws(() => x.publications.add("p1", { ...careers, url }), /HTTPS/, url);
  for (const url of ["https://www.linkedin.com/jobs", "https://facebook.com/x", "https://bsky.app/search"])
    assert.throws(() => x.publications.add("p1", { ...careers, url }), /à la main/, url);
  assert.ok(MANUAL_PLATFORMS.includes("LinkedIn"));
  for (let i = 0; i < 10; i++) x.publications.add("p1", { ...careers, url: "https://example.com/jobs/" + i });
  assert.throws(() => x.publications.add("p1", { ...careers, url: "https://example.com/jobs/11" }), /dix/);
});

const row = (over = {}) => ({
  siren: "123456789",
  nom_complet: "CABINET FICTIF",
  activite_principale: "78.10Z",
  etat_administratif: "A",
  statut_diffusion: "O",
  siege: { code_postal: "75001", libelle_commune: "PARIS" },
  dirigeants: [{ nom: "NOMFICTIF", prenoms: "PRENOMFICTIF", annee_de_naissance: "1970" }],
  complements: { est_entrepreneur_individuel: false },
  ...over,
});

test("JP-315 : annuaire public, organisation gardée, personnes écartées", async () => {
  const urls = [];
  const x = setup({
    fetcher: async (url, init) => {
      urls.push(new URL(url));
      assert.equal(init.redirect, "error");
      return Response.json({
        results: [
          row(),
          row({
            siren: "223456789",
            nom_complet: "PERSONNE FICTIVE",
            complements: { est_entrepreneur_individuel: true },
          }),
          row({ siren: "323456789", statut_diffusion: "P" }),
          row({ siren: "423456789", etat_administratif: "C" }),
          row({ siren: "523456789", activite_principale: "56.10A" }),
        ],
      });
    },
  });
  const { firms } = await x.firms.search({ departement: "75", query: "sql" });
  assert.deepEqual(
    firms.map((f) => f.siren),
    ["123456789"],
  );
  assert.doesNotMatch(JSON.stringify(firms), /NOMFICTIF|1970|dirigeant/i);
  assert.equal(urls[0].origin, "https://recherche-entreprises.api.gouv.fr");
  assert.equal(urls[0].searchParams.get("departement"), "75");
  await assert.rejects(x.firms.search({ departement: "75" }), /deux secondes/);
  await assert.rejects(x.firms.search({ departement: "75000" }), /Département/);
  assert.equal(readFirm(row({ complements: undefined })), null, "statut inconnu : écarté");
});

test("JP-315 : suivre un cabinet, puis s'y opposer bloque tous ses contacts, présents et futurs", async () => {
  const x = setup({ fetcher: async () => Response.json({ results: [row()] }) });
  assert.throws(() => x.firms.follow("p1", "999999999"), /Relance/);
  await x.firms.search({ departement: "75" });
  x.firms.follow("p1", "123456789");
  const contact = {
    company: "Cabinet fictif",
    role: "Chasseur de têtes",
    sourceUrl: "https://example.org/equipe",
    channel: "email",
    destination: "contact@example.org",
    confirmProfessional: true,
  };
  const { id } = x.watcher.addContact("p1", contact);
  assert.equal(x.firms.list("p1")[0].contacts, 1);
  assert.throws(() => x.firms.oppose("p1", "123456789", {}), /Confirme/);
  x.firms.oppose("p1", "123456789", { confirm: true });
  assert.equal(x.watcher.list("p1").contacts[0].blocked, true);
  assert.throws(() => x.watcher.draft("p1", id), /opposé/);
  assert.throws(() => x.watcher.addContact("p1", { ...contact, destination: "autre@example.org" }), /opposé/);
  assert.throws(() => x.firms.forget("p1", "123456789", { confirm: true }), /conservée/);
  assert.deepEqual(x.firms.list("p2"), []);
});

test("Guetteur par l'API : profil vérifié, source ajoutée puis retirée", { timeout: 90000 }, async (t) => {
  const server = await startServer();
  t.after(server.stop);
  const profileId = server.profile.id;
  const post = (op, body) => server.call("POST", "/api/watcher/" + op, { body: { profileId, ...body } });
  const suspended = await post("source", { platform: "mastodon", auto: true, authorized: true });
  assert.equal(suspended.status, 403, "conditions non relues : source suspendue");
  assert.match(suspended.data.error, /suspendue/);
  const careers = { platform: "careers", company: "Société fictive", url: "https://example.com/jobs" };
  assert.equal((await post("source", { ...careers, auto: true, authorized: true })).status, 201);
  assert.equal((await post("source", { profileId: "autre", platform: "mastodon" })).status, 409);
  const view = (await server.call("GET", "/api/watcher")).data;
  assert.equal(view.sources.length, 1);
  assert.deepEqual(
    view.platforms.map((p) => p.id),
    ["careers"],
  );
  const removed = await post("delete-source/" + view.sources[0].id, { confirm: true });
  assert.deepEqual(removed.data.sources, []);
});

test("JP-018 : une source suspendue ne s'ajoute plus, et celle qui existait déjà n'est plus jamais ouverte", async () => {
  let opened = 0;
  const x = setup({ open: async () => (opened++, { visit: async () => ({ posts: [] }), close: async () => {} }) });
  x.publications.add("p1", { platform: "piaille", auto: true, authorized: true });
  const real = publicationCollector(x.db, { watcher: x.watcher, activity: {}, external: true, open: () => opened++ });
  assert.deepEqual(await real.collect("p1"), { collected: 0, sources: 0, imported: 0, report: [] });
  assert.equal(real.due("p1"), false);
  assert.equal(opened, 0);
  assert.match(real.list("p1")[0].suspended, /conditions/);
  assert.throws(() => real.add("p1", { platform: "mastodon", auto: true, authorized: true }), /suspendue/);
});
