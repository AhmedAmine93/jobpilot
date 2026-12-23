# Mission DEV-01 — Architecture, orchestration et intégration

**26 tickets · lots H M S AZ · 23 décembre 2026**

Lire [plan agents](../PLAN_AGENTS_LOCAUX_V5.md), [cahier des charges](../CAHIER_DES_CHARGES_V5.md) et [AGENTS.md](../AGENTS.md). 

Zone proposée : server.mjs (seul intégrateur), lib/agent-contracts.mjs, lib/task-queue.mjs, lib/agents.mjs, lib/distributed-workers.mjs, scripts/worker.mjs.

Livrables : contrats API/événements, migrations, queues, revues et intégrations.

Commencer par les prérequis et les P0 de la première vague disponible. Les statuts sont ceux du référentiel ; vérifier les preuves historiques et ne pas modifier main. Aucun test applicatif exécuté par cette spécification.

| ID | Vague | Prérequis | Priorité | Travail / campagne | Critère de réception | Qualification liée | État |
|---|---|---|---|---|---|---|---|
| JP-057 | 1 | G0 | P0 | Découpage backend : services, dépôts, connecteurs, schémas validés et API documentée | Interfaces testées, modules indépendants, opérations idempotentes | — | Code 3.1-dev à recetter |
| JP-058 | 1 | G0 | P1 | File persistante locale, états, timeouts, retry/backoff et annulation | Redémarrage en cours de tâche sans perdre ni dupliquer le travail | — | Code livré — à recetter |
| JP-059 | 1 | G0 | P1 | Abstraction des modèles : règles, Ollama, autres moteurs locaux éventuellement compatibles, OpenAI | Choix explicite, traitement local sans réseau IA et récupération en cas de panne | — | Reçu local |
| JP-060 | 1 | G0 | P1 | Profilage des PC modestes : CPU, mémoire, latence, contexte, concurrence | Mesures sur configurations réelles ; recommandations fondées sur ces mesures | — | Préparé 3.1-dev ; validation requise |
| JP-061 | 1 | G0 | P1 | Politiques de budget et de tokens, cache, déduplication d'appels | Comptage par fournisseur, échecs et bornes ; aucun basculement payant implicite | — | Code livré — à recetter |
| JP-062 | 1 | G0 | P1 | Mémoire locale contrôlable et synthèses agrégées du superviseur | Mémoire inspectable/supprimable, pas de transfert de données personnelles pour la stratégie | — | Code livré — à recetter |
| JP-063 | 1 | G0 | P2 | Profil distribué avec workers autorisés, file durable, PostgreSQL/Redis selon besoins | Deux PC de test se partagent les tâches, authentification des workers, isolation et reprise | — | Code 3.1-dev à recetter |
| JP-064 | 1 | G0 | P2 | Observabilité distribuée, journaux corrélés, détection des workers indisponibles | Arrêt d'un worker testé ; tâches récupérées, pas de double envoi externe | — | Code 3.1-dev à recetter |
| JP-097 | 1 | G0 | P0 | Contrats de tâches et rôles typés, schemas de résultats et capacités | Chaque agent dispose d'une allowlist d'outils ; sortie invalide refusée | — | Code 3.1-dev à recetter |
| JP-098 | 1 | G0 | P0 | Accès minimal aux ressources du profil et autorisation côté serveur | Tests négatifs d'accès à un autre profil, agent, mail, agenda et CV | — | Code 3.1-dev à recetter |
| JP-099 | 1 | G0 | P0 | Isolation du contexte par tâche et coffre/connecteurs seuls détenteurs de secrets | Aucun jeton API/mail ni historique d'un autre agent dans le prompt ou les logs | — | Code 3.1-dev à recetter |
| JP-100 | 1 | G0 | P0 | Traitement des offres, mails et documents comme données non fiables | Instructions injectées ne changent ni règles, ni outils, ni permissions | — | Code livré — à recetter |
| JP-101 | 1 | G0 | P0 | Garde déterministe des envois, dépôts et écritures agenda | Vérifier identité, version, digest, scope, expiration, idempotence ; acter incertitude sans double envoi | — | Code 3.1-dev à recetter |
| JP-102 | 1 | G0 | P1 | Mémoire locale par référence, provenance des faits et trace concise | Tout élément consulté a une source et un scope ; pas de stockage de raisonnement privé inutile | — | Code 3.1-dev à recetter |
| JP-103 | 1 | G0 | P1 | Quotas contexte/sortie, durée, retries, appels, budget et concurrence | Dépassement arrête/diffère la tâche avec motif ; aucun quota contournable via prompt | — | Code 3.1-dev à recetter |
| JP-104 | 1 | G0 | P0 | Recette d'isolation, injection et repli déterministe | Permissions et budgets impossibles à étendre par agent ; mode sans OpenAI zéro appel cloud | — | Préparé 3.1-dev ; validation requise |
| JP-133 | 1 | G0 | P0 | Identité et attestation des workers | Jetons individuels limités au profil et aux tâches, expiration, révocation, rotation et réseau privé ; identité côté hôte, pas de secrets bruts en journal. | JP-175 | Ouvert — à implémenter |
| JP-134 | 1 | G0 | P0 | Intégrité des tâches et résultats | Version du contrat, empreintes job/profil/input, validation exacte et limites des résultats ; rejet des baux périmés et des réponses falsifiées ; pas d'action externe chez le worker. | JP-175, JP-176 | Ouvert — à implémenter |
| JP-135 | 1 | G0 | P0 | Rejeu, doublons et crash | Baux transactionnels, reprise bornée, confirmation idempotente et expiration ; terminer une tâche ne génère qu'un résultat et un événement ; distinguer échec et état inconnu. | JP-163, JP-176 | Ouvert — à implémenter |
| JP-136 | 1 | G0 | P1 | Résistance à la surcharge et quotas | Quotas par profil/compte/agent, limites requêtes, contexte, temps, file, CPU/RAM/disque/réseau ; report sous pression et aucun appel payant implicite. | JP-161, JP-177 | Ouvert — à implémenter |
| JP-137 | 1 | G0 | P1 | Observabilité et arrêt contrôlé | Heartbeat sans données sensibles, disponibilité, alertes et arrêt/reprise configurables ; historique des décisions ; pas de redémarrage en boucle et pas de perte de tâches persistées. | JP-176, JP-177, JP-180 | Ouvert — à implémenter |
| JP-298 | 0 | G0 ; G1-G5 pour gates ultérieurs | P0 | Matrice d'affectation et dépendances JP | Tous les tickets possèdent un responsable unique, lot, vague, dépendances, critères, preuve et statut ; empêcher traitement concurrent du même fichier partagé. | — | Ouvert — à implémenter |
| JP-299 | 0 | G0 ; G1-G5 pour gates ultérieurs | P0 | Contrats API/événements et migrations | Schémas versionnés, tests de contrats, registre de migrations et ownership ; interfaces stabilisées avant implémentations concurrentes, intégration séquentielle. | — | Ouvert — à implémenter |
| JP-300 | 0 | G0 ; G1-G5 pour gates ultérieurs | P0 | CI de recette et gates de fusion | CI manuelle puis automatique selon autorisation, tests ciblés et régression locale ; aucun P0 critique/haut ni secret, PR revue, build signé si publié, main préservée. | — | Ouvert — à implémenter |
| JP-301 | 0 | G0 ; G1-G5 pour gates ultérieurs | P1 | Mises à jour sécurisées et récupération | Artefact versionné, empreinte/signature, backup et migration avant update, retour arrière documenté, reprise après crash ; pas de téléchargement inexpliqué. | — | Ouvert — à implémenter |
| JP-302 | 0 | G0 ; G1-G5 pour gates ultérieurs | P1 | Documentation maintenable et résultats de recette | Fiches techniques, ADR, guide opération, inventaire dépendances et matrice OS ; chaque résultat avec SHA, version, date, commande et statut réel. | — | Ouvert — à implémenter |

Remettre une fiche de preuve par JP et une PR ciblée vers dev après revue. Si module ou environnement indisponible : documenter le blocage, sans fausse réception.


## Extension V5.1

- JP-317 (P0) — Handoff guetteur vers analyste : Événement durable, qualification explicite avant offre normalisée, idempotence, file et notification analyste. État : Ouvert — à recetter.
- JP-326 (P0) — Contrat de données versionné : Événements et features datés, schémas validés, lineage, déduplication et séparation données personnelles/features. État : Ouvert — à recetter.
- JP-333 (P0) — Redis et évolution du broker : Heartbeat facultatif, panne sans perte; future outbox/file durable, ack, DLQ et idempotence; Redis pas source actuelle. État : Ouvert — à recetter.
- JP-338 (P0) — Architecture cloud multi-tenant : IAM/MFA, TLS, réseau privé, PostgreSQL, RLS, stockage objet, worker sandbox, secret manager, IaC, HA; aucun cloud public avant qualification. État : Ouvert — à recetter.
