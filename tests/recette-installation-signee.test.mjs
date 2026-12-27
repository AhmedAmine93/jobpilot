import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { generateKeyPairSync } from "node:crypto";
import { buildRelease } from "../lib/release.mjs";
import { prepareInstall } from "../scripts/prepare-install.mjs";

test("JPC-016 : signature et empreintes avant extraction, aucune exécution ni écrasement", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "jp-signe-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const target = path.join(root, "version vérifiée");
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const pem = (key) => key.export({ type: "spki", format: "pem" });
  const trusted = [pem(publicKey)];
  const files = new Map(
    [
      "scripts/install-user.ps1",
      "scripts/install-user.sh",
      "server.mjs",
      "package.json",
    ].map((name) => [name, Buffer.from("contenu-fictif-" + name)]),
  );
  const zip = buildRelease(files, {
    version: "1.0.0",
    commit: "0".repeat(40),
    schemaVersion: 1,
    privateKey: privateKey.export({ type: "pkcs8", format: "pem" }),
  });
  assert.throws(() => prepareInstall(zip, target, []), /Aucune clé/);
  assert.throws(
    () =>
      prepareInstall(zip, target, [
        pem(generateKeyPairSync("ed25519").publicKey),
      ]),
    /Signature/,
  );
  const bad = Buffer.from(zip);
  const index = bad.indexOf(files.get("scripts/install-user.sh"));
  assert.ok(index >= 0);
  bad[index] ^= 1;
  assert.throws(() => prepareInstall(bad, target, trusted), /altéré/);
  assert.ok(!fs.existsSync(target));
  prepareInstall(zip, target, trusted);
  for (const [name, bytes] of files)
    assert.deepEqual(fs.readFileSync(path.join(target, name)), bytes);
  assert.throws(() => prepareInstall(zip, target, trusted), { code: "EEXIST" });
  assert.ok(fs.existsSync(path.join(target, "RELEASE.json")));
});
