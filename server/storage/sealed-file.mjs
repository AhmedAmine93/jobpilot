import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

// Image chiffrée d'une base SQLite et son journal de pages, tous deux en AES-256-GCM.
// Rien n'est jamais écrit en clair : ni table, ni index, ni journal, ni fichier temporaire.
const BASE = Buffer.from("JOBPILOT-BASE-V1\n"),
  JOURNAL = Buffer.from("JOBPILOT-JOURNAL-V1\n");
const CHUNK = 1024 * 1024,
  NONCE = 12,
  TAG = 16;
const refuse = (message) => {
  throw Object.assign(Error(message), { code: "SEALED_STORE" });
};
const u32 = (n) => {
  const b = Buffer.alloc(4);
  b.writeUInt32LE(n);
  return b;
};
const u64 = (n) => {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(BigInt(n));
  return b;
};
function encrypt(key, context, plain) {
  const nonce = randomBytes(NONCE),
    c = createCipheriv("aes-256-gcm", key, nonce);
  c.setAAD(context);
  const data = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([nonce, c.getAuthTag(), data]);
}
function decrypt(key, context, sealed) {
  const d = createDecipheriv("aes-256-gcm", key, sealed.subarray(0, NONCE), { authTagLength: TAG });
  d.setAAD(context);
  d.setAuthTag(sealed.subarray(NONCE, NONCE + TAG));
  return Buffer.concat([d.update(sealed.subarray(NONCE + TAG)), d.final()]);
}
// Une clé par génération de fichier : un nonce ne peut pas resservir après une réécriture.
const generationKey = (key, generation, use) => Buffer.from(hkdfSync("sha256", key, generation, "jobpilot/" + use, 32));

/** Lecture directe : tester l'existence avant laisserait le temps au fichier de changer. */
export function readIfPresent(file) {
  try {
    return fs.readFileSync(file);
  } catch (error) {
    if (error.code === "ENOENT") return Buffer.alloc(0);
    throw error;
  }
}
function syncFolder(file) {
  // Windows ne sait pas synchroniser un dossier ; le renommage y est déjà journalisé par NTFS.
  if (process.platform === "win32") return;
  const fd = fs.openSync(path.dirname(file), "r");
  try {
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}
/** Écrit tout le bloc ou échoue : un système plein peut écrire moins que demandé, voire rien, sans signaler d'erreur. */
function writeAll(fd, data, at = null) {
  for (let done = 0; done < data.length;) {
    const written = fs.writeSync(fd, data, done, data.length - done, at === null ? null : at + done);
    if (!(written > 0)) throw Object.assign(Error("Disque plein : aucune donnée écrite."), { code: "ENOSPC" });
    done += written;
  }
}
export function writeDurably(file, parts) {
  const temporary = file + ".new";
  const fd = fs.openSync(temporary, "w", 0o600);
  try {
    for (const part of parts) writeAll(fd, part);
    fs.fsyncSync(fd);
  } catch (error) {
    fs.closeSync(fd);
    fs.rmSync(temporary, { force: true });
    throw error;
  }
  fs.closeSync(fd);
  fs.renameSync(temporary, file);
  try {
    syncFolder(file);
  } catch (error) {
    // Le nouveau fichier est déjà en place : l'appelant ne doit plus compter sur l'ancien.
    throw Object.assign(error, { placed: true });
  }
}

export function writeBase(file, key, image, generation = randomBytes(16)) {
  const pageSize = image.readUInt16BE(16) === 1 ? 65536 : image.readUInt16BE(16),
    header = Buffer.concat([BASE, generation, u32(pageSize), u64(image.length)]),
    own = generationKey(key, generation, "base");
  const chunks = [header];
  for (let i = 0; i * CHUNK < image.length; i++)
    chunks.push(encrypt(own, Buffer.concat([header, u64(i)]), image.subarray(i * CHUNK, (i + 1) * CHUNK)));
  writeDurably(file, chunks);
  return generation;
}
export function readBase(file, key) {
  const raw = fs.readFileSync(file),
    size = BASE.length + 28;
  if (raw.length < size || !raw.subarray(0, BASE.length).equals(BASE)) refuse("Base chiffrée non reconnue.");
  const header = raw.subarray(0, size),
    generation = Buffer.from(raw.subarray(BASE.length, BASE.length + 16)),
    pageSize = raw.readUInt32LE(BASE.length + 16),
    length = Number(raw.readBigUInt64LE(BASE.length + 20)),
    chunks = Math.ceil(length / CHUNK);
  if (raw.length !== size + length + chunks * (NONCE + TAG)) refuse("Base chiffrée tronquée.");
  const own = generationKey(key, generation, "base"),
    image = Buffer.alloc(length);
  for (let i = 0, at = size; i < chunks; i++) {
    const end = Math.min(raw.length, at + CHUNK + NONCE + TAG);
    let plain;
    try {
      plain = decrypt(own, Buffer.concat([header, u64(i)]), raw.subarray(at, end));
    } catch {
      refuse("Clé incorrecte ou base chiffrée altérée.");
    }
    plain.copy(image, i * CHUNK);
    at = end;
  }
  return { generation, pageSize, image };
}

// Journal : une trame par transaction, liée à sa génération et à son rang.
export class PageJournal {
  constructor(file, key, generation) {
    this.file = file;
    this.generation = generation;
    this.key = generationKey(key, generation, "journal");
    this.header = Buffer.concat([JOURNAL, generation]);
    this.sequence = 0;
    this.size = 0;
    this.fd = null;
  }
  context(sequence) {
    return Buffer.concat([this.header, u64(sequence)]);
  }
  /** Rejoue les transactions complètes sur l'image. Une dernière trame inachevée est ignorée : elle n'a pas abouti. */
  replay(image, pageSize, { readOnly = false } = {}) {
    const raw = readIfPresent(this.file);
    // Journal d'une génération précédente : déjà contenu dans la base, laissé par un arrêt pendant le tassement.
    if (raw.length < this.header.length || !raw.subarray(0, this.header.length).equals(this.header)) {
      if (!readOnly) this.start();
      return { image, frames: 0, discarded: 0 };
    }
    let at = this.header.length;
    while (at + 4 <= raw.length) {
      const length = raw.readUInt32LE(at),
        end = at + 4 + length;
      if (end > raw.length) break;
      let plain;
      try {
        plain = decrypt(this.key, this.context(this.sequence), raw.subarray(at + 4, end));
      } catch {
        if (end === raw.length) break;
        refuse("Journal chiffré altéré : restaure une sauvegarde.");
      }
      const pages = plain.readUInt32LE(0);
      if (image.length !== pages * pageSize) {
        const resized = Buffer.alloc(pages * pageSize);
        image.copy(resized, 0, 0, Math.min(image.length, resized.length));
        image = resized;
      }
      for (let p = 4; p < plain.length; p += 4 + pageSize)
        plain.copy(image, plain.readUInt32LE(p) * pageSize, p + 4, p + 4 + pageSize);
      this.sequence++;
      at = end;
    }
    const discarded = raw.length - at;
    if (readOnly) return { image, frames: this.sequence, discarded };
    this.fd = fs.openSync(this.file, "r+");
    if (discarded) fs.ftruncateSync(this.fd, at);
    this.size = at;
    return { image, frames: this.sequence, discarded };
  }
  start() {
    this.close();
    writeDurably(this.file, [this.header]);
    this.fd = fs.openSync(this.file, "r+");
    this.sequence = 0;
    this.size = this.header.length;
  }
  append(pages, changed, image, pageSize) {
    // Pas encore ouvert depuis le dernier tassement, faute de place : nouvel essai avant d'écrire.
    if (this.fd === null) this.start();
    const plain = Buffer.alloc(4 + changed.length * (4 + pageSize));
    plain.writeUInt32LE(pages, 0);
    changed.forEach((page, i) => {
      const at = 4 + i * (4 + pageSize);
      plain.writeUInt32LE(page, at);
      image.copy(plain, at + 4, page * pageSize, (page + 1) * pageSize);
    });
    const sealed = encrypt(this.key, this.context(this.sequence), plain),
      frame = Buffer.concat([u32(sealed.length), sealed]);
    try {
      writeAll(this.fd, frame, this.size);
      fs.fdatasyncSync(this.fd);
    } catch (error) {
      try {
        fs.ftruncateSync(this.fd, this.size);
      } catch {
        // La trame inachevée sera ignorée à la relecture.
      }
      throw error;
    }
    this.size += frame.length;
    this.sequence++;
  }
  close() {
    if (this.fd !== null) fs.closeSync(this.fd);
    this.fd = null;
  }
}
