// Matrice des permissions des agents, écrite depuis le code qui les applique (lib/agent-permissions.mjs).
// Usage : npm run agents:matrice -- --write ; sans option, vérifie que le document est à jour.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONTRACTS } from "../lib/agent-contracts.mjs";
import { HUMAN_ONLY, maxSeconds, ruleFor } from "../lib/agent-permissions.mjs";
import { confinement } from "../lib/confinement.mjs";

const list = (items) => items.join(", ") || "—";
const table = (head, rows) =>
  [head, head.map(() => "---"), ...rows].map((cells) => "| " + cells.join(" | ") + " |").join("\n");

export function matrix() {
  const tools = Object.entries(CONTRACTS).flatMap(([role, names]) =>
    names.map((name) => {
      const rule = ruleFor(role, name);
      return [
        role,
        "`" + name + "`",
        rule.owner === role ? "—" : rule.owner,
        rule.effect,
        list(rule.reads),
        list(rule.writes),
        list(rule.network),
      ];
    }),
  );
  const systems = [
    ["Linux, bubblewrap", { id: "bubblewrap", network: true, files: true }],
    ["Linux, sans bubblewrap", { id: "unshare", network: true, files: false }],
    ["Linux, espaces de noms interdits", { id: "node", network: false, files: false }],
    ["macOS", { id: "sandbox-exec", network: true, files: true }],
    ["Windows", { id: "node", network: false, files: false }],
  ].map(([name, isolation]) => [name, confinement({ isolation, browser: () => true }).families]);
  const families = systems[0][1].map(({ id, label, fallback }) => [
    label,
    ...systems.map(([, all]) => all.find((f) => f.id === id).level),
    fallback,
  ]);
  return `# Matrice des permissions des agents

Écrite par \`npm run agents:matrice -- --write\` depuis \`lib/agent-permissions.mjs\` et \`lib/confinement.mjs\`, le code qui décide. Un essai refuse un document périmé. Ne pas modifier à la main.

## Règles communes

- Refus par défaut : un rôle, un outil, un emprunt ou une destination absent de ces tables est refusé et noté.
- Profil : celui de la session, figé avec sa version au départ de la tâche. Le droit est relu avant chaque étape et avant chaque sortie réseau.
- Un outil emprunté garde les limites de son propriétaire. L'appelant et l'appelé doivent tous deux avoir le droit. Une étape n'en lance pas une autre.
- Une réponse de modèle, un mail, une annonce ou un CV ne peut ajouter ni rôle, ni outil, ni destination.

## Rôle × outil × ressource × action × destination

${table(["Rôle", "Outil", "Emprunté à", "Action", "Lit", "Écrit", "Destinations"], tools)}

## Durée maximale d'une tâche

${table(
  ["Rôle", "Secondes"],
  Object.keys(CONTRACTS)
    .filter((role) => maxSeconds(role) !== 300)
    .map((role) => [role, maxSeconds(role)])
    .concat([["autres", 300]]),
)}

## Ce qu'aucun agent ne peut faire

${HUMAN_ONLY.map((act) => "- " + act).join("\n")}

Ces actes passent par un écran, avec l'accord du candidat lié au contenu exact.

## Confinement par famille et par système

${table(["Famille", ...systems.map(([name]) => name), "Sinon"], families)}

« Aucun confinement » veut dire que JobPilot ne contrôle pas ce programme : il limite seulement ce qu'il lui envoie. Le niveau du PC utilisé s'affiche dans **Commandement → Protection sur ce PC**.
`;
}

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const FILE = path.join(root, "docs", "MATRICE_PERMISSIONS_AGENTS.md");
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--write")) {
    fs.writeFileSync(FILE, matrix());
    console.log("Matrice écrite : docs/MATRICE_PERMISSIONS_AGENTS.md");
  } else if (fs.readFileSync(FILE, "utf8").replaceAll("\r\n", "\n") !== matrix()) {
    console.log("Matrice périmée : npm run agents:matrice -- --write");
    process.exitCode = 1;
  } else console.log("Matrice à jour.");
}
