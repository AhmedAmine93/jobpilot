# Registre de coordination L0 — JP-298

Ce registre complète [la baseline du rôle IA locale](L0_BASELINE.md) et [BACKLOG_V5.csv](../../BACKLOG_V5.csv). Les 348 JP officiels conservent leurs statuts historiques ; les 17 JPC ne sont pas des tickets officiels. [ASSIGNMENTS.csv](ASSIGNMENTS.csv) apporte une affectation unique par ID (132 JP ChatGPT, 216 JP IA locale). Le CSV officiel reste la source de critères, priorités, vagues et prérequis.

## Baseline commune

- Point de départ commun : 4cf9bd2c85761072c06f89115bc55f8c856d74f2.
- Synchronisation constatée : 26f07aceb2a73984a3832582196c87bf6229096b (nouveaux tests navigateur et baseline IA locale).
- Décisions rapportées par l'IA locale : PostgreSQL seul en cible, BullMQ/outbox, monolithe modulaire JavaScript, V1 avec Guetteur minimal, Reporting texte et salle agents.
- Une migration progressive de SQLite est nécessaire ; aucun double support permanent n'est imposé. L'adaptateur SQLite actuel n'est pas la cible finale.
- Les fichiers du delta dev depuis le point de départ ne chevauchent pas ceux du premier lot ChatGPT.

## Revendications actives

| ID | Pilote | Zone | Branche / état | Relecteur |
|---|---|---|---|---|
| JPC-001, JP-298 | ChatGPT | docs/coop/ASSIGNMENTS.csv, CLAIMS.md | chatgpt/l0-reporting-jp183-184 ; registre préparé, revue attendue | IA locale |
| JP-299 | ChatGPT | docs/coop/CONTRACTS_V1.md | même branche ; contrat proposé, non signé | IA locale DEV-01/02 |
| JP-183, JP-184 | ChatGPT | lib/reporting-projection.mjs, lib/control-room.mjs, tests/reporting-projection.test.mjs, tests/control-room.test.mjs | même branche ; code partiel, recette non exécutée | IA locale |
| JP-173 | IA locale | journalisation / tests de qualification | annoncé dans L0_BASELINE.md ; chantier local, branche exacte à renseigner | ChatGPT |
| JP-143 | IA locale | audit des opérations sensibles | annoncé / à planifier ; branche à renseigner | ChatGPT |
| JP-138 | IA locale | dépendances, lockfiles, CI | annoncé / dépendance accès registre npm | ChatGPT |

Pas de modification de fichiers réservés à l'autre rôle sans accord. IA locale : server.mjs, server/**, stockage/migrations, queues, orchestrateur, dépendances, CI, infra. ChatGPT : écrans et modules métier attribués, hors fichiers communs sans revue DEV-01. Toute nouvelle revendication indique ID, SHA de base, fichiers, branche, responsable, état et revue attendue. Un conflit non résolu bloque l'intégration.

## Validation

1. Vérifier SHA dev, revendications concurrentes et changements locaux non poussés.
2. Préparer code et preuves sur branche séparée ; aucun test externe, aucun appel de modèle payant implicite.
3. Demander revue, autoriser les tests ciblés/CI, puis transmettre les résultats sur SHA exact.
4. Mettre à jour la preuve et l'état seulement après réception ; ne pas fermer de JP sans résultat complet.
5. Intégration par le responsable désigné et décision propriétaire pour release.

État : préparé pour revue croisée. Pas de signature ni de clôture présumée.
