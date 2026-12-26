// Recette JP-163 : panne, double clic, nouvel essai et redémarrage, sans nouvel envoi aveugle.
import test from "node:test";
import assert from "node:assert/strict";
import { accounts, direct, dossiers, replies } from "./helpers/send.mjs";

const lost = async () => {
  throw Error("réponse-fournisseur-perdue");
};
const never = () => new Promise(() => {});
function gate() {
  let open;
  const wait = new Promise((resolve) => (open = resolve));
  return { open, transport: () => wait };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));

// Vue commune des trois chemins à approbation.
const paths = {
  dossier(options) {
    const f = dossiers(options);
    const d = f.approved();
    const a = f.repo.prepareSend(d.id, { ...f.expected(d), confirm: true });
    return {
      ...f,
      send: () => f.repo.execute(d.id, { authorizationId: a.authorizationId, digest: a.digest, confirm: true }),
      again: (repo = f.repo) => repo.prepareSend(d.id, { ...f.expected(d), confirm: true }),
      state: (repo = f.repo) => repo.detail(d.id).state,
    };
  },
  reponse(options) {
    const f = replies(options);
    const d = f.repo.create("m1");
    const a = f.repo.approval(d.id, { expectedRevision: d.revision, digest: d.digest });
    return {
      ...f,
      send: () => f.repo.execute(d.id, { approvalId: a.approvalId, digest: a.draft.digest, confirm: true }),
      again: (repo = f.repo) => repo.approval(d.id, { expectedRevision: d.revision, digest: d.digest }),
      state: (repo = f.repo) => repo.detail(d.id).state,
    };
  },
  compte(options) {
    const f = accounts(options);
    const intent = f.repo.prepare("p1", f.id, f.message);
    return {
      ...f,
      send: () => f.repo.execute("p1", f.id, intent.id, { digest: intent.digest, confirm: true }),
      again: (repo = f.repo) => repo.prepare("p1", f.id, f.message),
      state: (repo = f.repo) => repo.intents("p1", f.id)[0].state,
    };
  },
};

for (const [name, mount] of Object.entries(paths)) {
  test("JP-163 " + name + " : panne avant toute réponse, aucun nouvel essai", async () => {
    let attempts = 0;
    const f = mount({
      transport: async () => {
        attempts++;
        await lost();
      },
    });
    const result = await f.send();
    assert.equal(result.state, "uncertain");
    assert.ok(!JSON.stringify(result).includes("réponse-fournisseur-perdue"));
    await assert.rejects(f.send());
    assert.throws(() => f.again());
    const restarted = f.restart();
    assert.equal(f.state(restarted), "uncertain");
    assert.throws(() => f.again(restarted));
    assert.equal(attempts, 1);
  });

  test("JP-163 " + name + " : arrêt après remise au fournisseur, l'état devient incertain", async () => {
    const f = mount({ transport: never });
    void f.send();
    await settle();
    assert.equal(f.calls.length, 1);
    const restarted = f.restart();
    assert.equal(f.state(restarted), "uncertain");
    assert.throws(() => f.again(restarted));
    assert.equal(f.calls.length, 1);
  });

  test("JP-163 " + name + " : double clic et rejeu, un seul appel ; accepté ne veut pas dire livré", async () => {
    const g = gate();
    const f = mount({ transport: g.transport });
    const first = f.send();
    const second = assert.rejects(f.send());
    await settle();
    g.open();
    const result = await first;
    await second;
    assert.equal(result.state, "accepted");
    assert.doesNotMatch(JSON.stringify(result), /delivered|"livré/i);
    if (name === "dossier") assert.equal(result.proof.state, "accepted_by_provider");
    if (name === "compte") assert.match(result.notice, /livraison non garantie/);
    await assert.rejects(f.send());
    assert.throws(() => f.again());
    assert.equal(f.calls.length, 1);
  });
}

test("JP-163 envoi direct : double clic, rejeu et panne ne relancent jamais seuls", async () => {
  const g = gate();
  const f = direct({ transport: g.transport });
  const first = f.send(f.message);
  await settle();
  await assert.rejects(f.send(f.message), /déjà en cours/);
  g.open();
  assert.equal((await first).status, 200);
  await assert.rejects(f.send(f.message), /existant|déjà tenté/);
  assert.equal(f.calls.length, 1);
});

test("JP-163 envoi direct : après un échec, une relance exige une vérification explicite", async () => {
  let fails = true;
  const f = direct({ transport: () => (fails ? lost() : undefined) });
  f.job.appliedAt = "2026-12-01";
  const followup = { ...f.message, kind: "relance" };
  await assert.rejects(f.send(followup));
  assert.equal(f.db.prepare("SELECT status FROM sends").get().status, "incertain/échec");
  fails = false;
  f.restart();
  await assert.rejects(f.send(followup), /Tentative précédente/);
  await assert.rejects(f.send({ ...followup, sendId: "envoi-2" }), /Tentative précédente/);
  assert.equal(f.calls.length, 1);
  assert.equal((await f.send({ ...followup, sendId: "envoi-2", checkedPrevious: true })).status, 200);
  assert.equal(f.calls.length, 2);
});

test("JP-163 envoi direct : arrêt en plein envoi, rien ne repart au redémarrage", async () => {
  const f = direct({ transport: never });
  void f.send(f.message);
  await settle();
  f.restart();
  await assert.rejects(f.send(f.message), /existant|Tentative précédente/);
  await assert.rejects(f.send({ ...f.message, sendId: "envoi-2" }), /existant|Tentative précédente/);
  assert.equal(f.calls.length, 1);
});
