// Matrice des permissions des agents, écrite depuis le code qui les applique (lib/agent-permissions.mjs).
// Usage : npm run agents:matrice -- --write ; sans option, vérifie que le document est à jour.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONTRACTS } from "../lib/agent-contracts.mjs";
import { COMMON, HUMAN_ONLY, maxSeconds, RESOURCES, ruleFor } from "../lib/agent-permissions.mjs";
import { ACTIONS } from "../lib/assistant-intents.mjs";
import { confinement } from "../lib/confinement.mjs";
import { MOBILE_SCOPES } from "../lib/mobile-pairing.mjs";

/** Droits du téléphone, dits en clair. L'essai de chaque route est dans tests/recette-mobile-sessions.test.mjs. */
const PHONE = {
  activity: ["Journal, alertes, notifications", "—"],
  career: ["Offres liées au profil, sujets des mails, versions de CV, échéances", "—"],
  profile: ["Profil professionnel", "Modifier ce profil, sur la version lue"],
  control: ["File, salle, incidents, commandement", "Suspendre la file, lancer quatre agents locaux, tout arrêter"],
  approvals: ["Brouillons de CV", "Valider ou écarter, texte exact"],
  applications: ["Dossiers préparés", "Valider une révision, sans envoi"],
  learning: ["Plan de formation", "Déclarer une progression"],
  interview: ["Séances d’entretien", "Répondre"],
  negotiation: ["Propositions, brouillons", "—"],
  watcher: ["Pistes et contacts", "Envoyer une prise de contact relue, une par une"],
  team: [
    "Les 22 agents, leur navigateur, leurs exécutions",
    "Démarrer, régler, suspendre ; mettre en pause ou fermer une page",
  ],
  assistant: [
    "Conversations avec Reporting et faits du profil",
    "Écrire, appeler, demander une action de la liste ci-dessous",
  ],
};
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
        rule.sends || "—",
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
- Profil d'une tâche : celui de la session, figé avec sa version au départ. Le droit est relu avant chaque étape et avant chaque sortie réseau.
- Un outil lancé depuis un écran travaille sur le profil actif. Une requête qui nomme un autre profil est refusée à l'entrée du serveur (403). Deux exceptions seulement, sans outil d'agent : comparer le CV d'un autre profil à une offre, et supprimer un profil.
- Un outil emprunté garde les limites de son propriétaire. L'appelant et l'appelé doivent tous deux avoir le droit. Une étape n'en lance pas une autre.
- Une réponse de modèle, un mail, une annonce ou un CV ne peut ajouter ni rôle, ni outil, ni destination.

## Rôle × outil × ressource × action × destination

${table(["Rôle", "Outil", "Emprunté à", "Action", "Lit", "Écrit", "Destinations", "Transmis"], tools)}

Tous lisent en plus un socle commun : ${COMMON.reads.map((x) => "`" + x + "`").join(", ")} (profil actif, réglages, accords, plafonds, pauses). Tous écrivent le journal : ${COMMON.writes.map((x) => "`" + x + "`").join(", ")}.

## Ce que recouvre chaque donnée

Un essai fait tourner les outils et relève les tables vraiment lues et écrites : une table absente d'ici le fait échouer, un droit déclaré mais jamais utilisé aussi.

${table(
  ["Donnée", "Tables"],
  Object.entries(RESOURCES).map(([label, tables]) => [
    label,
    tables.map((x) => "`" + x + "`").join(", ") || "fichiers livrés",
  ]),
)}

Limite : la mesure s'arrête à la table. \`cv_profiles\` porte le CV et l'identité : un outil qui n'y cherche que l'identifiant du profil actif apparaît comme les autres.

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

## Ce que Reporting peut faire quand tu le demandes

Liste fermée (\`lib/assistant-intents.mjs\`). La demande est lue par des règles dans ta phrase, jamais dans la réponse du modèle.

${Object.values(ACTIONS)
  .map((label) => "- " + label)
  .join("\n")}

## Droits d'un téléphone

Refus par défaut. Chaque permission se coche sur le PC au moment d'associer l'appareil ; une nouvelle permission n'est jamais donnée aux appareils déjà associés.

${table(
  ["Permission", "Lit", "Peut faire"],
  MOBILE_SCOPES.map((scope) => ["`" + scope + "`", ...PHONE[scope]]),
)}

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
