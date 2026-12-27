// Recette JP-117 : mot de passe local avant les actions sensibles.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import net from "node:net";
import { once } from "node:events";
import { spawnSync } from "node:child_process";
import { reauthentication, SENSITIVE, sensitiveAction } from "../server/modules/protection/reauth.mjs";
import { ROUTE_TEMPLATES } from "../lib/route-templates.mjs";
import { PASSWORD as LOCAL, startServer, workspace } from "./helpers/server.mjs";

const PASSWORD = "phrase locale fictive";
function setup({ required = true } = {}) {
  const values = new Map(),
    acts = [];
  let now = 1e12;
  const reauth = reauthentication({
    get: (k) => values.get(k) ?? null,
    set: (k, v) => values.set(k, v),
    audit: { act: (a) => acts.push(a) },
    words: () => ["Personne", "Fictive"],
    clock: () => now,
    required,
  });
  return { reauth, values, acts, tick: (ms) => (now += ms) };
}

test("JP-117 : obligatoire avant toute action sensible, jamais gardé en clair ; facultatif en démonstration", () => {
  const demo = setup({ required: false });
  assert.equal(demo.reauth.missing("GET", "/api/backup"), null);
  demo.reauth.setPassword({ password: PASSWORD });
  demo.reauth.removePassword({ current: PASSWORD });
  const x = setup();
  assert.match(x.reauth.missing("GET", "/api/backup"), /exporter/, "réclamé avant même d'exister");
  assert.equal(x.reauth.missing("GET", "/api/bootstrap"), null);
  assert.throws(() => x.reauth.setPassword({ password: "court" }), /10 caractères/);
  for (const password of ["qwertyuiop", "JobPilot2026", "aaaaaaaaaaaa", "Personnefictive1"])
    assert.throws(() => x.reauth.setPassword({ password }), /trop courant|fuites publiques/, password);
  x.reauth.setPassword({ password: PASSWORD });
  assert.ok(!JSON.stringify([...x.values]).includes(PASSWORD));
  assert.match(x.reauth.missing("GET", "/api/backup"), /exporter/);
  assert.equal(x.reauth.missing("GET", "/api/bootstrap"), null);
  assert.throws(() => x.reauth.setPassword({ password: "un autre mot de passe" }), /incorrect/);
  assert.throws(() => x.reauth.removePassword({ current: PASSWORD }), { status: 409, message: /obligatoire/ });
  assert.deepEqual(x.acts, ["protection.password.changed", "protection.password.refused"]);
});

test("JP-117 : accès de cinq minutes, propre à un onglet, fermé à la demande ou au changement de mot de passe", () => {
  const x = setup();
  x.reauth.setPassword({ password: PASSWORD });
  const { token, seconds } = x.reauth.unlock({ password: PASSWORD });
  assert.equal(seconds, 300);
  assert.equal(x.reauth.missing("GET", "/api/backup", token), null);
  for (const other of [undefined, "", "x".repeat(43), token.slice(1)])
    assert.ok(x.reauth.missing("GET", "/api/backup", other), "un autre onglet doit le demander aussi");
  x.tick(301000);
  assert.ok(x.reauth.missing("GET", "/api/backup", token));
  const again = x.reauth.unlock({ password: PASSWORD }).token;
  x.reauth.lock();
  assert.ok(x.reauth.missing("GET", "/api/backup", again));
  const last = x.reauth.unlock({ password: PASSWORD }).token;
  x.reauth.setPassword({ current: PASSWORD, password: "nouvelle phrase locale" });
  assert.ok(x.reauth.missing("GET", "/api/backup", last));
});

test("JP-117 : cinq essais, puis une attente qui double, même avec le bon mot de passe", () => {
  const x = setup();
  x.reauth.setPassword({ password: PASSWORD });
  const wrong = () => x.reauth.unlock({ password: "mauvais" });
  for (let i = 0; i < 5; i++) assert.throws(wrong, /incorrect/);
  assert.throws(() => x.reauth.unlock({ password: PASSWORD }), /Trop d’essais. Attends 1 min/);
  x.tick(61000);
  assert.throws(wrong, /incorrect/);
  assert.throws(wrong, /Attends 2 min/);
  x.tick(121000);
  assert.ok(x.reauth.unlock({ password: PASSWORD }).token);
});

test("JP-117 : la liste couvre export, suppression, appareils, comptes et protection, et chaque route existe", () => {
  for (const [method, url] of [
    ["GET", "/api/backup"],
    ["POST", "/api/privacy/profile/export"],
    ["DELETE", "/api/privacy/profile"],
    ["DELETE", "/api/privacy/mail"],
    ["POST", "/api/mobile/invite"],
    ["POST", "/api/mobile/confirm"],
    ["POST", "/api/workers/enroll"],
    ["POST", "/api/accounts"],
    ["POST", "/api/accounts/abc/connect"],
    ["POST", "/api/ai/config"],
    ["POST", "/api/emergency/release"],
    ["POST", "/api/protection/encryption"],
  ])
    assert.ok(sensitiveAction(method, url), method + " " + url);
  // L'arrêt d'urgence doit rester immédiat.
  assert.equal(sensitiveAction("POST", "/api/emergency/engage"), null);
  for (const s of SENSITIVE)
    assert.ok(
      ROUTE_TEMPLATES.some((r) => s.pattern.test(r.replace(":id", "abc"))),
      String(s.pattern),
    );
});

test("JP-117 : sur le vrai serveur, refus sans effet, puis passage avec l'accès", { timeout: 40000 }, async (t) => {
  const server = await startServer();
  t.after(server.stop);
  const { call } = server;
  // Installation neuve : rien ne sort tant qu'aucun mot de passe n'est choisi, et le reste fonctionne.
  const raw = { password: false };
  for (const s of SENSITIVE) {
    const path = s.pattern.source.slice(1, -1).replaceAll("\\/", "/");
    if (/[(\[]/.test(path)) continue;
    const r = await call(s.method, path, { ...raw, ...(s.method === "GET" ? {} : { body: { confirm: true } }) });
    assert.deepEqual([r.status, r.data.code], [403, "password-to-create"], path);
  }
  assert.equal((await call("GET", "/api/jobs", raw)).status, 404);
  assert.equal((await call("GET", "/api/protection", raw)).data.passwordRequired, true);
  const set = (body) => call("POST", "/api/protection/password", { body });
  assert.equal((await set({ password: PASSWORD })).data.password, true);
  const before = server.snapshot();
  const refused = await call("POST", "/api/ai/config", {
    ...raw,
    body: { key: "sk-fictive", model: "gpt-4.1-mini" },
  });
  assert.deepEqual([refused.status, refused.data.code], [403, "password-required"]);
  assert.equal((await call("GET", "/api/backup", raw)).status, 403);
  assert.equal((await set({ current: PASSWORD, remove: true })).status, 409, "obligatoire : changé, jamais retiré");
  assert.deepEqual(server.snapshot(), before);
  const { token } = (await call("POST", "/api/protection/unlock", { body: { password: PASSWORD } })).data;
  const headers = { "X-Jobpilot-Unlock": token };
  assert.equal((await call("GET", "/api/backup", { headers })).status, 200);
  assert.equal(
    (await call("POST", "/api/ai/config", { headers, body: { key: "sk-fictive", model: "gpt-4.1-mini" } })).status,
    200,
  );
  assert.ok(!(await call("GET", "/api/backup", { headers })).text.includes("localPassword"), "absent de l'export");
  assert.doesNotMatch(server.output(), /phrase locale/);
  const db = fs
    .readdirSync(server.dir)
    .filter((n) => !n.endsWith("-shm")) // index partagé, verrouillé par SQLite sous Windows
    .map((n) => fs.readFileSync(path.join(server.dir, n)));
  assert.ok(db.every((b) => !b.includes(PASSWORD)));
});

test("JP-117 : mot de passe oublié, seul le compte du PC peut l'effacer", { timeout: 40000 }, async (t) => {
  const server = await startServer();
  await server.call("POST", "/api/protection/password", { body: { password: PASSWORD } });
  const reset = () =>
    spawnSync(process.execPath, ["scripts/maintenance.mjs", "reset-password"], {
      encoding: "utf8",
      env: { ...process.env, JOBPILOT_DATA: server.dir },
    });
  t.after(server.stop);
  assert.match(reset().stderr, /déjà ouvert/, "impossible pendant que JobPilot tourne");
});

test(
  "JP-117/147 : changer le mot de passe peut aussi déconnecter téléphones et autres PC",
  { timeout: 40000 },
  async (t) => {
    // Un autre PC ne s'associe que par le canal HTTPS : certificat créé, puis redémarrage avec le compagnon.
    const { start } = workspace(t, "jp-sessions-");
    const probe = net.createServer().listen(0, "127.0.0.1");
    await once(probe, "listening");
    const { port } = probe.address();
    await new Promise((resolve) => probe.close(resolve));
    const setup = await start();
    await setup.call("POST", "/api/mobile/certificate", { body: { confirm: true, host: "127.0.0.1", port } });
    await setup.stop();
    const server = await start({ JOBPILOT_MOBILE: "1" });
    const { call } = server;
    const enroll = () =>
      call("POST", "/api/workers/enroll", {
        body: { confirm: true, label: "Autre PC fictif", profileId: server.profile.id },
      });
    const made = await enroll();
    assert.ok(made.status < 300, made.text);
    const active = async () => (await call("GET", "/api/workers")).data.workers.filter((w) => !w.revoked).length;
    assert.equal(await active(), 1);
    const change = (body) => call("POST", "/api/protection/password", { body });
    await change({ current: LOCAL, password: "deuxième phrase locale" });
    assert.equal(await active(), 1, "sans le demander, rien n'est coupé");
    await change({ current: "faux mot de passe", password: "troisième phrase locale", closeSessions: true });
    assert.equal(await active(), 1, "un mauvais mot de passe ne déconnecte personne");
    const done = await change({
      current: "deuxième phrase locale",
      password: "troisième phrase locale",
      closeSessions: true,
    });
    assert.equal(done.status, 200, done.text);
    assert.equal(await active(), 0);
  },
);
