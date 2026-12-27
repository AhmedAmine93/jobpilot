// Contrats figés (JP-299) : schéma de la base, routes, événements et forme des réponses principales.
//   node scripts/contracts.mjs          compare et dit ce qui a changé
//   node scripts/contracts.mjs --write  enregistre le nouveau contrat, après avoir ajouté sa migration
import fs from "node:fs";
import path from "node:path";
import { EVENT_TYPES } from "../lib/activity.mjs";
import { AUDIT_ACTS } from "../lib/audit.mjs";
import { ROUTE_TEMPLATES } from "../lib/route-templates.mjs";
import { describeSchema, MIGRATIONS, SCHEMA_VERSION } from "../server/storage/schema.mjs";
import { openData, startServer } from "../tests/helpers/server.mjs";
import { apiPage } from "./api-doc.mjs";

const folder = path.join(path.dirname(import.meta.dirname), "docs", "contrats");
export const CONTRACTS = ["schema", "api", "evenements"];
export const readContract = (name) => JSON.parse(fs.readFileSync(path.join(folder, name + ".json"), "utf8"));

/** Forme d'une réponse : clés et types. Une liste prend la forme réunie de ses éléments. */
export function shape(value) {
  if (value === null) return "null";
  if (Array.isArray(value)) return value.length ? [value.map(shape).reduce(merge)] : [];
  if (typeof value !== "object") return typeof value;
  const out = {};
  for (const key of Object.keys(value).sort()) out[key] = shape(value[key]);
  return out;
}
const kind = (s) => (Array.isArray(s) ? "liste" : typeof s === "object" ? "objet" : s);
function merge(a, b) {
  if (JSON.stringify(a) === JSON.stringify(b)) return a;
  if (a === "null") return b;
  if (b === "null") return a;
  if (kind(a) !== kind(b)) return [kind(a), kind(b)].sort().join("|");
  if (Array.isArray(a)) return a.length && b.length ? [merge(a[0], b[0])] : a.length ? a : b;
  const out = {};
  for (const key of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort())
    out[key] = key in a && key in b ? merge(a[key], b[key]) : (a[key] ?? b[key]);
  return out;
}
/** Ruptures seulement : clé retirée ou type changé. Une clé ajoutée ne casse aucun client. */
export function breaking(before, after, at = "") {
  if (before === "null" || after === "null" || (Array.isArray(after) && !after.length)) return [];
  if (Array.isArray(before) && !before.length)
    return Array.isArray(after) ? [] : [at + " : liste devenue " + kind(after)];
  if (kind(before) !== kind(after)) return [at + " : " + kind(before) + " devenu " + kind(after)];
  if (Array.isArray(before)) return breaking(before[0], after[0], at + "[]");
  if (typeof before !== "object") return [];
  return Object.keys(before).flatMap((key) =>
    key in after ? breaking(before[key], after[key], at + "." + key) : [at + "." + key + " : retiré"],
  );
}

// Lectures sans effet dont dépendent les deux interfaces, le téléphone et le support.
const READS = `
  /api/accounts
  /api/activity
  /api/activity/health
  /api/agents/status
  /api/applications
  /api/bootstrap
  /api/calendar
  /api/candidate
  /api/certifications
  /api/command
  /api/configuration
  /api/diagnostics
  /api/emergency
  /api/hardware
  /api/incidents
  /api/inference/engine
  /api/interviews
  /api/learning
  /api/mobile/status
  /api/negotiation
  /api/notifications
  /api/ops
  /api/pilotage
  /api/privacy/purge
  /api/protection
  /api/queue
  /api/replies
  /api/reporting
  /api/reporting/metrics
  /api/room
  /api/support/bundle
  /api/support/diagnostic
  /api/support/maintenance
  /api/support/security
  /api/watcher
  /api/workers
  /api/workshop
`
  .trim()
  .split(/\s+/);
/** Module responsable de chaque table : le seul fichier qui la crée. */
export function tableOwners(root = path.dirname(import.meta.dirname)) {
  const owners = {};
  for (const dir of ["lib", "server"])
    for (const name of fs.readdirSync(path.join(root, dir), { recursive: true }))
      if (name.endsWith(".mjs"))
        for (const [, table] of fs
          .readFileSync(path.join(root, dir, name), "utf8")
          .matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g))
          (owners[table] ??= new Set()).add(dir + "/" + name.replaceAll(path.sep, "/"));
  return Object.fromEntries(
    Object.entries(owners)
      .sort()
      .map(([table, files]) => [table, [...files].sort().join(" ")]),
  );
}
export async function currentContracts() {
  const server = await startServer({ JOBPILOT_ENCRYPT: "0" });
  try {
    const { call } = server;
    await call("POST", "/api/jobs", {
      body: { title: "Offre fictive", company: "Société fictive", category: "Support / SI", description: "SQL" },
    });
    const responses = {};
    for (const url of READS) {
      const { status, data } = await call("GET", url);
      if (status !== 200) throw Error(url + " : " + status);
      responses["GET " + url] = shape(data);
    }
    // Une machine sans réseau privé n'a pas d'adresse à proposer : la forme reste la même.
    responses["GET /api/mobile/status"].addresses = ["string"];
    const db = openData(server.dir);
    const schema = {
      version: SCHEMA_VERSION,
      migrations: MIGRATIONS.map(({ version, name, owner }) => ({ version, name, owner })),
      owners: tableOwners(),
      ...describeSchema(db),
    };
    db.close();
    return {
      schema,
      api: { version: 1, routes: ROUTE_TEMPLATES, responses },
      evenements: { schemaVersion: 1, activity: Object.keys(EVENT_TYPES).sort(), audit: AUDIT_ACTS },
    };
  } finally {
    await server.stop();
  }
}
const saved = (file) => {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
};
/** Écrit à côté puis remplace : un arrêt au milieu laisse l'ancien contrat entier. */
const replace = (file, text) => {
  fs.writeFileSync(file + ".nouveau", text);
  fs.renameSync(file + ".nouveau", file);
};
if (process.argv[1] && fs.realpathSync(process.argv[1]) === import.meta.filename) {
  const now = await currentContracts();
  fs.mkdirSync(folder, { recursive: true });
  for (const name of CONTRACTS) {
    const text = JSON.stringify(now[name], null, 1) + "\n",
      file = path.join(folder, name + ".json"),
      same = saved(file) === text;
    if (process.argv.includes("--write")) replace(file, text);
    else if (!same) process.exitCode = 1;
    console.log(name + " : " + (same ? "inchangé" : process.argv.includes("--write") ? "enregistré" : "différent"));
  }
  const page = path.join(folder, "..", "API.md"),
    same = saved(page) === apiPage();
  if (process.argv.includes("--write")) replace(page, apiPage());
  else if (!same) process.exitCode = 1;
  console.log("API.md : " + (same ? "inchangé" : process.argv.includes("--write") ? "enregistré" : "différent"));
}
