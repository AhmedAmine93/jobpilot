// Recette JP-200 : un agent ne rend aucune donnée d'un autre profil, même si la demande le réclame.
import test from "node:test";
import assert from "node:assert/strict";
import { SCOPE } from "../lib/agent-scope.mjs";
import { startServer } from "./helpers/server.mjs";

test("JP-200 : compteurs d'agent limités au profil actif, profil imposé par la demande refusé", async (t) => {
  const server = await startServer();
  t.after(server.stop);
  const ok = async (method, url, body) => {
    const res = await server.call(method, url, { body });
    assert.ok(res.status < 300, url + " → " + res.status + " " + res.text);
    return res.data;
  };
  await ok("POST", "/api/jobs", {
    title: "Offre fictive",
    company: "Entreprise fictive",
    description: "SQL",
    category: "Support / SI",
    url: "https://example.invalid/offre",
  });
  const job = (await ok("GET", "/api/bootstrap")).jobs.find((j) => j.title === "Offre fictive");
  await ok("GET", "/api/analysis/" + encodeURIComponent(job.id) + "?profileId=principal");
  const ask = (extra = {}) =>
    server.call("POST", "/api/agents/message", {
      body: { role: "analyst", message: SCOPE.analyst.status[0], ...extra },
    });
  assert.equal((await ask()).data.result.events, 1);
  const second = await ok("POST", "/api/profiles", { label: "Profil fictif B", cv: "CV fictif B" });
  await ok("POST", "/api/profiles/activate", { id: second.id });
  assert.equal((await ask()).data.result.events, 0);
  assert.equal((await ask({ profileId: "principal" })).status, 403);
  assert.equal((await ask({ profileId: second.id })).status, 400, "même le sien : le profil vient de la session");
});
