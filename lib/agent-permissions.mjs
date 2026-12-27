// Droits des agents : rôle × outil × ressource × profil × action × destination. Refus par défaut.
// Table figée dans le code : ni une réponse de modèle, ni un document, ni une requête HTTP ne peut l'étendre.
// docs/MATRICE_PERMISSIONS_AGENTS.md est écrite depuis ce fichier (npm run agents:matrice -- --write).
import { CONTRACTS } from "./agent-contracts.mjs";

const deep = (value) => {
  if (value && typeof value === "object") Object.values(value).forEach(deep);
  return Object.freeze(value);
};
// Effets : « lecture » et « brouillon » restent sur le PC ; « réseau » lit au dehors ; « payant » coûte.
const tool = (owner, effect, reads, writes = [], network = []) => ({ owner, effect, reads, writes, network });
const BOARDS = ["Greenhouse", "Lever", "France Travail"];
const SEARCH = [...BOARDS, "Adzuna", "Navigateur"];
const PUBLIC = ["Page publique", "Navigateur", "Mastodon", "Annuaire public"];

/** Un outil appartient à un seul rôle. `network` est la liste fermée des familles de destinations qu'il peut joindre. */
export const TOOLS = deep({
  scanPublications: tool("watcher", "réseau", ["publications", "réglages du Guetteur"], ["publications"], PUBLIC),
  hunt: tool("hunter", "réseau", ["recherche enregistrée"], ["offres"], SEARCH),
  checkAvailability: tool("availability", "réseau", ["références des offres"], ["état des offres"], BOARDS),
  rank: tool("analyst", "lecture", ["offres", "profil actif"], ["journal"]),
  prepare: tool("cv", "brouillon", ["offres", "CV du profil actif"], ["brouillons de CV"]),
  refineLocal: tool("cv", "modèle local", ["extraits du CV", "offre"], ["brouillons de CV"], ["Ollama local"]),
  refineCloud: tool("cv", "payant", ["extraits du CV", "offre"], ["brouillons de CV"], ["OpenAI"]),
  supervise: tool("daily", "payant", ["totaux par famille de métier"], ["ordre de traitement"], ["OpenAI"]),
  mailReport: tool("mail", "lecture", ["compteurs de la messagerie du profil"]),
  skillsReport: tool("skills", "lecture", ["offres", "compétences du profil actif"]),
  planLearning: tool("skills", "brouillon", ["compétences du profil actif"], ["plan de formation"]),
  performance: tool("performance", "lecture", ["statuts de suivi"]),
  score: tool("predictive", "lecture", ["offre", "profil actif"]),
  modelStatus: tool("predictive", "lecture", ["mesures du modèle"]),
  prepareInterview: tool("interview", "brouillon", ["offre", "profil actif"], ["séances d’entretien"]),
  reviewAnswer: tool("interview", "brouillon", ["réponse saisie"], ["séances d’entretien"]),
  compareOffers: tool("negotiation", "lecture", ["propositions du profil"]),
  prepareNegotiation: tool("negotiation", "brouillon", ["propositions du profil"], ["brouillons de négociation"]),
  // Deux rôles ont un outil « prepare » : ceux-ci préparent un texte, jamais un envoi.
  "reply.prepare": tool("reply", "brouillon", ["message choisi"], ["brouillons de réponse"]),
  "application.prepare": tool("application", "brouillon", ["offre", "CV du profil actif"], ["dossiers"]),
  plan: tool("application", "lecture", ["offres", "critères du profil actif"]),
  check: tool("calendar", "lecture", ["disponibilités"]),
  sync: tool("calendar", "réseau", ["disponibilités"], ["créneaux occupés"], ["Google", "Microsoft"]),
  inspectDossier: tool("quality", "lecture", ["dossier du profil actif"]),
  assessOffer: tool("antifraud", "lecture", ["offre"]),
  inspectServices: tool("maintenance", "lecture", ["état des services"]),
  explainFailures: tool("diagnostic", "lecture", ["codes d’erreur"]),
  searchDocs: tool("documentation", "lecture", ["documentation livrée"]),
  watchAudit: tool("security", "lecture", ["journal d’audit sans contenu"], ["alertes"]),
});
/** Outils empruntés : le rôle les demande, le propriétaire garde ses limites. Aucun emprunt ne se transmet plus loin. */
export const DELEGATIONS = deep({
  daily: ["rank", "prepare", "refineLocal", "refineCloud", "mailReport", "skillsReport", "performance"],
  cv: ["rank"],
  hunter: ["checkAvailability"],
});
/** Ce qu'aucun agent ne peut faire, quel que soit son rôle. L'acte humain passe par un autre chemin, avec sa garde. */
export const HUMAN_ONLY = deep([
  "envoyer un message ou une candidature",
  "déposer sur un portail",
  "accepter ou refuser une proposition",
  "créer un événement dans un agenda",
  "lire un secret du coffre",
  "changer un droit, un quota ou un réglage",
  "supprimer des données",
  "lancer une commande du système",
]);

/** Durée maximale d'une tâche, toutes étapes comprises, en secondes. */
export const MAX_SECONDS = deep({ hunter: 600, watcher: 600, availability: 300, cv: 1800, daily: 2700 });
export const maxSeconds = (role) => MAX_SECONDS[role] ?? 300;

export const ruleFor = (role, capability) => TOOLS[role + "." + capability] ?? TOOLS[capability] ?? null;
const ALLOWED = deep({ ok: true, code: "allowed" });
const refuse = (code) => ({ ok: false, code });
/** Décision du serveur. Le rôle doit posséder l'outil, ou l'emprunter à un rôle qui le possède vraiment. */
export function decide({ role, capability, destination = null }) {
  if (!Object.hasOwn(CONTRACTS, role)) return refuse("role");
  const rule = ruleFor(role, capability);
  if (!rule || !CONTRACTS[role].includes(capability)) return refuse("tool");
  if (rule.owner !== role) {
    const lent = DELEGATIONS[role]?.includes(capability) && CONTRACTS[rule.owner].includes(capability);
    if (!lent) return refuse("delegation");
  }
  if (destination !== null && !rule.network.includes(destination)) return refuse("destination");
  return ALLOWED;
}
