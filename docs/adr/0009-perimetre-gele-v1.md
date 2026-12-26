# 0009 — Périmètre de la V1 gelé, PostgreSQL et la suite reportés en V2

**Contexte.** La V1 doit être livrée, pas agrandie. Sept tickets attendaient une décision d'architecture. Ahmed a tranché le 26 décembre 2026.

**Décision.**

| Gardé en V1 | Reporté en V2 |
|---|---|
| Angular et TypeScript | PostgreSQL et PL/pgSQL |
| Node.js | BullMQ |
| SQLite chiffré | File critique dans Redis |
| Mobile Android et iOS | Outbox PostgreSQL |
| Ollama et moteurs locaux | Sauvegarde PostgreSQL et retour à un instant donné |
| Redis facultatif, sans donnée métier | Loki |
| Docker, PM2, Prometheus, Grafana | Zones de données brut, propre, signaux et jeux de données |

Un ticket reporté n'est **pas** réalisé. Le registre lui donne la version V2 et le dit en toutes lettres.

## Tickets reportés

| Ticket | Sujet | Dépend de |
|---|---|---|
| JPC-002 | Accès asynchrone au stockage | — |
| JPC-003 | Migration PostgreSQL réversible | JPC-002 |
| JPC-004 | Schémas, rôles et PL/pgSQL | JPC-003 |
| JPC-005 | Outbox PostgreSQL et lien avec Redis | JPC-003, JPC-006 |
| JPC-006 | Redis critique séparé du cache | JPC-002 |
| JPC-008 | Sauvegarde PostgreSQL et retour à un instant donné | JPC-003 |
| JPC-009 | Zones de données et jeux d'entraînement | JPC-003, et assez de résultats réels |

Loki n'a pas de ticket propre : il faisait partie du critère de JPC-007, qui se termine en V1 sans lui. En V2, il rejoint JPC-008 dans le lot exploitation.

## SQLite répond-il aux besoins de la V1 ?

Oui, pour une personne sur un poste.

| Besoin | Preuve |
|---|---|
| Aucune perte après une coupure | `tests/recette-migrations.test.mjs`, `tests/recette-chiffrement.test.mjs` |
| Disque plein : écriture refusée, données intactes | `scripts/test-disk-full.mjs` |
| Chiffrement et rotation de clé | `tests/recette-chiffrement.test.mjs` |
| Mise à jour et retour à la version d'avant | `tests/recette-mises-a-jour.test.mjs`, `tests/recette-migrations.test.mjs` |
| Sauvegarde, puis restauration ailleurs | `tests/recette-reprise.test.mjs` |
| File de tâches durable, rejeu sans double effet | `tests/recette-jp176.test.mjs` |
| Événements écrits avec la donnée métier | `tests/recette-journaux.test.mjs`, `tests/foundation.test.mjs` |
| Séparation des profils | `tests/recette-jp155.test.mjs` |
| Volume | mesures de l'[ADR 0008](0008-protections-par-defaut.md) : 32 ms par écriture chiffrée à 20 000 offres |

## Limites acceptées

- Un seul processus écrit. Deux PC ne partagent pas la même base.
- Une écriture chiffrée coûte plus cher quand la base grossit. Au-delà de 20 000 offres, purger.
- Pas de retour à un instant choisi : on revient à une sauvegarde. Perte possible depuis la dernière.
- Les règles vivent dans Node, pas dans la base. Seuls deux déclencheurs protègent l'audit.
- Le modèle prédictif reste une référence simple tant qu'il n'y a pas assez de résultats réels.

## Comment migrer en V2

Aucun code de stockage n'est réécrit en V1. Point de départ : 77 tables, environ 600 requêtes préparées dans 62 fichiers, un schéma figé dans [les contrats](../contrats/README.md).

1. **Isoler (JPC-002).** Rendre asynchrones les accès, module par module, avec SQLite derrière. Les essais existants ne changent pas.
2. **Doubler les essais.** Même suite sur SQLite et sur PostgreSQL jetable, lancée en CI.
3. **Porter le schéma (JPC-004).** Rôles distincts, contraintes, déclencheurs d'audit et de révision en PL/pgSQL.
4. **Copier sans couper (JPC-003).** Sauvegarde, copie, puis comparaison table par table : nombre de lignes et empreintes.
5. **Basculer.** Un réglage choisit la base. SQLite reste en lecture seule le temps de l'essai.
6. **Savoir revenir.** Retour exécuté sur une copie fictive avant toute bascule réelle.
7. **Brancher la file (JPC-005, 006), la sauvegarde (JPC-008), puis les données (JPC-009).**

SQLite n'est retiré qu'après une nouvelle décision écrite.

**Conséquences.** Remplace la cible annoncée par l'[ADR 0004](0004-sqlite-puis-postgresql.md) pour la V1. L'installation reste sans Docker, sans Redis et sans serveur de base. Le projet montre l'exploitation (PM2, Docker, Prometheus, Grafana) sans imposer ces outils à l'utilisateur.
