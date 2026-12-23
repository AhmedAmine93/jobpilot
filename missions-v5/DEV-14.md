# Mission DEV-14 — ECC, DevSecOps et distribution

**18 tickets · lots I T AY · 23 décembre 2026**

Lire [plan agents](../PLAN_AGENTS_LOCAUX_V5.md), [cahier des charges](../CAHIER_DES_CHARGES_V5.md) et [AGENTS.md](../AGENTS.md). 

Zone proposée : AGENTS.md, .github/workflows/, scripts/package-dev.mjs, scripts/inventory.mjs, scripts/update-local.mjs, scripts/install-user.*, package.json et lockfiles.

Livrables : provenance, configurations projet, revue hooks, packaging, scans ; ne pas éditer globalement les machines.

Commencer par les prérequis et les P0 de la première vague disponible. Les statuts sont ceux du référentiel ; vérifier les preuves historiques et ne pas modifier main. Aucun test applicatif exécuté par cette spécification.

| ID | Vague | Prérequis | Priorité | Travail / campagne | Critère de réception | Qualification liée | État |
|---|---|---|---|---|---|---|---|
| JP-065 | 4 | G2 | P0 | Tests unitaires et d'intégration couvrant les cas nominaux et les pannes | Suite automatique reproductible, tests d'API et de migrations | — | Reçu local |
| JP-066 | 4 | G2 | P0 | Tests navigateur réels (onboarding, recherche, CV, pipeline, connecteurs, agents) | Parcours complet vérifié sur résolutions et navigateurs annoncés | — | Préparé 3.1-dev ; validation requise |
| JP-067 | 4 | G2 | P0 | Recette de non-régression et tests de données : crash, restauration, changement de compte | Jeux fictifs et comptes dédiés ; aucun dossier personnel commité | — | Préparé 3.1-dev ; validation requise |
| JP-068 | 4 | G2 | P1 | Tests de charge locale et mesure des ressources, accessibilité et responsive | Résultats reproductibles et seuils établis après mesures, problèmes bloquants corrigés | — | Préparé 3.1-dev ; validation requise |
| JP-069 | 4 | G2 | P0 | CI adaptée aux quotas, lint/typecheck, scans de dépendances et secrets | Une procédure locale de release reste utilisable même sans CI ; rapports conservés | — | Code livré — à recetter |
| JP-070 | 4 | G2 | P1 | Installateur Windows signé si possible, packaging macOS/Linux, mise à jour contrôlée | Installation et désinstallation propres sur PC vierge ; signature et distribution documentées | — | Code 3.1-dev à recetter |
| JP-071 | 4 | G2 | P0 | Licence choisie par le propriétaire, conditions d'utilisation, documentation et support | Code et dépendances auditables, publication effectuée seulement après validation | — | Préparé 3.1-dev ; validation requise |
| JP-072 | 4 | G2 | P0 | Bêta fermée, retours utilisateurs, correction des blocages et dossier de lancement LinkedIn | Scénarios de réception passés, version publiée avec limitations, manuel et canal de signalement | — | Préparé 3.1-dev ; validation requise |
| JP-138 | 1 | G0 | P0 | Dépendances et lockfiles reproductibles | Verrouiller versions web/native/optionnelles, inventaire SBOM des composants résolus et licences ; correctifs pour vulnérabilités bloquantes ; pas d'installation dynamique depuis une page. | JP-178 | Ouvert — à implémenter |
| JP-139 | 1 | G0 | P0 | Analyse statique et scan secrets | Configurer Semgrep/CodeQL selon compatibilité, scan code et historique Git, revue des faux positifs, bloquer secrets réels ; outputs expurgés. | JP-178, JP-179 | Ouvert — à implémenter |
| JP-140 | 1 | G0 | P0 | CI de sécurité et séparation des droits | Workflow manuel dev et garde release ; actions pinées, permissions minimales, pas de jeton personnel dans CI, aucun mail ou modèle réel par défaut. | JP-178, JP-179 | Ouvert — à implémenter |
| JP-141 | 1 | G0 | P0 | Installateurs et mises à jour signés | Authentifier les artefacts et manifestes, refus des archives modifiées et downgrade non voulu ; préserver runtime, installation utilisateur et retour arrière. | JP-166, JP-181 | Ouvert — à implémenter |
| JP-142 | 1 | G0 | P1 | Provenance et révision des composants externes | Inventorier modèles Ollama, binaires OCR et navigateur ; sources et licences approuvées, sommes de contrôle/signatures si disponibles ; aucun téléchargement silencieux. | JP-178, JP-181 | Ouvert — à implémenter |
| JP-293 | 0 | G0 pour audit ; G1 avant activation hooks | P0 | Audit dépôt ECC, versions et licence | Dépôt officiel, SHA/tag épinglé, inspecter skills/hooks/config/MCP/AgentShield et licences ; fiche de provenance et approbation avant installation. | — | Ouvert — à implémenter |
| JP-294 | 0 | G0 pour audit ; G1 avant activation hooks | P1 | Profils de développement ECC par harness | Un seul mode d'installation par harness, configurations locales et sélection minimale de skills ; compatibilité modèle local à démontrer, aucun cloud implicite. | — | Ouvert — à implémenter |
| JP-295 | 0 | G0 pour audit ; G1 avant activation hooks | P0 | Contrôles des agents développeurs | AGENTS.md, outils minimum, worktrees distincts, droits Git/CI et secrets bornés ; hooks audités désactivés par défaut, approbation de commande à risque ; ECC ne remplace pas contrôle runtime. | — | Ouvert — à implémenter |
| JP-296 | 0 | G0 pour audit ; G1 avant activation hooks | P1 | Cycle plan–test–code–revue–preuve | Fiches JP, plan court, tests ciblés, diff minimal, revue indépendante, journal de preuve, mémoire technique sans données privées ; contexte limité par lot. | — | Ouvert — à implémenter |
| JP-297 | 0 | G0 pour audit ; G1 avant activation hooks | P0 | AgentShield et sécurité de configuration | Scanner config agents, hooks, prompts, MCP et secrets en labo avec version vérifiée ; revue manuelle et tests négatifs ; aucun envoi de dépôt/données à un tiers sans accord. | — | Ouvert — à implémenter |

Remettre une fiche de preuve par JP et une PR ciblée vers dev après revue. Si module ou environnement indisponible : documenter le blocage, sans fausse réception.


## Extension V5.1

- JP-332 (P1) — PM2 et profils de déploiement : Fork unique, restart/backoff, logs expurgés, arrêt gracieux, PC faible sans conteneur. État : Ouvert — à recetter.
- JP-334 (P1) — Docker Compose privé : Images nonroot, réseau privé, secrets hors Git, volumes persistants, santé, smoke test. État : Ouvert — à recetter.
- JP-335 (P0) — Kubernetes privé : Kustomize, sondes, ressources, restriction réseau, secrets externes, 1 instance SQLite, test rollout et reprise. État : Ouvert — à recetter.
- JP-336 (P1) — Prometheus Grafana alertes : Métriques sans données personnelles, dashboard, alertes raccordées et vérifiées, tests seuils et rétention. État : Ouvert — à implémenter.
- JP-337 (P0) — CI/CD infrastructure : Validation manifests, build, smoke, scans image, SBOM, signatures, staging et approbation release. État : Ouvert — à implémenter.
