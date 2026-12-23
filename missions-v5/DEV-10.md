# Mission DEV-10 — Installation, ressources, Mission Control et aide

**26 tickets · lots A N AM AQ · 23 décembre 2026**

Lire [plan agents](../PLAN_AGENTS_LOCAUX_V5.md), [cahier des charges](../CAHIER_DES_CHARGES_V5.md) et [AGENTS.md](../AGENTS.md). 

Zone proposée : lib/hardware.mjs, lib/resource-policy.mjs, lib/inference.mjs, lib/diagnostics.mjs, public/operations-pages.mjs, public/worker-pages.mjs, scripts/doctor.mjs, scripts/maintenance.mjs.

Livrables : moteur partagé, benchmark, onboarding, appui défensif ; sécurité des alertes revue DEV-02.

Commencer par les prérequis et les P0 de la première vague disponible. Les statuts sont ceux du référentiel ; vérifier les preuves historiques et ne pas modifier main. Aucun test applicatif exécuté par cette spécification.

| ID | Vague | Prérequis | Priorité | Travail / campagne | Critère de réception | Qualification liée | État |
|---|---|---|---|---|---|---|---|
| JP-001 | 0 | G0 | P0 | Assistant de premier lancement : choix du mode, création d'un profil, checklist | Une personne novice initialise son espace et comprend les options | — | Reçu local |
| JP-002 | 0 | G0 | P0 | Écran état des services : Node, SQLite, port, Ollama, Poppler, IMAP | Un diagnostic clair propose une action par problème, sans secret affiché | — | Reçu local |
| JP-003 | 0 | G0 | P1 | Assistant graphique de configuration des fournisseurs et des permissions | Chaque connecteur est testable sans ouvrir les fichiers de configuration | — | Code 3.1-dev à recetter |
| JP-004 | 0 | G0 | P0 | Jeu de démonstration facultatif constitué exclusivement de données fictives | Démonstration complète, réinitialisable, jamais confondue avec les données réelles | — | Reçu local |
| JP-005 | 0 | G0 | P1 | Aide contextuelle et tutoriel des écrans | Guide utilisable sans connaissances en IA ou bases de données | — | Reçu local |
| JP-006 | 0 | G0 | P0 | Vérification des installations Windows, macOS et Linux sur machines propres | Matrice OS/versions réellement testées et limitations publiées | — | Préparé 3.1-dev ; validation requise |
| JP-007 | 0 | G0 | P1 | Procédure de mise à jour avec sauvegarde préalable, migrations et récupération | Mise à niveau sans perte de profil, d'offres, de versions ou d'historique | — | Code livré — à recetter |
| JP-008 | 0 | G0 | P2 | Démarrage automatique optionnel et exécution en arrière-plan | L'utilisateur peut autoriser, suspendre, arrêter et désinstaller le service | — | Code livré — à recetter |
| JP-105 | 1 | G0 | P1 | Inventaire CPU/RAM/disque/GPU si détectable et runtimes installés | Diagnostic ne divulgue pas de secret et propose configuration CPU si GPU inconnu | — | Code 3.1-dev à recetter |
| JP-106 | 1 | G0 | P1 | Mini-benchmark optionnel sur données synthétiques | Mesure mémoire/latence, arrêtable, sans frais ni téléchargement implicite | — | Reçu local |
| JP-107 | 1 | G0 | P1 | Préréglages ultra-léger, léger, équilibré, puissant et personnalisé | Choix selon mémoire disponible et benchmark ; moteur sans modèle toujours possible | — | Reçu local |
| JP-108 | 1 | G0 | P1 | Écran PC/mobile mode et paramètres techniques validés côté hôte | Choix et limites persistés ; configuration incompatible refusée avec explication | — | Code livré — à recetter |
| JP-109 | 1 | G0 | P1 | Garde de ressources RAM/CPU/contextes/sessions modèle/concurrence | Un moteur partagé séquentiel évite de charger un LLM par agent ; limites testées | — | Code livré — à recetter |
| JP-110 | 1 | G0 | P1 | Planification adaptative, priorités, pause et reprise | Surcharge diffère les tâches non urgentes, préserve interface et signale le motif | — | Code livré — à recetter |
| JP-111 | 1 | G0 | P0 | Budget hybride explicite, métriques coûts et arrêt au plafond | Pas d'OpenAI obligatoire, ni d'appel cloud non autorisé en cas d'échec local | — | Code livré — à recetter |
| JP-112 | 1 | G0 | P1 | Matrice de benchmarks Windows/macOS/Linux et PC faibles/CPU/GPU | Publier temps, pics mémoire, modèle/config et limites mesurées sans promettre des performances non testées | — | Préparé 3.1-dev ; validation requise |
| JP-233 | 3 | G2; H/J/N | P0 | Centre de commandement et droits de pilotage | Tableau PC/mobile : agent, tâche, statut, file, erreurs, coût, preuve, fraîcheur ; pause/reprise/cancel par rôle, contrôle de révocation et aucun succès fictif. | — | Ouvert — à implémenter |
| JP-234 | 3 | G2; H/J/N | P1 | Agent Optimisation — inférence mutualisée | Pool de moteurs locaux, sessions/contexte séparés par rôle/profil, quotas threads RAM VRAM et temps, chargement/éviction, priorités et retour déterministe sans modèle. | — | Ouvert — à implémenter |
| JP-235 | 3 | G2; H/J/N | P1 | Préréglages mesurés et planification des ressources | Modes 4/8/16/32/64 Go et multi-PC comme hypothèses de benchmark, détection mémoire réellement libre, pas de modèle obligatoire, arrêt sur surcharge, aucune bascule payante. | — | Ouvert — à implémenter |
| JP-236 | 3 | G2; H/J/N | P0 | Agent Cybersécurité — surveillance défensive | Événements de refus, accès anormal, dépassement de quotas, intégrité des plugins et secrets expurgés ; alertes dédupliquées et confinement via politique externe ; pas de scan tiers ni auto-escalade. | — | Ouvert — à implémenter |
| JP-237 | 3 | G2; H/J/N | P1 | Observabilité et diagnostics locaux | Métriques et traces minimales liées aux tâches, latence, consommation locale et facturation déclarée/distincte des estimations ; export expurgé sur demande, aucun envoi télémétrie implicite. | — | Ouvert — à implémenter |
| JP-253 | 2 | G1; A/N | P1 | Agent onboarding utilisateur | Dialogue de configuration guidé, profil, objectifs, puissance PC, choix modèle, permissions et mail ; aperçu avant application, mode démo, aucune installation/clé automatique. | — | Ouvert — à implémenter |
| JP-254 | 2 | G1; A/N | P1 | Agent Maintenance | Diagnostiquer santé services, versions, disque, files, sauvegardes ; proposer réparation documentée et réversible, jamais commande shell libre ou changement système implicite. | — | Ouvert — à implémenter |
| JP-255 | 2 | G1; A/N | P1 | Agent Diagnostic | Relier erreurs API/worker/portails à événements redigés, reproduire sur fixtures, distinguer panne locale/fournisseur ; proposer procédure et escalade. | — | Ouvert — à implémenter |
| JP-256 | 2 | G1; A/N | P1 | Agent Documentation | Questions sur JobPilot, réponse sourcée sur documentation de version locale, liens vers écran et guide, refuse conseil hors périmètre et accès aux secrets. | — | Ouvert — à implémenter |
| JP-257 | 2 | G1; A/N | P1 | Agent Veille technologique | Veille compétences/outils à partir de sources autorisées et datées, comparaisons par métier, signaler obsolescence et limites ; aucune installation ni achat. | — | Ouvert — à implémenter |

Remettre une fiche de preuve par JP et une PR ciblée vers dev après revue. Si module ou environnement indisponible : documenter le blocage, sans fausse réception.


## Extension V5.1

- JP-339 (P1) — Console support et incidents : Santé, pause, reprise, incidents, journaux expurgés; droits distincts et paramètres centralisés. État : Ouvert — à implémenter.
- JP-340 (P1) — Configuration complète et diagnostic : Quotas, agents, modèles, matériel, horaires, seuils, comptes, notifications, validation/reprise, historique des changements. État : Ouvert — à implémenter.
- JP-342 (P1) — Support utilisateur et exploitation : Runbooks, diagnostic exportable expurgé, escalade, SLO et gestion d'incident jusqu'à résolution. État : Ouvert — à implémenter.
