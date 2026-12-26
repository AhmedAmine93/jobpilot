// Aide contextuelle, affichée sur tous les écrans.
const guides={
 dashboard:"Consulte les offres prioritaires et les tâches à effectuer. Le Centre de pilotage permet de configurer ton espace.",
 jobs:"Filtre les offres, ouvre la fiche puis compare ton CV aux compétences demandées. Vérifie les informations inconnues.",
 watch:"Choisis les métiers, la zone et les sources. Lance la recherche autorisée ; vérifie les liens avant de les importer.",
 pipeline:"Déplace les candidatures selon leur état réel. Dans le Centre de pilotage, filtre et exporte ton suivi.",
 tasks:"Consulte les relances et entretiens puis confirme les actions. Aucun dépôt n’est déclenché par cette liste.",
 cv:"Crée un profil métier et ajoute ton CV source. Les brouillons adaptés restent séparés de l’original.",
 candidate:"Saisis tes compétences et niveaux, associe les expériences et qualifications réelles, puis enregistre tes critères.",
 activity:"Consulte les événements des agents, filtre par type et marque les événements lus.",
 notifications:"Choisis les catégories et horaires. La livraison mobile requiert un appareil appairé.",
 mobile:"Active le canal privé, appaire un appareil et révise ses permissions. Ne publie pas les ports sur Internet.",
 queue:"Surveille les tâches locales ; suspends ou annule une tâche si nécessaire.",
 calendar:"Ajoute tes disponibilités ou autorise la lecture d’un agenda. Vérifie les créneaux proposés.",
 replies:"Relis un brouillon destiné au recruteur, confirme le destinataire et le contenu avant envoi.",
 mail:"Connecte une messagerie dans Paramètres, synchronise puis contrôle les associations aux offres.",
 agents:"Choisis les règles gratuites ou un modèle local facultatif ; garde les traitements cloud désactivés pour éviter les frais.",
 certifications:"Compare les formations, vérifie les prérequis, les prix et les dates, puis construis un plan.",
 interviews:"Choisis une offre, réalise une séance et utilise les corrections pour réviser.",
 negotiation:"Renseigne les conditions reçues, compare les inconnues et prépare des questions sans accepter automatiquement.",
 settings:"Configure tes propres connexions et vérifie le diagnostic. Ne partage jamais les clés ni le dossier de données.",
 pilotage:"Initialise le profil, consulte les alertes, filtre les candidatures et teste le moteur local sans frais."
};
export function contextualHelp(view,esc){return '<details class="panel" style="padding:12px;margin-bottom:12px"><summary>Aide sur cet écran</summary><p class="hint">'+esc(guides[view]||guides.dashboard)+'</p><button class="btn small-btn" data-nav="pilotage">Centre de pilotage</button></details>';}
