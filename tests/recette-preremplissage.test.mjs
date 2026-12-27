// Recette JP-149 : préremplissage d'un portail. Pages et personne fictives, aucun réseau.
import test from "node:test";
import assert from "node:assert/strict";
import { cutOutgoing } from "../lib/agent-runtime.mjs";
import { mapFields, portalOf, sameSite } from "../lib/form-prefill.mjs";
import { applicationPrefill } from "../server/modules/applications/prefill.mjs";

const field = (label, extra = {}) => ({
  index: 0,
  label,
  type: "text",
  required: false,
  accept: "",
  options: [],
  ...extra,
});
const person = {
  name: "Marie Fictive",
  email: "marie@example.invalid",
  phone: "06 00 00 00 00",
  city: "Paris",
  links: ["https://www.linkedin.com/in/marie-fictive"],
};
const snapshot = {
  body: "Lettre validée",
  answers: [{ question: "Disponibilité", answer: "Immédiate" }],
  customQuestions: [
    { question: "Années d’expérience SQL ?", answer: "4" },
    { question: "Télétravail", answer: "Hybride" },
  ],
};
const map = (...fields) =>
  mapFields(
    fields.map((f, index) => ({ ...f, index })),
    { person, dossier: snapshot },
  );

test("JP-149 : portails connus seulement, en HTTPS, sans identifiants ni sous-domaine trompeur", () => {
  assert.equal(
    portalOf("https://boards.greenhouse.io/fictif/jobs/1?gh_src=x").url,
    "https://boards.greenhouse.io/fictif/jobs/1",
  );
  assert.equal(portalOf("https://jobs.lever.co/fictif/abc/apply").id, "lever");
  for (const url of [
    "http://boards.greenhouse.io/x",
    "https://boards.greenhouse.io.example.com/x",
    "https://u:p@jobs.lever.co/x",
    "https://jobs.lever.co:8443/x",
    "https://www.linkedin.com/jobs/1",
    "javascript:alert(1)",
  ])
    assert.equal(portalOf(url), null, url);
  const { site } = portalOf("https://jobs.lever.co/x");
  assert.deepEqual(
    ["https://cdn.lever.co/a.js", "https://evil-lever.co/a", "https://lever.co.evil.example/"].map((u) =>
      sameSite({ site }, u),
    ),
    [true, false, false],
  );
});

test("JP-149 : seules les valeurs validées sont proposées, le reste reste vide avec sa raison", () => {
  const rows = map(
    field("Prénom", { required: true }),
    field("Nom", { required: true }),
    field("Adresse e-mail", { type: "email" }),
    field("LinkedIn Profile"),
    field("CV", { type: "file", accept: ".pdf,.doc" }),
    field("Lettre de motivation", { type: "textarea" }),
    field("Années d'expérience SQL ?"),
    field("Télétravail", { type: "select", options: ["Sur site", "Hybride"] }),
    field("Prétentions salariales", { required: true }),
  );
  assert.deepEqual(
    rows.map((r) => r.value),
    ["Marie", "Fictive", person.email, person.links[0], "CV-JobPilot.pdf", "Lettre validée", "4", "Hybride", ""],
  );
  assert.match(rows.at(-1).reason, /à compléter toi-même/);
});

test("JP-149 : questions personnelles, engagements et cases jamais remplis", () => {
  const labels = [
    "Genre",
    "Are you a protected veteran?",
    "Situation de handicap (RQTH)",
    "Race / Ethnicity",
    "Date de naissance",
    "J'accepte la politique de confidentialité",
    "Will you now or in the future require visa sponsorship?",
  ];
  for (const row of map(...labels.map((l) => field(l, { required: true })))) {
    assert.equal(row.value, "", row.label);
    assert.match(row.reason, /personnelle/);
  }
  assert.equal(map(field("Disponibilité", { type: "checkbox" }))[0].value, "");
  assert.equal(map(field("Télétravail", { type: "select", options: ["Oui", "Non"] }))[0].value, "");
  assert.equal(map(field("Portfolio", { type: "file" }))[0].value, "");
});

function setup() {
  let now = 1e12,
    form = { forms: 1, captcha: true, fields: [field("Prénom"), field("Prétentions", { index: 1, required: true })] },
    stopped = false,
    dossier = { id: "d1", profileId: "p1", revision: 1, digest: "a", state: "approved", stale: false, snapshot };
  const opened = [],
    acts = [];
  const launch = async (options) => {
    const page = {
      goto: async () => ({ ok: () => true }),
      url: () => "https://jobs.lever.co/x",
      waitForSelector: async () => {},
      evaluate: async () => structuredClone(form),
      locator: () => ({ fill: async (v) => (page.value = v), inputValue: async () => page.value }),
    };
    const browser = { options, closed: false, close: async () => (browser.closed = true) };
    browser.newContext = async () => ({
      routeWebSocket: async () => {},
      route: async (_, handler) => (browser.handler = handler),
      newPage: async () => page,
    });
    opened.push(browser);
    return browser;
  };
  const prefill = applicationPrefill({
    applications: { detail: () => dossier, pdf: () => Buffer.from("%PDF-") },
    profiles: { requireProfile: () => ({ name: person.name, location: "Paris", cv: person.email }) },
    guard: {
      assertExternal() {
        if (stopped) throw Object.assign(Error("Arrêt d’urgence actif"), { status: 423 });
      },
    },
    audit: { act: (a) => acts.push(a) },
    launch,
    clock: () => now,
  });
  const send = async (browser, method, url) => {
    let result;
    await browser.handler({
      request: () => ({ method: () => method, url: () => url }),
      continue: async () => (result = "passe"),
      abort: async () => (result = "bloqué"),
    });
    return result;
  };
  return {
    prefill,
    opened,
    acts,
    send,
    tick: (ms) => (now += ms),
    change: (v) => (dossier = { ...dossier, ...v }),
    changeForm: (f) => (form = { ...form, fields: f }),
    stop: () => (stopped = true),
  };
}
const URL_ = "https://jobs.lever.co/x",
  look = { url: URL_, authorized: true };

test("JP-149 : aperçu, remplissage visible, puis déblocage : le réseau ne s'ouvre qu'au dernier accord", async () => {
  const x = setup();
  await assert.rejects(x.prefill.preview("d1", { url: URL_ }), /Confirme/);
  const plan = await x.prefill.preview("d1", look);
  assert.deepEqual([x.opened[0].options.headless, x.opened[0].closed], [true, true]);
  await assert.rejects(x.prefill.fill("d1", { digest: plan.digest }), /Aperçu/);
  const filled = await x.prefill.fill("d1", { digest: plan.digest, confirm: true });
  const window = x.opened[1];
  assert.equal(window.options.headless, false, "le candidat voit la fenêtre");
  assert.deepEqual([filled.toComplete, filled.captcha, filled.released], [["Prétentions"], true, false]);
  assert.equal(await x.send(window, "GET", "https://cdn.lever.co/a.css"), "passe");
  for (const [method, url] of [
    ["POST", URL_],
    ["GET", "https://mouchard.example/?v=Marie"],
    ["PUT", URL_],
  ])
    assert.equal(await x.send(window, method, url), "bloqué", method + url);
  assert.equal(x.prefill.status("d1").blockedRequests, 3);
  assert.throws(() => x.prefill.release("d1", {}), /relu/);
  assert.equal(x.prefill.release("d1", { confirm: true }).released, true);
  assert.equal(await x.send(window, "POST", URL_), "passe");
  assert.deepEqual(x.acts, ["application.prefill.filled", "application.prefill.released"]);
  await x.prefill.close();
  assert.deepEqual([window.closed, x.prefill.status("d1").open], [true, false]);
  await assert.rejects(
    x.prefill.fill("d1", { digest: plan.digest, confirm: true }),
    /périmé/,
    "un accord ne sert qu'une fois",
  );
});

test("JP-149 : formulaire changé, dossier modifié, aperçu périmé ou arrêt d'urgence : rien n'est rempli ni débloqué", async () => {
  let x = setup(),
    plan = await x.prefill.preview("d1", look);
  x.changeForm([field("Prénom"), field("Numéro de sécurité sociale", { index: 1 })]);
  await assert.rejects(x.prefill.fill("d1", { digest: plan.digest, confirm: true }), /a changé/);
  assert.ok(x.opened.every((b) => b.closed));
  x = setup();
  plan = await x.prefill.preview("d1", look);
  x.tick(11 * 60000);
  await assert.rejects(x.prefill.fill("d1", { digest: plan.digest, confirm: true }), /périmé/);
  x = setup();
  plan = await x.prefill.preview("d1", look);
  await x.prefill.fill("d1", { digest: plan.digest, confirm: true });
  x.change({ digest: "b", revision: 2 });
  assert.throws(() => x.prefill.release("d1", { confirm: true }), /a changé/);
  x.change({ digest: "a", revision: 1 });
  x.stop();
  assert.throws(() => x.prefill.release("d1", { confirm: true }), /urgence/);
  await x.prefill.close();
  x = setup();
  x.change({ stale: true });
  await assert.rejects(x.prefill.preview("d1", look), /Valide/);
});

test("JP-122 : arrêt d'urgence, fenêtre déjà débloquée : son réseau est recoupé, la saisie reste, un nouvel accord est exigé", async () => {
  const x = setup(),
    plan = await x.prefill.preview("d1", look);
  await x.prefill.fill("d1", { digest: plan.digest, confirm: true });
  const window = x.opened[1];
  x.prefill.release("d1", { confirm: true });
  assert.equal(await x.send(window, "POST", URL_), "passe");
  for (let i = 0; i < 2; i++) {
    cutOutgoing();
    assert.equal(await x.send(window, "POST", URL_), "bloqué", "envoi du formulaire après l'arrêt");
    assert.deepEqual([window.closed, x.prefill.status("d1").released], [false, false]);
    x.prefill.release("d1", { confirm: true });
    assert.equal(await x.send(window, "POST", URL_), "passe");
  }
  await x.prefill.close();
});
