// Inventaire des composants (SBOM), licences, secrets et alertes connues.
//   node scripts/inventory.mjs              inventaire JSON
//   node scripts/inventory.mjs --cyclonedx  SBOM CycloneDX
//   node scripts/inventory.mjs --audit      licences + alertes npm (consulte le registre npm)
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { EXTERNAL_COMPONENTS } from "../lib/components.mjs";

const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const app = read("package.json");
// Le serveur n'a aucune dépendance npm. Les autres dossiers ont chacun un verrou.
export const PROJECTS = [
  { dir: "desktop-ui", name: "Interface de bureau" },
  { dir: "native-app", name: "Application mobile native" },
  { dir: "optional-deps", name: "Modules optionnels du serveur" },
];
const PERMISSIVE =
  /^(?:MIT(?:-0)?|ISC|Apache-2\.0|BSD-[23]-Clause|0BSD|BlueOak-1\.0\.0|CC0-1\.0|CC-BY-[34]\.0|Unlicense|Python-2\.0|Zlib|MPL-2\.0)$/;
// Licences composées : « A OR B » passe si l'un des choix passe, « A AND B » si tous passent.
export function licenceOk(expression) {
  const text = String(expression || "").replace(/[()]/g, "");
  if (/ OR /.test(text)) return text.split(" OR ").some(licenceOk);
  if (/ AND /.test(text)) return text.split(" AND ").every(licenceOk);
  return PERMISSIVE.test(text.trim());
}
// Licences lues à la main dans le paquet, quand le verrou npm ne les donne pas.
const REVIEWED = read("scripts/licences-verifiees.json");

export function packages() {
  return PROJECTS.flatMap(({ dir }) =>
    Object.entries(read(path.join(dir, "package-lock.json")).packages)
      .filter(([p, v]) => p && !v.link)
      .map(([p, v]) => {
        const name = v.name || p.split("node_modules/").at(-1);
        return {
          project: dir,
          name,
          version: v.version,
          licence: v.license || REVIEWED[name] || null,
          integrity: v.integrity || null,
          scope: v.dev ? "développement" : v.optional ? "facultatif" : "livré",
        };
      }),
  );
}
export function licencesToReview(list) {
  return list.filter((p) => !licenceOk(p.licence));
}

const SECRET =
  /(?:sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{24,}|gh[pousr]_[A-Za-z0-9]{24,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/;
function files() {
  const found = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (["runtime", "node_modules", "dist", "coverage"].includes(e.name) || e.name.startsWith(".")) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile() && /\.(?:mjs|js|json|md|html|css|bat|ps1|sh|ts|tsx|yml|yaml|csv)$/.test(p)) found.push(p);
    }
  })(".");
  return found.map((p) => {
    const content = fs.readFileSync(p);
    return {
      path: p,
      sha256: createHash("sha256").update(content).digest("hex"),
      secret: !p.endsWith("inventory.mjs") && SECRET.test(content.toString("utf8")),
    };
  });
}

function cyclonedx(list) {
  const seen = new Map();
  for (const p of list) seen.set(p.name + "@" + p.version, p);
  return {
    bomFormat: "CycloneDX",
    specVersion: "1.5",
    version: 1,
    metadata: { component: { type: "application", name: app.name, version: app.version } },
    components: [
      ...[...seen.values()].map((p) => ({
        type: "library",
        name: p.name,
        version: p.version,
        purl: "pkg:npm/" + p.name.replace(/^@/, "%40") + "@" + p.version,
        ...(p.licence ? { licenses: [{ expression: p.licence }] } : {}),
        ...(p.integrity?.startsWith("sha512-")
          ? { hashes: [{ alg: "SHA-512", content: Buffer.from(p.integrity.slice(7), "base64").toString("hex") }] }
          : {}),
        properties: [
          { name: "jobpilot:project", value: p.project },
          { name: "jobpilot:scope", value: p.scope },
        ],
      })),
      // Installés par l'utilisateur : la version et l'empreinte se lisent sur son PC, dans Moteur local.
      ...EXTERNAL_COMPONENTS.map((c) => ({
        type: "application",
        name: c.name,
        licenses: [{ expression: c.licence }],
        externalReferences: [{ type: "website", url: c.source }],
        properties: [{ name: "jobpilot:scope", value: "installé par l'utilisateur" }],
      })),
    ],
  };
}
function audit(list) {
  let failed = false;
  for (const { dir, name } of PROJECTS) {
    // Sous Windows, npm est un script : il passe par l'interpréteur.
    const r = spawnSync("npm", ["audit", "--package-lock-only", "--json"], {
      cwd: dir,
      encoding: "utf8",
      shell: process.platform === "win32",
      maxBuffer: 32 * 1024 * 1024,
    });
    let counts;
    try {
      counts = JSON.parse(r.stdout).metadata.vulnerabilities;
    } catch {
      console.error(name + " : le registre npm n'a pas répondu. Audit non réalisé.");
      failed = true;
      continue;
    }
    const { total, high, critical } = counts;
    console.log(name + " : " + total + " alerte(s), dont " + (high + critical) + " haute(s) ou critique(s).");
    failed ||= high + critical > 0;
  }
  const review = licencesToReview(list);
  console.log("Licences : " + (list.length - review.length) + " permissives, " + review.length + " à examiner.");
  for (const p of review) console.log("  " + p.project + " · " + p.name + " : " + (p.licence || "non déclarée"));
  return failed || review.length > 0;
}

if (process.argv[1]?.endsWith("inventory.mjs")) {
  const list = packages();
  if (process.argv.includes("--cyclonedx")) console.log(JSON.stringify(cyclonedx(list), null, 2));
  else if (process.argv.includes("--audit")) process.exitCode = audit(list) ? 1 : 0;
  else {
    const scanned = files(),
      findings = scanned.filter((f) => f.secret).map((f) => f.path);
    const report = {
      format: "jobpilot-inventory-v3",
      app: app.name,
      version: app.version,
      packages: list,
      external: EXTERNAL_COMPONENTS,
      licencesToReview: licencesToReview(list),
      files: scanned.map(({ path: p, sha256 }) => ({ path: p, sha256 })),
      secretPatternFindings: findings,
      limitations: "Alertes connues : npm run audit:deps. Avis juridique sur les licences non inclus.",
    };
    console.log(JSON.stringify(report, null, 2));
    if (findings.length) process.exitCode = 1;
  }
}
