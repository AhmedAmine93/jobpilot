# JP-298 — preuve de recette locale

26/12/2026 — contrôle sur la branche ChatGPT, à partir de e2f65b9ba1ffa5ff933387008d71d4e746a61ff8, baseline dev 26f07aceb2a73984a3832582196c87bf6229096b. Environnement Linux, Node 24.24.0, données fictives uniquement.

## Critères vérifiés
- 348 JP officiels, 17 JPC proposés. Tous présents une fois ; les 11 champs historiques sont comparés à la source BACKLOG_V5.csv sans modification.
- Pour chaque ID : propriétaire et relecteur uniques, lot, vague (pour JP), dépendances, critères, version cible, état et preuve ou absence explicite de preuve.
- 29 preuves de réception historiques reliées à SUIVI_TICKETS.md ; aucune nouvelle réception d'un autre JP déduite.
- 4 revendications actives / 21 chemins réservés ; détection des collisions exactes, de répertoire et des tickets revendiqués par un mauvais rôle. Contrôle du diff d'une branche contre ses réservations.
- La commande rejette les altérations, doublons, données manquantes et l'écriture hors périmètre, avant intégration.

## Commandes reproductibles
```sh
node docs/coop/check-assignments.mjs
node --test tests/coop-assignments.test.mjs
JOBPILOT_MOBILE=0 JOBPILOT_PUSH=0 NODE_OPTIONS=--import=./scripts/ci-network-guard.mjs npm test
npm run doctor
```

Sous Windows, adapter l'affectation des variables. Le contrôle `--branch NOM chemin...` doit aussi être appliqué aux fichiers du diff et à toute revendication nouvelle. C'est un garde-fou exécutable et non un verrou GitHub distribué : l'intégrateur local doit le rendre obligatoire lors des revues, les modifications concurrentes non déclarées ne sont pas détectables à distance.

**État : recette locale réussie ; intégration et revue indépendante attendues.** Le CSV officiel n'est pas modifié ; le statut conjoint n'est pas une réception intégrée. JP-183/184 restent partiels.

## Résultat observé

- Contrôle du registre : 348 JP + 17 JPC ; 132 / 216 JP ; 4 revendications ; 21 chemins.
- Tests JP-298 : **5/5 réussis**.
- Suite complète : **180/180 réussis**, aucun échec ni test ignoré.
- Diagnostic : code retour 0, « Prêt à démarrer », modules optionnels non activés.
- Tests d'appareils physiques, intégrations réelles, PostgreSQL/BullMQ cibles et CI multi-OS de cette révision non réalisés ici.
