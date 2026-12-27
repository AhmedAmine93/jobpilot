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
| `service.unclean_stop`, `service.restart_loop` | arrêt brutal constaté au démarrage, cinq démarrages ratés de suite |
| `outbox.route_failed`, `outbox.recovered` | début et fin d'une panne d'acheminement ; les événements attendent, puis partent une seule fois |
| `egress.refused` | appel externe refusé par un quota (`day` ou `minute`) |

## Ce qui n'est jamais écrit
Les champs forment une liste fermée avec un format imposé : pas de message d'erreur, de corps, de paramètres
d'URL, d'identité ni de jeton. Une erreur est décrite par son nom et son emplacement (`server/…:ligne`).

`X-Request-Id` est renvoyé sur chaque réponse : le donner pour retrouver la ligne correspondante.

## Rétention
| Mode | Rotation |
|---|---|
| Docker Compose | 5 fichiers de 10 Mo, déjà réglé |
| systemd | celle de journald (`SystemMaxUse=` dans `journald.conf`) |
| PM2 | module `pm2-logrotate`, à installer une fois : |

```sh
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 5
```

`scripts/test-pm2.mjs` lance JobPilot sous un vrai PM2 et vérifie la rotation, l'absence de jeton dans chaque fichier, la relance après un processus tué, l'arrêt demandé et l'abandon d'un démarrage impossible.

## Lecture dans l'interface
Assistance → Journal technique : les 2 000 dernières lignes depuis le démarrage, gardées en mémoire (`lib/log-buffer.mjs`), avec filtre par niveau, événement et numéro de demande. Journal d'audit au même endroit, sans identifiant de dossier ni de profil. Une lecture faite en mode support est elle-même tracée (`support.logs.read`, `support.audit.read`).

## Hors de JP-173
Lecture centralisée dans Loki : reportée en V2 ([ADR 0009](adr/0009-perimetre-gele-v1.md)). Aujourd'hui, les journaux restent sur le PC : fichiers tournants et lecture dans Assistance.

## Routes et erreurs fatales

- `route` est l'un des gabarits de `lib/route-templates.mjs`, sinon `/api/unknown`.
- `errorName` et `code` viennent de listes fermées ; toute autre valeur devient `Error` ou est omise.
- Une erreur fatale du serveur est journalisée (`process.crash` : nom, emplacement, code) puis le processus
  s'arrête avec le code 1, sans afficher message ni pile. Sur un terminal interactif, le détail reste affiché.
- La garantie porte sur ces journaux. Les autres sorties `console` du code ne sont pas couvertes.
