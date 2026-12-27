// Maintenance hors ligne : arrête JobPilot avant de lancer une commande.
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { keyMode, loadMaster, moveKey } from "../lib/keys.mjs";
import { osVaultWorks } from "../lib/os-vault.mjs";
import { restoreCopy } from "../server/storage/schema.mjs";
import { runtimeLock } from "../lib/runtime-lock.mjs";
import { decryptBytes, encryptBytes } from "../lib/vault.mjs";
import { hasData, openStorage, rotateKeys } from "../server/storage/open.mjs";
import { isSealed } from "../server/storage/sealed-database.mjs";
import { writeDurably } from "../server/storage/sealed-file.mjs";

const [command, target] = process.argv.slice(2);
const root = path.resolve(process.env.JOBPILOT_DATA || "runtime"),
  password = process.env.JOBPILOT_BACKUP_PASSWORD,
  master = process.env.JOBPILOT_MASTER_PASSWORD;
const MAX = 150 * 1024 * 1024;
const hash = (x) => createHash("sha256").update(x).digest("hex");
const ALLOWED =
  /^(?:jobpilot\.sqlite(?:-wal|-shm)?|jobpilot\.base(?:-journal)?|local\.key(?:\.enc)?|CV-original\.pdf|cv-[a-zA-Z0-9_-]+\.pdf)$/;

/** Ouvre une copie, en clair ou chiffrée, et vérifie que c'est bien une base JobPilot saine. */
function inspect(folder, read = () => null) {
  let db;
  if (isSealed(folder)) ({ db } = openStorage(folder, { password: master }));
  else db = new DatabaseSync(path.join(folder, "jobpilot.sqlite"), { readOnly: true });
  try {
    if (db.prepare("PRAGMA quick_check").get().quick_check !== "ok") throw Error("Base endommagée.");
    if (!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='cv_profiles'").get())
      throw Error("Base JobPilot non reconnue.");
    return read(db);
  } finally {
    db.close();
  }
}
function unpack(file) {
  const fd = fs.openSync(file, "r");
  let sealed;
  try {
    if (fs.fstatSync(fd).size > MAX * 2) throw Error("Sauvegarde trop volumineuse.");
    sealed = fs.readFileSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  const data = JSON.parse(decryptBytes(sealed, password, "backup").toString("utf8"));
  if (data.format !== "jobpilot-runtime-1" || !Array.isArray(data.files) || data.files.length > 100)
    throw Error("Format invalide.");
  const names = new Set();
  let size = 0;
  const files = data.files.map((f) => {
    if (!ALLOWED.test(f.name) || names.has(f.name) || typeof f.data !== "string")
      throw Error("Entrée de sauvegarde invalide.");
    names.add(f.name);
    const bytes = Buffer.from(f.data, "base64");
    size += bytes.length;
    if (size > MAX || hash(bytes) !== f.sha256) throw Error("Intégrité de la sauvegarde invalide.");
    return { name: f.name, bytes };
  });
  const has = (...options) => options.some((name) => names.has(name));
  if (!has("jobpilot.sqlite", "jobpilot.base") || !has("local.key", "local.key.enc"))
    throw Error("Sauvegarde incomplète.");
  return { date: data.date, files };
}
const unpackTo = (folder, files) => {
  for (const f of files) fs.writeFileSync(path.join(folder, f.name), f.bytes, { mode: 0o600, flag: "wx" });
};
function backup(file) {
  if (!file) throw Error("Chemin de sauvegarde requis.");
  const out = path.resolve(file);
  if (out.startsWith(root + path.sep)) throw Error("Place la sauvegarde hors du runtime.");
  if (fs.existsSync(out)) throw Object.assign(Error("Fichier existant."), { code: "EEXIST", path: out });
  inspect(root);
  const files = [];
  let size = 0;
  const add = (name, bytes) => {
    size += bytes.length;
    if (size > MAX) throw Error("Runtime trop volumineux.");
    files.push({ name, sha256: hash(bytes), data: bytes.toString("base64") });
  };
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (!ALLOWED.test(entry.name)) continue;
    if (!entry.isFile() || entry.isSymbolicLink()) throw Error("Fichier runtime non régulier.");
    add(entry.name, fs.readFileSync(path.join(root, entry.name)));
  }
  // Une clé restée dans le coffre du système ne suivrait pas sur un autre PC : elle voyage dans l'archive chiffrée.
  if (keyMode(root) === "system") add("local.key", loadMaster(root));
  const data = Buffer.from(JSON.stringify({ format: "jobpilot-runtime-1", date: new Date().toISOString(), files }));
  // Le nom définitif n'apparaît qu'une fois tout écrit sur le support : un fichier tronqué passerait pour une sauvegarde.
  writeDurably(out, [encryptBytes(data, password, "backup")]);
  // Date seule, pour que l’agent Maintenance puisse rappeler une sauvegarde trop ancienne.
  fs.writeFileSync(path.join(root, "last-backup.json"), JSON.stringify({ date: new Date().toISOString() }), {
    mode: 0o600,
  });
  console.log("Sauvegarde chiffrée créée, " + files.length + " fichiers.");
}
function restore(file, preview) {
  if (!file) throw Error("Chemin de sauvegarde requis.");
  const data = unpack(path.resolve(file)),
    stage = path.join(path.dirname(root), ".jobpilot-restore-" + randomUUID());
  fs.mkdirSync(stage, { mode: 0o700 });
  try {
    unpackTo(stage, data.files);
    inspect(stage);
    console.log("Sauvegarde du " + data.date + " : " + data.files.length + " fichiers, intégrité SQLite OK.");
    if (preview) return;
    // Jamais de remplacement d'un espace existant : la restauration va dans un dossier neuf.
    if (fs.existsSync(root))
      throw Error("Destination existante. Choisis un nouveau JOBPILOT_DATA (dossier inexistant).");
    fs.renameSync(stage, root);
    console.log("Restauration déposée dans un nouveau runtime. L'ancien n'a pas été modifié.");
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}
// Exercice de reprise : restauration réelle dans un dossier temporaire, puis effacement.
function drill(file) {
  if (!file) throw Error("Chemin de sauvegarde requis.");
  const started = Date.now(),
    data = unpack(path.resolve(file)),
    stage = fs.mkdtempSync(path.join(os.tmpdir(), "jobpilot-drill-"));
  try {
    unpackTo(stage, data.files);
    const jobs = inspect(stage, (db) => db.prepare("SELECT COUNT(*) AS n FROM jobs").get().n);
    const age = Math.max(0, Math.floor((Date.now() - Date.parse(data.date)) / 86400000));
    const summary = jobs + " offre(s), sauvegarde de " + age + " jour(s). Rien n'a été installé.";
    console.log("Exercice réussi en " + (Date.now() - started) + " ms : " + summary);
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}
function setting(key, value) {
  const { db } = openStorage(root, { password: master });
  try {
    db.prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(
      key,
      JSON.stringify(value),
    );
  } finally {
    db.close();
  }
}
function encryption(wanted) {
  setting("databaseEncryption", { wanted });
  // La conversion a lieu à l'ouverture suivante, avec la même reprise que l'application.
  const { db, sealed, failure } = openStorage(root, { password: master });
  db.close();
  if (failure || sealed !== wanted) throw Error(failure?.message || "Conversion impossible : rien n’a changé.");
  console.log(wanted ? "Base et CV chiffrés." : "Base et CV remis en clair.");
}

const COMMANDS = {
  backup: () => backup(target),
  preview: () => restore(target, true),
  restore: () => restore(target, false),
  drill: () => drill(target),
  protect() {
    if (keyMode(root) === "password") throw Error("Coffre déjà protégé. Utilise la rotation du mot de passe.");
    moveKey(root, "password", { newPassword: master });
    console.log("Coffre protégé.");
  },
  rotate() {
    if (keyMode(root) !== "password") throw Error("Protège d’abord le coffre.");
    moveKey(root, "password", { password: master, newPassword: process.env.JOBPILOT_NEW_MASTER_PASSWORD });
    console.log("Mot de passe maître renouvelé.");
  },
  "key-system"() {
    if (!osVaultWorks()) throw Error("Le coffre du système ne répond pas ici.");
    moveKey(root, "system", { password: master });
    console.log("Clé confiée au coffre du système.");
  },
  "key-file"() {
    moveKey(root, "file", { password: master });
    console.log("Clé remise dans le dossier de données.");
  },
  "rotate-key": () =>
    console.log("Clé renouvelée, " + rotateKeys(root, { password: master }) + " valeur(s) rechiffrée(s)."),
  encrypt: () => encryption(true),
  decrypt: () => encryption(false),
  "undo-update"() {
    const { from, at, aside } = restoreCopy(root);
    console.log("Base d'avant la mise à jour remise en place (schéma " + from + ", copie du " + at + ").");
    console.log("La base remplacée est gardée dans " + aside + ". Démarre maintenant l'ancienne version.");
  },
  "reset-password"() {
    setting("localPassword", null);
    console.log("Mot de passe local effacé. Choisis-en un nouveau dans Sécurité.");
  },
};
const READ_ONLY = ["preview", "restore", "drill"];
let unlock;
try {
  if (!Object.hasOwn(COMMANDS, command)) throw Error("Commandes : " + Object.keys(COMMANDS).join(" / ") + ".");
  if (!READ_ONLY.includes(command)) {
    if (!hasData(root)) throw Error("Runtime absent.");
    unlock = runtimeLock(root);
  }
  COMMANDS[command]();
} catch (e) {
  console.error(
    "Maintenance refusée : " + (e.code === "EEXIST" && e.path ? "Ce fichier existe déjà : " + e.path : e.message),
  );
  process.exitCode = 1;
} finally {
  unlock?.();
}
