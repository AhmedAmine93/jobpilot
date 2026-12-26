// Recette JP-301 : version signée, installée, refusée, coupée à chaque étape, puis retirée. Clés éphémères, données fictives.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { RELEASE_KEYS } from "../lib/release-keys.mjs";
import { assertUpgrade, buildRelease, compareVersions, verifyRelease } from "../lib/release.mjs";
import { zipStored } from "../lib/office-docs.mjs";
import { collect } from "../scripts/release.mjs";
import { install, rollback } from "../scripts/update-local.mjs";
import { apply, undo, WORK, writeState } from "../scripts/update-swap.mjs";
import { SCHEMA_VERSION } from "../server/storage/schema.mjs";

const pair = () => {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  return {
    public: publicKey.export({ type: "spki", format: "pem" }),
    private: privateKey.export({ type: "pkcs8", format: "pem" }),
  };
};
const key = pair(),
  other = pair(),
  small = new Map([
    ["package.json", Buffer.from('{"version":"9.0.0"}')],
    ["lib/a.mjs", Buffer.from("export const a = 1;\n")],
  ]);
const build = (files = small, options = {}) =>
  buildRelease(files, {
    version: "9.0.0",
    commit: "x",
    schemaVersion: SCHEMA_VERSION,
    privateKey: key.private,
    ...options,
  });
function temp(t, name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), name));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  return dir;
}
/** Empreinte de tout un dossier, pour prouver un retour à l'identique. */
function tree(dir, skip = []) {
  const hash = createHash("sha256");
  for (const e of fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .sort((a, b) => (path.join(a.parentPath, a.name) < path.join(b.parentPath, b.name) ? -1 : 1))) {
    const file = path.join(e.parentPath, e.name),
      name = path.relative(dir, file);
    if (skip.some((s) => name === s || name.startsWith(s + path.sep))) continue;
    hash.update(name + (e.isFile() ? fs.readFileSync(file, "base64") : "/"));
  }
  return hash.digest("hex");
}

test("JP-301 : seule une archive signée, complète et intacte est lue", () => {
  const zip = build();
  assert.equal(verifyRelease(zip, [other.public, key.public]).manifest.version, "9.0.0");
  assert.throws(() => verifyRelease(zip, [other.public]), /Signature inconnue/);
  assert.throws(() => verifyRelease(zip, []), /Aucune clé/);
  assert.deepEqual([...RELEASE_KEYS], [], "aucune clé n'est approuvée sans le propriétaire");
  // Un seul octet changé, où que ce soit dans le contenu.
  for (const text of ["export const a = 1", '"version":"9.0.0"}', '"schemaVersion"']) {
    const bad = Buffer.from(zip),
      at = bad.indexOf(text);
    bad[at + 3] ^= 1;
    assert.throws(() => verifyRelease(bad, [key.public]), /altéré|Signature|non reconnue/, text);
  }
  assert.throws(
    () => verifyRelease(zip.subarray(0, zip.length - 200), [key.public]),
    /tronquée|non reconnue|Signature/,
  );
  const { manifest } = verifyRelease(zip, [key.public]);
  const entry = (name) => zip.subarray(zip.indexOf(name) + name.length);
  const raw = Buffer.from(JSON.stringify(manifest)),
    signature = entry("RELEASE.sig").subarray(0, 88);
  const packed = (...files) => zipStored([["RELEASE.json", raw], ["RELEASE.sig", signature], ...files]);
  const both = [...small];
  assert.equal(verifyRelease(packed(...both), [key.public]).files.size, 2);
  assert.throws(() => verifyRelease(packed(both[0]), [key.public]), /absent/);
  assert.throws(
    () => verifyRelease(packed(...both, ["lib/pirate.mjs", Buffer.from("x")]), [key.public]),
    /non déclaré/,
  );
  assert.throws(() => verifyRelease(packed(...both, both[0]), [key.public]), /double/);
  for (const name of ["../x.mjs", "/etc/x", "a/../../x", "C:/x", "a\\b", "con.md", "a/.git/config", "x "])
    assert.throws(() => build(new Map([[name, Buffer.from("x")]])), /Chemin refusé/, name);
});

test("JP-301 : retour en arrière, données trop récentes et vieux Node refusés", () => {
  const now = { version: "3.1.0", schemaVersion: 2, node: "24.1.0" };
  const make = (version, schemaVersion = 2, minNode = 24) => ({ version, schemaVersion, minNode });
  assertUpgrade(make("3.1.1"), now);
  assertUpgrade(make("4.0.0", 3), now);
  assert.throws(() => assertUpgrade(make("3.1.0"), now), /déjà installée/);
  assert.throws(() => assertUpgrade(make("3.1.0-dev"), now), /plus récente/);
  assert.throws(() => assertUpgrade(make("3.0.9", 5), now), /plus récente/);
  assert.throws(() => assertUpgrade(make("3.2.0", 1), now), /données actuelles/);
  assert.throws(() => assertUpgrade(make("3.2.0", 2, 26), now), /Node 26/);
  assert.ok(compareVersions("3.10.0", "3.9.0") > 0 && compareVersions("3.1.0-dev", "3.1.0") < 0);
  assert.throws(() => compareVersions("dernière", "1.0.0"), /invalide/);
});

test("JP-301 : échange coupé à chaque renommage, l'ancienne version revient à l'identique", (t) => {
  const root = temp(t, "jp-echange-"),
    put = (name, text) => {
      fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
      fs.writeFileSync(path.join(root, name), text);
    };
  const start = () => {
    fs.rmSync(root, { recursive: true, force: true });
    for (const name of ["lib/a.mjs", "server.mjs", "ancien/b.mjs", "runtime/base", "node_modules/x/index.js"])
      put(name, "avant " + name);
    for (const name of ["lib/a.mjs", "server.mjs", "nouveau/c.mjs"]) put(WORK + "/next/" + name, "après " + name);
    writeState(root, {
      phase: "ready",
      from: "1",
      to: "2",
      entries: ["ancien", "lib", "nouveau", "server.mjs"],
      dropped: ["ancien"],
    });
  };
  const failing = (limit) => {
    let n = 0;
    return (a, b) => {
      if (n++ === limit) throw Error("coupure fictive");
      fs.renameSync(a, b);
    };
  };
  start();
  const before = tree(root, [WORK]);
  let cuts = 0;
  for (let i = 0; ; i++) {
    start();
    try {
      apply(root, { rename: failing(i) });
      break;
    } catch (e) {
      if (!/fictive/.test(e.message)) throw e;
    }
    cuts++;
    // Le retour arrière peut lui-même être coupé, puis relancé.
    for (let j = 0; ; j++) {
      try {
        undo(root, { rename: failing(j) });
        break;
      } catch (e) {
        if (!/fictive/.test(e.message)) throw e;
      }
    }
    assert.equal(tree(root), before, "coupure au renommage " + i);
  }
  assert.equal(cuts, 6);
  assert.equal(fs.readFileSync(path.join(root, "lib/a.mjs"), "utf8"), "après lib/a.mjs");
  assert.ok(!fs.existsSync(path.join(root, "ancien")) && fs.existsSync(path.join(root, "nouveau/c.mjs")));
  assert.equal(
    fs.readFileSync(path.join(root, "runtime/base"), "utf8"),
    "avant runtime/base",
    "les données restent en place",
  );
  undo(root);
  assert.equal(tree(root), before);
});

test(
  "JP-301 : vraie installation, sauvegarde, essai, données conservées, puis retour",
  { timeout: 180000 },
  async (t) => {
    const base = temp(t, "jp-maj-"),
      root = path.join(base, "jobpilot"),
      data = path.join(base, "donnees"),
      said = [];
    const files = collect();
    for (const [name, bytes] of files) {
      fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
      fs.writeFileSync(path.join(root, name), bytes);
    }
    const env = { JOBPILOT_DATA: data, JOBPILOT_BACKUP_PASSWORD: "phrase fictive de sauvegarde" };
    const saved = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
    Object.assign(process.env, env);
    t.after(() => {
      for (const [k, v] of Object.entries(saved)) v === undefined ? delete process.env[k] : (process.env[k] = v);
    });
    // Les données de la version 2.9 serviront de données de l'utilisateur.
    const old = JSON.parse(fs.readFileSync(new URL("./fixtures/base-2.9.json", import.meta.url), "utf8"));
    const { DatabaseSync } = await import("node:sqlite");
    fs.mkdirSync(data);
    const db = new DatabaseSync(path.join(data, "jobpilot.sqlite"));
    db.exec("BEGIN");
    for (const sql of old.sql) db.exec(sql);
    db.exec("COMMIT");
    db.close();
    fs.writeFileSync(path.join(data, "local.key"), Buffer.from(old.cle), { mode: 0o600 });
    const count = () => {
      const d = new DatabaseSync(path.join(data, "jobpilot.sqlite"), { readOnly: true });
      try {
        return d.prepare("SELECT COUNT(*) AS n FROM jobs").get().n;
      } finally {
        d.close();
      }
    };
    const archive = (change, name = "v.zip", version = "3.2.0") => {
      const next = new Map(files);
      const pkg = JSON.parse(files.get("package.json"));
      next.set("package.json", Buffer.from(JSON.stringify({ ...pkg, version })));
      change?.(next);
      const file = path.join(base, name);
      fs.writeFileSync(file, build(next, { version }));
      return file;
    };
    const say = (text) => said.push(text),
      options = { root, keys: [key.public], say },
      before = tree(root);
    const backup = (n) => path.join(base, "sauvegarde-" + n + ".jpbak");

    await assert.rejects(install(archive(), backup(0), { ...options, keys: [other.public] }), /Signature inconnue/);
    await assert.rejects(install(archive(null, "vieille.zip", "3.0.0"), backup(0), options), /plus récente/);
    assert.ok(!fs.existsSync(backup(0)), "refusée avant toute action");
    const broken = archive((m) => m.set("server.mjs", Buffer.from("throw Error('panne fictive');")), "cassee.zip");
    await assert.rejects(install(broken, backup(1), options), /ne démarre pas/);
    assert.equal(tree(root), before, "essai à part : l'installation n'a pas bougé");

    await install(
      archive((m) => m.set("lib/ajout.mjs", Buffer.from("export {};\n"))),
      backup(2),
      options,
    );
    assert.equal(JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version, "3.2.0");
    assert.ok(fs.existsSync(path.join(root, "lib/ajout.mjs")));
    assert.ok(said.some((s) => /Sauvegarde relue/.test(s)));
    assert.equal(count(), 3, "données intactes");
    assert.ok(fs.statSync(backup(2)).size > 1000);

    assert.equal(rollback({ root, say }), "3.1.0-dev");
    assert.equal(tree(root), before);
    assert.throws(() => rollback({ root, say }), /Aucune version précédente/);

    // Coupure réelle du processus au milieu de l'échange, puis réparation par le fichier autonome.
    const script = path.join(base, "coupe.mjs");
    fs.writeFileSync(
      script,
      `import fs from "node:fs"; let n = 0; const real = fs.renameSync;
     fs.renameSync = (a, b) => { if (String(a).endsWith("server") && n++ === 0) process.kill(process.pid, "SIGKILL"); return real(a, b); };
     const { syncBuiltinESMExports } = await import("node:module"); syncBuiltinESMExports();
     const { install } = await import(${JSON.stringify(new URL("../scripts/update-local.mjs", import.meta.url).href)});
     await install(${JSON.stringify(archive())}, ${JSON.stringify(backup(3))}, { root: ${JSON.stringify(root)}, keys: [${JSON.stringify(key.public)}] });`,
    );
    const cut = spawnSync(process.execPath, [script], { encoding: "utf8", env: process.env });
    assert.notEqual(cut.status, 0);
    assert.notEqual(tree(root, [WORK]), before, "l'échange était bien commencé");
    await assert.rejects(install(archive(), backup(4), options), /coupée/);
    // Par un lien vers le dossier, comme /var sur macOS.
    fs.symlinkSync(root, path.join(base, "lien"), "junction");
    const repaired = spawnSync(process.execPath, [path.join(base, "lien", WORK, "recover.mjs")], { encoding: "utf8" });
    assert.equal(repaired.status, 0, repaired.stderr);
    assert.match(repaired.stdout, /remise en place/);
    assert.equal(tree(root), before);
    assert.equal(count(), 3);
  },
);
