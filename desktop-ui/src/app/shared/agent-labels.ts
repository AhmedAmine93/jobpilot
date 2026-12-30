/** Noms affichés des codes du serveur. Un code inconnu s'affiche tel quel : rien n'est deviné. */
export const ROLES: Record<string, string> = {
  hunter: 'Job Hunter',
  availability: 'Surveillance des annonces',
  analyst: 'Job Analyst',
  cv: 'CV Optimizer',
  mail: 'Mail Analyst',
  skills: 'Compétences & certifications',
  performance: 'Performance',
  daily: 'Cycle complet',
  watcher: 'Guetteur',
  predictive: 'Prédiction',
  interview: 'Entretien',
  negotiation: 'Négociation',
  reply: 'Réponses',
  application: 'Candidatures',
  calendar: 'Calendrier',
  quality: 'Contrôle Qualité',
  antifraud: 'Anti-arnaque',
  maintenance: 'Maintenance',
  diagnostic: 'Diagnostic',
  documentation: 'Documentation',
  security: 'Sécurité',
  reporting: 'Reporting',
  learning: 'Formation',
  candidate: 'Toi',
};
export const STATES: Record<string, [string, string]> = {
  queued: ['En attente', 'amber'],
  running: ['En cours', 'blue'],
  waiting: ['Attend ton accord', 'violet'],
  refused: ['Refusée', 'rose'],
  suspended: ['Suspendue', 'amber'],
  resumed: ['Reprise', 'green'],
  deferred: ['Reportée', 'amber'],
  stopping: ['Arrêt demandé', 'amber'],
  succeeded: ['Terminée', 'green'],
  failed: ['Échec', 'rose'],
  canceled: ['Annulée', 'amber'],
  interrupted: ['Interrompue', 'amber'],
  uncertain: ['Résultat inconnu', 'rose'],
  declared: ['Déclarée par toi', 'blue'],
};
/** État lisible d'une tâche, tel que le serveur le déduit : le libellé vient de lui, la couleur d'ici. */
export const TASK_TONES: Record<string, string> = {
  queued: 'amber',
  running: 'blue',
  deferred: 'amber',
  waiting: 'violet',
  partial: 'amber',
  degraded: 'amber',
  done: 'green',
  failed: 'rose',
  interrupted: 'amber',
  canceled: '',
};
/** Autres codes du serveur montrés dans une liste ou un journal. */
export const CODES: Record<string, string> = {
  manual: 'Lancée par toi',
  scheduled: 'Planifiée',
  retry: 'Nouvel essai',
  team: 'Équipe',
  relay: 'Passage de relais',
  pending: 'En attente',
  email: 'Email',
  phone: 'Téléphone',
  platform: 'Plateforme',
  idle: 'Pas encore lancé',
  running: 'En cours',
  done: 'Terminé',
  failed: 'Échec',
  cancelled: 'Arrêté',
  sending: 'Envoi en cours',
  accepted: 'Accepté par le fournisseur',
  uncertain: 'Résultat inconnu',
  task_queued: 'Tâche ajoutée',
  task_leased: 'Tâche prise par un PC',
  task_cancelled: 'Tâche annulée',
  task_stale: 'Tâche dépassée',
  task_done: 'Tâche terminée',
  worker_enrolled: 'PC associé',
  worker_revoked: 'PC révoqué',
};
/** Publications du Guetteur. */
export const POSTS: Record<string, string> = {
  pending: 'À lire par le Guetteur',
  lead: 'Offre repérée',
  review: 'À vérifier',
  quarantine: 'Mise à l’écart',
  promoted: 'Ajoutée aux offres',
};
export const TOOLS: Record<string, string> = {
  scanPublications: 'Lecture des publications',
  hunt: 'Recherche d’offres',
  checkAvailability: 'Vérification des annonces',
  rank: 'Classement des offres',
  prepare: 'Préparation d’un brouillon',
  refineLocal: 'Reformulation locale',
  refineCloud: 'Reformulation OpenAI',
  supervise: 'Ordre de traitement',
  mailReport: 'Bilan de messagerie',
  skillsReport: 'Bilan de compétences',
  planLearning: 'Plan de formation',
  performance: 'Bilan de performance',
  sync: 'Synchronisation du calendrier',
};
export const REASONS: Record<string, string> = {
  stopped: 'arrêtée à ta demande',
  emergency: 'arrêt d’urgence',
  profile_changed: 'profil modifié',
  suspended: 'file suspendue',
  timeout: 'durée maximale atteinte',
  restart: 'JobPilot redémarré',
  role: 'rôle inconnu',
  tool: 'outil hors du rôle',
  delegation: 'emprunt non autorisé',
  depth: 'enchaînement non autorisé',
  destination: 'destination non autorisée',
  outside_step: 'sortie hors étape',
  internal: 'erreur interne',
  429: 'quota atteint',
};
export const ENGINES: Record<string, string> = {
  rules: 'Règles',
  local: 'Modèle local',
  cloud: 'OpenAI, payant',
};
export const span = (ms: number | null | undefined): string =>
  ms === null || ms === undefined
    ? '—'
    : ms < 1000
      ? ms + ' ms'
      : ms < 60_000
        ? (ms / 1000).toFixed(1).replace('.', ',') + ' s'
        : Math.floor(ms / 60_000) + ' min ' + Math.round((ms % 60_000) / 1000) + ' s';
