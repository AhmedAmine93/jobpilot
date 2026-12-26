# Contrats figés

Trois fichiers écrits par `npm run contracts -- --write`, comparés à chaque test (`tests/recette-contrats.test.mjs`).

| Fichier | Contenu | Règle |
|---|---|---|
| `schema.json` | tables, colonnes, index, déclencheurs, migrations, module responsable de chaque table | identique à la base neuve ; tout écart demande une migration |
| `api.json` | gabarits de routes et forme des réponses principales | aucune route ni clé retirée, aucun type changé ; un ajout s'enregistre |
| `evenements.json` | types d'événements et actes d'audit | aucun retrait ; un ajout s'enregistre |

## Changer le schéma

1. Écris le changement dans le module responsable de la table (`owners` dans `schema.json`).
2. Ajoute une ligne au registre `server/storage/schema.mjs`. Un ajout simple n'a pas besoin de code. Une transformation de données va dans `apply(db)` : elle s'exécute une fois, dans une transaction.
3. `npm run contracts -- --write`, puis relis la différence dans la PR.

Au premier démarrage d'une nouvelle version, JobPilot copie la base dans `avant-migration/` avant toute écriture. La copie est effacée après trente jours, ou lors d'un chiffrement ou d'un changement de clé. Une base plus récente que le programme est refusée. Retour arrière : `node scripts/maintenance.mjs undo-update`, puis l'ancienne version.

Les contrats cibles pour PostgreSQL restent une proposition : [CONTRACTS_V1.md](../coop/CONTRACTS_V1.md). Rien n'est engagé sans décision.
