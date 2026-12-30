# Architecture du serveur

Un seul processus local (monolithe modulaire), découpé par domaine.

```
server.mjs              démarrage et arrêt
server/config.mjs       configuration lue au démarrage
server/composition.mjs  seul endroit qui connaît tous les modules
server/http/            contrôles de sécurité, réponses, fichiers statiques
server/storage/         SQLite, réglages, coffre chiffré
server/core/            dépôts partagés par plusieurs domaines
server/modules/<nom>/   service.mjs (métier) et routes.mjs (API)
lib/                    règles métier réutilisables
```

## Règles

- Un module n'importe jamais un autre module : il reçoit ses dépendances de `composition.mjs`.
- Une route appartient à un seul module.
- `tests/architecture.test.mjs` vérifie ces règles.

## L'équipe d'agents

Un seul processus, une seule file (`lib/task-queue.mjs`), 22 rôles (`lib/team.mjs`).

```mermaid
flowchart LR
    H[Hunter] --> F[Anti-arnaque, disponibilité]
    G[Guetteur] --> F
    F --> A[Job Analyst] --> P[Prédiction] --> C[CV Optimizer] --> D[Candidatures] --> Q[Qualité]
    Q --> V{{Ton accord}}
    M[Mail, agenda] --> S[Réponses, entretien, négociation]
    Q --> R[Reporting]
    S --> R
```

| Brique | Rôle |
|---|---|
| `lib/team.mjs` | Dépendances, fréquences, démarrage collectif ou individuel, passages |
| `lib/task-queue.mjs` | Tâches durables, parallèle borné, dépendances, report, reprise après redémarrage |
| `lib/deferral.mjs`, `lib/provider-pauses.mjs` | Une source en quota ou en panne : elle seule attend, jusqu'à une heure connue |
| `server/modules/agents/cycles.mjs` | Le vrai travail des agents sans connecteur |
| `server/modules/agents/executions.mjs` | Ce que chaque passage a produit, relu dans quatre journaux |
| `lib/browser-service.mjs` | Fenêtres du Hunter et du Guetteur : profil vide, pause, reprise, fermeture |

Deux agents partent ensemble s'ils n'utilisent pas la même « voie » (réseau, calcul, messagerie…) et si le PC a la place. La file dort entre deux tâches : elle est réveillée par une fin de tâche ou une fois par seconde.

## Reporting et la voix

| Brique | Rôle |
|---|---|
| `lib/assistant-intents.mjs` | Ce que la phrase demande, lu par des règles. Liste fermée d'actions |
| `lib/assistant-review.mjs` | Relecture de chaque phrase du modèle : acte impossible, travail non lancé, nombre inventé |
| `lib/assistant.mjs` | Conversations, mémoire, déroulé d'un échange |
| `server/modules/reporting/assistant.mjs` | Faits donnés au modèle, exécution des actions |
| `server/http/converse.mjs` | Réponse au fil de l'eau, pour le PC et le téléphone |
| `lib/voice.mjs`, `lib/voice-worker.mjs` | Whisper et Piper dans un processus à part, sans réseau ni fichier |
| `public/voice-call.mjs` | L'appel, le même code sur PC et téléphone |

Raisons : [ADR 0010](docs/adr/0010-reporting-libre-actions-fermees.md).

## Ajouter une route

L'écrire dans le `routes.mjs` du domaine, déclarer ses dépendances dans `const {…}=deps;`, et ajouter un test.

## Pourquoi pas des microservices

JobPilot tourne sur le PC d'un seul utilisateur avec une base SQLite. Plusieurs processus coûteraient de la mémoire et imposeraient de partager la base, sans gain. Les frontières ci-dessus permettent d'extraire un module plus tard si un besoin réel apparaît.

## Format

Le serveur est formaté avec Prettier (`.prettierrc.json`), vérifié par la CI :

```
npx prettier@3.10.2 --write server server.mjs
```
