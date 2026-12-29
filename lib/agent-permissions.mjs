// Droits des agents : rôle × outil × ressource × profil × action × destination. Refus par défaut.
// Table figée dans le code : ni une réponse de modèle, ni un document, ni une requête HTTP ne peut l'étendre.
// docs/MATRICE_PERMISSIONS_AGENTS.md est écrite depuis ce fichier (npm run agents:matrice -- --write).
import { CONTRACTS } from "./agent-contracts.mjs";

const deep = (value) => {
  if (value && typeof value === "object") Object.values(value).forEach(deep);
  return Object.freeze(value);
};
// Effets : « lecture » et « brouillon » restent sur le PC ; « réseau » lit au dehors ; « payant » coûte.
// `sends` : ce qui quitte le serveur, en clair, quand l'outil joint une destination.
const tool = (owner, effect, reads, writes = [], network = [], sends = "") => ({
  owner,
  effect,
  reads,
  writes,
  network,
  sends,
});
const BOARDS = ["Greenhouse", "Lever", "France Travail"];
const SEARCH = [...BOARDS, "Adzuna", "Navigateur"];
const PUBLIC = ["Page publique", "Navigateur", "Mastodon", "Annuaire public"];

/** Données nommées dans la matrice, et leurs tables. Un essai relève les tables vraiment lues et écrites par chaque outil. */
export const RESOURCES = deep({
  offres: ["jobs", "events"],
  "profil actif": ["cv_profiles"],
  certifications: ["certifications", "certification_profile_progress", "certification_link_reviews"],
  "plan de formation": ["career_learning_plans"],
  "brouillons de CV": ["agent_drafts"],
  "compteurs d’appels IA": ["agent_cloud_calls", "resource_ai_calls", "inference_calls"],
  dossiers: ["career_applications", "career_application_revisions"],
  "envois passés": ["sends"],
  "résultats de candidature": ["predictive_outcomes"],
  "contacts recruteurs": ["recruiter_contacts", "recruiter_outreach"],
  publications: ["recruiter_publications", "recruiter_feeds", "watch_publication_sources", "watch_firms"],
  "réglages du Guetteur": ["recruiter_watch_settings"],
  messagerie: ["mails", "mailbox_accounts", "mailbox_messages"],
  "brouillons de réponse": ["career_reply_drafts"],
  disponibilités: ["career_calendar_blocks", "career_calendar_snapshots"],
  "séances d’entretien": ["career_interviews"],
  propositions: ["negotiation_offers", "negotiation_preferences"],
  "brouillons de négociation": ["negotiation_drafts"],
  "constats de qualité": ["quality_resolutions"],
  "file des tâches": ["career_tasks"],
  "pauses des sources": ["provider_pauses"],
  "fenêtres du navigateur": ["browser_sessions"],
  "appareils associés": ["mobile_devices", "mobile_invites"],
  "alertes de sécurité": ["security_alerts"],
  "journal d’audit": ["audit_log"],
  "derniers états": ["settings"],
  "documentation livrée": [],
});
/** Socle commun à tous les outils : savoir quel profil est actif, les réglages, les accords et les plafonds, et tenir le journal. */
export const COMMON = deep({
  reads: [
    "cv_profiles",
    "settings",
    "privacy_consents",
    "resource_egress",
    "career_queue_config",
    "career_queue_profile_pauses",
  ],
  writes: ["career_activity", "career_activity_outbox", "agent_trace"],
});

// Choisir une offre ou préparer un dossier regarde aussi le passé : doublons, réponses reçues, prises de contact.
const HISTORY = [
  "offres",
  "profil actif",
  "dossiers",
  "envois passés",
  "résultats de candidature",
  "contacts recruteurs",
];

/** Un outil appartient à un seul rôle. `network` est la liste fermée des familles de destinations qu'il peut joindre. */
export const TOOLS = deep({
  scanPublications: tool(
    "watcher",
    "réseau",
    ["publications", "réglages du Guetteur", "contacts recruteurs", "offres", "dossiers"],
    ["publications", "offres", "fenêtres du navigateur"],
    PUBLIC,
    "adresses des pages suivies",
  ),
  hunt: tool(
    "hunter",
    "réseau",
    ["offres", "pauses des sources"],
    ["offres", "derniers états", "pauses des sources", "fenêtres du navigateur"],
    SEARCH,
    "mots-clés et critères de la recherche",
  ),
  checkAvailability: tool(
    "availability",
    "réseau",
    ["offres", "pauses des sources"],
    ["offres", "pauses des sources"],
    BOARDS,
    "référence publique de l’annonce",
  ),
  rank: tool("analyst", "lecture", ["offres", "profil actif"]),
  prepare: tool("cv", "brouillon", ["offres", "profil actif", "brouillons de CV"], ["brouillons de CV"]),
  refineLocal: tool(
    "cv",
    "modèle local",
    ["offres", "profil actif", "brouillons de CV"],
    ["brouillons de CV", "compteurs d’appels IA"],
    ["Ollama local"],
    "extraits du CV, texte de l’offre",
  ),
  refineCloud: tool(
    "cv",
    "payant",
    ["offres", "profil actif", "brouillons de CV", "compteurs d’appels IA"],
    ["brouillons de CV", "compteurs d’appels IA"],
    ["OpenAI"],
    "extraits du CV, texte de l’offre",
  ),
  supervise: tool(
    "daily",
    "payant",
    ["compteurs d’appels IA"],
    ["compteurs d’appels IA", "derniers états"],
    ["OpenAI"],
    "totaux par famille de métier",
  ),
  mailReport: tool("mail", "lecture", ["messagerie"]),
  skillsReport: tool("skills", "lecture", ["offres", "profil actif", "certifications"]),
  planLearning: tool(
    "skills",
    "brouillon",
    ["offres", "profil actif", "certifications", "plan de formation"],
    ["plan de formation"],
  ),
  performance: tool("performance", "lecture", ["offres"]),
  score: tool("predictive", "lecture", ["offres", "profil actif", "résultats de candidature", "contacts recruteurs"]),
  modelStatus: tool("predictive", "lecture", ["résultats de candidature"]),
  prepareInterview: tool(
    "interview",
    "brouillon",
    ["offres", "profil actif", "séances d’entretien"],
    ["séances d’entretien"],
  ),
  reviewAnswer: tool("interview", "brouillon", ["offres", "séances d’entretien"], ["séances d’entretien"]),
  compareOffers: tool("negotiation", "lecture", ["propositions"]),
  prepareNegotiation: tool(
    "negotiation",
    "brouillon",
    ["propositions", "brouillons de négociation"],
    ["brouillons de négociation"],
  ),
  // Deux rôles ont un outil « prepare » : ceux-ci préparent un texte, jamais un envoi.
  "reply.prepare": tool("reply", "brouillon", ["messagerie", "brouillons de réponse"], ["brouillons de réponse"]),
  "application.prepare": tool("application", "brouillon", [...HISTORY, "brouillons de CV"], ["dossiers"]),
  plan: tool("application", "lecture", HISTORY),
  check: tool("calendar", "lecture", ["disponibilités"]),
  sync: tool("calendar", "réseau", ["disponibilités"], ["disponibilités"], ["Google", "Microsoft"], "période à lire"),
  inspectDossier: tool("quality", "lecture", ["offres", "profil actif", "dossiers", "constats de qualité"]),
  assessOffer: tool("antifraud", "lecture", ["offres"]),
  inspectServices: tool(
    "maintenance",
    "lecture",
    ["file des tâches", "appareils associés"],
    // Les invitations expirées sont effacées au passage.
    ["appareils associés"],
  ),
  explainFailures: tool("diagnostic", "lecture", ["file des tâches"]),
  searchDocs: tool("documentation", "lecture", ["documentation livrée"]),
  watchAudit: tool(
    "security",
    "lecture",
    ["alertes de sécurité", "journal d’audit", "file des tâches"],
    ["alertes de sécurité"],
  ),
  coordinate: tool("daily", "lecture", ["pauses des sources", "disponibilités"]),
  // Les faits du suivi vont au modèle de ce PC et à lui seul : aucune destination payante n'est permise ici.
  converse: tool(
    "reporting",
    "modèle local",
    [],
    ["compteurs d’appels IA"],
    ["Ollama local"],
    "faits du suivi, ta question, l’échange en cours",
  ),
  brief: tool("reporting", "lecture", ["file des tâches", "offres", "dossiers", "brouillons de CV"]),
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
