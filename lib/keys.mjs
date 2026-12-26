// Clé maîtresse et clés d'usage. La clé maîtresse ne chiffre rien elle-même : chaque usage a la sienne.
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { decryptBytes, encryptBytes } from "./vault.mjs";
import { osVault, readFromOs, storeInOs } from "./os-vault.mjs";

// Un seul de ces fichiers existe à la fois ; le premier trouvé gagne.
const FILES = { password: "local.key.enc", system: "local.key.os", file: "local.key" };
const MODES = Object.keys(FILES);
export const MISSING_KEY =
  "Clé locale absente alors que des données existent. Restaure une sauvegarde ou remets la clé.";
const at = (folder, mode, next = false) => path.join(folder, FILES[mode] + (next ? ".next" : ""));
export const keyMode = (folder, next = false) => MODES.find((m) => fs.existsSync(at(folder, m, next))) || null;

export const useKey = (master, use) => Buffer.from(hkdfSync("sha256", master, "", "jobpilot/usage/" + use, 32));

function readKey(folder, mode, { password, vault, next = false }) {
  const file = at(folder, mode, next);
  const key =
    mode === "password"
      ? decryptBytes(fs.readFileSync(file), password, "vault")
      : mode === "system"
        ? readFromOs(JSON.parse(fs.readFileSync(file, "utf8")), vault)
        : fs.readFileSync(file);
  if (key.length !== 32) throw Error("Clé locale invalide.");
  return key;
}
function writeKey(folder, mode, key, { password, vault, next = false }) {
  const file = at(folder, mode, next),
    content =
      mode === "password"
        ? encryptBytes(key, password, "vault")
        : mode === "system"
          ? JSON.stringify(storeInOs(key, vault))
          : key;
  const fd = fs.openSync(file, "wx", 0o600);
  try {
    fs.writeFileSync(fd, content);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  const check = readKey(folder, mode, { password, vault, next });
  const same = check.equals(key);
  check.fill(0);
  if (!same) {
    fs.rmSync(file, { force: true });
    throw Error("Contrôle de la clé impossible.");
  }
}
function forget(folder, mode, { vault = osVault(), next = false } = {}) {
  const file = at(folder, mode, next);
  if (mode === "system")
    try {
      vault?.remove(JSON.parse(fs.readFileSync(file, "utf8")).id);
    } catch {
      // Une entrée orpheline ne donne accès à rien : la clé suivante la remplace.
    }
  if (mode === "file")
    try {
      const fd = fs.openSync(file, "r+");
      fs.writeSync(fd, Buffer.alloc(32));
      fs.closeSync(fd);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  fs.rmSync(file, { force: true });
}

export function loadMaster(folder, { password = process.env.JOBPILOT_MASTER_PASSWORD, vault = osVault() } = {}) {
  const mode = keyMode(folder);
  if (mode) return readKey(folder, mode, { password, vault });
  // Une base chiffrée sans sa clé : en créer une autre ferait croire que tout est perdu.
  if (fs.existsSync(path.join(folder, "jobpilot.base"))) throw Error(MISSING_KEY);
  const key = randomBytes(32);
  writeKey(folder, password ? "password" : "file", key, { password });
  return key;
}
/** Change la façon de garder la clé, sans changer la clé : fichier, mot de passe ou coffre du système. */
export function moveKey(folder, mode, { password, newPassword, vault = osVault() } = {}) {
  if (!MODES.includes(mode)) throw Error("Mode de garde inconnu.");
  const from = keyMode(folder);
  if (!from) throw Error("Clé locale absente.");
  if (from === mode && mode !== "password") return;
  const key = readKey(folder, from, { password, vault });
  try {
    if (from === mode) {
      writeKey(folder, mode, key, { password: newPassword, vault, next: true });
      fs.renameSync(at(folder, mode, true), at(folder, mode));
    } else {
      writeKey(folder, mode, key, { password: newPassword, vault });
      forget(folder, from, { vault });
    }
  } finally {
    key.fill(0);
  }
}

// Rotation : la nouvelle clé attend à côté de l'ancienne jusqu'à ce que toutes les données l'utilisent.
export function prepareNextKey(folder, { password, vault = osVault() } = {}) {
  const mode = keyMode(folder),
    key = randomBytes(32);
  if (!mode) throw Error("Clé locale absente.");
  dropNextKey(folder, { vault });
  writeKey(folder, mode, key, { password, vault, next: true });
  return key;
}
export function readNextKey(folder, { password = process.env.JOBPILOT_MASTER_PASSWORD, vault = osVault() } = {}) {
  const mode = keyMode(folder, true);
  return mode ? readKey(folder, mode, { password, vault, next: true }) : null;
}
export function adoptNextKey(folder, { vault = osVault() } = {}) {
  const mode = keyMode(folder, true),
    previous = keyMode(folder);
  // Le nouvel accès est en place avant que l'ancien disparaisse du coffre du système.
  const old = previous === "system" ? JSON.parse(fs.readFileSync(at(folder, previous), "utf8")) : null;
  fs.renameSync(at(folder, mode, true), at(folder, mode));
  if (old)
    try {
      vault?.remove(old.id);
    } catch {
      // Déjà inutile : plus aucune donnée n'est chiffrée avec elle.
    }
}
/** Oublie la clé courante : utilisé quand elle vient d'être créée par erreur, et pour rendre les données illisibles. */
export function forgetKey(folder, options) {
  const mode = keyMode(folder);
  if (mode) forget(folder, mode, options);
}
export function dropNextKey(folder, options) {
  const mode = keyMode(folder, true);
  if (mode) forget(folder, mode, { ...options, next: true });
}

// Valeurs scellées dans la base (jetons, clés d'API, carnet, messages).
const MARK = "v2.";
export function sealer(master) {
  const key = useKey(master, "valeurs");
  const open = (payload, with_) => {
    const d = createDecipheriv("aes-256-gcm", with_, payload.subarray(0, 12), { authTagLength: 16 });
    d.setAuthTag(payload.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(payload.subarray(28)), d.final()]).toString("utf8"));
  };
  return {
    seal(value) {
      const nonce = randomBytes(12),
        c = createCipheriv("aes-256-gcm", key, nonce),
        data = Buffer.concat([c.update(JSON.stringify(value)), c.final()]);
      return MARK + Buffer.concat([nonce, c.getAuthTag(), data]).toString("base64");
    },
    unseal(value) {
      if (!value) return null;
      // Sans marque : valeur scellée avant la séparation des clés, encore lisible.
      return value.startsWith(MARK)
        ? open(Buffer.from(value.slice(MARK.length), "base64"), key)
        : open(Buffer.from(value, "base64"), master);
    },
  };
}
/** Rechiffre chaque valeur scellée avec la nouvelle clé. Une valeur est reconnue parce que l'ancienne clé l'ouvre. */
export function resealAll(db, from, to) {
  const before = sealer(from),
    after = sealer(to);
  let count = 0;
  const swap = (text) => {
    const body = typeof text === "string" && text.startsWith(MARK) ? text.slice(MARK.length) : text;
    if (typeof body !== "string" || body.length < 40 || !/^[A-Za-z0-9+/]+={0,2}$/.test(body)) return null;
    try {
      return after.seal(before.unseal(text));
    } catch {
      return null;
    }
  };
  for (const { name } of db
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
    .all()) {
    const columns = db
      .prepare('PRAGMA table_info("' + name + '")')
      .all()
      .filter((c) => c.type === "TEXT")
      .map((c) => c.name);
    for (const row of db.prepare('SELECT rowid AS jp_rowid,* FROM "' + name + '"').all())
      for (const column of columns) {
        const raw = row[column];
        // Les réglages gardent la valeur scellée entre guillemets JSON.
        const quoted = typeof raw === "string" && /^".*"$/.test(raw),
          next = swap(quoted ? raw.slice(1, -1) : raw);
        if (next === null) continue;
        db.prepare('UPDATE "' + name + '" SET "' + column + '"=? WHERE rowid=?').run(
          quoted ? JSON.stringify(next) : next,
          row.jp_rowid,
        );
        count++;
      }
  }
  return count;
}
