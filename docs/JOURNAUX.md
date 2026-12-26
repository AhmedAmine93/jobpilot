# Journaux (JP-173)

Une ligne JSON par événement sur la sortie standard. Niveau : `JOBPILOT_LOG=info|warn|error|off` (défaut `info`).

```json
{"ts":"2026-12-26T08:00:00.000Z","level":"warn","event":"http.request","requestId":"…","method":"GET","route":"/api/unknown","status":404,"durationMs":1}
```

| Événement | Contenu |
|---|---|
| `http.request` | appels API et échecs ; les fichiers statiques servis ne sont pas tracés ; `499` = client parti |
| `task.*` | cycle d'une tâche d'agent (`taskId`, `role`, `attempt`) ; `task.error` ajoute code et emplacement |
| `server.stopping`, `process.crash` | arrêt demandé, erreur fatale |

## Ce qui n'est jamais écrit
Les champs forment une liste fermée avec un format imposé : pas de message d'erreur, de corps, de paramètres
d'URL, d'identité ni de jeton. Une erreur est décrite par son nom et son emplacement (`server/…:ligne`).

`X-Request-Id` est renvoyé sur chaque réponse : le donner pour retrouver la ligne correspondante.

## Rétention
Docker Compose : 5 fichiers de 10 Mo. PM2 et systemd : rotation à configurer sur l'hôte.

## Pas encore couvert par JP-173
Export expurgé, traçage des pannes d'outbox, rotation PM2, lecture dans Loki (L5). Le ticket reste ouvert.

## Routes et erreurs fatales

- `route` est l'un des gabarits de `lib/route-templates.mjs`, sinon `/api/unknown`.
- `errorName` et `code` viennent de listes fermées ; toute autre valeur devient `Error` ou est omise.
- Une erreur fatale du serveur est journalisée (`process.crash` : nom, emplacement, code) puis le processus
  s'arrête avec le code 1, sans afficher message ni pile. Sur un terminal interactif, le détail reste affiché.
- La garantie porte sur ces journaux. Les autres sorties `console` du code ne sont pas couvertes.
