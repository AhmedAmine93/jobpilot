// Ce qui enferme vraiment chaque famille de traitement sur ce PC. Lu à l'écran, dans la matrice et par les essais.
// Une protection absente est écrite telle quelle : rien n'est promis pour un programme que JobPilot n'enferme pas.
import { isBrowserInstalled } from "./browser-search.mjs";
import { isolationStatus } from "./sandbox.mjs";

const NONE = "Aucun confinement";
export function confinement({ isolation = isolationStatus(), browser = isBrowserInstalled } = {}) {
  const full = isolation.network && isolation.files;
  const row = (id, label, level, detail, fallback) => ({ id, label, level, detail, fallback });
  return {
    platform: process.platform,
    isolation: isolation.id,
    families: [
      row(
        "agents",
        "Agents et règles",
        "Règles du serveur",
        "Dans le processus du serveur : droits par outil, profil figé, durée limitée. Pas de cloison du système.",
        "Refus de l’étape",
      ),
      row(
        "analyseurs",
        "Analyse des documents reçus",
        isolation.id === "node" ? "Permissions Node" : full ? "Système et Node" : "Réseau coupé et Node",
        isolation.id === "node"
          ? "Processus à part, sans lecture ni écriture du disque, 256 Mio et 15 s. Le réseau n’est pas coupé par le système."
          : "Processus à part, sans réseau ni accès à tes données, 256 Mio et 15 s.",
        "Document refusé",
      ),
      row(
        "outils",
        "Outils PDF et image externes",
        full ? "Système" : "Refusés",
        full
          ? "Lancés sans réseau, limités au document."
          : "Ce système ne les enferme pas : ils ne sont pas lancés, sauf choix explicite dans Protection.",
        "Lecteur PDF intégré",
      ),
      row(
        "navigateur",
        "Navigateur de recherche et de préremplissage",
        browser() ? "Bac à sable de Chromium" : "Absent",
        "Contexte neuf, sans compte ni cookie, adresses en liste fermée. Exige le bac à sable de Chromium.",
        "Recherche par API ou import",
      ),
      row(
        "ollama",
        "Moteur local Ollama",
        NONE,
        "Programme séparé, installé par toi. JobPilot limite ce qu’il lui envoie et la durée d’attente, pas ce qu’il fait.",
        "Règles locales",
      ),
      row(
        "antivirus",
        "Antivirus du système",
        NONE,
        "Programme du système, lancé sur une copie temporaire du document.",
        "Analyse sans antivirus, signalée",
      ),
      row(
        "workers",
        "Autres PC associés",
        NONE,
        "Le PC distant n’est pas contrôlé. Il reçoit une tâche typée, sans CV ni mail, et sa réponse est vérifiée.",
        "Traitement sur ce PC",
      ),
    ],
  };
}
