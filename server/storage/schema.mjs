import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * Registre des migrations. Une migration publiée ne change plus : on en ajoute une.
 * - sans `apply` : ajouts faits par chaque module (CREATE ... IF NOT EXISTS, ALTER ... ADD COLUMN), sans perte possible ;
 * - avec `apply(db)` : transformation de données, exécutée une fois, dans une transaction.
 * `owner` est le module responsable. Le schéma obtenu est figé dans docs/contrats/schema.json (npm run contracts).
 */
export const MIGRATIONS = Object.freeze([
  { version: 1, name: "Schéma antérieur au registre, versions 1.0 à 3.1.0-dev", owner: "storage" },
  {
    version: 2,
    name: "Démarrages du service, compteurs réseau, origine des incidents, registre des migrations",
    owner: "system",
  },
  {
    version: 3,
    name: "Propriétaire des cycles d’agents, arrêt demandé d’une tâche, chronologie des agents",
    owner: "agents",
  },
  {
    version: 4,
    name: "Équipe de 22 agents : passages, rythmes et dépendances ; reports et pauses par fournisseur",
    owner: "agents",
  },
  { version: 5, name: "Refus d’accès sans date de fin ; accords de Reporting à usage unique", owner: "agents" },
]);
export const SCHEMA_VERSION = MIGRATIONS.at(-1).version;

const COPIES = "avant-migration",
  KEEP_DAYS = 30,
  BASES = ["jobpilot.base", "jobpilot.sqlite"];
const version = (db) => db.prepare("PRAGMA user_version").get().user_version;
// La table des offres existe depuis la première version : sans elle, l'installation est neuve.
const isNew = (db) => !db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='jobs'").get();
const refuse = (message, code) => Object.assign(Error(message), { code });

/** Une base écrite par une version plus récente n'est jamais ouverte : l'ancien code pourrait l'abîmer sans le voir. */
export function assertKnownSchema(db, max = SCHEMA_VERSION) {
  const found = version(db);
  if (found > max)
    throw refuse(
      "Ces données ont été ouvertes par une version plus récente de JobPilot (schéma " +
        found +
        ", ici " +
        max +
        "). Réinstalle cette version, ou reprends la copie faite avant la mise à jour.",
      "SCHEMA_NEWER",
    );
  return found;
}

/** Structure normalisée : tables et colonnes, index, déclencheurs. */
export function describeSchema(db) {
  const rows = db
    .prepare("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type,name")
    .all();
  const result = { tables: {}, indexes: {}, triggers: {} };
  for (const { type, name, tbl_name: table, sql } of rows)
    if (type === "table")
      result.tables[name] = Object.fromEntries(
        db
          .prepare('PRAGMA table_info("' + name + '")')
          .all()
          .map((c) => [c.name, [c.type, c.notnull && "NOT NULL", c.pk && "PK"].filter(Boolean).join(" ")])
          .sort(([a], [b]) => (a < b ? -1 : 1)),
      );
    else result[type === "index" ? "indexes" : "triggers"][name] = table + " : " + sql.replace(/\s+/g, " ").trim();
  return result;
}
export const fingerprint = (schema) => createHash("sha256").update(JSON.stringify(schema)).digest("hex");

function copyBase(db, folder, from, { statfs = fs.statfsSync } = {}) {
  const name = BASES.find((n) => fs.existsSync(path.join(folder, n))),
    file = path.join(folder, name),
    size = fs.statSync(file).size,
    { bavail, bsize } = statfs(folder);
  // La copie, puis la croissance de la base elle-même.
  if (bavail * bsize < size * 2.2 + 16 * 1048576)
    throw refuse(
      "Place insuffisante pour la copie de sécurité avant mise à jour : il faut " +
        Math.ceil((size * 2.2) / 1048576 + 16) +
        " Mio libres. Aucune donnée n’a été modifiée.",
      "ENOSPC",
    );
  const target = path.join(folder, COPIES, "schema-" + from),
    partial = target + ".partiel";
  fs.rmSync(partial, { recursive: true, force: true });
  fs.mkdirSync(partial, { recursive: true, mode: 0o700 });
  // Chaque moteur écrit une image complète et cohérente, journal compris ; chiffrée si la base l'est.
  db.copyTo ? db.copyTo(path.join(partial, name)) : db.prepare("VACUUM INTO ?").run(path.join(partial, name));
  const sha256 = createHash("sha256")
    .update(fs.readFileSync(path.join(partial, name)))
    .digest("hex");
  fs.writeFileSync(
    path.join(partial, "copie.json"),
    JSON.stringify({ file: name, from, to: SCHEMA_VERSION, at: new Date().toISOString(), sha256 }, null, 2),
  );
  fs.rmSync(target, { recursive: true, force: true });
  fs.renameSync(partial, target);
}
/** Les copies contiennent des données privées : elles ne survivent pas au-delà d'un mois. */
function dropOldCopies(folder) {
  const root = path.join(folder, COPIES);
  if (!fs.existsSync(root)) return;
  for (const name of fs.readdirSync(root)) {
    const dir = path.join(root, name);
    if (name.endsWith(".partiel") || Date.now() - fs.statSync(dir).mtimeMs > KEEP_DAYS * 86400000)
      fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** Une copie faite avant un chiffrement ou un changement de clé trahirait les données, ou ne s'ouvrirait plus. */
export const forgetCopies = (folder) => fs.rmSync(path.join(folder, COPIES), { recursive: true, force: true });

/** Avant tout module : copie de sécurité, puis transformations de données, chacune dans sa transaction. */
export function beginMigration(db, folder, { list = MIGRATIONS, statfs } = {}) {
  const target = list.at(-1).version,
    empty = isNew(db),
    from = empty ? target : assertKnownSchema(db, target) || 1;
  dropOldCopies(folder);
  if (!empty && from < target) copyBase(db, folder, from, { statfs });
  for (const step of list)
    if (!empty && step.version > from && step.apply) {
      db.exec("BEGIN IMMEDIATE");
      try {
        step.apply(db);
        db.exec("PRAGMA user_version=" + step.version);
        db.exec("COMMIT");
      } catch (e) {
        if (db.isTransaction) db.exec("ROLLBACK");
        throw e;
      }
    }
  return { from, empty };
}
/** Après tous les modules : le schéma est complet, le registre le dit. Coupé avant, tout recommence au démarrage suivant. */
export function finishMigration(db, { from, empty }, { appVersion, list = MIGRATIONS, clock = Date.now } = {}) {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations(version INTEGER PRIMARY KEY,name TEXT NOT NULL,
    app_version TEXT NOT NULL,applied TEXT NOT NULL,checksum TEXT NOT NULL);`);
  const target = list.at(-1).version;
  if (version(db) === target && db.prepare("SELECT 1 FROM schema_migrations WHERE version=?").get(target)) return false;
  const checksum = fingerprint(describeSchema(db)),
    at = new Date(clock()).toISOString();
  db.exec("SAVEPOINT schema_registry");
  try {
    const add = db.prepare("INSERT OR IGNORE INTO schema_migrations VALUES(?,?,?,?,?)");
    for (const step of list)
      add.run(step.version, step.name, step.version > from || empty ? appVersion : "antérieure", at, checksum);
    db.exec("PRAGMA user_version=" + target);
    db.exec("RELEASE schema_registry");
  } catch (e) {
    db.exec("ROLLBACK TO schema_registry; RELEASE schema_registry");
    throw e;
  }
  return true;
}

/** Copies disponibles pour revenir en arrière. */
export function migrationCopies(folder) {
  const root = path.join(folder, COPIES);
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root)
    .filter((n) => /^schema-\d+$/.test(n))
    .map((n) => ({ dir: path.join(root, n), ...JSON.parse(fs.readFileSync(path.join(root, n, "copie.json"), "utf8")) }))
    .sort((a, b) => b.from - a.from);
}
/** Application arrêtée : remet la base d'avant la mise à jour. La base actuelle est gardée à côté. */
export function restoreCopy(folder) {
  const [copy] = migrationCopies(folder);
  if (!copy) throw Error("Aucune copie d’avant mise à jour dans ce dossier.");
  const bytes = fs.readFileSync(path.join(copy.dir, copy.file));
  if (createHash("sha256").update(bytes).digest("hex") !== copy.sha256)
    throw Error("La copie d’avant mise à jour est abîmée : restaure plutôt une sauvegarde.");
  const aside = path.join(folder, COPIES, "remplacee-" + new Date().toISOString().replace(/[:.]/g, "-"));
  fs.mkdirSync(aside, { mode: 0o700 });
  for (const name of fs.readdirSync(folder).filter((n) => /^jobpilot\.(?:sqlite|base)/.test(n)))
    fs.renameSync(path.join(folder, name), path.join(aside, name));
  fs.writeFileSync(path.join(folder, copy.file), bytes, { flag: "wx", mode: 0o600 });
  return { from: copy.from, at: copy.at, aside };
}
