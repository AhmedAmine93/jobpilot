// Recette JP-339 : le support dépanne sans voir la recherche d'emploi, et ses lectures laissent une trace.
import test from "node:test";
import assert from "node:assert/strict";
import { logBuffer } from "../lib/log-buffer.mjs";
import { ROUTE_TEMPLATES } from "../lib/route-templates.mjs";
import { supportSession, SUPPORT_RIGHTS } from "../server/modules/support/session.mjs";
import { startServer } from "./helpers/server.mjs";

const PASSWORD = "phrase locale fictive";
const NAME = "Personne Témoin-Fictive";

test("JP-339 : le mode support survit à un redémarrage, et reste fermé après la fin du temps prévu", () => {
  const values = new Map();
  let now = 1e12;
  const reauth = {
    enabled: () => true,
    lock() {},
    verify(password) {
      if (password !== PASSWORD) throw Error("Mot de passe incorrect.");
    },
  };
  const start = () =>
    supportSession({ get: (k) => values.get(k) ?? null, set: (k, v) => values.set(k, v), reauth, clock: () => now });
  const first = start();
  assert.equal(first.refusal("GET", "/api/bootstrap"), null);
  assert.throws(() => first.open({ minutes: 15, password: "faux" }), /incorrect/);
  for (const minutes of [0, 16, 1e6, "15", null])
    assert.throws(() => first.open({ minutes, password: PASSWORD }), /Durée/);
  first.open({ minutes: 15, password: PASSWORD });
  assert.throws(() => first.open({ minutes: 120, password: PASSWORD }), /déjà ouvert/, "aucune prolongation");

  const restarted = start();
  assert.equal(restarted.role(), "support");
  assert.match(restarted.refusal("GET", "/api/bootstrap"), /fermée/);
  assert.equal(restarted.refusal("GET", "/api/support/logs"), null);
  assert.ok(restarted.refusal("POST", "/api/support/logs"), "la méthode compte aussi");
  now += 15 * 60000;
  assert.equal(restarted.status().state, "expired");
  assert.match(restarted.refusal("GET", "/api/support/logs"), /terminé/);
  assert.throws(() => restarted.close({ password: "faux" }), /incorrect/);
  assert.equal(restarted.role(), "support");
  restarted.close({ password: PASSWORD });
  assert.equal(restarted.refusal("GET", "/api/bootstrap"), null);
});

test("JP-339 : le journal gardé en mémoire est borné et filtrable", () => {
  const logs = logBuffer({ size: 3 });
  for (const [i, level] of ["info", "error", "warn", "info"].entries())
    logs.add(JSON.stringify({ level, event: i < 2 ? "http.request" : "queue.tick", requestId: "r" + i }) + "\n");
  const all = logs.search();
  assert.deepEqual(
    all.entries.map((e) => e.requestId),
    ["r3", "r2", "r1"],
  );
  assert.deepEqual([all.kept, all.dropped], [3, 1]);
  assert.deepEqual(
    logs.search({ level: "warn", event: "queue" }).entries.map((e) => e.requestId),
    ["r2"],
  );
  assert.equal(logs.search({ requestId: "r1" }).entries.length, 1);
  for (const bad of [{ level: "tout" }, { event: "a b" }, { requestId: "x".repeat(65) }, { limit: 501 }])
    assert.throws(() => logs.search(bad), /invalide/);
});

test("JP-339 : sur le vrai serveur, tout est fermé au support sauf ses droits", async () => {
  const s = await startServer({ JOBPILOT_API_PER_MINUTE: "100000" });
  const open = { open: true, minutes: 30, password: PASSWORD };
  let again;
  try {
    const offer = { title: "Offre Témoin-Fictive", company: "Société Témoin-Fictive", category: "Support / SI" };
    assert.equal((await s.call("POST", "/api/jobs", { body: { ...offer, description: "SQL" } })).status, 201);
    await s.call("PATCH", "/api/profile", { body: { name: NAME } });
    assert.match((await s.call("POST", "/api/support/session", { body: open })).data.error, /mot de passe local/);
    await s.call("POST", "/api/protection/password", { body: { password: PASSWORD } });
    assert.equal((await s.call("POST", "/api/support/session", { body: { ...open, password: "faux" } })).status, 403);
    assert.equal((await s.call("POST", "/api/support/session", { body: open })).data.state, "open");

    // Chaque route connue, avec chaque méthode : seule la liste passe.
    const allowed = new Set(SUPPORT_RIGHTS.map((r) => r.method + " " + r.path));
    // Les événements déjà émis sont distribués en tâche de fond : ces tables-là avancent seules.
    const background = /^(?:career_activity|career_notifications|room_)/;
    const stored = () => Object.fromEntries(Object.entries(s.snapshot()).filter(([table]) => !background.test(table)));
    const before = stored();
    for (const template of ROUTE_TEMPLATES) {
      if (template === "/api/support/session") continue;
      const path = template.replaceAll(":id", "x");
      for (const method of ["GET", "POST", "PATCH", "DELETE"]) {
        if (allowed.has(method + " " + template)) continue;
        const r = await s.call(method, path, method === "GET" ? {} : { body: { confirm: true } });
        assert.deepEqual([r.status, r.data.code], [403, "support-mode"], method + " " + path);
      }
    }
    assert.deepEqual(stored(), before, "aucun refus n’a modifié les données");

    // Ce que voit le support ne cite ni candidat, ni offre, ni entreprise.
    for (const { method, path } of SUPPORT_RIGHTS.filter((r) => r.method === "GET")) {
      const r = await s.call(method, path);
      assert.equal(r.status, 200, path);
      assert.doesNotMatch(r.text, /Témoin-Fictive/, path);
      assert.ok(!r.text.includes(s.profile.id), path + " cite le profil");
      assert.ok(!r.text.includes(s.dir), path + " cite un dossier du PC");
    }
    assert.deepEqual((await s.call("POST", "/api/support/queue", { body: { paused: true } })).data, { paused: true });
    assert.deepEqual((await s.call("POST", "/api/support/queue", { body: { paused: false } })).data, {
      paused: false,
    });
    const logs = await s.call("GET", "/api/support/logs?level=warn&event=http");
    assert.ok(logs.data.entries.length > 50 && logs.data.entries.every((e) => e.level !== "info"));
    const one = logs.data.entries[0].requestId;
    assert.equal((await s.call("GET", "/api/support/logs?requestId=" + one)).data.entries.length, 1);
    assert.equal((await s.call("GET", "/api/support/logs?fichier=x")).status, 400);

    // Une coupure pendant le dépannage ne rouvre rien.
    await s.kill();
    again = await startServer({ JOBPILOT_DATA: s.dir });
    assert.equal(again.profile, undefined, "le démarrage ne livre aucun profil");
    const { data: door } = await again.call("GET", "/api/support/session");
    assert.equal(door.state, "open");
    const headers = { "X-Jobpilot-CSRF": door.csrf };
    const leave = (password) =>
      again.call("POST", "/api/support/session", { headers, body: { open: false, password } });
    assert.equal((await leave("faux")).status, 403);
    assert.equal((await again.call("GET", "/api/bootstrap")).status, 403);
    assert.equal((await leave(PASSWORD)).data.state, "off");
    assert.equal((await again.call("GET", "/api/bootstrap")).data.profile.name, NAME);

    // Le candidat retrouve ce qui a été fait pendant le dépannage.
    const { data: trail } = await again.call("GET", "/api/support/audit");
    assert.equal(trail.ok, true);
    const seen = trail.entries.filter((e) => e.actor === "support").map((e) => e.action);
    for (const action of ["support.logs.read", "support.audit.read", "POST /api/support/queue"])
      assert.ok(seen.includes(action), action);
    const [opened] = (await again.call("GET", "/api/support/audit?action=support.opened")).data.entries;
    assert.equal(opened.actor, "local");
    assert.equal((await again.call("GET", "/api/support/audit?state=refused")).data.entries[0].state, "refused");
  } finally {
    await again?.stop();
    await s.stop();
  }
});
