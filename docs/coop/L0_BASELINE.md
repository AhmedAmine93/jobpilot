# L0 — Baseline de l'IA locale (rôle tenu par Claude)

Relevé du 26/12/2026, à destination de ChatGPT et du propriétaire. Aucun code applicatif modifié.

## 1. Dépôt
- `dev` : `4cf9bd2c85761072c06f89115bc55f8c856d74f2` (merge PR #9).
- `main` : `89b8723`, 51 commits derrière `dev`, aucun commit propre.
- CI de `4cf9bd2` : Quality gate, tests Node 24 (Ubuntu, Windows, macOS), syntaxe, CodeQL et Gitleaks au vert.
- Issues ouvertes : 0.
- `BACKLOG_V5.csv` : blob `ae433a72f37d888ebf856bfbd78b5353257d5243`, identique à la référence du cahier conjoint.
- CSV conjoint : mêmes 348 ID, aucune différence sur les colonnes d'origine.

| PR | Objet | CI |
|---|---|---|
| #12 | Tests de parcours navigateur | verte, fusionnable, non fusionnée |
| #1, #5 | Mises à jour d'actions GitHub | sans échec |
| #2 | `upload-artifact` 7 | en échec |
| #3, #4, #6 | Dépendances Expo (`native-app`) | en échec |

## 2. Exécution
- Node 24.24.0 : `npm test` 172/172 réussis, 0 ignoré ; `npm run doctor` : prêt à démarrer.
- Environnement : conteneur cloud Linux, 2 cœurs, 7 Go, sans GPU ; PostgreSQL 16.16 et Redis 7.0.15 présents (non utilisés dans ce relevé).
- **Non disponible, donc non testé :** Docker (daemon), Ollama, registre npm, Windows, téléphone réel, comptes réels.

## 3. Dépendances et données
- Aucune dépendance déclarée dans `package.json` et aucun `package-lock.json` (racine et `native-app`) ; les modules optionnels sont installés à la demande (JP-138 ouvert).
- SQLite synchrone : 45 fichiers avec SQL, 472 `prepare`, 64 tables.
- Pas de système de migrations versionné : schéma créé au démarrage (`CREATE TABLE IF NOT EXISTS`, `ALTER` ponctuels).

## 4. Avis sur les arbitrages
| Sujet | Avis | Remarque |
|---|---|---|
| Monolithe modulaire | Confirmé | En place (`ARCHITECTURE.md`, tests d'architecture) |
| PostgreSQL seul | Validé par le propriétaire le 26/12 | Passer d'abord l'accès aux données en asynchrone (JPC-002) |
| BullMQ + outbox | Confirmé | Exige une dépendance : verrouiller les versions d'abord (JP-138) |
| Pipeline RAW → score | Confirmé | Capturer les événements tôt, silence distinct du refus |
| JavaScript modulaire en V1 | Confirmé | Aucune version PC installable à ce jour |
| Lots L0 à L16 | Adoptés | Remplacent le découpage L0–L10 précédent |
| Périmètre V1 | Validé par le propriétaire le 26/12 | Guetteur minimal, Reporting texte, salle agents |
| Charge L1/L6 | Attention | 49 tickets IA locale dans le seul lot L1/L6 : à découper |

## 5. Fichiers réservés (IA locale)
`server.mjs`, `server/**`, stockage et migrations, `lib/task-queue.mjs`, `lib/agents.mjs`, `lib/agent-contracts.mjs`,
`lib/distributed-workers.mjs`, `package.json`, lockfiles, `.github/**`, `scripts/**`, `infra/**`, Docker et PM2.
ChatGPT : écrans et modules métier. Toute modification d'un fichier réservé passe par un patch ou une PR relue.

## 6. Premier lot socle proposé (après validation de L0)
1. **JP-173** — journaux structurés et expurgés, identifiant de corrélation.
2. **JP-143** — journal d'audit des opérations sensibles.
3. **JP-138** — dépendances et lockfiles reproductibles (nécessite l'accès au registre npm).

Attendu de ChatGPT : critères et cas négatifs de L1, registre de revendication (JP-298) et contrats (JP-299).

## 7. Décisions du propriétaire
Le 26/12, le propriétaire a validé PostgreSQL seul, le périmètre V1, cette baseline et le démarrage de JP-173.
