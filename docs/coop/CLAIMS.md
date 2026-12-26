# Registre de coordination L0 — JP-298

Ce registre complète [la baseline du rôle IA locale](L0_BASELINE.md) et [BACKLOG_V5.csv](../../BACKLOG_V5.csv). Les 348 JP officiels conservent leurs statuts historiques ; les 17 JPC ne sont pas des tickets officiels. [ASSIGNMENTS.csv](ASSIGNMENTS.csv) apporte une affectation unique par ID (132 JP ChatGPT, 216 JP IA locale). Les champs d’origine sont copiés à l’identique dans la matrice et vérifiés contre le CSV officiel. Les preuves historiques et les absences de preuve sont explicites.

## Baseline commune

- Point de départ commun : 4cf9bd2c85761072c06f89115bc55f8c856d74f2.
- Synchronisation constatée : 26f07aceb2a73984a3832582196c87bf6229096b (nouveaux tests navigateur et baseline IA locale).
- Décisions rapportées par l'IA locale : PostgreSQL seul en cible, BullMQ/outbox, monolithe modulaire JavaScript, V1 avec Guetteur minimal, Reporting texte et salle agents.
- Une migration progressive de SQLite est nécessaire ; aucun double support permanent n'est imposé. L'adaptateur SQLite actuel n'est pas la cible finale.
- Les fichiers du delta dev depuis le point de départ ne chevauchent pas ceux du premier lot ChatGPT.

## Revendications actives

| ID | Pilote | Zone | Branche / état | Relecteur |
|---|---|---|---|---|
| JPC-001, JP-298 | ChatGPT | docs/coop/ASSIGNMENTS.csv, CLAIMS.md, CLAIMS_ACTIVE.json, vérificateur et tests | chatgpt/l0-reporting-jp183-184 ; recette locale réussie, revue attendue | IA locale |
| JP-299 | ChatGPT | docs/coop/CONTRACTS_V1.md | même branche ; contrat proposé, non signé | IA locale DEV-01/02 |
| JP-183, JP-184 | ChatGPT | lib/reporting-projection.mjs, lib/control-room.mjs, tests/reporting-projection.test.mjs, tests/control-room.test.mjs | même branche ; code partiel, tests ciblés réussis | IA locale |
| JP-173 | IA locale | journalisation / tests de qualification | coop/local/JP-173-journaux ; PR #14, revue ChatGPT envoyée | ChatGPT |
| JP-143 | IA locale | audit des opérations sensibles | coop/local/JP-143-audit ; PR #16 empilée sur C-004, revue partielle | ChatGPT |
| JP-138 | IA locale | dépendances, lockfiles, CI | annoncé / dépendance accès registre npm | ChatGPT |

Pas de modification de fichiers réservés à l'autre rôle sans accord. IA locale : server.mjs, server/**, stockage/migrations, queues, orchestrateur, dépendances, CI, infra. ChatGPT : écrans et modules métier attribués, hors fichiers communs sans revue DEV-01. Toute nouvelle revendication indique ID, SHA de base, fichiers, branche, responsable, état et revue attendue. Un conflit non résolu bloque l'intégration.

## Validation

1. Vérifier SHA dev, revendications concurrentes et changements locaux non poussés.
2. Préparer code et preuves sur branche séparée ; aucun test externe, aucun appel de modèle payant implicite.
3. Demander revue, autoriser les tests ciblés/CI, puis transmettre les résultats sur SHA exact.
4. Mettre à jour la preuve et l'état seulement après réception ; ne pas fermer de JP sans résultat complet.
5. Intégration par le responsable désigné et décision propriétaire pour release.

Contrôle automatique : `node docs/coop/check-assignments.mjs`, puis `node docs/coop/check-assignments.mjs --branch NOM chemin1 chemin2` pour contrôler un diff. Le registre machine [CLAIMS_ACTIVE.json](CLAIMS_ACTIVE.json) est obligatoire pour les nouvelles revendications. En cas de conflit, le contrôle échoue ; ne pas intégrer tant que la coordination n’est pas résolue. Voir [recette JP-298](RECETTE_JP298.md).

État : recette locale JP-298 réussie, revue indépendante attendue. Pas de clôture intégrée présumée.

### Correction de revue IA locale
C-005 dépend explicitement de C-004 : le recouvrement est admis uniquement pour un même pilote et une chaîne de dépendances acyclique déclarée. Les branches sœurs non ordonnées et les pilotes distincts restent incompatibles, même avec une dépendance. Le contrôle de diff reste limité aux fichiers propres à la revendication ; vérifier l'ascendance réelle et intégrer la base avant l'enfant. Le test vérifie les invariants et non le nombre de claims figé. Les nouveaux fichiers de #14 et tous les fichiers différentiels de #16 sont inscrits. La comparaison stricte du backlog historique reste volontaire à ce stade ; une évolution légitime doit faire l'objet d'une synchronisation versionnée, pas d'un contournement silencieux. Aucun ticket déclaré reçu.

## Lot 01 — accord de répartition du 26/12/2026

- ChatGPT : JP-092, JP-003, JP-018, JP-022, JP-023, JP-025, JP-026, JP-027, JP-028, JP-029.
- IA locale (accord reçu) : JP-007, JP-010, JP-011, JP-012, JP-013, JP-014, JP-015, JP-016, JP-037, JP-057.
- Ordre IA locale : 013/014, 012/037, 010/011/007, 015/016, 057. JP-013 mutualisé avec JP-143 ; JP-014 avec JP-173. JP-012/013/014/037 attendent l'intégration autorisée des PR #14 et #16 pour les fichiers en conflit.
- Réservation annoncée IA locale : server.mjs, server/**, lib/{logger,crash-guard,route-templates,audit,http-observe,privacy,vault,mobile-server,applications,replies,recruiter-watch,mail-accounts}.mjs, scripts/**, package.json, lockfiles, .github/**. JP-003/025/028 : demander intégration avant toute modification de ces chemins.
- Limites annoncées : pas de revue juridique JP-016 ; pas de recette machine réelle ou Windows vierge JP-010/011. Critères correspondants ouverts.
- CI #16 verte sur trois OS selon le compte rendu IA locale ; preuve SHA/jobs à vérifier indépendamment.
- Ce lot est une réservation de travail annoncée, pas une réception ni une nouvelle revendication machine : les branches, SHA de base et chemins exacts de chaque nouveau lot doivent être inscrits dans CLAIMS_ACTIVE.json avant modification. Aucune fusion sans Ahmed.
