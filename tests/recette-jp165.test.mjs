// Recette JP-165 : sauvegarde et restauration chiffrées, via la commande réelle.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { encryptBytes } from "../lib/vault.mjs";

const PASSWORD = "sauvegarde-fictive-tres-longue";

test("JP-165 : installation vierge, archive modifiée, échec sans dégât, version supportée et comptages", () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), "jp165-"));
  const source = path.join(work, "source");
  const target = path.join(work, "vierge");
  const archive = path.join(work, "sauvegarde.bin");
  const run = (args, data, password = PASSWORD) =>
    spawnSync(process.execPath, ["scripts/maintenance.mjs", ...args], {
      env: { ...process.env, JOBPILOT_DATA: data, JOBPILOT_BACKUP_PASSWORD: password },
      encoding: "utf8",
    });
  fs.mkdirSync(source);
  const db = new DatabaseSync(path.join(source, "jobpilot.sqlite"));
  db.exec("PRAGMA journal_mode=WAL; CREATE TABLE cv_profiles(id TEXT); CREATE TABLE offres(id INTEGER)");
  db.exec("INSERT INTO cv_profiles VALUES('principal'),('second')");
  for (let i = 0; i < 25; i++) db.prepare("INSERT INTO offres VALUES(?)").run(i);
  db.close();
  fs.writeFileSync(path.join(source, "local.key"), Buffer.alloc(32, 7));
  fs.writeFileSync(path.join(source, "CV-original.pdf"), "%PDF-donnee-fictive");

  assert.equal(run(["backup", archive], source).status, 0);
  const sealed = fs.readFileSync(archive);
  for (const clear of ["%PDF-donnee-fictive", "cv_profiles", "SQLite format"]) assert.ok(!sealed.includes(clear));
  assert.equal(run(["backup", archive], source).status, 1, "jamais d'écrasement d'archive");

  assert.equal(run(["preview", archive], target).status, 0);
  assert.ok(!fs.existsSync(target), "la prévisualisation n'écrit rien");

  const modified = Buffer.from(sealed);
  modified[Math.floor(modified.length / 2)] ^= 1;
  const bad = path.join(work, "modifiee.bin");
  fs.writeFileSync(bad, modified);
  const truncated = path.join(work, "tronquee.bin");
  fs.writeFileSync(truncated, sealed.subarray(0, sealed.length - 40));
  const future = path.join(work, "future.bin");
  fs.writeFileSync(
    future,
    encryptBytes(Buffer.from(JSON.stringify({ format: "jobpilot-runtime-2", files: [] })), PASSWORD, "backup"),
  );
  for (const [file, password] of [[bad], [truncated], [future], [archive, "mauvais-mot-de-passe-long"]]) {
    const refused = run(["restore", file], target, password);
    assert.equal(refused.status, 1, path.basename(file));
    assert.match(refused.stderr, /Maintenance refusée/);
    assert.ok(!fs.existsSync(target));
    assert.deepEqual(
      fs.readdirSync(work).filter((n) => n.startsWith(".jobpilot-restore-")),
      [],
    );
  }

  assert.equal(run(["restore", archive], target).status, 0);
  const restored = new DatabaseSync(path.join(target, "jobpilot.sqlite"), { readOnly: true });
  assert.equal(restored.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
  assert.equal(restored.prepare("SELECT COUNT(*) AS n FROM cv_profiles").get().n, 2);
  assert.equal(restored.prepare("SELECT COUNT(*) AS n FROM offres").get().n, 25);
  restored.close();
  for (const name of ["local.key", "CV-original.pdf"])
    assert.deepEqual(fs.readFileSync(path.join(target, name)), fs.readFileSync(path.join(source, name)));

  fs.writeFileSync(path.join(target, "temoin"), "existant");
  assert.equal(run(["restore", archive], target).status, 1, "un espace existant n'est jamais remplacé");
  assert.equal(fs.readFileSync(path.join(target, "temoin"), "utf8"), "existant");
  fs.rmSync(work, { recursive: true, force: true });
});
