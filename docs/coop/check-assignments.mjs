import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const check = (condition, message) => { if (!condition) throw new Error(message); };
const filled = value => typeof value === "string" && value.trim().length > 0;
const sha = value => typeof value === "string" && /^[a-f0-9]{40}$/.test(value);
const roles = new Set(["ChatGPT", "IA locale"]);

// RFC 4180-style fields, including doubled quotes, commas and quoted newlines.
export function parseCsv(text) {
  const rows = [];
  let row = [], field = "", mode = "start";
  const finishField = () => { row.push(field); field = ""; mode = "start"; };
  const finishRow = () => { finishField(); rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (mode === "quoted") {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') mode = "closed";
      else field += ch;
      continue;
    }
    if (ch === ",") { finishField(); continue; }
    if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      finishRow(); continue;
    }
    check(mode !== "closed", "Texte après champ CSV fermé");
    if (ch === '"') { check(mode === "start", "Guillemet CSV invalide"); mode = "quoted"; }
    else { field += ch; mode = "plain"; }
  }
  check(mode !== "quoted", "Champ CSV non fermé");
  if (row.length || field || mode !== "start") finishRow();
  const header = rows.shift();
  check(header?.length && new Set(header).size === header.length && header.every(filled), "En-tête CSV invalide");
  return rows.map(fields => {
    check(fields.length === header.length, "Nombre de colonnes invalide");
    return Object.fromEntries(header.map((key, index) => [key, fields[index]]));
  });
}

function unique(rows, label) {
  const map = new Map();
  for (const row of rows) {
    check(filled(row.id) && !map.has(row.id), label + " : ID absent ou doublon " + row.id);
    map.set(row.id, row);
  }
  return map;
}
function validPath(path) {
  if (!filled(path) || path.includes("\\") || path.startsWith("/")) return false;
  const concrete = path.endsWith("/**") ? path.slice(0, -3) : path;
  return concrete.split("/").every(segment => segment && segment !== "." && segment !== ".." && !segment.includes("*"));
}
function overlaps(left, right) {
  const a = left.replace(/\/\*\*$/, ""), b = right.replace(/\/\*\*$/, "");
  return a === b || a.startsWith(b + "/") || b.startsWith(a + "/");
}

export function validateAssignments(official, assignments, registry) {
  const origins = unique(official, "Backlog"), allocated = unique(assignments, "Affectation");
  check(origins.size === 348 && allocated.size === 365, "Nombre d'éléments inattendu");
  for (let i = 1; i <= 348; i++) check(origins.has("JP-" + String(i).padStart(3, "0")), "JP manquant");
  for (let i = 1; i <= 17; i++) check(allocated.has("JPC-" + String(i).padStart(3, "0")), "JPC manquant");
  const totals = { ChatGPT: 0, "IA locale": 0 };
  for (const row of assignments) {
    const origin = origins.get(row.id);
    if (origin) {
      for (const [key, value] of Object.entries(origin)) check(row[key] === value, row.id + " : champ historique modifié " + key);
      totals[row.pilote]++;
    } else check(/^JPC-\d{3}$/.test(row.id), "ID étranger " + row.id);
    check(roles.has(row.pilote) && roles.has(row.relecteur) && row.pilote !== row.relecteur, row.id + " : pilote/relecteur incorrect");
    for (const key of ["lot", "prerequis", "critere", "etat", "version_cible", "lot_conjoint", "statut", "preuve"]) {
      check(filled(row[key]), row.id + " : champ requis absent " + key);
    }
    check(/^V[123]$/.test(row.version_cible), row.id + " : version invalide");
  }
  for (const id of origins.keys()) check(allocated.has(id), "JP non affecté : " + id);
  check(totals.ChatGPT === 132 && totals["IA locale"] === 216, "Répartition officielle incohérente");
  check(registry?.schemaVersion === 1 && sha(registry.baseSha) && Array.isArray(registry.claims), "Registre de revendication invalide");
  const claims = unique(registry.claims, "Revendication"), owners = new Map(), files = [];
  // A declared stack can reuse a path only within one owner, in ancestor order.
  // This is a coordination contract, not proof of actual Git ancestry.
  const ancestors=new Map(), visiting=new Set();
  function parents(id){
    if(ancestors.has(id))return ancestors.get(id);
    check(!visiting.has(id),"Cycle de dépendance de revendication : "+id);
    visiting.add(id);
    const claim=claims.get(id),deps=claim.dependsOn??[];
    check(Array.isArray(deps)&&new Set(deps).size===deps.length,"Dépendances invalides : "+id);
    const result=new Set();
    for(const parent of deps){
      check(claims.has(parent)&&parent!==id,"Dépendance inconnue ou réflexive : "+id+" / "+parent);
      check(claim.branch!==claims.get(parent).branch,"Dépendance sur la même branche : "+id);
      result.add(parent);for(const ancestor of parents(parent))result.add(ancestor);
    }
    visiting.delete(id);ancestors.set(id,result);return result;
  }
  for(const id of claims.keys())parents(id);
  const sequential=(a,b)=>a.owner===b.owner&&(ancestors.get(a.id).has(b.id)||ancestors.get(b.id).has(a.id));
  for (const claim of claims.values()) {
    check(roles.has(claim.owner) && roles.has(claim.reviewer) && claim.owner !== claim.reviewer && filled(claim.branch), "Revendication incomplète " + claim.id);
    check(Array.isArray(claim.tickets) && claim.tickets.length && Array.isArray(claim.paths) && claim.paths.length, "Périmètre vide " + claim.id);
    for (const id of claim.tickets) {
      const row = allocated.get(id);
      check(row && row.pilote === claim.owner && row.relecteur === claim.reviewer && row.revendication === claim.id, "Revendication non autorisée : " + id);
      check(!owners.has(id), "Ticket déjà revendiqué : " + id);
      owners.set(id, claim.id);
    }
    for (const path of claim.paths) {
      check(validPath(path), "Chemin invalide : " + String(path));
      for (const other of files) check(!overlaps(path, other.path)||sequential(claim,claims.get(other.id)), "Collision de fichiers : " + path + " / " + other.path + " (" + claim.id + " / " + other.id + ")");
      files.push({path, id: claim.id});
    }
  }
  for (const row of assignments) if (row.revendication) check(owners.get(row.id) === row.revendication, "Revendication orpheline : " + row.id);
  return { official: origins.size, proposed: allocated.size - origins.size, totals, activeClaims: claims.size, reservedPaths: files.length };
}

// À appeler avant de modifier un fichier puis sur le diff avant intégration.
// Les claims d'une même branche sont groupés ; un chemin non réservé est rejeté.
export function assertBranchPaths(registry, branch, paths) {
  check(filled(branch) && Array.isArray(paths) && paths.length > 0, "Diff ou branche manquante");
  const owned = registry.claims.filter(claim => claim.branch === branch).flatMap(claim => claim.paths);
  check(owned.length > 0, "Branche sans revendication : " + branch);
  for (const path of paths) {
    check(validPath(path) && !path.includes("*"), "Chemin de diff invalide : " + path);
    check(owned.some(scope => scope === path || scope.endsWith("/**") && path.startsWith(scope.slice(0, -2))), "Fichier hors revendication : " + path);
  }
  return paths.length;
}

export function loadAssignments() {
  const read = relative => readFileSync(new URL(relative, import.meta.url), "utf8");
  return {
    official: parseCsv(read("../../BACKLOG_V5.csv")),
    assignments: parseCsv(read("ASSIGNMENTS.csv")),
    registry: JSON.parse(read("CLAIMS_ACTIVE.json"))
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const {official, assignments, registry} = loadAssignments();
  const result = validateAssignments(official, assignments, registry);
  const args = process.argv.slice(2);
  if (args.length) {
    check(args[0] === "--branch" && args.length >= 3, "Usage : --branch NOM chemin...");
    result.checkedPaths = assertBranchPaths(registry, args[1], args.slice(2));
  }
  console.log(JSON.stringify(result, null, 2));
}
