# JobPilot V5 — Plan de travail des agents IA développeurs locaux

**23 décembre 2026 · référence de départ `1c68af4f6c28b923cd24b65e5b3fd525348472c9` · cible documentaire, pas une recette**

## 1. Distinguer les deux équipes

- Les **agents métier** de JobPilot travaillent pour le candidat (Hunter, CV, Reporting, Interview, etc.). Ils n'ont ni droit Git ni accès aux outils des développeurs.
- Les **agents développeurs locaux** travaillent sur le dépôt Git, chacun sur un lot et un worktree. Ils ne doivent jamais utiliser les données réelles de JobPilot. Les 17 rôles ci-dessous sont une répartition proposée ; un même agent local peut prendre plusieurs rôles successivement selon puissance PC. Pas besoin de 17 modèles chargés ni de 17 sessions simultanées.
- ECC aide les développeurs, Freefall est un adaptateur optionnel d'interaction visuelle/voix pour le produit. Aucun des deux ne remplace la politique de sécurité JobPilot.

## 2. Distribution exhaustive des tickets

| Responsable | Domaine | Lots | Nb | Dossier de mission |
|---|---|---|---:|---|
| DEV-01 | Architecture, orchestration et intégration | H M S AZ | 26 | [DEV-01](missions-v5/DEV-01.md) |
| DEV-02 | Sécurité, données et permissions | B O P Q R U V | 38 | [DEV-02](missions-v5/DEV-02.md) |
| DEV-03 | Recherche, critères et offres | C AR | 13 | [DEV-03](missions-v5/DEV-03.md) |
| DEV-04 | Profil, CV, candidatures | D E L | 24 | [DEV-04](missions-v5/DEV-04.md) |
| DEV-05 | Mail, réponses et calendrier | F | 8 | [DEV-05](missions-v5/DEV-05.md) |
| DEV-06 | Mobile, notifications, Reporting et voix | J K AC AD AE | 31 | [DEV-06](missions-v5/DEV-06.md) |
| DEV-07 | Interview Lab et formation | G AG AH | 18 | [DEV-07](missions-v5/DEV-07.md) |
| DEV-08 | Marché, mémoire, stratégie, reconversion | AI AJ | 10 | [DEV-08](missions-v5/DEV-08.md) |
| DEV-09 | Réseau et carrière après recrutement | AK AL | 10 | [DEV-09](missions-v5/DEV-09.md) |
| DEV-10 | Installation, ressources, Mission Control et aide | A N AM AQ | 26 | [DEV-10](missions-v5/DEV-10.md) |
| DEV-11 | Studio, workflows et simulations | AS AT AU | 15 | [DEV-11](missions-v5/DEV-11.md) |
| DEV-12 | Plugins, communauté et documentation | AN AV | 10 | [DEV-12](missions-v5/DEV-12.md) |
| DEV-13 | Adaptateur Freefall | AW AX | 10 | [DEV-13](missions-v5/DEV-13.md) |
| DEV-14 | ECC, DevSecOps et distribution | I T AY | 18 | [DEV-14](missions-v5/DEV-14.md) |
| QA-01 | Qualification sécurité indépendante | W X Y | 15 | [QA-01](missions-v5/QA-01.md) |
| QA-02 | Qualification métier, mobile et performances | Z AA AF AO | 20 | [QA-02](missions-v5/QA-02.md) |
| QA-03 | Qualification intégrée, extensions et release | AB AP BA BB | 20 | [QA-03](missions-v5/QA-03.md) |
| | **Total** | | **312** | |

[Backlog CSV exploitable par orchestrateur](BACKLOG_V5.csv) : ID stable, lot, responsable, vague, prérequis, priorité, titre, réception, références de qualification et état initial. Les 312 identifiants sont documentaires, pas des issues GitHub. Les 29 réceptions historiques doivent être retestées ; ne pas les rouvrir ni les fermer automatiquement. Les missions incluent aussi les critères des tickets reçus pour la régression.

## 3. Vagues de travail et portes de sortie

| Vague | Travail autorisé | Porte |
|---|---|---|
| 0 — Préparation | DEV-01/14 : inventaire, contrats, worktrees, analyse ECC et règles de CI ; DEV-10 : diagnostic ; tous lisent leur mission et remontent blocages. Ne pas installer les upstreams ni activer hooks sans audit. | G0 = référentiel SHA, état Git propre, scopes convenus, plan de test local et interfaces en cours de stabilisation. |
| 1 — Socle | Droits, stockage, sandbox, auth, orchestration, profils, ressources, sécurité supply chain et tests négatifs. | G1 = contrats API/événements et migrations signés par DEV-01/02, P0 de base recettés, zéro accès interprofil/secret, baseline locale. |
| 2 — Produit minimal | Recherche, CV/candidature, mail/agenda, journal, reporting texte, entretien écrit, formation et diagnostic ; contrôles métier. Tests des modules disponibles uniquement. | G2 = parcours E2E fictif et validation d'actes externes, preuve des statuts, reprise durable ; tests connecteurs réels seulement avec comptes de test autorisés. |
| 3 — IA étendue | Voix, mobile, workers, mémoire, stratégie, Mission Control, mobilité, qualité, Freefall après audit et confinement ; tests correspondants. | G3 = PC/mobile, quotas et isolation, régression métier, voix et workers mesurés ; Freefall reste désactivé sur plateformes non recettées. |
| 4 — Plateforme | Studio, workflows, simulation, plugins, communauté, prospection/négociation/onboarding et packaging ; tests des extensions. | G4 = simulation étanche, permissions et provenance vérifiées, intégrations et rollback contrôlés ; fonctionnalités P1/P2 non recettées désactivées. |
| 5 — Release | QA-03 : régression complète du périmètre, audit, builds, restauration, pilote et revue propriétaire. | G5 = 100 % P0 applicables réussis, aucun critique/haut ouvert, preuves et licence/notice, décision explicite de release. |

Les prérequis du CSV désignent des **portes** et des contrats de lots, non une dépendance mécanique à la clôture de tout un lot. Pour les tests Z, AA, AO, AP et BB, les cas liés à un module d'une vague ultérieure restent bloqués jusqu'à son implémentation ; exécuter les autres cas indépendamment. Ne pas attendre la fin d'une vague pour écrire les tests de son code. Un agent peut préparer une interface ou des fixtures en parallèle, mais aucune fusion d'une implémentation dépendante avant approbation du contrat. DEV-01 arbitre les dépendances circulaires et les décompose en contrats puis implémentations.

## 4. Ownership des fichiers et coordination

Les chemins ci-dessous sont indicatifs d'après l'arborescence Git à la référence (nouveaux modules proposés, non existants). Lire les fichiers réels et leurs dépendances avant toute modification. Seul DEV-01 intègre les modifications de `server.mjs`, les migrations et le registre de routes/événements ; DEV-14 gère `package.json`, lockfiles, scripts d'installation et CI ; DEV-01 coordonne les fichiers communs UI (`public/app.mjs`, `public/core.mjs`, `public/index.html`, `public/styles.css`) et les changements de schéma. Les autres agents produisent des modules ou patches d'intégration revus, jamais des modifications concurrentes du monolithe.

| Agent | Zone proposée | Livrable |
|---|---|---|
| DEV-01 | server.mjs (seul intégrateur), lib/agent-contracts.mjs, lib/task-queue.mjs, lib/agents.mjs, lib/distributed-workers.mjs, scripts/worker.mjs | contrats API/événements, migrations, queues, revues et intégrations |
| DEV-02 | lib/vault.mjs, lib/privacy.mjs, lib/profiles.mjs, lib/account-routes.mjs ; nouveaux modules security proposés | modèle de menace, sessions, coffres, passerelle, audit ; modifications serveur via DEV-01 |
| DEV-03 | lib/browser-search.mjs, lib/browser-dom.mjs, lib/sources.mjs, lib/france-travail.mjs, lib/criteria.mjs, lib/job-identity.mjs, lib/offer-health.mjs | adaptateurs de navigation, filtre et anti-arnaque ; orientation/évaluation avec DEV-08 |
| DEV-04 | lib/candidate-profile.mjs, lib/application-docs.mjs, lib/applications.mjs, lib/cv-pdf.mjs, lib/pdf-text.mjs, lib/office-docs.mjs, public/application-pages.mjs | dossiers versionnés, preuve, score et validation |
| DEV-05 | lib/mail-accounts.mjs, lib/mail-providers.mjs, lib/outlook.mjs, lib/replies.mjs, lib/calendar.mjs, lib/availability-schedule.mjs | connecteurs OAuth/IMAP/SMTP autorisés, états et consentement |
| DEV-06 | lib/activity.mjs, lib/notifications.mjs, lib/mobile-*.mjs, lib/native-push.mjs, mobile/, native-app/, public/mobile-admin.mjs ; nouveaux modules reporting | journal, mobile, chat, voix et incident ; contrat de périmètre commun avec DEV-01/02 |
| DEV-07 | lib/interview-bank.mjs, lib/interview.mjs, lib/learning.mjs, lib/certifications.mjs, lib/cert-catalog.mjs, public/interview-pages.mjs, public/learning-pages.mjs | packs RH/technique, exercices, progression, certifs ; négociation historique coordonnée DEV-09 |
| DEV-08 | lib/pilotage.mjs, lib/watch.mjs, lib/watch-presets.mjs ; nouveaux modules career-memory/market/strategy proposés | journal sourcé, qualité indépendante et graphe local |
| DEV-09 | lib/negotiation.mjs, public/negotiation-pages.mjs, public/career-pages.mjs ; nouveaux modules networking/onboarding-carrière | contacts licites, prospection, réputation, négociation et suivi |
| DEV-10 | lib/hardware.mjs, lib/resource-policy.mjs, lib/inference.mjs, lib/diagnostics.mjs, public/operations-pages.mjs, public/worker-pages.mjs, scripts/doctor.mjs, scripts/maintenance.mjs | moteur partagé, benchmark, onboarding, appui défensif ; sécurité des alertes revue DEV-02 |
| DEV-11 | nouveaux modules agent-studio/workflow/simulation proposés ; UI dédiée | manifestes, validation avant exécution, dry-run, replay et analyse des refus |
| DEV-12 | nouveaux modules plugins proposés, documentation développeur et exemples ; UI dédiée | SDK et provenance, licences, contrib, catalogue ; contrôle DEV-02 |
| DEV-13 | nouveau répertoire integrations/freefall/ proposé, contrats/fixtures isolés ; aucune écriture directe du cœur | audit upstream, sidecar visuel/voix, consentement et confinement |
| DEV-14 | AGENTS.md, .github/workflows/, scripts/package-dev.mjs, scripts/inventory.mjs, scripts/update-local.mjs, scripts/install-user.*, package.json et lockfiles | provenance, configurations projet, revue hooks, packaging, scans ; ne pas éditer globalement les machines |
| QA-01 | tests/ nouveaux ciblés ; rapports de recette | tests négatifs, données, permissions, IA et revue indépendante |
| QA-02 | tests/ nouveaux ciblés ; matrice OS/mobile et rapports | parcours réels autorisés, reporting, interview, formation, reprise, performance |
| QA-03 | tests/ nouveaux ciblés ; rapports et contrôles release | régression, plugins, Studio, Freefall, ECC, CI et bêta |

### Contrats de collaboration (à stabiliser avant code)

- Identité : profileId, resourceId, capability, taskId, expiresAt, policyVersion ; vérifiés côté serveur, pas de jeton brut dans les messages.
- Demande d'outil : action, paramètres typés, ressource, approbation liée à la version et au contenu ; verdict déterministe allow/deny/needsApproval ; résultat confirmé/échoué/incertain.
- Événement : eventId unique, profileId, taskId, agentRole, type, status, timestamp UTC, resourceRef, schemaVersion, correlationId, preuve expurgée ; pas de données sensibles dans les push.
- Jobs : état queued/running/paused/blocked/completed/failed/uncertain, bail, retry plafonné et clé d'idempotence ; rejet après révocation.
- API : routes versionnées ou compatibles, erreurs structurées et testées, pagination et filtres profil, limites ; un schéma partagé versionné par intégrateur.
- Migrations : identifiants monotones, transaction et backup, test sur copie synthétique, registre réservé par DEV-01 ; ne pas modifier une migration déjà publiée sans nouvelle migration corrective.
- Freefall : sidecar versionné et capacités restreintes ; ECC : outil de développement facultatif, jamais source d'autorisation produit.

## 5. Routine Git sans collision

Exemple de commandes à adapter sur le poste, après sauvegarde de ses travaux et vérification du dépôt. Ne pas exécuter de script externe non audité. Chaque mission commence depuis un SHA explicite et ne travaille que sur une branche dédiée.

```bash
git fetch origin dev
git worktree add -b agent/dev-07-jp203 ../jobpilot-dev07 origin/dev
cd ../jobpilot-dev07
git status --short
git rev-parse HEAD
```

Utiliser le modèle local choisi dans le harness ; respecter AGENTS.md. Aucun agent ne possède le droit de push force, merge dans main, changer visibilité/permissions, publier artefacts ou installer un MCP global. Le propriétaire autorise le push de branches et les PR vers dev ; DEV-01 intègre après revue. Un seul ticket ou petit groupe cohérent par PR. Avant de coder, vérifier qu'un autre agent n'a pas revendiqué le ticket ou le fichier partagé. Rebaser/actualiser selon procédure non destructive, relecture des changements depuis base ; si conflit, suspendre et demander coordination, jamais écraser.

## 6. Format de mission (à copier dans le prompt local)

```text
Tu es [DEV-XX] du projet JobPilot. Lis AGENTS.md, ce plan,
ta mission missions-v5/DEV-XX.md et uniquement les tickets JP assignés.
Objectif : [JP-NNN] ; base Git : [SHA] ; branche dédiée : [nom].
Respecte le périmètre, les contrats et les prérequis. Si bloqué,
retourne BLOQUÉ + preuve + dépendance. Utilise uniquement données de démo.
Aucun appel IA payant, aucune donnée réelle, aucun secret, aucun acte externe.
Ne modifie pas main, ni fichiers partagés sans accord de l'intégrateur.
Fournis plan court, tests ciblés, diff minimal, résultats et limites.
Si test non exécuté, écris NON EXÉCUTÉ ; ne marque pas ticket reçu.
```

## 7. Preuves, review et réception

Pour chaque ticket, reporter : ID/lot, agent, branche, SHA de base et SHA proposé, état (à faire, en cours, bloqué, code prêt, à recetter, reçu), dépendances, fichiers touchés, décisions/ADR, commandes lancées, tests et résultat exact, environnement/fixtures, risques, reviewer indépendant et résultat de régression. Le responsable QA ne valide pas ses propres correctifs. Un ticket « code livré » n'est jamais « reçu » sur le seul diff. Les tests de fournisseurs ou appareils non disponibles restent bloqués, avec preuve manquante.

Commandes existantes dans package.json (v3.1-dev) : `npm test`, `npm run doctor`, `npm run verify`, `npm run test:browser`, `npm run test:push`, `npm run benchmark:matrix`, `npm run inventory`, `npm run sbom`, `npm run package:dev` ; vérifier prérequis, options et nature réelle avant usage. Tests unitaires ciblés avec `node --test tests/<fichier>.test.mjs`. Aucun test sur un vrai candidat ou recruteur sans autorisation. La mise à jour documentaire V5 ne lance aucun de ces tests.

## 8. Ressources et cadence

Moteur local partagé avec contextes isolés et budgets ; commencer avec 2 ou 3 agents développeurs simultanés (proposition à mesurer, pas garantie), augmenter si RAM libre/VRAM/CPU et latence le permettent. Limiter les contextes au fichier, au contrat et au ticket ; Graphify si index au bon SHA, Context7 si disponible pour docs, ECC uniquement après revue. Graphify vu lors de cette rédaction : index au SHA a1e5d3d, différent du HEAD de départ ; ne pas l'utiliser comme preuve de contenu actuel. Les résultats d'indexation peuvent vieillir ; lire les fichiers actuels ciblés. Ne jamais donner du contexte personnel aux outils de développement. Au changement de tâche, persister résumé technique et diff, non conversations privées.


## 9. Extension V5.1 — 36 tickets supplémentaires

Les affectations historiques ci-dessus restent valides (312 tickets). Extension : 348 tickets au total, 319 à recevoir. Les lots BC à BG utilisent les mêmes portes et règles. Priorités : sécuriser les contrats guetteur/analyste/candidatant et les données, puis la collecte, la prospection et les features, enfin l'exploitation et la recette indépendante. Aucun déploiement cloud public ni envoi réel dans les tests.

| Responsable | Nouveaux tickets |
|---|---|
| DEV-01 | JP-317, JP-326, JP-333, JP-338 |
| DEV-02 | JP-318, JP-331, JP-341 |
| DEV-03 | JP-313, JP-314, JP-315, JP-316 |
| DEV-04 | JP-321, JP-330 |
| DEV-05 | JP-322, JP-324 |
| DEV-06 | JP-325 |
| DEV-08 | JP-327, JP-328, JP-329 |
| DEV-09 | JP-319, JP-320, JP-323 |
| DEV-10 | JP-339, JP-340, JP-342 |
| DEV-14 | JP-332, JP-334, JP-335, JP-336, JP-337 |
| QA-01 | JP-343, JP-347 |
| QA-02 | JP-344, JP-345 |
| QA-03 | JP-346, JP-348 |
