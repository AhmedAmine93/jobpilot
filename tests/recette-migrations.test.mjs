// Recette JP-166 et JP-299 : données de la vraie version 2.9 ouvertes par celle-ci. Coupure, disque plein, retour arrière.
import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  assertKnownSchema,
  beginMigration,
  finishMigration,
  migrationCopies,
  SCHEMA_VERSION,
} from "../server/storage/schema.mjs";
import { startServer } from "./helpers/server.mjs";

const root = path.dirname(import.meta.dirname),
  old = JSON.parse(fs.readFileSync(path.join(root, "tests/fixtures/base-2.9.json"), "utf8")),
  PLAIN = { JOBPILOT_ENCRYPT: "0" };
function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-migration-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  return dir;
}
/** Un dossier tel que la version 2.9 l'a laissé. */
function data29(t) {
  const dir = folder(t),
    db = new DatabaseSync(path.join(dir, "jobpilot.sqlite"));
  // Une seule écriture sur le disque : instruction par instruction, Windows y passe dix secondes.
  db.exec("BEGIN");
  for (const sql of old.sql) db.exec(sql);
  db.exec("COMMIT");
  db.close();
  fs.writeFileSync(path.join(dir, "local.key"), Buffer.from(old.cle), { mode: 0o600 });
  return dir;
}
function look(dir, sql = "SELECT * FROM jobs ORDER BY id", file = "jobpilot.sqlite") {
  const db = new DatabaseSync(path.join(dir, file), { readOnly: true });
  try {
    return db
      .prepare(sql)
      .all()
      .map((r) => ({ ...r }));
  } finally {
    db.close();
  }
}
/**
 * Copie d'une base coupée net, ouverte en écriture : SQLite défait alors l'écriture inachevée, comme au prochain
 * démarrage. En lecture seule, il refuserait. Le dossier d'origine garde l'état brut pour la suite de l'essai.
 */
function afterCut(dir, read) {
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), "jp-coupee-"));
  try {
    for (const name of fs.readdirSync(dir).filter((n) => /^jobpilot\.sqlite/.test(n)))
      fs.copyFileSync(path.join(dir, name), path.join(copy, name));
    const db = new DatabaseSync(path.join(copy, "jobpilot.sqlite"));
    try {
      db.exec("PRAGMA wal_checkpoint; SELECT count(*) FROM jobs");
    } finally {
      db.close();
    }
    return read(copy);
  } finally {
    fs.rmSync(copy, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}
const version = (dir, file) => look(dir, "PRAGMA user_version", file)[0].user_version;
const jobs29 = old.sql.filter((s) => s.startsWith('INSERT INTO "jobs"')).length;

test("JP-166 : la base 2.9 s'ouvre, rien n'est perdu, une copie d'avant est gardée", { timeout: 60000 }, async (t) => {
  const dir = data29(t),
    before = look(dir),
    settings = look(dir, "SELECT * FROM settings WHERE key IN ('profile','ai','watchPresets') ORDER BY key");
  const server = await startServer({ ...PLAIN, JOBPILOT_DATA: dir });
  const boot = (await server.call("GET", "/api/bootstrap")).data;
  assert.equal(boot.jobs.length, jobs29);
  assert.equal(boot.profile.name, "Camille Fictive");
  assert.match(boot.profile.cv, /Support applicatif SQL/);
  assert.equal(boot.ai.configured ?? boot.ai.connected ?? !!boot.ai, true, "la clé chiffrée par la 2.9 est relue");
  assert.equal(boot.versions.length, 1);
  const queue = (await server.call("GET", "/api/ops")).data;
  assert.deepEqual([queue.paused, queue.queue.queued, queue.queue.succeeded], [true, 1, 2]);
  await server.stop();
  assert.deepEqual(look(dir), before);
  assert.deepEqual(
    look(dir, "SELECT * FROM settings WHERE key IN ('profile','ai','watchPresets') ORDER BY key"),
    settings,
  );
  assert.equal(version(dir), SCHEMA_VERSION);
  const registry = look(dir, "SELECT version,app_version FROM schema_migrations ORDER BY version");
  assert.deepEqual([registry.length, registry[0].app_version], [SCHEMA_VERSION, "antérieure"]);
  const [copy] = migrationCopies(dir);
  assert.deepEqual([copy.from, copy.file], [1, "jobpilot.sqlite"]);
  assert.deepEqual(look(copy.dir), before);
  // Deuxième démarrage : ni nouvelle copie, ni nouvelle ligne.
  const stamp = fs.statSync(copy.dir).mtimeMs;
  await (await startServer({ ...PLAIN, JOBPILOT_DATA: dir })).stop();
  assert.equal(fs.statSync(copy.dir).mtimeMs, stamp);
  assert.equal(look(dir, "SELECT * FROM schema_migrations").length, SCHEMA_VERSION);
});

test("JP-166 : coupée à n'importe quel moment, la mise à jour reprend sans perte", { timeout: 120000 }, async (t) => {
  const dir = data29(t),
    before = look(dir);
  let cut = 0;
  for (const delay of [40, 70, 90, 110, 130, 150, 170, 190, 220, 260]) {
    const child = spawn(process.execPath, ["server.mjs"], {
      cwd: root,
      env: { ...process.env, ...PLAIN, PORT: "0", JOBPILOT_DATA: dir, JOBPILOT_MOBILE: "0", JOBPILOT_LOG: "error" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let trouble = "";
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => (trouble += chunk));
    const gone = once(child, "exit");
    await new Promise((resolve) => setTimeout(resolve, delay));
    // Windows réattribue vite un numéro de processus : l'ancien verrou peut alors sembler tenu par un autre programme.
    if (child.exitCode !== null && /"code":"EEXIST"/.test(trouble)) {
      fs.rmSync(path.join(dir, ".jobpilot.lock"));
      continue;
    }
    assert.equal(child.exitCode, null, "arrêté avant la coupure, à " + delay + " ms : " + trouble);
    child.kill("SIGKILL");
    await gone;
    afterCut(dir, (state) => {
      if (version(state) < SCHEMA_VERSION) cut++;
      assert.deepEqual(look(state), before, "coupure à " + delay + " ms");
      assert.equal(look(state, "PRAGMA integrity_check")[0].integrity_check, "ok");
    });
  }
  t.diagnostic(cut + " coupure(s) sur 10 avant la fin de la mise à jour");
  assert.ok(cut >= 1, "au moins une coupure en pleine mise à jour");
  const server = await startServer({ ...PLAIN, JOBPILOT_DATA: dir });
  assert.equal((await server.call("GET", "/api/bootstrap")).data.jobs.length, jobs29);
  await server.stop();
  assert.equal(version(dir), SCHEMA_VERSION);
  const [copy] = migrationCopies(dir);
  assert.deepEqual(look(copy.dir), before, "la copie reste celle d'avant");
  assert.deepEqual(fs.readdirSync(path.join(dir, "avant-migration")), ["schema-1"], "aucune copie partielle");
});

test("JP-166 : pas assez de place, refus avant toute écriture", (t) => {
  const dir = data29(t),
    file = path.join(dir, "jobpilot.sqlite"),
    bytes = fs.readFileSync(file),
    db = new DatabaseSync(file);
  assert.throws(() => beginMigration(db, dir, { statfs: () => ({ bavail: 10, bsize: 1048576 }) }), {
    code: "ENOSPC",
    message: /Place insuffisante.*Aucune donnée/,
  });
  db.close();
  assert.ok(fs.readFileSync(file).equals(bytes));
  assert.deepEqual(migrationCopies(dir), []);
});

test("JP-166 : retour à la version d'avant, par la commande de maintenance", { timeout: 60000 }, async (t) => {
  const dir = data29(t),
    before = look(dir);
  const server = await startServer({ ...PLAIN, JOBPILOT_DATA: dir });
  await server.call("POST", "/api/jobs", {
    body: { title: "Ajout après mise à jour", company: "D", category: "Support / SI", description: "SQL" },
  });
  const run = (...args) =>
    spawnSync(process.execPath, ["scripts/maintenance.mjs", ...args], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, JOBPILOT_DATA: dir },
    });
  assert.match(run("undo-update").stderr, /déjà ouvert/);
  await server.stop();
  const undone = run("undo-update");
  assert.equal(undone.status, 0, undone.stderr);
  assert.deepEqual([version(dir), look(dir)], [0, before]);
  const [aside] = fs.readdirSync(path.join(dir, "avant-migration")).filter((n) => n.startsWith("remplacee-"));
  assert.equal(look(path.join(dir, "avant-migration", aside)).length, jobs29 + 1, "la base remplacée est gardée");
  // Une copie abîmée est refusée, la base en place n'est pas touchée.
  const [copy] = migrationCopies(dir);
  fs.appendFileSync(path.join(copy.dir, copy.file), "x");
  assert.match(run("undo-update").stderr, /abîmée/);
  assert.deepEqual(look(dir), before);
});

test(
  "JP-299/301 : une base plus récente que le programme est refusée sans être modifiée",
  { timeout: 40000 },
  async (t) => {
    const dir = folder(t);
    await (await startServer({ ...PLAIN, JOBPILOT_DATA: dir })).stop();
    const file = path.join(dir, "jobpilot.sqlite"),
      db = new DatabaseSync(file);
    db.exec("PRAGMA user_version=" + (SCHEMA_VERSION + 1));
    assert.throws(() => assertKnownSchema(db), { code: "SCHEMA_NEWER", message: /version plus récente/ });
    db.close();
    const bytes = fs.readFileSync(file);
    await assert.rejects(startServer({ ...PLAIN, JOBPILOT_DATA: dir }), /SCHEMA_NEWER/);
    assert.ok(fs.readFileSync(file).equals(bytes));
  },
);

test("JP-299 : une transformation échoue sans rien laisser, puis réussit une seule fois", (t) => {
  const dir = data29(t),
    db = new DatabaseSync(path.join(dir, "jobpilot.sqlite"));
  let broken = true,
    runs = 0;
  const list = [
    { version: 1, name: "avant" },
    {
      version: 2,
      name: "essai",
      apply(d) {
        runs++;
        d.exec("ALTER TABLE jobs ADD COLUMN essai TEXT; UPDATE jobs SET essai='x'");
        if (broken) throw Error("panne fictive");
      },
    },
  ];
  assert.throws(() => beginMigration(db, dir, { list }), /panne fictive/);
  const columns = () =>
    db
      .prepare("PRAGMA table_info(jobs)")
      .all()
      .map((c) => c.name);
  assert.deepEqual([columns().includes("essai"), db.prepare("PRAGMA user_version").get().user_version], [false, 0]);
  broken = false;
  const state = beginMigration(db, dir, { list });
  assert.equal(finishMigration(db, state, { appVersion: "essai", list }), true);
  beginMigration(db, dir, { list });
  assert.deepEqual([columns().includes("essai"), runs], [true, 2]);
  db.close();
});

test(
  "JP-166 : base chiffrée, copie chiffrée aussi ; un changement de clé efface les copies",
  { timeout: 60000 },
  async (t) => {
    const dir = data29(t);
    const maintenance = (command) =>
      spawnSync(process.execPath, ["scripts/maintenance.mjs", command], {
        cwd: root,
        encoding: "utf8",
        env: { ...process.env, JOBPILOT_DATA: dir },
      });
    assert.equal(maintenance("encrypt").status, 0);
    const server = await startServer({ JOBPILOT_DATA: dir });
    assert.equal((await server.call("GET", "/api/bootstrap")).data.jobs.length, jobs29);
    await server.stop();
    const [copy] = migrationCopies(dir);
    assert.equal(copy.file, "jobpilot.base");
    assert.ok(!fs.readFileSync(path.join(copy.dir, copy.file)).includes("Camille"));
    // Le numéro de schéma survit au chiffrement : pas de seconde copie au démarrage suivant.
    const stamp = fs.statSync(copy.dir).mtimeMs;
    await (await startServer({ JOBPILOT_DATA: dir })).stop();
    assert.equal(fs.statSync(copy.dir).mtimeMs, stamp);
    assert.equal(maintenance("rotate-key").status, 0);
    assert.deepEqual(migrationCopies(dir), [], "une copie sous l'ancienne clé ne s'ouvrirait plus");
  },
);
