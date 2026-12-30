// Matrice écran / API / confirmations de l'interface Angular, extraite du code. Un test refuse une matrice périmée.
// Usage : node scripts/desktop-matrix.mjs --write
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const app = path.join(root, "desktop-ui/src/app");
const read = (file) => fs.readFileSync(file, "utf8");
const unique = (list) => [...new Set(list)].sort((a, b) => a.localeCompare(b, "fr"));
export const matrixFile = path.join(root, "docs/MATRICE_ECRANS.csv");

// Ce que la démonstration bloque ou qui demande un appareil : jamais présenté comme testé.
const WITH_AHMED = {
  mail: "Boîtes Outlook, Gmail et IMAP réelles",
  accounts: "Comptes OAuth et IMAP réels, envoi réel",
  settings: "Connexions Outlook, Gmail, IMAP et clé OpenAI réelles",
  replies: "Envoi Outlook réel",
  pipeline: "Envoi Outlook réel d'un dossier",
  jobs: "Envoi Outlook réel, vérification d'annonces par API",
  watch: "France Travail, Adzuna et navigateur local réels",
  calendar: "Agendas Google et Outlook réels",
  room: "Caméra, micro, dictée et voix",
  mobile: "Appairage d'un vrai téléphone",
  workers: "Second PC",
  engine: "Ollama réel et mesure sur le PC d'Ahmed",
  watcher: "Envoi réel à un recruteur, lecture de vrais sites, annuaire public réel",
  agents: "Ollama et OpenAI réels",
  "fenêtre job-dialog": "Envoi Outlook réel, génération IA réelle",
  "fenêtre dossier-dialog": "Envoi Outlook réel, préremplissage sur un vrai portail",
  "fenêtre reply-dialog": "Envoi Outlook réel",
  "fenêtre agent-draft": "Reformulation IA réelle",
};
const slashes = (file) => file.replaceAll(path.sep, "/");
const SHARED = ["core/", "shared/"];

function sources(file, seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const [, target] of read(file).matchAll(/from '(\.[^']+)'/g)) {
    const next = path.resolve(path.dirname(file), target + ".ts");
    if (
      next.startsWith(app) &&
      fs.existsSync(next) &&
      !SHARED.some((s) => slashes(path.relative(app, next)).startsWith(s))
    )
      sources(next, seen);
  }
  return seen;
}
export function buildMatrix() {
  const titles = new Map(
    [...read(path.join(app, "core/menu.ts")).matchAll(/id: '(\w+)'[\s\S]*?title: ["']([^\n]+)["'],/g)].map((m) => [
      m[1],
      m[2],
    ]),
  );
  const scenarios = read(path.join(root, "scripts/test-desktop.mjs"));
  const rows = [
    ["ecran", "titre", "fichiers", "api", "confirmations", "parcours_automatise", "a_qualifier_avec_ahmed"],
  ];
  const add = (id, title, file, tested) => {
    const files = [...sources(path.join(app, file + ".ts"))];
    const code = files.map(read).join("\n");
    const api = unique([...code.matchAll(/['`](\/api\/[a-z/-]*[a-z])/g)].map((m) => m[1]));
    const asks = [...code.matchAll(/['"`]([^'"`\n]{20,}\?)['"`]/g)].map((m) => m[1]);
    rows.push([
      id,
      title,
      files.map((f) => slashes(path.relative(app, f))).join(" "),
      api.join(" "),
      unique(asks.filter((q) => /^(?!Ex\.)[A-ZÀÉ]/.test(q))).join(" | "),
      tested,
      WITH_AHMED[id] || "",
    ]);
  };
  const routes = read(path.join(app, "app.routes.ts"));
  for (const [, id, file] of routes.matchAll(/path: '(\w+)'[\s\S]*?import\('\.\/([^']+)'\)/g)) {
    const scenario = scenarios.includes('open("' + id + '")');
    const tested = "ouverture" + (scenario ? ", accessibilité et scénario" : " et accessibilité");
    add(id, titles.get(id).replaceAll("\\'", "'"), file, tested);
  }
  for (const [, file] of read(path.join(app, "core/dialogs.ts")).matchAll(/import\('\.\.\/([^']+)'\)/g))
    add("fenêtre " + path.basename(file), "Fenêtre commune à plusieurs écrans", file, "par les scénarios des écrans");
  return rows.map((r) => r.map((c) => '"' + c.replaceAll('"', '""') + '"').join(";")).join("\n") + "\n";
}
// Remplacée, pas oubliée : la question isolée est devenue une conversation, qui répond aussi avec un modèle local.
const REPLACED = { "/api/reporting/ask": "/api/assistant/conversations/" };
// Chemins d'API appelés par l'interface historique et absents de la nouvelle.
export function missingFromAngular() {
  const legacy = path.join(root, "public");
  const paths = fs
    .readdirSync(legacy)
    .filter((f) => f.endsWith(".mjs") && f !== "room-ui.mjs")
    .flatMap((f) => [...read(path.join(legacy, f)).matchAll(/\/api\/[a-z/-]*[a-z]/g)].map((m) => m[0]));
  const code = fs
    .readdirSync(app, { recursive: true })
    .filter((f) => f.endsWith(".ts") && !f.endsWith(".spec.ts"))
    .map((f) => read(path.join(app, f)))
    .join("\n");
  // Certains chemins sont écrits en deux morceaux : « '/api/watch/' + url ».
  const present = (p) => {
    if (code.includes(p)) return true;
    const cut = p.lastIndexOf("/");
    const [base, last] = [p.slice(0, cut), p.slice(cut + 1)];
    return (code.includes("'" + base + "/'") && code.includes("'" + last + "'")) || splitProvider(code, base, last);
  };
  return unique(paths).filter((p) => !present(REPLACED[p] ?? p));
}
const splitProvider = (code, base, last) => {
  const provider = base.replace("/api/", "");
  return (
    code.includes("'" + provider + "/" + last + "'") ||
    (code.includes("'/" + last + "'") && code.includes("'" + provider + "'"))
  );
};

if (process.argv.includes("--write")) {
  fs.writeFileSync(matrixFile, buildMatrix());
  console.log("Matrice écrite : " + path.relative(root, matrixFile));
}
