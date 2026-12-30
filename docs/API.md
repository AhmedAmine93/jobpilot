# API locale

> Page écrite par `npm run contracts -- --write`, d'après le [contrat figé](contrats/README.md) et le code. Ne la modifie pas à la main.

368 routes. L'API sert les interfaces de JobPilot, sur le même PC. Ce n'est pas une API publique : aucune clé d'accès pour un tiers, aucune ouverture au réseau.

## Appeler l'API

| Règle | Détail |
|---|---|
| Adresse | `http://localhost:4375`, boucle locale seulement. Un autre nom d'hôte est refusé |
| Format | JSON, 6 Mo au plus |
| Jeton | `GET /api/bootstrap` renvoie `csrf`. Toute écriture l'exige dans `X-Jobpilot-CSRF`, avec la bonne origine |
| Profil | `X-Jobpilot-Profile` facultatif : si un autre onglet a changé de profil, l'écriture est refusée au lieu de tomber au mauvais endroit |
| Action sensible | `POST /api/protection/unlock` donne un accès de cinq minutes, à passer dans `X-Jobpilot-Unlock` |
| Identifiants | Opaques. Une recherche de mots passe dans le corps, jamais dans l'adresse |

```sh
csrf=$(curl -s http://localhost:4375/api/bootstrap | node -pe 'JSON.parse(require("fs").readFileSync(0)).csrf')
curl -s http://localhost:4375/api/jobs -H "Origin: http://localhost:4375" -H "X-Jobpilot-CSRF: $csrf" \
  -H "Content-Type: application/json" \
  -d '{"title":"DBA SQL","company":"Exemple fictif","category":"Bases de données"}'
```

## Réponses

| Code | Sens |
|---|---|
| 200, 201 | Fait. Pour un envoi, lis `state` : `accepted` veut dire « pris par le fournisseur », pas « livré » |
| 400 | Donnée refusée, rien n'a changé |
| 401, 403 | Origine, jeton, permission, mot de passe ou accord manquant. `code` précise le cas |
| 404 | Élément inconnu pour ce profil |
| 409 | Version dépassée, accord consommé ou expiré, incident ouvert |
| 423 | Arrêt d'urgence actif |
| 429 | Trop de demandes ou quota du jour. `Retry-After` si connu |
| 502, 503 | Service extérieur indisponible |

Une erreur a la forme `{"error": "message lisible", "code": "cas-précis"}` ; `code` n'est pas toujours présent. Le message ne contient ni chemin, ni pile, ni donnée privée.

## Envoyer : trois appels, un seul envoi

1. `POST /api/applications/:id/approve` fige la révision relue.
2. `POST /api/applications/:id/authorize` rend un accord lié au contenu, valable cinq minutes.
3. `POST /api/applications/:id/send` consomme cet accord. Un second appel reçoit 409.

Les réponses aux recruteurs (`/api/replies`) et les comptes (`/api/accounts`) suivent le même schéma.

## Compatibilité

Une route ou une clé de réponse n'est jamais retirée sans nouvelle version : un essai compare le code au contrat. Une clé peut s'ajouter.

## Routes

`:id` remplace un identifiant.

### Démarrage, profils et réglages

| Route | Méthodes |
|---|---|
| `/api/backup` | GET |
| `/api/bootstrap` | GET |
| `/api/candidate` | GET, PATCH |
| `/api/candidate/search` | POST |
| `/api/components/approve` | POST |
| `/api/components/revoke` | POST |
| `/api/configuration` | GET |
| `/api/configuration/restore` | POST |
| `/api/diagnostics` | GET |
| `/api/hardware` | GET |
| `/api/hardware/benchmark` | POST, DELETE |
| `/api/hardware/preset` | POST |
| `/api/onboarding` | POST |
| `/api/privacy/consent` | POST |
| `/api/privacy/mail` | GET, DELETE |
| `/api/privacy/profile` | GET, DELETE |
| `/api/privacy/profile/export` | POST |
| `/api/privacy/purge` | GET, DELETE |
| `/api/privacy/retention` | POST |
| `/api/profile` | PATCH |
| `/api/profiles` | POST |
| `/api/profiles/activate` | POST |

### Offres, veille et sources

| Route | Méthodes |
|---|---|
| `/api/ai/config` | POST |
| `/api/ai/generate` | POST |
| `/api/analysis` | GET |
| `/api/analysis/:id` | GET |
| `/api/cv/extract` | POST |
| `/api/cv/original` | GET, POST |
| `/api/cv/pdf` | POST |
| `/api/jobs` | POST |
| `/api/jobs/:id` | PATCH |
| `/api/jobs/:id/status` | PATCH |
| `/api/jobs/availability/check` | POST |
| `/api/jobs/import` | POST |
| `/api/predictive` | GET |
| `/api/browser` | GET, PATCH |
| `/api/browser/sessions/:id/close` | POST |
| `/api/browser/sessions/:id/pause` | POST |
| `/api/browser/sessions/:id/resume` | POST |
| `/api/versions` | POST |
| `/api/versions/:id` | GET |
| `/api/watch/alerts` | POST |
| `/api/watch/availability` | POST |
| `/api/watch/boards` | POST |
| `/api/watch/reopen` | POST |
| `/api/watch/browser` | POST |
| `/api/watch/config` | POST |
| `/api/watch/delete` | POST |
| `/api/watch/france-travail` | POST |
| `/api/watch/search` | POST |
| `/api/watch/sites` | POST |
| `/api/watch/select` | POST |

### Candidatures et garde des envois

| Route | Méthodes |
|---|---|
| `/api/applications` | GET, POST |
| `/api/applications/:id` | GET, PATCH |
| `/api/applications/:id/approve` | POST |
| `/api/applications/:id/authorize` | POST |
| `/api/applications/:id/history` | GET |
| `/api/applications/:id/outcome` | POST |
| `/api/applications/:id/pdf` | GET |
| `/api/applications/:id/prefill` | GET, POST |
| `/api/applications/:id/prefill-close` | POST |
| `/api/applications/:id/prefill-fill` | POST |
| `/api/applications/:id/prefill-release` | POST |
| `/api/applications/:id/record` | POST |
| `/api/applications/:id/regenerate` | POST |
| `/api/applications/:id/reopen` | POST |
| `/api/applications/:id/send` | POST |
| `/api/applications/plan` | GET |
| `/api/emergency` | GET |
| `/api/emergency/engage` | POST |
| `/api/emergency/release` | POST |
| `/api/incidents` | GET, POST |
| `/api/incidents/:id` | GET |
| `/api/incidents/:id/decide` | POST |
| `/api/incidents/:id/meeting` | POST |
| `/api/incidents/:id/plan` | POST |
| `/api/incidents/:id/reserve` | POST |
| `/api/incidents/:id/resolve` | POST |
| `/api/incidents/:id/say` | POST |
| `/api/incidents/:id/simulate` | POST |
| `/api/incidents/:id/slots` | GET |
| `/api/quality` | GET |
| `/api/quality/resolve` | POST |
| `/api/quality/risk` | GET |

### Messagerie, réponses et agenda

| Route | Méthodes |
|---|---|
| `/api/accounts` | GET, POST |
| `/api/accounts/:id` | DELETE |
| `/api/accounts/:id/auto` | POST |
| `/api/accounts/:id/connect` | POST |
| `/api/accounts/:id/download` | POST |
| `/api/accounts/:id/execute` | POST |
| `/api/accounts/:id/files` | GET |
| `/api/accounts/:id/intents` | GET |
| `/api/accounts/:id/messages` | GET |
| `/api/accounts/:id/prepare` | POST |
| `/api/accounts/:id/reset` | POST |
| `/api/accounts/:id/sync` | POST |
| `/api/activity` | GET |
| `/api/activity/health` | GET |
| `/api/activity/read` | POST |
| `/api/calendar` | GET |
| `/api/calendar/blocks` | POST |
| `/api/calendar/blocks/:id` | DELETE |
| `/api/calendar/check` | POST |
| `/api/calendar/sync` | POST |
| `/api/gmail/config` | POST |
| `/api/gmail/connect` | POST |
| `/api/gmail/disconnect` | POST |
| `/api/gmail/sync` | POST |
| `/api/imap/config` | POST |
| `/api/imap/sync` | POST |
| `/api/mail` | GET |
| `/api/mail/content` | POST |
| `/api/mail/import` | POST |
| `/api/mail/link` | POST |
| `/api/notifications` | GET |
| `/api/notifications/preferences` | PATCH |
| `/api/notifications/read` | POST |
| `/api/outlook/config` | POST |
| `/api/outlook/connect` | POST |
| `/api/outlook/disconnect` | POST |
| `/api/outlook/send` | POST |
| `/api/outlook/sync` | POST |
| `/api/outlook/test` | POST |
| `/api/replies` | GET, POST |
| `/api/replies/:id` | GET, PATCH |
| `/api/replies/:id/approval` | POST |
| `/api/replies/:id/discard` | POST |
| `/api/replies/:id/send` | POST |
| `/oauth/accounts/callback` | GET |
| `/oauth/callback` | GET |
| `/oauth/gmail/callback` | GET |

### Agents, file et moteur

| Route | Méthodes |
|---|---|
| `/api/agents/config` | POST |
| `/api/agents/drafts/:id` | GET |
| `/api/agents/drafts/:id/approve` | POST |
| `/api/agents/drafts/:id/dismiss` | POST |
| `/api/agents/drafts/:id/rewrite` | POST |
| `/api/agents/message` | POST |
| `/api/agents/run` | POST |
| `/api/agents/status` | GET |
| `/api/command` | GET |
| `/api/command/timeline` | GET |
| `/api/executions` | GET |
| `/api/executions/:id` | GET |
| `/api/inference/config` | POST |
| `/api/inference/engine` | GET |
| `/api/inference/measure` | POST |
| `/api/inference/models` | POST |
| `/api/pilotage` | GET, POST |
| `/api/queue` | GET |
| `/api/queue/config` | PATCH |
| `/api/queue/tasks` | POST |
| `/api/queue/tasks/:id/cancel` | POST |
| `/api/queue/tasks/:id/retry` | POST |
| `/api/reporting` | GET |
| `/api/reporting/ask` | POST |
| `/api/reporting/clear` | POST |
| `/api/reporting/explain` | GET |
| `/api/reporting/metrics` | GET |
| `/api/reporting/report` | GET |
| `/api/reporting/settings` | PATCH |
| `/api/room` | GET |
| `/api/room/ask` | POST |
| `/api/room/close` | POST |
| `/api/room/convene` | POST |
| `/api/room/goals` | POST |
| `/api/room/note` | POST |
| `/api/assistant` | GET |
| `/api/assistant/conversations` | POST |
| `/api/assistant/conversations/:id` | GET, PATCH, DELETE |
| `/api/assistant/conversations/:id/call` | POST |
| `/api/assistant/conversations/:id/messages` | POST |
| `/api/assistant/memories` | POST |
| `/api/assistant/memories/:id` | DELETE |
| `/api/assistant/messages/:id/accept` | POST |
| `/api/team` | GET |
| `/api/team/agents/:id` | PATCH |
| `/api/team/agents/:id/run` | POST |
| `/api/team/start` | POST |
| `/api/team/stop` | POST |
| `/api/voice` | GET, PATCH |
| `/api/voice/hear` | POST |
| `/api/voice/say` | POST |
| `/api/voice/warm` | POST |
| `/api/workers` | GET |
| `/api/workers/cancel` | POST |
| `/api/workers/enroll` | POST |
| `/api/workers/revoke` | POST |
| `/api/workers/tasks` | POST |

### Guetteur et carnet

| Route | Méthodes |
|---|---|
| `/api/watcher` | GET |
| `/api/watcher/block` | POST |
| `/api/watcher/block/:id` | POST |
| `/api/watcher/capture` | POST |
| `/api/watcher/capture/:id` | POST |
| `/api/watcher/config` | POST |
| `/api/watcher/config/:id` | POST |
| `/api/watcher/contact` | POST |
| `/api/watcher/contact/:id` | POST |
| `/api/watcher/delete-contact/:id` | POST |
| `/api/watcher/delete-feed` | POST |
| `/api/watcher/delete-feed/:id` | POST |
| `/api/watcher/delete-publication` | POST |
| `/api/watcher/delete-publication/:id` | POST |
| `/api/watcher/delete-source/:id` | POST |
| `/api/watcher/draft` | POST |
| `/api/watcher/draft/:id` | POST |
| `/api/watcher/edit-contact/:id` | POST |
| `/api/watcher/execute` | POST |
| `/api/watcher/execute/:id` | POST |
| `/api/watcher/feed` | POST |
| `/api/watcher/feed/:id` | POST |
| `/api/watcher/firms` | POST |
| `/api/watcher/follow-firm/:id` | POST |
| `/api/watcher/forget-firm/:id` | POST |
| `/api/watcher/oppose-firm/:id` | POST |
| `/api/watcher/outcome` | POST |
| `/api/watcher/outcome/:id` | POST |
| `/api/watcher/prepare` | POST |
| `/api/watcher/prepare/:id` | POST |
| `/api/watcher/promote` | POST |
| `/api/watcher/promote/:id` | POST |
| `/api/watcher/record` | POST |
| `/api/watcher/record/:id` | POST |
| `/api/watcher/replies` | GET |
| `/api/watcher/reverify` | POST |
| `/api/watcher/reverify/:id` | POST |
| `/api/watcher/source` | POST |

### Entretiens, formation et négociation

| Route | Méthodes |
|---|---|
| `/api/certifications` | GET, POST |
| `/api/certifications/:id` | GET, PATCH |
| `/api/certifications/:id/declare` | POST |
| `/api/certifications/:id/review-link` | POST |
| `/api/interviews` | GET, POST |
| `/api/interviews/:id` | GET |
| `/api/interviews/:id/answer` | POST |
| `/api/interviews/pack` | GET |
| `/api/learning` | GET, POST |
| `/api/learning/history` | GET |
| `/api/learning/preview` | POST |
| `/api/negotiation` | GET |
| `/api/negotiation/offers` | POST |
| `/api/negotiation/offers/:id` | GET, PATCH |
| `/api/negotiation/offers/:id/draft` | POST |
| `/api/negotiation/offers/:id/history` | GET |
| `/api/negotiation/preferences` | POST |
| `/api/workshop` | GET |
| `/api/workshop/analysis` | GET |
| `/api/workshop/criteria` | POST |
| `/api/workshop/deadline` | POST, PATCH |
| `/api/workshop/document-confirm` | POST |
| `/api/workshop/document-preview` | POST |
| `/api/workshop/docx` | POST |
| `/api/workshop/dossier-zip` | POST |
| `/api/workshop/evidence` | POST |
| `/api/workshop/followup` | POST |
| `/api/workshop/import-preview` | POST |
| `/api/workshop/mail-link` | POST |
| `/api/workshop/mail-thread` | GET |
| `/api/workshop/note` | POST, DELETE |
| `/api/workshop/resources` | POST |
| `/api/workshop/runtime` | GET |
| `/api/workshop/spontaneous` | POST |

### Protection, support et exploitation

| Route | Méthodes |
|---|---|
| `/api/mobile/authority` | GET |
| `/api/mobile/cancel` | POST |
| `/api/mobile/certificate` | POST |
| `/api/mobile/channel` | POST |
| `/api/mobile/confirm` | POST |
| `/api/mobile/devices/:id` | DELETE |
| `/api/mobile/invite` | POST |
| `/api/mobile/push/:id` | DELETE |
| `/api/mobile/status` | GET |
| `/api/ops` | GET |
| `/api/ops/incidents` | POST |
| `/api/ops/service` | PATCH |
| `/api/ops/service/stop` | POST |
| `/api/protection` | GET |
| `/api/protection/documents` | POST |
| `/api/protection/encryption` | POST |
| `/api/protection/key` | POST |
| `/api/protection/lock` | POST |
| `/api/protection/password` | POST |
| `/api/protection/unlock` | POST |
| `/api/support/ask` | POST |
| `/api/support/audit` | GET |
| `/api/support/bundle` | GET |
| `/api/support/diagnostic` | GET |
| `/api/support/logs` | GET |
| `/api/support/maintenance` | GET |
| `/api/support/queue` | POST |
| `/api/support/security` | GET |
| `/api/support/security/close` | POST |
| `/api/support/security/policy` | POST |
| `/api/support/security/scan` | POST |
| `/api/support/session` | GET, POST |

### Compagnon mobile et workers, canal HTTPS séparé

| Route | Méthodes |
|---|---|
| `/api/v1/agents` | GET |
| `/api/v1/agents/hardware` | POST |
| `/api/v1/agents/pause` | POST |
| `/api/v1/agents/run` | POST |
| `/api/v1/alerts` | GET |
| `/api/v1/alerts/read` | POST |
| `/api/v1/applications` | GET |
| `/api/v1/applications/:id` | GET |
| `/api/v1/applications/:id/approve` | POST |
| `/api/v1/approvals` | GET |
| `/api/v1/approvals/:id` | GET |
| `/api/v1/approvals/:id/execute` | POST |
| `/api/v1/approvals/:id/prepare` | POST |
| `/api/v1/career` | GET |
| `/api/v1/assistant` | GET |
| `/api/v1/assistant/conversations` | POST |
| `/api/v1/assistant/conversations/:id` | GET, DELETE |
| `/api/v1/assistant/conversations/:id/call` | POST |
| `/api/v1/assistant/conversations/:id/messages` | POST |
| `/api/v1/assistant/messages/:id/accept` | POST |
| `/api/v1/browser` | GET |
| `/api/v1/browser/sessions/:id/close` | POST |
| `/api/v1/browser/sessions/:id/pause` | POST |
| `/api/v1/browser/sessions/:id/resume` | POST |
| `/api/v1/executions` | GET |
| `/api/v1/executions/:id` | GET |
| `/api/v1/team` | GET |
| `/api/v1/team/agents/:id` | PATCH |
| `/api/v1/team/agents/:id/run` | POST |
| `/api/v1/team/start` | POST |
| `/api/v1/team/stop` | POST |
| `/api/v1/voice` | GET |
| `/api/v1/voice/hear` | POST |
| `/api/v1/voice/say` | POST |
| `/api/v1/voice/warm` | POST |
| `/api/v1/command` | GET |
| `/api/v1/command/timeline` | GET |
| `/api/v1/emergency` | POST |
| `/api/v1/events` | GET |
| `/api/v1/events/read` | POST |
| `/api/v1/incidents` | GET |
| `/api/v1/incidents/:id` | GET |
| `/api/v1/incidents/:id/say` | POST |
| `/api/v1/interviews` | GET |
| `/api/v1/interviews/:id` | GET |
| `/api/v1/interviews/:id/answer` | POST |
| `/api/v1/learning` | GET |
| `/api/v1/learning/:id/progress` | PATCH |
| `/api/v1/logout` | POST |
| `/api/v1/native-push` | GET, POST, DELETE |
| `/api/v1/negotiation` | GET |
| `/api/v1/negotiation/:id` | GET |
| `/api/v1/pair/claim` | POST |
| `/api/v1/pair/request` | POST |
| `/api/v1/profile` | GET, PATCH |
| `/api/v1/push` | GET, DELETE |
| `/api/v1/push/subscribe` | POST |
| `/api/v1/reporting` | GET |
| `/api/v1/reporting/ask` | POST |
| `/api/v1/room` | GET |
| `/api/v1/room/ask` | POST |
| `/api/v1/room/close` | POST |
| `/api/v1/room/convene` | POST |
| `/api/v1/room/goals` | POST |
| `/api/v1/room/note` | POST |
| `/api/v1/session` | GET |
| `/api/v1/session/rotate` | POST |
| `/api/v1/watcher` | GET |
| `/api/v1/watcher/block/:id` | POST |
| `/api/v1/watcher/dismiss/:id` | POST |
| `/api/v1/watcher/draft/:id` | GET |
| `/api/v1/watcher/execute/:id` | POST |
| `/api/v1/watcher/outcome/:id` | POST |
| `/api/v1/watcher/prepare/:id` | POST |
| `/api/v1/worker/claim` | POST |
| `/api/v1/worker/complete` | POST |

## Réponses figées

Premier niveau de 37 lectures. Forme complète : [api.json](contrats/api.json).

| Lecture | Clés |
|---|---|
| `GET /api/accounts` | accounts |
| `GET /api/activity` | cursor, events, hasMore, latest, readThrough, unread |
| `GET /api/activity/health` | orphaned, pending, schemaVersion, unknownVersions |
| `GET /api/agents/status` | agents, busyElsewhere, cloud, drafts, inference, lastDaily, logs, mail, pending, performance, ranking, running, runningAll, settings, skills |
| `GET /api/applications` | dossiers |
| `GET /api/bootstrap` | ai, applications, categories, csrf, demo, events, gmail, imap, imapProviders, inference, jobs, metadata, onboarded, outlook, profile, profiles, statuses, version, versions, watch |
| `GET /api/calendar` | blocks, freshMinutes, snapshots, sources |
| `GET /api/candidate` | candidate, profileId, version |
| `GET /api/certifications` | certifications, described, family, hasCv, hasProfileData, profileId, profileLabel, profileVersion, skills, total |
| `GET /api/command` | acts, agents, ai, asOf, confinement, connectors, emergency, notice, openIncidents, pressure, queue, running |
| `GET /api/configuration` | checks, history, sections |
| `GET /api/diagnostics` | checkedAt, checks, ready |
| `GET /api/emergency` | active, at |
| `GET /api/hardware` | arch, availableGiB, cores, diskFreeGiB, gpu, gpus, node, note, platform, presets, recommended, runtimeCandidates, selected, totalGiB |
| `GET /api/incidents` | incidents, kinds, suspects |
| `GET /api/inference/engine` | agents, components, gpus, loaded, measures, placement, plan, pool, reachable, settings, state, tiers, usage |
| `GET /api/interviews` | profileId, profileVersion, sessions |
| `GET /api/learning` | history, plan, profileId, profileVersion, progress, revision, stale |
| `GET /api/mobile/status` | addresses, certificate, configured, devices, enabled, error, forced, networks, origin, ownFiles, pending, profiles, push, wanted |
| `GET /api/negotiation` | offers, preferences, profileId, profileLabel, profileVersion |
| `GET /api/notifications` | deferred, elsewhere, items, preferences, types, unread |
| `GET /api/ops` | databaseBytes, health, incidents, limits, memoryBytes, metricsEnabled, paused, queue, redis, uptimeSeconds |
| `GET /api/pilotage` | alerts, benchmark, hardware, onboarded, tracking |
| `GET /api/privacy/purge` | counts, cutoff, kept |
| `GET /api/protection` | documents, encryption, key, password, passwordRequired |
| `GET /api/queue` | capacity, counts, paused, profilePaused, resource, running, step, steps, tasks |
| `GET /api/replies` | drafts |
| `GET /api/reporting` | settings, turns |
| `GET /api/reporting/metrics` | asOf, filters, lastEventAt, metrics, omittedEvents, reconciliation, unknownCompatibility |
| `GET /api/room` | agents, commands, day, distributed, goals, meeting, messages, paused, pending, progress, timezone |
| `GET /api/support/bundle` | alerts, audit, createdAt, failures, format, node, platform, queue, services, version |
| `GET /api/support/diagnostic` | causes, groups, notice, since |
| `GET /api/support/maintenance` | checkedAt, ready, services |
| `GET /api/support/security` | alerts, notice, policy |
| `GET /api/watcher` | accounts, companies, contacts, feeds, firmKinds, firms, links, manualPlatforms, outreach, platforms, publications, roles, settings, sources, versions |
| `GET /api/workers` | events, origin, profileId, tasks, workers |
| `GET /api/workshop` | privacy, profileId, profileVersion, resource, runtime, skillReference, sourceRegistry, workspace |
