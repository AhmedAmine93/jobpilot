import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { PageJournal, readBase, writeBase } from "./sealed-file.mjs";

export const PLAIN = "jobpilot.sqlite",
  SEALED = "jobpilot.base",
  SEALED_JOURNAL = "jobpilot.base-journal";
const READ_ONLY = /^\s*(?:SELECT|EXPLAIN)\b/i;
const COMPACT_AT = 8 * 1024 * 1024;
const snapshot = (db) => {
  const bytes = db.serialize();
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length);
};

/**
 * Même usage que DatabaseSync, mais la base vit en mémoire et seul un fichier chiffré existe sur le disque.
 * Une transaction n'est rendue à l'appelant qu'une fois ses pages chiffrées et synchronisées.
 */
export class SealedDatabase {
  #db;
  #file;
  #key;
  #journal;
  #image;
  #pageSize;
  #epoch = 0;
  #silent = false;
  #seen;
  #probe;
  #readOnly;
  #retryAt = 0;
  recovery;
  /** Dernier tassement manqué, ou null. */
  compaction = null;

  /** En lecture seule, le journal est relu sans être touché : possible pendant que JobPilot tourne. */
  constructor(folder, key, { readOnly = false } = {}) {
    this.#file = path.join(folder, SEALED);
    this.#key = Buffer.from(key);
    const base = readBase(this.#file, this.#key);
    this.#journal = new PageJournal(path.join(folder, SEALED_JOURNAL), this.#key, base.generation);
    const { image, frames, discarded } = this.#journal.replay(base.image, base.pageSize, { readOnly });
    this.#readOnly = readOnly;
    this.recovery = { frames, discarded };
    this.#pageSize = base.pageSize;
    this.#db = new DatabaseSync(":memory:");
    this.#load(image);
  }
  #load(image) {
    this.#image = image;
    this.#db.deserialize(image);
    // Les tris et tables temporaires restent en mémoire.
    this.#db.exec("PRAGMA temp_store=MEMORY; PRAGMA foreign_keys=ON");
    this.#epoch++;
    this.#probe = this.#db.prepare(
      "SELECT total_changes() AS n,(SELECT schema_version FROM pragma_schema_version) AS s",
    );
    this.#seen = this.#mark();
  }
  #mark() {
    const { n, s } = this.#probe.get();
    return n + ":" + s;
  }
  /** Après chaque écriture hors transaction : seules les pages modifiées partent dans le journal. */
  #persist() {
    if (this.#db.isTransaction || this.#readOnly) return;
    const mark = this.#mark();
    if (!this.#silent && mark === this.#seen) return;
    this.#silent = false;
    const next = snapshot(this.#db),
      size = this.#pageSize,
      changed = [];
    for (let at = 0; at < next.length; at += size)
      if (at >= this.#image.length || next.compare(this.#image, at, at + size, at, at + size)) changed.push(at / size);
    try {
      if (changed.length || next.length !== this.#image.length)
        this.#journal.append(next.length / size, changed, next, size);
    } catch (error) {
      // Rien n'est gardé en mémoire qui ne soit pas sur le disque.
      this.#load(this.#image);
      throw Object.assign(Error("Écriture impossible : disque plein ou inaccessible. Rien n’a été modifié."), {
        status: 507,
        code: error.code,
      });
    }
    this.#image = next;
    this.#seen = mark;
    if (this.#journal.size > Math.max(COMPACT_AT, next.length / 2, this.#retryAt)) this.#tidy();
  }
  /**
   * Tassement de confort : l'écriture est déjà sûre, un échec ici ne la remet pas en cause.
   * Nouvel essai quand le journal aura encore grossi, pas à chaque écriture.
   */
  #tidy() {
    try {
      this.compact();
      this.#retryAt = 0;
      this.compaction = null;
    } catch (error) {
      this.#retryAt = this.#journal.size + COMPACT_AT;
      this.compaction = { failedAt: new Date().toISOString(), code: error.code ?? "internal" };
    }
  }
  /**
   * Réécrit une base neuve. Une erreur n'est levée que si l'ancienne est toujours en place : dès que la nouvelle l'a
   * remplacée, l'ancien journal et l'ancienne clé ne servent plus, même si la suite échoue.
   */
  compact(key = this.#key) {
    const generation = randomBytes(16);
    try {
      writeBase(this.#file, key, this.#image, generation);
    } catch (error) {
      if (!error.placed) throw error;
    }
    this.#journal.close();
    this.#key = Buffer.from(key);
    this.#journal = new PageJournal(this.#journal.file, this.#key, generation);
    try {
      this.#journal.start();
    } catch {
      // La prochaine écriture l'ouvrira, ou sera refusée sans rien modifier.
    }
  }
  /** Image complète, chiffrée avec la même clé. */
  copyTo(file) {
    writeBase(file, this.#key, this.#image);
  }
  /** Change le contenu et la clé d'un seul coup : le fichier précédent reste entier jusqu'au renommage. */
  rewrite(change, key) {
    this.#db.exec("BEGIN IMMEDIATE");
    try {
      change(this.#db);
      this.#db.exec("COMMIT");
      const previous = this.#image;
      this.#image = snapshot(this.#db);
      try {
        this.compact(key);
      } catch (error) {
        this.#image = previous;
        throw error;
      }
      this.#seen = this.#mark();
    } catch (error) {
      if (this.#db.isTransaction) this.#db.exec("ROLLBACK");
      this.#load(this.#image);
      throw error;
    }
  }
  get isTransaction() {
    return this.#db.isTransaction;
  }
  get isOpen() {
    return this.#db.isOpen;
  }
  exec(sql) {
    this.#db.exec(sql);
    // Ces deux écritures ne changent aucun compteur de SQLite.
    if (/\bVACUUM\b|\buser_version\s*=/i.test(sql)) this.#silent = true;
    this.#persist();
  }
  prepare(sql) {
    let epoch = this.#epoch,
      statement = this.#db.prepare(sql);
    const live = () => {
      if (epoch !== this.#epoch) {
        statement = this.#db.prepare(sql);
        epoch = this.#epoch;
      }
      return statement;
    };
    const call =
      (method) =>
      (...values) => {
        const result = live()[method](...values);
        if (!READ_ONLY.test(sql)) this.#persist();
        return result;
      };
    return { run: call("run"), get: call("get"), all: call("all"), iterate: (...values) => live().iterate(...values) };
  }
  serialize() {
    return this.#db.serialize();
  }
  close() {
    this.#journal.close();
    this.#key.fill(0);
    this.#db.close();
  }
}

export const isSealed = (folder) => fs.existsSync(path.join(folder, SEALED));
export function openDatabase(folder, key) {
  if (!isSealed(folder)) return new DatabaseSync(path.join(folder, PLAIN));
  // Arrêt entre la mise en place du fichier chiffré, déjà vérifié, et l'effacement de l'ancien.
  erasePlain(folder);
  return new SealedDatabase(folder, key);
}

function verify(image) {
  const db = new DatabaseSync(":memory:");
  try {
    db.deserialize(image);
    if (db.prepare("PRAGMA integrity_check").get().integrity_check !== "ok") throw Error("Base endommagée.");
    return db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all()
      .map(({ name }) => name + ":" + db.prepare('SELECT COUNT(*) AS n FROM "' + name + '"').get().n)
      .join();
  } finally {
    db.close();
  }
}
/** Réécrit le fichier de zéros avant de l'effacer. Un SSD peut garder d'anciennes cellules : voir la documentation. */
export function shred(file) {
  let fd;
  try {
    fd = fs.openSync(file, "r+");
  } catch (error) {
    if (error.code === "ENOENT") return;
    throw error;
  }
  try {
    const { size } = fs.fstatSync(fd);
    const zeros = Buffer.alloc(Math.min(size, 1024 * 1024));
    for (let at = 0; at < size; at += zeros.length) fs.writeSync(fd, zeros, 0, Math.min(zeros.length, size - at), at);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.rmSync(file);
}
const erasePlain = (folder) => {
  for (const suffix of ["-wal", "-shm", ""]) shred(path.join(folder, PLAIN + suffix));
};

/** Base en clair → base chiffrée. L'ancienne n'est effacée qu'après relecture complète de la nouvelle. */
export function sealFolder(folder, key) {
  if (isSealed(folder)) throw Error("La base est déjà chiffrée.");
  const source = new DatabaseSync(path.join(folder, PLAIN));
  let image;
  try {
    // Quitter le mode WAL : une image chargée en mémoire ne peut pas le garder.
    source.exec("PRAGMA wal_checkpoint(TRUNCATE); PRAGMA journal_mode=DELETE");
    image = snapshot(source);
  } finally {
    source.close();
  }
  const expected = verify(image),
    target = path.join(folder, SEALED);
  writeBase(target + ".check", key, image);
  if (verify(readBase(target + ".check", key).image) !== expected) {
    fs.rmSync(target + ".check", { force: true });
    throw Error("Contrôle de la base chiffrée impossible : rien n’a changé.");
  }
  fs.rmSync(path.join(folder, SEALED_JOURNAL), { force: true });
  fs.renameSync(target + ".check", target);
  erasePlain(folder);
}
/** Retour arrière : base chiffrée → base SQLite ordinaire. */
export function unsealFolder(folder, key) {
  const sealed = new SealedDatabase(folder, key);
  let image;
  try {
    image = snapshot(sealed);
  } finally {
    sealed.close();
  }
  const expected = verify(image),
    target = path.join(folder, PLAIN);
  fs.writeFileSync(target + ".check", image, { mode: 0o600 });
  if (verify(fs.readFileSync(target + ".check")) !== expected) throw Error("Contrôle impossible : rien n’a changé.");
  fs.renameSync(target + ".check", target);
  for (const name of [SEALED, SEALED_JOURNAL]) fs.rmSync(path.join(folder, name), { force: true });
}
