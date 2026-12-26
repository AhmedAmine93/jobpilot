import test from "node:test";
import assert from "node:assert/strict";
import { activityRepository } from "../lib/activity.mjs";
import { recruiterWatch } from "../lib/recruiter-watch.mjs";
import { phoneWatcher } from "../server/modules/mobile/watcher.mjs";
import { hasOpenssl, startMobile } from "./helpers/mobile.mjs";
import { accounts } from "./helpers/send.mjs";

const contact = {
  company: "Société fictive",
  role: "Chargé de recrutement",
  sourceUrl: "https://example.org/equipe",
  channel: "email",
  destination: "recruteur@example.invalid",
  confirmProfessional: true,
};
function setup({ transport, guard = () => {} } = {}) {
  const box = accounts({ transport });
  box.db.exec(
    "CREATE TABLE versions(id TEXT,label TEXT,created TEXT,profile_id TEXT); INSERT INTO versions VALUES('v1','CV fictif','2026','p1'),('v2','CV autre profil','2026','p2')",
  );
  const profiles = { requireProfile: () => ({ ...box.profile, name: "Personne fictive" }) };
  const clock = () => (box.tick(0), box.tick(0));
  const watcher = recruiterWatch(box.db, {
    seal: JSON.stringify,
    unseal: JSON.parse,
    activity: activityRepository(box.db),
    importOffer: () => ({}),
    accounts: box.repo,
    profile: profiles.requireProfile,
    clock,
  });
  const phone = phoneWatcher({ watcher, accounts: box.repo, profiles, db: box.db, guard });
  const { id } = watcher.addContact("p1", contact);
  return { ...box, watcher, phone, contactId: id };
}
const letter = (box, over = {}) => ({
  accountId: box.id,
  subject: "Bonjour",
  body: "Texte relu",
  versionId: null,
  profileVersion: 1,
  confirm: true,
  ...over,
});

test("JP-325 : relire, valider, envoyer une seule fois le texte exact, puis suivre", async () => {
  const x = setup();
  const draft = x.phone.draft("p1", x.contactId);
  assert.deepEqual(draft.accounts, [{ id: x.id, label: "Compte fictif" }]);
  assert.deepEqual(
    draft.versions.map((v) => v.id),
    ["v1"],
    "aucun CV d'un autre profil",
  );
  const prepared = await x.phone.act("prepare", "p1", x.contactId, letter(x));
  assert.deepEqual(prepared.preview, {
    from: "personne@example.invalid",
    to: "recruteur@example.invalid",
    subject: "Bonjour",
    body: "Texte relu",
    withCv: false,
  });
  assert.equal(x.calls.length, 0, "rien n'est parti à la préparation");
  await assert.rejects(x.phone.act("execute", "p1", prepared.id, { digest: prepared.digest }), /Validation finale/);
  const send = () => x.phone.act("execute", "p1", prepared.id, { digest: prepared.digest, confirm: true });
  const results = await Promise.allSettled([send(), send()]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(x.calls.filter((c) => c.url.includes("/send")).length, 1);
  const [row] = x.phone.overview("p1").outreach;
  assert.deepEqual([row.company, row.state], ["Société fictive", "accepted"]);
  await x.phone.act("outcome", "p1", row.id, { outcome: "replied", confirm: true });
  assert.equal(x.phone.overview("p1").outreach[0].outcome, "replied");
});

test("JP-325 : empreinte différente, contact opposé ou arrêt d'urgence : rien ne part", async () => {
  const x = setup();
  const prepared = await x.phone.act("prepare", "p1", x.contactId, letter(x));
  await assert.rejects(x.phone.act("execute", "p1", prepared.id, { digest: "0".repeat(64), confirm: true }));
  const y = setup();
  await y.phone.act("block", "p1", y.contactId, { confirm: true });
  assert.throws(() => y.phone.act("prepare", "p1", y.contactId, letter(y)), /opposé/);
  let stopped = false;
  const z = setup({
    guard: () => {
      if (stopped) throw Object.assign(Error("Arrêt d’urgence actif"), { status: 423 });
    },
  });
  const ready = await z.phone.act("prepare", "p1", z.contactId, letter(z));
  stopped = true;
  await assert.rejects(z.phone.act("execute", "p1", ready.id, { digest: ready.digest, confirm: true }), /urgence/);
  assert.equal(x.calls.length + y.calls.length + z.calls.length, 0);
  assert.throws(() => x.phone.act("constructor", "p1", x.contactId, {}), /introuvable/);
  assert.throws(() => x.phone.act("prepare", "p1", x.contactId, { ...letter(x), to: "autre@example.invalid" }));
});

test(
  "JP-325 : HTTPS réel, permission à part, isolation des profils, notification",
  { skip: !hasOpenssl, timeout: 60000 },
  async (t) => {
    const x = await startMobile();
    t.after(x.stop);
    const post = (op, body) =>
      x.server.call("POST", "/api/watcher/" + op, { body: { profileId: x.server.profile.id, ...body } });
    await post("config", { keywords: "SQL", location: "Paris" });
    await post("contact", contact);
    await post("capture", {
      url: "https://example.org/post/1",
      company: "Société fictive",
      text: "Nous recrutons un support SQL.",
      confirmPublic: true,
    });
    await x.server.call("POST", "/api/agents/run", { body: { agent: "watcher" } });
    const plain = await x.pair(["activity"]);
    assert.equal((await x.phone("GET", "/api/v1/watcher", { cookie: plain.cookie })).status, 403);
    const phone = await x.pair(["activity", "watcher"]);
    const get = async () => (await x.phone("GET", "/api/v1/watcher", { cookie: phone.cookie })).data;
    const view = await get();
    assert.deepEqual([view.publications.length, view.contacts.length, view.canSend], [1, 1, false]);
    assert.doesNotMatch(JSON.stringify(view), /recruteur@example\.invalid/, "l'adresse n'est montrée qu'à l'écriture");
    const alerts = (await x.phone("GET", "/api/v1/alerts", { cookie: phone.cookie })).data;
    assert.ok(alerts.items.some((a) => /Publication de recrutement/.test(a.summary)));
    const act = (op, id) =>
      x.phone("POST", "/api/v1/watcher/" + op + "/" + id, { cookie: phone.cookie, body: { confirm: true } });
    assert.equal((await act("block", view.contacts[0].id)).status, 200);
    assert.equal((await act("dismiss", view.publications[0].id)).status, 200);
    const after = await get();
    assert.deepEqual([after.publications.length, after.contacts[0].blocked], [0, true]);
    const other = (
      await x.server.call("POST", "/api/profiles", { body: { label: "B fictif", cv: "CV", activate: false } })
    ).data;
    const b = await x.pair(["activity", "watcher"], other.id);
    assert.deepEqual((await x.phone("GET", "/api/v1/watcher", { cookie: b.cookie })).data.contacts, []);
  },
);
