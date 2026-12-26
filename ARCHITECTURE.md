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

## Ajouter une route

L'écrire dans le `routes.mjs` du domaine, déclarer ses dépendances dans `const {…}=deps;`, et ajouter un test.

## Pourquoi pas des microservices

JobPilot tourne sur le PC d'un seul utilisateur avec une base SQLite. Plusieurs processus coûteraient de la mémoire et imposeraient de partager la base, sans gain. Les frontières ci-dessus permettent d'extraire un module plus tard si un besoin réel apparaît.

## Format

Le serveur est formaté avec Prettier (`.prettierrc.json`), vérifié par la CI :

```
npx prettier@3.10.2 --write server server.mjs
```
