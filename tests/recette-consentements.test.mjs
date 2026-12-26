// Recette JP-145 : un accord retiré arrête vraiment le traitement.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { startServer } from "./helpers/server.mjs";

test(
  "JP-145 : retirer un accord coupe cloud, messagerie et recherche ; le redonner ne lance rien",
  { timeout: 40000 },
  async (t) => {
    const server = await startServer();
    t.after(server.stop);
    const { call } = server;
    const { version } = (await call("GET", "/api/workshop")).data.privacy;
    const decide = async (kind, decision) =>
      assert.equal(
        (await call("POST", "/api/privacy/consent", { body: { kind, decision, version, confirm: true } })).status,
        200,
      );
    await call("POST", "/api/jobs", {
      body: { title: "DBA", company: "Fictif", category: "Bases de données", description: "SQL" },
    });
    const jobId = (await call("GET", "/api/bootstrap")).data.jobs[0].id;
    const { version: v } = server.profile;
    await call("PATCH", "/api/profile", { body: { cv: "CV fictif SQL", expectedVersion: v } });
    // Une clé volontairement fausse : l'appel est refusé avant tout accès au réseau.
    await call("POST", "/api/ai/config", { body: { key: "sk-fictive", model: "gpt-4.1-mini" } });
    await decide("cloud", "revoked");
    const cloud = await call("POST", "/api/ai/generate", { body: { jobId, mode: "cv", confirm: true } });
    assert.deepEqual([cloud.status, /retiré ton accord/.test(cloud.text)], [403, true]);
    assert.equal((await call("GET", "/api/bootstrap")).data.inference.cloudConfigured, false);
    await decide("mail", "revoked");
    const account = {
      provider: "gmail",
      label: "Fictif",
      confirm: true,
      clientId: "x.apps.googleusercontent.com",
      clientSecret: "y",
    };
    assert.match((await call("POST", "/api/accounts", { body: account })).text, /retiré ton accord/);
    await decide("recruitment", "revoked");
    assert.match((await call("POST", "/api/watch/search", { body: {} })).text, /retiré ton accord/);
    await decide("mail", "acknowledged");
    assert.equal((await call("POST", "/api/accounts", { body: account })).status, 201);
    assert.equal(
      (await call("GET", "/api/accounts")).data.accounts.some((a) => a.connected),
      false,
    );
    const old = await call("POST", "/api/privacy/consent", {
      body: { kind: "mail", decision: "acknowledged", version: "ancienne", confirm: true },
    });
    assert.equal(old.status, 400, "la décision porte sur la notice affichée");
  },
);

test("JP-145 : la notice décrit chaque fournisseur réellement appelé par le code", () => {
  const notice = fs.readFileSync("PRIVACY.md", "utf8");
  const hosts = new Set();
  for (const dir of ["lib", "server"])
    for (const file of fs.readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(".mjs")))
      for (const [, host] of fs.readFileSync(dir + "/" + file, "utf8").matchAll(/https:\/\/([a-z0-9.-]+\.[a-z]{2,})/g))
        hosts.add(host);
  // Liens montrés à l'utilisateur ou identifiants techniques : aucun appel n'y est fait par l'application.
  const shown = new Set(JSON.parse(fs.readFileSync("tests/fixtures/liens-affiches.json", "utf8")));
  const missing = [...hosts].filter((h) => !shown.has(h) && !notice.includes(h));
  assert.deepEqual(missing, [], "à décrire dans PRIVACY.md, ou à classer comme simple lien");
});
