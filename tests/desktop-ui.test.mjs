// Service de l'interface Angular sous /app/, à côté de l'interface historique.
// La compilation est vérifiée par le job CI « Interface Angular » : ici, elle peut être absente.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { startServer } from "./helpers/server.mjs";

const built = fs.existsSync(new URL("../desktop-ui/dist/browser/index.html", import.meta.url));

test("Interface Angular : servie sous /app/ avec la même politique de sécurité", { timeout: 30000 }, async () => {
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
