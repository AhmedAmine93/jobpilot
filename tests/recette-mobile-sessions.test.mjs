// Recette JP-114, 115, 116, 132, 151, 156 : matrice des permissions mobiles et vie d'une session, en HTTPS réel.
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { MOBILE_SCOPES, mobilePairing } from "../lib/mobile-pairing.mjs";
import { ROUTE_TEMPLATES } from "../lib/route-templates.mjs";
import { startMobile } from "./helpers/mobile.mjs";

// Permission exigée par chaque route du compagnon. Une route absente d'ici fait échouer le test.
const REQUIRED = {
  activity: [
    "GET events",
    "POST events/read",
    "GET alerts",
    "POST alerts/read",
    "GET native-push",
    "POST native-push",
    "GET push",
    "POST push/subscribe",
  ],
  approvals: ["GET approvals", "GET approvals/:id", "POST approvals/:id/prepare", "POST approvals/:id/execute"],
  applications: ["GET applications", "GET applications/:id", "POST applications/:id/approve"],
  negotiation: ["GET negotiation", "GET negotiation/:id"],
  interview: ["GET interviews", "GET interviews/:id", "POST interviews/:id/answer"],
  learning: ["GET learning", "PATCH learning/:id/progress"],
  watcher: [
    "GET watcher",
    "GET watcher/draft/:id",
    "POST watcher/prepare/:id",
    "POST watcher/execute/:id",
    "POST watcher/block/:id",
    "POST watcher/outcome/:id",
    "POST watcher/dismiss/:id",
  ],
  career: ["GET career"],
  profile: ["GET profile", "PATCH profile"],
  control: [
    "GET room",
    "POST room/goals",
    "POST room/ask",
    "POST room/convene",
    "POST room/close",
    "POST room/note",
    "GET agents",
    "POST agents/hardware",
    "POST agents/pause",
    "POST agents/run",
    "GET reporting",
    "POST reporting/ask",
    "GET incidents",
    "GET incidents/:id",
    "POST incidents/:id/say",
    "POST emergency",
    "GET command",
    "GET command/timeline",
  ],
  // Démarrer les agents et tenir leur navigateur : à part de « control », accordé quand quatre agents seulement partaient.
  team: [
    "GET team",
    "POST team/start",
    "POST team/stop",
    "PATCH team/agents/:id",
    "POST team/agents/:id/run",
    "GET browser",
    "POST browser/sessions/:id/pause",
    "POST browser/sessions/:id/resume",
    "POST browser/sessions/:id/close",
    "GET executions",
    "GET executions/:id",
  ],
  assistant: [
    "GET assistant",
    "POST assistant/conversations",
    "GET assistant/conversations/:id",
    "DELETE assistant/conversations/:id",
    "POST assistant/conversations/:id/messages",
    "POST assistant/conversations/:id/call",
    "POST assistant/messages/:id/accept",
    "GET voice",
    "POST voice/warm",
    "POST voice/hear",
    "POST voice/say",
  ],
};
const OPEN = [
  "session",
  "session/rotate",
  "logout",
  "pair",
  "pair/request",
  "pair/claim",
  "worker",
  "worker/claim",
  "worker/complete",
];

test("JP-114/115 : chaque route mobile exige sa permission, refus par défaut", { timeout: 90000 }, async (t) => {
  const x = await startMobile();
  t.after(x.stop);
  const known = new Set([
    ...OPEN,
    ...Object.values(REQUIRED)
      .flat()
      .map((r) => r.split(" ")[1]),
  ]);
  const declared = ROUTE_TEMPLATES.filter((r) => r.startsWith("/api/v1/")).map((r) => r.slice(8));
  const missing = declared.filter((r) => !known.has(r) && !declared.some((o) => o.startsWith(r + "/")));
  assert.deepEqual(missing, [], "routes mobiles sans permission déclarée");
  // Un appareil n'ayant que « activity » est refusé partout ailleurs.
  const minimal = await x.pair(["activity"]);
  let count = 0;
  for (const [scope, routes] of Object.entries(REQUIRED))
    for (const route of routes) {
      const [method, name] = route.split(" ");
      const url = "/api/v1/" + name.replace(":id", "inconnu");
      if (count++ % 70 === 69) await new Promise((resolve) => setTimeout(resolve, 100));
      assert.equal((await x.phone(method, url)).status, 401, "sans session : " + route);
      const res = await x.phone(method, url, { cookie: minimal.cookie });
      if (scope !== "activity") assert.equal(res.status, 403, route + " → " + res.status);
      else assert.notEqual(res.status, 401, route);
    }
  assert.deepEqual(Object.keys(REQUIRED).sort(), [...MOBILE_SCOPES].sort());
});

test("JP-115 : un appareil lié au profil A ne lit ni ne modifie rien du profil B", { timeout: 60000 }, async (t) => {
  const x = await startMobile();
  t.after(x.stop);
  const call = (method, url, body) => x.server.call(method, url, { body });
  await call("POST", "/api/jobs", {
    title: "Offre fictive",
    company: "Société fictive",
    category: "Bases de données",
    description: "SQL",
  });
  const job = (await call("GET", "/api/bootstrap")).data.jobs[0];
  const incident = (
    await call("POST", "/api/incidents", {
      jobId: job.id,
      kind: "other",
      reason: "Motif fictif du profil A",
      confirm: true,
    })
  ).data;
  await call("POST", "/api/reporting/ask", { message: "bilan" });
  const other = (await call("POST", "/api/profiles", { label: "Profil fictif B", cv: "CV fictif B", activate: false }))
    .data;
  const b = await x.pair(MOBILE_SCOPES, other.id);
  assert.deepEqual((await x.phone("GET", "/api/v1/incidents", { cookie: b.cookie })).data.incidents, []);
  assert.equal((await x.phone("GET", "/api/v1/incidents/" + incident.id, { cookie: b.cookie })).status, 404);
  assert.equal(
    (
      await x.phone("POST", "/api/v1/incidents/" + incident.id + "/say", {
        cookie: b.cookie,
        body: { expectedVersion: 1, text: "x" },
      })
    ).status,
    404,
  );
  assert.deepEqual((await x.phone("GET", "/api/v1/reporting", { cookie: b.cookie })).data.turns, []);
  assert.equal((await x.phone("GET", "/api/v1/profile", { cookie: b.cookie })).data.id, other.id);
  const a = await x.pair(MOBILE_SCOPES);
  assert.equal((await x.phone("GET", "/api/v1/incidents", { cookie: a.cookie })).data.incidents.length, 1);
  const said = await x.phone("POST", "/api/v1/incidents/" + incident.id + "/say", {
    cookie: a.cookie,
    body: { expectedVersion: incident.version, text: "Vu depuis le téléphone" },
  });
  assert.equal(said.status, 200);
  assert.match(said.data.minutes, /Vu depuis le téléphone/);
});

test(
  "JP-116/156 : rotation, rejeu, révocation et déconnexion coupent l'accès immédiatement",
  { timeout: 60000 },
  async (t) => {
    const x = await startMobile();
    t.after(x.stop);
    const session = (cookie) => x.phone("GET", "/api/v1/session", { cookie });
    const p = await x.pair(["activity", "control"]);
    assert.equal((await session(p.cookie)).status, 200);
    // L'invitation et la demande ne servent qu'une fois.
    assert.equal(
      (await x.phone("POST", "/api/v1/pair/request", { body: { secret: p.secret, deviceLabel: "Rejeu" } })).status,
      401,
    );
    assert.equal(
      (await x.phone("POST", "/api/v1/pair/claim", { body: { requestId: p.requestId, claim: p.claim } })).status,
      401,
    );
    const rotated = await x.phone("POST", "/api/v1/session/rotate", { cookie: p.cookie });
    assert.equal(rotated.status, 200);
    assert.ok(rotated.cookie && rotated.cookie !== p.cookie);
    assert.equal((await session(p.cookie)).status, 401, "ancien secret refusé");
    assert.equal((await session(rotated.cookie)).data.device.id, p.device.id);
    const revoked = await x.server.call("DELETE", "/api/mobile/devices/" + p.device.id, { body: { confirm: true } });
    assert.equal(revoked.status, 200, revoked.text);
    for (const [method, url] of [
      ["GET", "/api/v1/room"],
      ["POST", "/api/v1/emergency"],
      ["POST", "/api/v1/session/rotate"],
    ])
      assert.equal((await x.phone(method, url, { cookie: rotated.cookie, body: { confirm: true } })).status, 401, url);
    assert.equal((await x.server.call("GET", "/api/emergency")).data.active, false);
    const q = await x.pair(["activity"]);
    const out = await x.phone("POST", "/api/v1/logout", { cookie: q.cookie });
    assert.equal(out.status, 200);
    assert.match(out.cookie, /=$/);
    assert.match(out.headers["clear-site-data"], /"cache".*"storage"/);
    assert.match(out.headers["strict-transport-security"], /max-age=31536000/);
    assert.equal((await session(q.cookie)).status, 401);
  },
);

test("JP-156 : expiration à échéance fixe, y compris après rotation ; aucun secret en clair", () => {
  const db = new DatabaseSync(":memory:");
  let now = Date.parse("2026-12-26T10:00:00Z");
  const pairing = mobilePairing(db, { clock: () => now });
  const invite = pairing.invite({ profileId: "p1", scopes: ["activity"], confirm: true });
  const request = pairing.request({ secret: invite.secret, deviceLabel: "Fictif" });
  pairing.confirm({ id: request.requestId, comparison: request.comparison, confirm: true });
  const { session } = pairing.claim({ requestId: request.requestId, claim: request.claim });
  // Un téléphone utilisé tous les deux jours reste associé, sans jamais repousser l'échéance de sept jours.
  for (let i = 0; i < 3; i++) {
    now += 2 * 86400000;
    pairing.authenticate(session);
  }
  const next = pairing.rotate(session);
  assert.ok(next.seconds <= 86400);
  assert.throws(() => pairing.rotate(session), { status: 401 });
  const stored = JSON.stringify(db.prepare("SELECT * FROM mobile_devices").all());
  for (const secret of [session, next.session]) assert.ok(!stored.includes(secret));
  now += 86400001;
  assert.throws(() => pairing.authenticate(next.session), { status: 401 });
});

test("JP-151 : trois jours sans contact ferment la session, avant même l'échéance", () => {
  const db = new DatabaseSync(":memory:");
  let now = Date.parse("2026-12-26T10:00:00Z");
  const pairing = mobilePairing(db, { clock: () => now });
  const invite = pairing.invite({ profileId: "p1", scopes: ["activity"], confirm: true });
  const request = pairing.request({ secret: invite.secret, deviceLabel: "Fictif" });
  pairing.confirm({ id: request.requestId, comparison: request.comparison, confirm: true });
  const { session } = pairing.claim({ requestId: request.requestId, claim: request.claim });
  now += 3 * 86400000 - 1000;
  assert.equal(pairing.authenticate(session).label, "Fictif");
  now += 3 * 86400000;
  assert.throws(() => pairing.authenticate(session), { status: 401 });
});
