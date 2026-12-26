/** Menu, titres et aide de chaque écran. Ajouter un écran : une entrée ici, puis une route dans app.routes.ts. */
export interface Screen {
  id: string;
  icon: string;
  label: string;
  title: string;
  help: string;
  badge?: 'jobs' | 'mail' | 'activity' | 'notifications';
}

export const MENU: { group: string; screens: Screen[] }[] = [
  {
    group: 'Pilotage',
    screens: [
      {
        id: 'dashboard',
        icon: '▦',
        label: 'Tableau de bord',
        title: 'Tableau de bord',
        help: 'Consulte les offres prioritaires et les tâches à effectuer. Le Centre de pilotage permet de configurer ton espace.',
      },
      {
        id: 'command',
        icon: '◈',
        label: 'Commandement',
        title: 'Commandement',
        help: 'Vois ce que chaque agent a vraiment fait et arrête tout si besoin. Un tiret signifie : pas de mesure.',
      },
      {
        id: 'report',
        icon: '◉',
        label: 'Reporting IA',
        title: 'Reporting IA',
        help: 'Pose une question puis précise-la : « Et hier ? », « Lesquelles ? », « Pourquoi Novalys ? ». Chaque chiffre montre ses sources.',
      },
      {
        id: 'pilotage',
        icon: '◎',
        label: 'Centre de pilotage',
        title: 'Centre de pilotage',
        help: 'Initialise le profil, consulte les alertes, filtre les candidatures et teste le moteur local sans frais.',
      },
      {
        id: 'activity',
        icon: '◷',
        label: 'Activité',
        title: 'Activité & notifications',
        help: 'Consulte les événements des agents, filtre par type et marque les événements lus.',
        badge: 'activity',
      },
      {
        id: 'notifications',
        icon: '◉',
        label: 'Notifications',
        title: 'Notifications',
        help: 'Choisis les catégories et horaires. La livraison mobile requiert un appareil appairé.',
        badge: 'notifications',
      },
    ],
  },
  {
    group: 'Équipe & échanges',
    screens: [
      {
        id: 'room',
        icon: '◉',
        label: 'Salle des agents',
        title: 'Salle des agents',
        help: 'Consulte les offres prioritaires et les tâches à effectuer. Le Centre de pilotage permet de configurer ton espace.',
      },
      {
        id: 'messenger',
        icon: '✉',
        label: 'Messagerie agents',
        title: 'Messagerie agents',
        help: 'Choisis un agent puis une commande. Aucune conversation n’est inventée : les réponses viennent des données locales.',
      },
      {
        id: 'contacts',
        icon: '◎',
        label: 'Carnet recruteurs',
        title: 'Carnet recruteurs',
        help: 'Consulte les canaux enregistrés. L’ajout et la prise de contact se font dans le Guetteur.',
      },
      {
        id: 'agents',
        icon: '◎',
        label: 'Agents IA',
        title: 'Agents IA',
        help: 'Choisis les règles gratuites ou un modèle local facultatif ; garde les traitements cloud désactivés pour éviter les frais.',
      },
      {
        id: 'queue',
        icon: '▤',
        label: 'File des agents',
        title: 'File des agents',
        help: 'Surveille les tâches locales ; suspends ou annule une tâche si nécessaire.',
      },
      {
        id: 'watcher',
        icon: '◈',
        label: 'Guetteur',
        title: 'Guetteur',
        help: 'Consulte les offres prioritaires et les tâches à effectuer. Le Centre de pilotage permet de configurer ton espace.',
      },
      {
        id: 'workers',
        icon: '▦',
        label: 'Workers privés',
        title: 'Workers privés',
        help: 'Consulte les offres prioritaires et les tâches à effectuer. Le Centre de pilotage permet de configurer ton espace.',
      },
    ],
  },
  {
    group: 'Recherche d’emploi',
    screens: [
      {
        id: 'jobs',
        icon: '◫',
        label: "Offres d'emploi",
        title: "Offres d'emploi",
        help: 'Filtre les offres, ouvre la fiche puis compare ton CV aux compétences demandées. Vérifie les informations inconnues.',
        badge: 'jobs',
      },
      {
        id: 'watch',
        icon: '⌕',
        label: 'Veille & recherche',
        title: 'Veille & recherche',
        help: 'Choisis les métiers, la zone et les sources. Lance la recherche autorisée ; vérifie les liens avant de les importer.',
      },
      {
        id: 'pipeline',
        icon: '▤',
        label: 'Candidatures',
        title: 'Candidatures',
        help: 'Déplace les candidatures selon leur état réel. Dans le Centre de pilotage, filtre et exporte ton suivi.',
      },
      {
        id: 'incidents',
        icon: '⚠',
        label: 'Incidents',
        title: 'Incidents',
        help: 'Signale une candidature inadaptée ou suspecte. Les envois concernés restent suspendus jusqu’à la simulation et ta clôture.',
      },
      {
        id: 'tasks',
        icon: '◷',
        label: 'Relances & entretiens',
        title: 'Relances & entretiens',
        help: 'Consulte les relances et entretiens puis confirme les actions. Aucun dépôt n’est déclenché par cette liste.',
      },
      {
        id: 'calendar',
        icon: '◷',
        label: 'Disponibilités',
        title: 'Disponibilités & agenda',
        help: 'Ajoute tes disponibilités ou autorise la lecture d’un agenda. Vérifie les créneaux proposés.',
      },
    ],
  },
  {
    group: 'Profil & carrière',
    screens: [
      {
        id: 'candidate',
        icon: '◉',
        label: 'Profil professionnel',
        title: 'Profil professionnel',
        help: 'Saisis tes compétences et niveaux, associe les expériences et qualifications réelles, puis enregistre tes critères.',
      },
      {
        id: 'cv',
        icon: '▧',
        label: 'CV & documents',
        title: 'CV & documents',
        help: 'Crée un profil métier et ajoute ton CV source. Les brouillons adaptés restent séparés de l’original.',
      },
      {
        id: 'mail',
        icon: '✉',
        label: 'Messagerie',
        title: 'Messagerie',
        help: 'Connecte une messagerie dans Paramètres, synchronise puis contrôle les associations aux offres.',
        badge: 'mail',
      },
      {
        id: 'replies',
        icon: '↪',
        label: 'Réponses recruteurs',
        title: 'Réponses aux recruteurs',
        help: 'Relis un brouillon destiné au recruteur, confirme le destinataire et le contenu avant envoi.',
      },
      {
        id: 'accounts',
        icon: '✉',
        label: 'Comptes mail',
        title: 'Comptes mail',
        help: 'Consulte les offres prioritaires et les tâches à effectuer. Le Centre de pilotage permet de configurer ton espace.',
      },
      {
        id: 'certifications',
        icon: '✓',
        label: 'Certifications',
        title: 'Compétences & certifications',
        help: 'Compare les formations, vérifie les prérequis, les prix et les dates, puis construis un plan.',
      },
      {
        id: 'prepare',
        icon: '▤',
        label: 'Préparer un entretien',
        title: 'Préparer un entretien',
        help: 'Choisis une offre. La fiche cite ton CV et liste ce qui manque ; elle n’invente aucune compétence.',
      },
      {
        id: 'interviews',
        icon: '◇',
        label: 'Interview Coach',
        title: 'Interview Coach',
        help: 'Choisis une offre, réalise une séance et utilise les corrections pour réviser.',
      },
      {
        id: 'negotiation',
        icon: '€',
        label: 'Propositions',
        title: 'Propositions & négociation',
        help: 'Renseigne les conditions reçues, compare les inconnues et prépare des questions sans accepter automatiquement.',
      },
      {
        id: 'workshop',
        icon: '◇',
        label: 'Atelier carrière',
        title: 'Atelier carrière',
        help: 'Consulte les offres prioritaires et les tâches à effectuer. Le Centre de pilotage permet de configurer ton espace.',
      },
      {
        id: 'workflow',
        icon: '⌘',
        label: 'Parcours de candidature',
        title: 'Parcours de candidature',
        help: 'Suis les étapes d’une candidature et ouvre l’écran correspondant.',
      },
    ],
  },
  {
    group: 'Système',
    screens: [
      {
        id: 'mobile',
        icon: '▣',
        label: 'Compagnon mobile',
        title: 'Compagnon mobile',
        help: 'Active le canal privé, appaire un appareil et révise ses permissions. Ne publie pas les ports sur Internet.',
      },
      {
        id: 'security',
        icon: '⬡',
        label: 'Sécurité',
        title: 'Sécurité & confidentialité',
        help: 'Vérifie les contrôles de l’installation, tes consentements et les appareils associés.',
      },
      {
        id: 'assist',
        icon: '?',
        label: 'Assistance',
        title: 'Assistance',
        help: 'Pose une question sur JobPilot, lis les contrôles et suis les procédures. Aucune commande n’est lancée pour toi.',
      },
      {
        id: 'plugins',
        icon: '⊞',
        label: 'Extensions',
        title: 'Extensions & connecteurs',
        help: 'Consulte les connecteurs réellement branchés ; la configuration se fait dans Paramètres.',
      },
      {
        id: 'ops',
        icon: '◉',
        label: 'Support & exploitation',
        title: 'Support & exploitation',
        help: 'Consulte les offres prioritaires et les tâches à effectuer. Le Centre de pilotage permet de configurer ton espace.',
      },
      {
        id: 'configuration',
        icon: '☰',
        label: 'Configuration',
        title: 'Configuration',
        help: 'Vois tous les réglages au même endroit, ce qui coince et ce qui a changé. Tu peux revenir en arrière.',
      },
      {
        id: 'engine',
        icon: '⬡',
        label: 'Moteur local',
        title: 'Moteur local',
        help: 'Choisis si un modèle d’IA de ce PC aide les règles. Approuve chaque composant avant son utilisation.',
      },
      {
        id: 'settings',
        icon: '⚙',
        label: 'Paramètres',
        title: 'Paramètres',
        help: 'Configure tes propres connexions et vérifie le diagnostic. Ne partage jamais les clés ni le dossier de données.',
      },
    ],
  },
];
export const SCREENS = new Map(MENU.flatMap((g) => g.screens).map((s) => [s.id, s]));
