// CR-03 de la contre-revue n° 2 de la PR 39 (JP-254, JP-157) : un système qui refuse une mesure ne prive pas du
// diagnostic. La maintenance sert justement quand quelque chose ne va pas.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { mobileCertificate } from "../server/modules/mobile/certificate.mjs";
import { createSupportService } from "../server/modules/support/service.mjs";
import { startServer } from "./helpers/server.mjs";

const blind = "--import=" + new URL("./fixtures/sans-cartes-reseau.mjs", import.meta.url).href;

test("CR-03 : cartes réseau illisibles, la maintenance et le diagnostic répondent", { timeout: 40000 }, async (t) => {
  const server = await startServer({ NODE_OPTIONS: blind });
  t.after(server.stop);
  const ok = async (url) => {
    const { status, data } = await server.call("GET", url);
    assert.equal(status, 200, url);
    return data;
  };
  const { services } = await ok("/api/support/maintenance");
  for (const id of ["Base de données", "File des agents", "Compagnon HTTPS"])
    assert.ok(
      services.some((s) => s.id === id),
      id,
    );
  assert.ok((await ok("/api/diagnostics")).checks.length > 5);
  await ok("/api/workshop/runtime");
  assert.ok((await ok("/api/support/bundle")).services.length > 5);
  assert.deepEqual((await ok("/api/mobile/status")).addresses, []);
});

test("CR-03 : cartes réseau illisibles, le certificat n'est pas déclaré périmé pour autant", (t) => {
  const real = os.networkInterfaces;
  t.after(() => (os.networkInterfaces = real));
  const kept = {};
  const tls = mobileCertificate({ secrets: (k) => kept[k], storeSecret: (k, v) => (kept[k] = v) });
  const cards = (address) => () => ({ eth0: [{ family: "IPv4", internal: false, address }] });
  os.networkInterfaces = cards("192.168.1.20");
  assert.equal(tls.create({ confirm: true, host: "192.168.1.20" }).moved, false);
  os.networkInterfaces = cards("192.168.1.77");
  assert.equal(tls.view().moved, true, "adresse vraiment changée");
  os.networkInterfaces = () => {
    throw Object.assign(Error("refusé"), { code: "ERR_SYSTEM_ERROR" });
  };
  assert.deepEqual([tls.view().moved, tls.addresses()], [false, []]);
});

test("CR-03 : contrôles du poste en panne, la maintenance rend le reste et le dit", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-restreint-")),
    db = new DatabaseSync(":memory:"),
    lines = [];
  t.after(() => (db.close(), fs.rmSync(dir, { recursive: true, force: true })));
  const { support } = createSupportService({
    db,
    diagnostics: async () => {
      throw Error("contenu privé fictif");
    },
    log: { warn: (event, fields) => lines.push(JSON.stringify([event, fields])) },
    queue: { status: () => ({ paused: false, counts: {} }) },
    activity: { health: () => ({ pending: 0, orphaned: 0, unknownVersions: 0 }) },
    get: (_key, value = null) => value,
    set() {},
    profiles: { active: () => ({ id: "p1" }) },
    audit: { act() {}, rows: () => [], verify: () => ({ ok: true, count: 0 }) },
  });
  const { services } = await support.maintenance();
  assert.equal(services.find((s) => s.id === "Base de données").state, "ok");
  assert.equal(services.find((s) => s.id === "Contrôles du poste").state, "unknown");
  assert.equal(lines.length, 1);
  assert.match(lines[0], /support\.diagnostics_failed/);
  assert.doesNotMatch(lines[0], /contenu privé/);
});
