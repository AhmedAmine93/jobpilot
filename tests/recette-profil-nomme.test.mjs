// CR-04 de la contre-revue de la PR 39 (JP-155) : une requête du PC ne travaille que sur le profil actif, même si elle en
// nomme un autre. Deux exceptions : comparer deux CV, et supprimer un profil.
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { ROUTE_TEMPLATES } from "../lib/route-templates.mjs";
import { bench, twoProfiles } from "./helpers/temoins.mjs";
import { startServer, workspace } from "./helpers/server.mjs";

// Base en clair, pour la relire ligne à ligne ; quota large, pour essayer chaque route.
const AUDIT = "audit_log";
const clear = { JOBPILOT_ENCRYPT: "0", JOBPILOT_API_PER_MINUTE: "60000" };
/** Deux profils ; B a ses propres propositions, entretiens, formation, certification et version de CV. A est actif. */
async function filled(t) {
  const b = bench(t),
    { dir, start } = workspace(t, "jp-nomme-"),
    s = await twoProfiles(t, b, clear, start);
  await s.activate(s.b);
  const { version } = (await s.ok("GET", "/api/bootstrap")).profile;
  const who = { profileId: s.b, expectedProfileVersion: version };
  const mark = b.marks.CV_B;
  const terms = { title: "Poste " + mark, company: "Fictive", contract: "CDI", period: "annual", amount: 36000 };
  const offer = await s.ok("POST", "/api/negotiation/offers", { ...who, jobId: s.job.id, terms });
  const interview = await s.ok("POST", "/api/interviews", { ...who, jobId: s.job.id, mode: "mixte", count: 2 });
  const certification = await s.ok("POST", "/api/certifications", {
    profileId: s.b,
    name: "Certification " + mark,
    issuer: "Organisme fictif",
    url: "https://example.invalid/certification",
    family: "Bases de données",
  });
  const saved = await s.ok("POST", "/api/versions", { profileId: s.b, jobId: s.job.id, text: "CV " + mark });
  await s.activate(s.a);
  /** Tout ce que la base garde pour un profil. Le journal d'audit est à part : il s'écrit après chaque réponse. */
  const kept = (id) => {
    const db = new DatabaseSync(path.join(dir, "jobpilot.sqlite"), { readOnly: true });
    try {
      const rows = { cv_profiles: db.prepare("SELECT * FROM cv_profiles WHERE id=?").all(id) };
      for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all())
        if (name !== AUDIT && db.prepare("SELECT 1 FROM pragma_table_info(?) WHERE name='profile_id'").get(name))
          rows[name] = db.prepare('SELECT * FROM "' + name + '" WHERE profile_id=?').all(id);
      return Object.fromEntries(Object.entries(rows).filter(([, list]) => list.length));
    } finally {
      db.close();
    }
  };
  return { ...s, bench: b, kept, version, offer, interview, certification, saved };
}
const own = /^Active le profil « Profil fictif B »/;

test("CR-04 : profil A actif, aucune requête qui nomme B ne lit ni n'écrit chez B", { timeout: 60000 }, async (t) => {
  const s = await filled(t),
    before = s.kept(s.b),
    { call } = s.server;
  assert.ok(Object.keys(before).length >= 5, Object.keys(before).join(" "));
  const named = "profileId=" + s.b,
    who = { profileId: s.b, expectedProfileVersion: s.version, expectedVersion: s.version, confirm: true };
  const refused = async (method, url, body, headers) => {
    const r = await call(method, url, { body, headers });
    assert.equal(r.status, 403, method + " " + url + " → " + r.status + " " + r.text.slice(0, 200));
    assert.match(r.data.error, own, url);
    assert.deepEqual(s.bench.found(r.text), [], url);
  };
  await t.test("lectures", async () => {
    for (const url of [
      "/api/candidate?",
      "/api/certifications?",
      "/api/negotiation?",
      `/api/negotiation/offers/${s.offer.id}?`,
      `/api/negotiation/offers/${s.offer.id}/history?revision=1&`,
      "/api/interviews?",
      `/api/interviews/${s.interview.id}?`,
      "/api/learning?",
      "/api/learning/history?revision=1&",
      `/api/predictive?jobId=${s.job.id}&`,
      "/api/applications/plan?",
      "/api/cv/original?",
      // Le premier ou le dernier des deux : aucun ne passe.
      `/api/negotiation?profileId=${s.a}&`,
      `/api/negotiation?profileId=&`,
    ]) {
      await refused("GET", url + named);
      await refused("GET", url + named, undefined, { "X-Jobpilot-Profile": s.a });
    }
    await refused("GET", "/api/versions/" + s.saved.id);
  });
  await t.test("écritures, exports et envois à un modèle", async () => {
    const terms = { title: "Poste", company: "Fictive", contract: "CDI", period: "annual", amount: 1 };
    const { candidate } = await s.ok("GET", "/api/candidate");
    for (const [method, url, body] of [
      ["PATCH", "/api/candidate", { ...who, candidate }],
      ["POST", "/api/candidate/search", who],
      ["PATCH", "/api/profile", { id: s.b, cv: "écrasé", expectedVersion: s.version }],
      ["POST", "/api/profiles", { label: "Copie", copyFrom: s.b }],
      ["POST", "/api/cv/original", { ...who, base64: "JVBERi0=" }],
      ["POST", "/api/cv/extract", who],
      ["POST", "/api/workshop/document-preview", { ...who, format: "txt", base64: "QQ==" }],
      ["POST", "/api/workshop/document-confirm", { ...who, text: "écrasé" }],
      ["POST", "/api/privacy/profile/export", who],
      ["POST", "/api/versions", { ...who, jobId: s.job.id, text: "écrasé" }],
      ["POST", "/api/ai/generate", { ...who, jobId: s.job.id, mode: "cv" }],
      ["POST", "/api/applications", { ...who, jobId: s.job.id }],
      ["POST", "/api/certifications", { ...who, name: "X" }],
      ["PATCH", "/api/certifications/" + s.certification.id, who],
      ["POST", `/api/certifications/${s.certification.id}/review-link`, who],
      ["POST", `/api/certifications/${s.certification.id}/declare`, who],
      ["POST", "/api/negotiation/preferences", { ...who, criteria: {} }],
      ["POST", "/api/negotiation/offers", { ...who, jobId: s.job.id, terms }],
      ["PATCH", `/api/negotiation/offers/${s.offer.id}?${named}`, { expectedRevision: 1, terms }],
      ["POST", `/api/negotiation/offers/${s.offer.id}/draft?${named}`, who],
      ["POST", "/api/interviews", { ...who, jobId: s.job.id, mode: "mixte", count: 2 }],
      ["POST", `/api/interviews/${s.interview.id}/answer?${named}`, { value: "écrasé" }],
      ["POST", "/api/learning/preview", who],
      ["POST", "/api/learning", who],
      // Le corps et l'adresse ne nomment pas le même profil.
      ["POST", "/api/negotiation/offers?profileId=" + s.a, { ...who, jobId: s.job.id, terms }],
      ["POST", "/api/negotiation/offers?" + named, { ...who, profileId: s.a, jobId: s.job.id, terms }],
      ["POST", "/api/mobile/invite", { ...who, scopes: ["activity"] }],
    ])
      await refused(method, url, body);
    assert.deepEqual(s.bench.requests(), [], "rien n'est parti vers un modèle");
  });
  await t.test("toutes les autres routes, présentes et à venir", async () => {
    const open = [];
    for (const template of ROUTE_TEMPLATES.filter((l) => l.startsWith("/api/")))
      for (const method of ["GET", "POST", "PATCH", "DELETE"]) {
        const url = template.replace(/:\w+/g, s.job.id) + "?" + named;
        const r = await call(method, url, method === "GET" ? {} : { body: { profileId: s.b } });
        if (r.status !== 403) open.push([method, template, r.status].join(" "));
      }
    assert.deepEqual(open, ["GET /api/analysis/:id 200", "DELETE /api/privacy/profile 409"]);
  });
  assert.deepEqual(s.kept(s.b), before, "B est intact");
});

test("CR-04 : profil inconnu ou mal nommé, refus ; profil actif nommé ou non, rien ne change", async (t) => {
  const s = await filled(t),
    status = async (method, url, body) => (await s.server.call(method, url, { body })).status;
  assert.equal(await status("GET", "/api/negotiation?profileId=inconnu"), 404);
  for (const profileId of [["a"], { id: s.b }, 7])
    assert.equal(await status("POST", "/api/learning/preview", { profileId }), 400);
  for (const url of ["/api/negotiation", "/api/candidate", "/api/interviews", "/api/learning", "/api/certifications"]) {
    assert.equal(await status("GET", url), 200, url);
    assert.equal(await status("GET", url + "?profileId=" + s.a), 200, url);
  }
  assert.equal((await s.ok("GET", "/api/candidate")).profileId, s.a, "sans nom : le profil actif");
  // Même donnée, bon profil : la règle ne bloque que l'autre.
  await s.activate(s.b);
  assert.equal((await s.ok("GET", `/api/negotiation/offers/${s.offer.id}?profileId=${s.b}`)).id, s.offer.id);
  assert.equal((await s.ok("GET", "/api/versions/" + s.saved.id)).id, s.saved.id);
  assert.equal(await status("GET", "/api/negotiation?profileId=" + s.a), 403, "dans l'autre sens aussi");
});

test("CR-04, exception 1 : comparer deux CV lit le profil demandé et n'écrit rien chez lui", async (t) => {
  const s = await filled(t),
    before = [s.kept(s.a), s.kept(s.b)],
    url = "/api/analysis/" + s.job.id + "?profileId=";
  const other = await s.server.call("GET", url + s.b);
  assert.deepEqual([other.status, other.data.profileId], [200, s.b]);
  assert.deepEqual(s.bench.found(other.text), ["CV_B"], "le CV comparé, et lui seul");
  // La comparaison ne donne que des indices sur les autres profils.
  assert.deepEqual(other.data.profileOptions.map((p) => p.id).sort(), [s.a, s.b].sort());
  assert.deepEqual([s.kept(s.a), s.kept(s.b)], before, "aucune trace d'analyse au nom de l'autre profil");
  assert.equal((await s.server.call("GET", url + "inconnu")).status, 404);
  const mine = await s.server.call("GET", url + s.a);
  assert.deepEqual([mine.status, mine.data.profileId, s.bench.found(mine.text)], [200, s.a, ["CV_A"]]);
});

test("CR-04, exception 2 : supprimer un profil exige de le nommer exactement et ne touche que lui", async (t) => {
  const { start } = workspace(t, "jp-supprime-"),
    server = await start(clear);
  t.after(server.stop);
  const call = (method, url, body) => server.call(method, url, { body });
  const ok = async (method, url, body) => {
    const r = await call(method, url, body);
    assert.ok(r.status < 300, url + " → " + r.status + " " + r.text);
    return r.data;
  };
  const a = (await ok("GET", "/api/bootstrap")).profile;
  const b = await ok("POST", "/api/profiles", { label: "Profil fictif B", cv: "" });
  const c = await ok("POST", "/api/profiles", { label: "Profil fictif C", cv: "" });
  await ok("POST", "/api/profiles/activate", { id: a.id });
  const ids = async () => (await ok("GET", "/api/bootstrap")).profiles.map((p) => p.id);
  const preview = await ok("GET", "/api/privacy/profile?id=" + b.id);
  assert.deepEqual([preview.id, preview.label, preview.blockers], [b.id, b.label, []]);
  assert.ok(Object.values(preview.counts).every(Number.isInteger), "des nombres, aucun contenu");
  const exact = { profileId: b.id, label: preview.label, expectedVersion: preview.version, confirm: true };
  for (const [change, status] of [
    [{ profileId: undefined }, 400], // sans nom, jamais « le profil actif »
    [{ profileId: "" }, 400],
    [{ profileId: [b.id] }, 400],
    [{ profileId: "inconnu" }, 404],
    [{ profileId: c.id }, 409], // l'identifiant de l'un, le nom de l'autre
    [{ label: a.label }, 409],
    [{ expectedVersion: preview.version + 1 }, 409],
    [{ confirm: false }, 409],
  ]) {
    const r = await call("DELETE", "/api/privacy/profile", { ...exact, ...change });
    assert.equal(r.status, status, JSON.stringify(change) + " " + r.text);
  }
  // Le nom et la version du profil actif, sans son identifiant : il n'est pas supprimé par défaut.
  await ok("POST", "/api/profiles/activate", { id: c.id });
  const mine = await ok("GET", "/api/privacy/profile?id=" + c.id);
  const vague = { label: mine.label, expectedVersion: mine.version, confirm: true };
  assert.equal((await call("DELETE", "/api/privacy/profile", vague)).status, 400);
  assert.deepEqual(await ids(), [a.id, b.id, c.id]);
  await ok("DELETE", "/api/privacy/profile", exact);
  assert.deepEqual(await ids(), [a.id, c.id]);
  assert.equal((await ok("GET", "/api/bootstrap")).profile.id, c.id, "le profil actif ne change pas");
});
