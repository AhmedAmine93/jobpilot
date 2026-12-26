import fs from "node:fs";
import { DATA, DEMO, VERSION } from "../config.mjs";
import { openStorage } from "./open.mjs";
import { beginMigration, finishMigration } from "./schema.mjs";
import { settingHistory } from "./setting-history.mjs";
import { runtimeLock } from "../../lib/runtime-lock.mjs";
import { demoHandle } from "../config.mjs";

// Base SQLite, en clair ou chiffrée, réglages, offres et valeurs scellées.
export function createStore({ log } = {}) {
  fs.mkdirSync(DATA, { recursive: true, mode: 0o700 });
  const unlockRuntime = runtimeLock(DATA);
  const { db, files, remember, seal, unseal, sealed, failure } = openStorage(DATA, { sealNew: !DEMO });
  if (failure) log?.error("storage.encryption_failed", { code: failure.code });
  if (db.recovery?.discarded) log?.warn("storage.incomplete_write_ignored");
  if (DEMO) demoHandle.db = db;
  const migration = beginMigration(db, DATA);
  db.exec(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, payload TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT, job_id TEXT, kind TEXT, detail TEXT, created TEXT);
 CREATE TABLE IF NOT EXISTS mails(id TEXT PRIMARY KEY, payload TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS versions(id TEXT PRIMARY KEY, job_id TEXT, label TEXT, text TEXT, created TEXT);
 CREATE TABLE IF NOT EXISTS sends(id TEXT PRIMARY KEY, status TEXT, created TEXT);`);
  const emptyProfile = { name: "Candidat", headline: "", location: "", cv: "", source: "Saisie locale" };
  const get = (k, def = null) => {
    const row = db.prepare("SELECT value FROM settings WHERE key=?").get(k);
    return row ? JSON.parse(row.value) : def;
  };
  const writeSetting = (k, v) =>
    db
      .prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value")
      .run(k, JSON.stringify(v));
  const settingChanges = settingHistory(db, { get, set: writeSetting });
  const { set } = settingChanges;
  const putJob = (j) =>
    db
      .prepare("INSERT INTO jobs(id,payload) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload")
      .run(j.id, JSON.stringify(j));
  const allJobs = () =>
    db
      .prepare("SELECT payload FROM jobs")
      .all()
      .map((r) => JSON.parse(r.payload));
  const jobById = (id) => {
    const r = db.prepare("SELECT payload FROM jobs WHERE id=?").get(id);
    return r ? JSON.parse(r.payload) : null;
  };
  const event = (id, kind, detail) =>
    db
      .prepare("INSERT INTO events(job_id,kind,detail,created) VALUES(?,?,?,?)")
      .run(id, kind, detail, new Date().toISOString());
  if (!get("initialized")) {
    set("profile", emptyProfile);
    set("initialized", true);
    set("importStats", { importedRows: 0, duplicates: 0 });
  }
  remember();
  function transaction(fn) {
    db.exec("SAVEPOINT career_change");
    try {
      const result = fn();
      db.exec("RELEASE career_change");
      return result;
    } catch (e) {
      db.exec("ROLLBACK TO career_change; RELEASE career_change");
      throw e;
    }
  }
  const versionColumns = new Set(
    db
      .prepare("PRAGMA table_info(versions)")
      .all()
      .map((row) => row.name),
  );
  if (!versionColumns.has("profile_id"))
    db.exec("ALTER TABLE versions ADD COLUMN profile_id TEXT NOT NULL DEFAULT 'principal'");
  if (!versionColumns.has("profile_label"))
    db.exec("ALTER TABLE versions ADD COLUMN profile_label TEXT NOT NULL DEFAULT 'CV principal'");
  const sendColumns = new Set(
    db
      .prepare("PRAGMA table_info(sends)")
      .all()
      .map((row) => row.name),
  );
  if (!sendColumns.has("job_id")) db.exec("ALTER TABLE sends ADD COLUMN job_id TEXT");
  if (!sendColumns.has("kind")) db.exec("ALTER TABLE sends ADD COLUMN kind TEXT");
  db.exec("CREATE INDEX IF NOT EXISTS sends_job_id ON sends(job_id,kind)");
  const secrets = (k) => unseal(get(k));
  const storeSecret = (k, v) => set(k, v ? seal(v) : null);
  return {
    db,
    files,
    storage: { sealed, failed: !!failure },
    // À appeler quand tous les modules ont créé leurs tables.
    finishSchema: () => finishMigration(db, migration, { appVersion: VERSION }),
    get,
    set,
    settingChanges,
    putJob,
    allJobs,
    jobById,
    event,
    transaction,
    seal,
    unseal,
    secrets,
    storeSecret,
    unlockRuntime,
  };
}
