// Reporte les résultats réels de GitHub Actions dans docs/RECETTES.csv, un contrôle par ligne.
// Usage : node scripts/recette-ci.mjs [commit]   (lecture seule, avec `gh` connecté)
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { parseCsv } from "../docs/coop/check-assignments.mjs";

const REPO = "repos/AhmedAmine93/jobpilot/";
const FILE = path.join(import.meta.dirname, "../docs/RECETTES.csv");
const COLUMNS = ["date", "version", "commit", "controle", "systeme", "commande", "resultat", "preuve"];
// Ce que lance chaque job. Un job absent d'ici fait échouer tests/recette-livraison.test.mjs.
export const COMMANDS = {
  "Syntaxe, workflows et inventaire": "node scripts/ci-syntax.mjs ; npm run audit:deps",
  "Tests Node 24": "npm test ; npm run doctor",
  "Chiffrement, coffre et isolation":
    "node --test tests/recette-isolation.test.mjs tests/recette-chiffrement.test.mjs ; npm test (base en clair)",
  "Parcours navigateur": "npm run test:parcours ; npm run test:mobile",
  "Interface Angular":
    "npm run desktop:test ; npm run test:browser ; npm run test:navigateur ; npm run test:reporting ; npm run test:extension ; npm run test:desktop (Chromium et Firefox)",
  "Installation neuve": "npm run desktop:build ; node scripts/test-installation.mjs",
  "Navigateurs installés et voix locale":
    "npm run setup -- browser mail qr push voice ; npm run test:voix ; npm run test:navigateur (Chrome et Edge, Windows) ; parcours de la recette (Windows)",
  "Quality gate": "tous les contrôles précédents",
  "Gitleaks - historique complet": "gitleaks git",
  infra: "docker compose config ; kubeconform ; construction et essai de l'image",
  "Seuils, chaîne d'alerte et PM2 réels":
    "promtool test rules ; node scripts/test-supervision.mjs ; node scripts/test-pm2.mjs ; node scripts/test-redis.mjs",
  "Image - construction, scan, SBOM et signature": "docker build ; trivy ; cosign",
  "Préproduction - déploiement, panne et retour arrière":
    "kubectl apply -k deploiement/staging ; scripts/ci-staging.sh",
  "Android - paquet et permissions réelles": "node scripts/check-android.mjs",
  "iOS - construction pour simulateur": "xcodebuild (simulateur)",
};
const RESULTS = {
  success: "réussi",
  failure: "échec",
  cancelled: "interrompu",
  skipped: "non exécuté",
  neutral: "neutre",
};
const run = (command, ...args) => {
  const r = spawnSync(command, args, { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  if (r.status) throw Error(command + " " + args.join(" ") + "\n" + r.stderr);
  return r.stdout.trim();
};

/** Une ligne par job terminé. Un job en attente n'est pas un résultat. */
export function rowsOf(checks, { commit, version }) {
  return checks
    .filter((c) => c.app.slug === "github-actions" && c.status === "completed")
    .flatMap((c) => {
      const [, name, system] = /^(.*?)(?: \((\w+)-latest\))?$/.exec(c.name);
      if (!COMMANDS[name]) return [];
      const systems = { ubuntu: "Linux", windows: "Windows", macos: "macOS" };
      const fixed = name.startsWith("iOS") ? "macOS" : "Linux";
      const [date] = c.completed_at.split("T");
      const result = RESULTS[c.conclusion] ?? c.conclusion;
      return [[date, version, commit, name, systems[system] ?? fixed, COMMANDS[name], result, c.html_url]];
    })
    .sort((a, b) => (a[3] + a[4]).localeCompare(b[3] + b[4]));
}
const line = (cells) => cells.map((c) => (/[",\n]/.test(c) ? '"' + c.replaceAll('"', '""') + '"' : c)).join(",");

if (process.argv[1] && fs.realpathSync(process.argv[1]) === import.meta.filename) {
  const commit = run("git", "rev-parse", process.argv[2] || "HEAD");
  const { version } = JSON.parse(run("git", "show", commit + ":package.json"));
  const { check_runs: checks } = JSON.parse(run("gh", "api", REPO + "commits/" + commit + "/check-runs?per_page=100"));
  const rows = rowsOf(checks, { commit, version });
  if (!rows.length) throw Error("Aucun contrôle terminé pour " + commit);
  const others = parseCsv(fs.readFileSync(FILE, "utf8")).filter((r) => r.commit !== commit);
  const all = [...others.map((r) => COLUMNS.map((c) => r[c])), ...rows];
  fs.writeFileSync(FILE + ".nouveau", [COLUMNS, ...all].map(line).join("\n") + "\n");
  fs.renameSync(FILE + ".nouveau", FILE);
  for (const r of rows) console.log(r[6].padEnd(12) + r[3] + " · " + r[4]);
  const waiting = checks.filter((c) => c.status !== "completed").map((c) => c.name);
  if (waiting.length) console.log("Encore en attente, non reportés : " + waiting.join(", "));
}
