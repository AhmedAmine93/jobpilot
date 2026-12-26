// Recette JP-082 : association temporaire, confirmation PC et révocation.
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mobilePairing } from "../lib/mobile-pairing.mjs";

test("JP-082 : défi à usage unique et expirant, confirmation PC obligatoire, sessions révocables, rejeu refusé", () => {
  const db = new DatabaseSync(":memory:");
  let time = Date.parse("2026-12-20T10:00:00Z");
  const pairing = mobilePairing(db, { clock: () => time });
  const invite = () => pairing.invite({ profileId: "p1", scopes: ["activity"], confirm: true });
  assert.throws(() => pairing.invite({ profileId: "p1", scopes: ["activity"] }));

  const first = invite();
  const replaced = invite();
  assert.throws(() => pairing.request({ secret: first.secret, deviceLabel: "Ancien QR" }), { status: 401 });
  const request = pairing.request({ secret: replaced.secret, deviceLabel: "Téléphone fictif" });
  assert.throws(() => pairing.request({ secret: replaced.secret, deviceLabel: "Rejeu" }), { status: 401 });
  assert.equal(pairing.claim(request).pending, true, "aucune session avant confirmation sur le PC");
  assert.equal(pairing.devices().length, 0);
  const wrong = request.comparison === "000000" ? "000001" : "000000";
  assert.throws(() => pairing.confirm({ id: request.requestId, comparison: wrong, confirm: true }), { status: 409 });
  assert.throws(() => pairing.confirm({ id: request.requestId, comparison: request.comparison }));
  pairing.confirm({ id: request.requestId, comparison: request.comparison, confirm: true });
  const { session, device } = pairing.claim(request);
  assert.throws(() => pairing.claim(request), { status: 401 });
  assert.equal(pairing.authenticate(session).id, device.id);

  const expired = invite();
  time += 5 * 60_000 + 1;
  assert.throws(() => pairing.request({ secret: expired.secret, deviceLabel: "Trop tard" }), { status: 401 });
  pairing.revoke(device.id);
  assert.throws(() => pairing.authenticate(session), { status: 401 });
  const stored = JSON.stringify(db.prepare("SELECT * FROM mobile_devices").all());
  for (const secret of [session, replaced.secret, request.claim]) assert.ok(!stored.includes(secret));
  db.close();
});
