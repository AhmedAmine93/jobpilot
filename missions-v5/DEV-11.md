# Mission DEV-11 — Studio, workflows et simulations

**15 tickets · lots AS AT AU · 23 décembre 2026**

Lire [plan agents](../PLAN_AGENTS_LOCAUX_V5.md), [cahier des charges](../CAHIER_DES_CHARGES_V5.md) et [AGENTS.md](../AGENTS.md). 

Zone proposée : nouveaux modules agent-studio/workflow/simulation proposés ; UI dédiée.

Livrables : manifestes, validation avant exécution, dry-run, replay et analyse des refus.

Commencer par les prérequis et les P0 de la première vague disponible. Les statuts sont ceux du référentiel ; vérifier les preuves historiques et ne pas modifier main. Aucun test applicatif exécuté par cette spécification.

| ID | Vague | Prérequis | Priorité | Travail / campagne | Critère de réception | Qualification liée | État |
|---|---|---|---|---|---|---|---|
| JP-263 | 4 | G3; M/P/AM | P1 | Catalogue de modèles d'agents | Templates métiers, périmètres, événements, outils, moteur et ressources ; identifiant versionné, clonage sans données personnelles. | — | Ouvert — à implémenter |
| JP-264 | 4 | G3; M/P/AM | P0 | Configuration de capacités bornée | Assistant configure intentions, contexte, fréquence et quotas ; liste fermée de permissions déjà exposées par passerelle, refus des droits inconnus et validation serveur. | — | Ouvert — à implémenter |
| JP-265 | 4 | G3; M/P/AM | P1 | Création, édition et versioning | Brouillon → validation → simulation → approbation → activation ; diffs et rollback ; aucune exécution avant validation. | — | Ouvert — à implémenter |
| JP-266 | 4 | G3; M/P/AM | P1 | Cycle de vie et isolation | Pause, reprise, arrêt, révocation, suppression et historique par profil ; agent personnalisé n'augmente jamais droits de l'hôte. | — | Ouvert — à implémenter |
| JP-267 | 4 | G3; M/P/AM | P1 | Import/export de configuration | Schéma JSON versionné, validation, nettoyage de secrets et références privées, aperçu et consentement d'import ; refus de code exécutable ou hooks arbitraires. | — | Ouvert — à implémenter |
| JP-268 | 4 | G3; AS/H/M | P1 | Éditeur de graphe visuel | Nœuds triggers, conditions, actions et validations, liens et schéma versionné ; mode clavier/texte, sauvegarde brouillon. | — | Ouvert — à implémenter |
| JP-269 | 4 | G3; AS/H/M | P0 | Compilateur et validation statique | Détecter cycles non bornés, nœuds inconnus, types, permissions et approbations manquantes ; quotas, anti-boucle, interdiction d'actions hors contrat. | — | Ouvert — à implémenter |
| JP-270 | 4 | G3; AS/H/M | P0 | Exécution durable | États, bail, retry plafonné, idempotence, conditions et annulation ; intégration orchestrateur et journal existants ; aucune duplication d'acte externe. | — | Ouvert — à implémenter |
| JP-271 | 4 | G3; AS/H/M | P1 | Bibliothèque de workflows | Recherche → analyse → CV → Qualité → approbation → candidature → suivi → simulation entretien ; variantes sans contournement de contrôles, export/import assaini. | — | Ouvert — à implémenter |
| JP-272 | 4 | G3; AS/H/M | P0 | Déploiement contrôlé et retour arrière | Preview du diff d'un workflow, recette simulation, confirmation et version ; tâches en vol réconciliées, approbations obsolètes invalidées. | — | Ouvert — à implémenter |
| JP-273 | 4 | G3; AT/AI | P0 | Moteur dry-run hermétique | Exécution d'un workflow/agent avec fixtures ou copies autorisées, passerelle simulée sans egress ni acte réel ; preuve d'absence de side effects. | — | Ouvert — à implémenter |
| JP-274 | 4 | G3; AT/AI | P1 | Rejeu historique et comparaison de stratégies | Rejouer événements anonymisés/localement avec critères versionnés, mêmes entrées et période ; montrer différences, inconnues, ressources estimées et aucune causalité non démontrée. | — | Ouvert — à implémenter |
| JP-275 | 4 | G3; AT/AI | P1 | Scénarios et régression métier | Cas d'offre hors critères, CV faux, recruteur suspect, doublons, panne, budget et conflit de permissions ; résultats attendus et traces minimales. | — | Ouvert — à implémenter |
| JP-276 | 4 | G3; AT/AI | P1 | Diagnostic des refus et inaction | Motifs explicitement communiqués distincts des hypothèses et du silence ; échantillon, période, taux et incertitude ; pas de profilage discriminatoire. | — | Ouvert — à implémenter |
| JP-277 | 4 | G3; AT/AI | P1 | Recommandations testables et plans correctifs | Propositions de critères et stratégies soumises au candidat ; simulation comparative et suivi de résultats, pas de modification autonome. | — | Ouvert — à implémenter |

Remettre une fiche de preuve par JP et une PR ciblée vers dev après revue. Si module ou environnement indisponible : documenter le blocage, sans fausse réception.
