// Service de l'interface Angular sous /app/, à côté de l'interface historique.
// La compilation est vérifiée par le job CI « Interface Angular » : ici, elle peut être absente.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { accepted, dossierAuthorization, frozenMessage, replyApproval } from "../desktop-ui/src/app/core/contracts.ts";
import { buildMatrix, matrixFile, missingFromAngular } from "../scripts/desktop-matrix.mjs";
import { accounts, dossiers, replies } from "./helpers/send.mjs";
import { startServer } from "./helpers/server.mjs";

const built = fs.existsSync(new URL("../desktop-ui/dist/browser/index.html", import.meta.url));

test("Interface Angular : servie sous /app/ avec la même politique de sécurité", { timeout: 90000 }, async () => {
  const server = await startServer();
  try {
    const redirect = await server.call("GET", "/app");
    assert.equal(redirect.status, 302);
    assert.equal(redirect.headers.location, "/app/");

    const old = await server.call("GET", "/");
    assert.equal(old.status, 200, "l'interface historique reste à la racine");

    const page = await server.call("GET", "/app/");
    if (built) {
      assert.equal(page.status, 200);
      assert.equal(page.headers["content-security-policy"], old.headers["content-security-policy"]);
      assert.doesNotMatch(page.text, /<script(?![^>]*\ssrc=)/, "aucun script en ligne");
      assert.doesNotMatch(page.text, /https?:\/\//, "aucune ressource distante");
    } else {
      assert.equal(page.status, 404);
      assert.match(page.data.error, /desktop:build/);
    }

    // Les sources, la configuration et le reste du dépôt restent hors d'atteinte.
    for (const path of [
      "/app/../package.json",
      "/app/%2e%2e/%2e%2e/angular.json",
      "/app/..%2f..%2fpackage.json",
      "/app/../../src/main.ts",
      "/desktop-ui/angular.json",
      "/app/inconnu.js",
    ])
      assert.equal((await server.call("GET", path)).status, 404, path);
    assert.equal((await server.call("POST", "/app/", { headers: { "X-Jobpilot-CSRF": "faux" } })).status, 403);
  } finally {
    await server.stop();
  }
});

test("Contrats d'envoi : les vraies réponses du serveur sont acceptées, les incomplètes refusées", async () => {
  const d = dossiers();
  const dossier = d.approved();
  const authorization = dossierAuthorization(d.repo.prepareSend(dossier.id, { ...d.expected(dossier), confirm: true }));
  assert.equal(authorization.recipient, "recruteur@example.invalid");
  const { authorizationId, digest } = authorization;
  assert.equal(accepted(await d.repo.execute(dossier.id, { authorizationId, digest, confirm: true })), true);

  const r = replies();
  const draft = r.repo.create("m1");
  const approval = replyApproval(r.repo.approval(draft.id, { expectedRevision: draft.revision, digest: draft.digest }));
  assert.equal(approval.to_address, "recruteur@example.invalid");

  const a = accounts();
  const frozen = frozenMessage(a.repo.prepare("p1", a.id, a.message));
  assert.deepEqual([frozen.to, frozen.versionId, frozen.from], [a.message.to, "v1", "personne@example.invalid"]);
  assert.equal(accepted(await a.repo.execute("p1", a.id, frozen.id, { digest: frozen.digest, confirm: true })), true);

  for (const broken of [null, {}, { ...authorization, recipient: "" }, { ...authorization, digest: 1 }])
    assert.throws(() => dossierAuthorization(broken), /Réponse inattendue/);
  assert.equal(accepted({ state: "uncertain" }), false);
  assert.throws(() => accepted({ ok: true }), /rien n’a été confirmé/);
});

test("Équivalence : matrice des 38 écrans à jour, aucune API de l'ancienne interface oubliée", () => {
  const matrix = buildMatrix();
  assert.equal(matrix.match(/^"\w+";.*(accessibilité|scénario)";/gm).length, 38);
  assert.equal(fs.readFileSync(matrixFile, "utf8").replaceAll("\r\n", "\n"), matrix, "relance desktop-matrix --write");
  assert.deepEqual(missingFromAngular(), []);
});
