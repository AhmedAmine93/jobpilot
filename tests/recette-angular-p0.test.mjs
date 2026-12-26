// Recette P0 de la revue Angular (A01 à A04) : onglets concurrents, conflits, retour OAuth.
// Les envois en double, incertains ou après un arrêt d'urgence sont couverts par recette-jp163, jp162 et securite.
import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { accountRoutes } from "../lib/account-routes.mjs";
import { rememberReturn, returnLocation } from "../server/shared/oauth-return.mjs";
import { startServer } from "./helpers/server.mjs";

const PROFILE = "X-Jobpilot-Profile";
const OFFER = { title: "Poste fictif", company: "Entreprise fictive", category: "Autres métiers" };

test("A01 / JP-155 : un onglet resté sur un autre profil ne lit ni n'écrit rien", async (t) => {
  const server = await startServer();
  t.after(server.stop);
  const first = server.profile;
  const { data: second } = await server.call("POST", "/api/profiles", { body: { label: "Profil B", cv: "CV fictif" } });
  const { data: job } = await server.call("POST", "/api/jobs", { body: OFFER });
  await server.call("POST", "/api/profiles/activate", { body: { id: second.id } });
  const before = server.snapshot();
  const old = { [PROFILE]: first.id };

  await t.test("toutes les familles d'écriture sont refusées sans effet", async () => {
    for (const [method, url, body] of [
      ["PATCH", "/api/jobs/" + job.id, { notes: "x" }],
      ["PATCH", "/api/candidate", { profileId: first.id, expectedVersion: 1, candidate: {} }],
      ["POST", "/api/incidents", { jobId: job.id, kind: "mismatch", reason: "Motif fictif assez long", confirm: true }],
      ["POST", "/api/reporting/ask", { message: "Bilan" }],
      ["POST", "/api/calendar/blocks", { start: "2030-01-01T10:00:00Z", end: "2030-01-01T11:00:00Z", kind: "busy" }],
      ["POST", "/api/queue/tasks", { agent: "analyst" }],
      ["POST", "/api/applications", { jobId: job.id, profileId: first.id }],
      ["POST", "/api/outlook/send", { jobId: job.id, to: "r@example.invalid", confirm: true }],
      ["DELETE", "/api/privacy/profile", { profileId: first.id, confirm: true }],
    ]) {
      const res = await server.call(method, url, { headers: old, body });
      assert.equal(res.status, 409, method + " " + url);
      assert.equal(res.data.code, "profile-changed");
      assert.equal(res.data.activeLabel, "Profil B");
    }
    assert.deepEqual(server.snapshot(), before);
  });
  await t.test("les données du nouveau profil ne remplacent pas celles affichées", async () => {
    for (const url of ["/api/reporting", "/api/activity", "/api/negotiation?profileId=" + first.id, "/api/mail"])
      assert.equal((await server.call("GET", url, { headers: old })).status, 409, url);
  });
  await t.test("un profil changé pendant l'envoi de la requête est aussi refusé", async () => {
    await server.call("POST", "/api/profiles/activate", { body: { id: first.id } });
    const payload = JSON.stringify({ notes: "écrit trop tard" });
    const status = await new Promise((resolve, reject) => {
      const request = http.request(
        {
          host: "localhost",
          port: server.port,
          method: "PATCH",
          path: "/api/jobs/" + job.id,
          headers: {
            Host: "localhost:" + server.port,
            Origin: server.origin,
            "X-Jobpilot-CSRF": server.csrf,
            "Content-Type": "application/json",
            "Content-Length": Buffer.byteLength(payload),
            ...old,
          },
        },
        (res) => res.resume().on("end", () => resolve(res.statusCode)),
      );
      request.on("error", reject);
      request.write(payload.slice(0, 5));
      setTimeout(async () => {
        await server.call("POST", "/api/profiles/activate", { body: { id: second.id } });
        request.end(payload.slice(5));
      }, 150);
    });
    assert.equal(status, 409);
    const { jobs } = (await server.call("GET", "/api/bootstrap")).data;
    assert.ok(!jobs.find((j) => j.id === job.id).notes);
  });
  await t.test("l'onglet peut reprendre son profil, et l'ancienne interface n'est pas concernée", async () => {
    assert.equal((await server.call("GET", "/api/bootstrap", { headers: old })).status, 200);
    const back = await server.call("POST", "/api/profiles/activate", { headers: old, body: { id: first.id } });
    assert.equal(back.status, 200);
    assert.equal((await server.call("GET", "/api/activity", { headers: old })).status, 200);
    assert.equal((await server.call("GET", "/api/activity")).status, 200);
  });
});

test("A03 : une offre modifiée ailleurs n'est jamais écrasée en silence", async (t) => {
  const server = await startServer();
  t.after(server.stop);
  const { data: job } = await server.call("POST", "/api/jobs", { body: OFFER });
  const patch = (body) => server.call("PATCH", "/api/jobs/" + job.id, { body });
  assert.equal((await patch({ notes: "Onglet 1", expected: { notes: "" } })).status, 200);
  const late = await patch({ notes: "Onglet 2", status: "Refus", expected: { notes: "", status: "À étudier" } });
  assert.equal(late.status, 409);
  const saved = (await server.call("GET", "/api/bootstrap")).data.jobs.find((j) => j.id === job.id);
  assert.deepEqual([saved.notes, saved.status], ["Onglet 1", "À étudier"], "aucune modification partielle");
  // Des champs différents ne se gênent pas.
  assert.equal((await patch({ contact: "r@example.invalid", expected: { contact: "" } })).status, 200);
  assert.equal((await patch({ notes: "x", expected: { id: "autre" } })).status, 400);
  assert.equal((await patch({ notes: "x", expected: [] })).status, 400);
});

test("A04 : le retour OAuth rouvre l'interface d'origine, une seule fois, sans adresse libre", async () => {
  const url = (state) => "https://fournisseur.example/authorize?state=" + state;
  const query = (state) => new URLSearchParams({ state });
  const from = (value) => ({ headers: value ? { "x-jobpilot-interface": value } : {} });
  rememberReturn(from("app"), url("a"));
  rememberReturn(from(), url("b"));
  rememberReturn(from("https://pirate.example"), url("c"));
  rememberReturn(from("app"), url("d"), 0);
  assert.equal(returnLocation(query("a"), "mail"), "/app/#/mail");
  assert.equal(returnLocation(query("a"), "mail"), "/#mail", "usage unique");
  for (const state of ["b", "c", "d", "inconnu"]) assert.equal(returnLocation(query(state), "mail"), "/#mail", state);

  // Chemin complet des comptes reliés, sans réseau.
  const accounts = { connect: () => ({ url: url("compte") }), callback: async () => {} };
  const id = "00000000-0000-4000-8000-000000000000";
  const base = { accounts, profileId: "p", body: async () => ({}), response: () => {}, rememberReturn, returnLocation };
  await accountRoutes({ ...base, p: "/api/accounts/" + id + "/connect", req: { method: "POST", ...from("app") } });
  let location = "";
  const res = { writeHead: (status, headers) => (location = headers.Location), end: () => {} };
  const u = new URL("http://localhost/oauth/accounts/callback?state=compte&code=x");
  await accountRoutes({ ...base, p: u.pathname, u, res, req: { method: "GET", headers: {} } });
  assert.equal(location, "/app/#/accounts");
});
