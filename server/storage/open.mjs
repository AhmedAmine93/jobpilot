import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  adoptNextKey,
  dropNextKey,
  forgetKey,
  keyMode,
  loadMaster,
  MISSING_KEY,
  prepareNextKey,
  readNextKey,
  resealAll,
  sealer,
  useKey,
} from "../../lib/keys.mjs";
import { assertKnownSchema, forgetCopies } from "./schema.mjs";
import { isSealed, openDatabase, PLAIN, sealFolder, SEALED, unsealFolder } from "./sealed-database.mjs";
import { privateFiles } from "./private-files.mjs";
import { readBase } from "./sealed-file.mjs";

const PROBE = "keyProbe",
  FILES_KEY = "filesKey";
const setting = (db, key) => {
  const known = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='settings'").get();
  const row = known && db.prepare("SELECT value FROM settings WHERE key=?").get(key);
  return row ? JSON.parse(row.value) : null;
};
const saveSetting = (db, key, value) =>
  db
    .prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value")
    .run(key, JSON.stringify(value));

/** La clé suivante est la bonne si, et seulement si, les données sont déjà passées à elle. */
function dataUses(folder, master) {
  try {
    if (isSealed(folder)) return !!readBase(path.join(folder, SEALED), useKey(master, "base"));
    const db = openDatabase(folder);
    try {
      return sealer(master).unseal(setting(db, PROBE)) === "ok";
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
}
/** Ouvre la clé et la base, et termine ce qu'un arrêt brutal aurait laissé à moitié fait. */
export function openStorage(folder, options = {}) {
  const hadKey = !!keyMode(folder);
  // Installation neuve : chiffrée dès le premier fichier, sauf refus explicite. Une base existante n'est pas touchée.
  const choice = process.env.JOBPILOT_ENCRYPT;
  const born = (choice === "1" || (options.sealNew && choice !== "0")) && !hasData(folder);
  if (born) {
    const first = openDatabase(folder);
    first.exec("CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)");
    saveSetting(first, "databaseEncryption", { wanted: true });
    first.close();
  }
  let master = loadMaster(folder, options);
  const next = readNextKey(folder, options);
  if (next) {
    if (dataUses(folder, next)) {
      adoptNextKey(folder, options);
      master.fill(0);
      master = next;
    } else dropNextKey(folder, options);
  }
  const baseKey = useKey(master, "base"),
    values = sealer(master);
  let db = openDatabase(folder, baseKey),
    failure = null;
  // Le témoin prouve que cette clé est celle des données. Sans lui, la base date d'avant et n'en a pas encore.
  const probe = setting(db, PROBE);
  if (probe) {
    let same = false;
    try {
      same = values.unseal(probe) === "ok";
    } catch {
      // Clé d'une autre installation.
    }
    if (!same) {
      db.close();
      if (!hadKey) forgetKey(folder, options);
      throw Error(
        hadKey ? "La clé locale n’est pas celle de ces données. Restaure une sauvegarde complète." : MISSING_KEY,
      );
    }
  }
  try {
    assertKnownSchema(db);
  } catch (error) {
    db.close();
    throw error;
  }
  const wanted = setting(db, "databaseEncryption")?.wanted;
  if (typeof wanted === "boolean" && wanted !== isSealed(folder)) {
    db.close();
    try {
      (wanted ? sealFolder : unsealFolder)(folder, baseKey);
      forgetCopies(folder);
    } catch (error) {
      // Rien n'existe encore : mieux vaut ne pas démarrer que créer en clair un dossier annoncé chiffré.
      if (born) {
        for (const suffix of ["", "-wal", "-shm"]) fs.rmSync(path.join(folder, PLAIN + suffix), { force: true });
        throw Error(
          "Le chiffrement n’a pas pu démarrer : aucune donnée n’a été créée. JOBPILOT_ENCRYPT=0 s’en passe.",
          {
            cause: error,
          },
        );
      }
      failure = error;
    }
    db = openDatabase(folder, baseKey);
  }
  const filesKey = () => {
    const known = values.unseal(setting(db, FILES_KEY));
    if (known) return Buffer.from(known, "base64");
    const fresh = randomBytes(32);
    saveSetting(db, FILES_KEY, values.seal(fresh.toString("base64")));
    return fresh;
  };
  const files = privateFiles(folder, { key: filesKey, sealed: isSealed(folder) });
  // Sans table de réglages, la base est neuve : aucun fichier n'est encore à elle.
  if (setting(db, "initialized")) files.align();
  const remember = () => {
    if (!setting(db, PROBE)) saveSetting(db, PROBE, values.seal("ok"));
  };
  return { db, files, remember, ...values, sealed: isSealed(folder), failure };
}

/** Nouvelle clé maîtresse, application arrêtée. Chaque arrêt possible laisse l'ancienne ou la nouvelle, jamais aucune. */
export function rotateKeys(folder, options = {}) {
  openStorage(folder, options).db.close();
  const from = loadMaster(folder, options),
    to = prepareNextKey(folder, options);
  const db = openDatabase(folder, useKey(from, "base"));
  let count = 0;
  const change = (inner) => {
    count = resealAll(inner, from, to);
    saveSetting(inner, PROBE, sealer(to).seal("ok"));
  };
  try {
    if (isSealed(folder)) db.rewrite(change, useKey(to, "base"));
    else {
      db.exec("BEGIN IMMEDIATE");
      try {
        change(db);
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    }
  } catch (error) {
    db.close();
    dropNextKey(folder, options);
    throw error;
  }
  db.close();
  adoptNextKey(folder, options);
  forgetCopies(folder);
  from.fill(0);
  to.fill(0);
  return count;
}
export const hasData = (folder) =>
  fs.existsSync(folder) && (isSealed(folder) || fs.existsSync(path.join(folder, "jobpilot.sqlite")));
