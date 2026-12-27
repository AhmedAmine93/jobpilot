# Runbooks d'exploitation

Chaque fiche suit le même ordre : constater, contenir, corriger, vérifier, clôturer. Aucune étape ne demande d'envoyer des données personnelles.

## Niveaux et objectifs

| Niveau | Exemple | Première action | Objectif de résolution |
|---|---|---|---|
| Critique | Journal d'audit altéré, envois incertains répétés, base endommagée | Suspendre la file, arrêter les envois | Le jour même |
| Important | Connecteur en panne, file bloquée, dossier bloqué à tort | Lire le Diagnostic | Deux jours |
| Mineur | Module facultatif absent, affichage | Ouvrir un ticket | Version suivante |

Objectif de service local : l'application répond sur `/healthz` et la file avance quand l'ordinateur est allumé. Il n'y a pas d'astreinte.

## JobPilot ne répond plus

1. Ouvre `http://localhost:4375/healthz`. `503` : le service répond mais son battement est perdu. Aucune réponse : le processus est arrêté ou figé.
2. Arrête-le proprement (Support & exploitation → Arrêter JobPilot, `pm2 stop jobpilot`, `docker compose stop jobpilot`). S'il ne répond pas, termine le processus.
3. Relance-le. Le verrou laissé par une coupure est repris tout seul, même si Windows a donné son numéro à un autre programme : `.jobpilot.garde` prouve que l'ancien processus est mort. N'efface jamais ce fichier-là. Un seul cas demande ton aide : un verrou laissé par une version d'avant le 27 décembre 2026, dont le numéro appartient à un autre programme. Vérifie-le dans le gestionnaire des tâches, puis supprime `.jobpilot.lock`.
4. Support & exploitation → Battement et arrêts : l'arrêt brutal doit y figurer. Les tâches en attente reprennent ; celle qui tournait est marquée interrompue et n'est jamais rejouée seule.

## JobPilot redémarre en boucle

Après cinq démarrages ratés de suite, l'interface s'ouvre mais la file reste suspendue. PM2 et Docker abandonnent après cinq relances.

1. Lis la dernière ligne `process.crash` du journal : nom, emplacement, code.
2. `npm run doctor` contrôle Node, la base, le port et les modules.
3. Disque plein, droits du dossier ou configuration changée : corrige. Sinon reviens à la version précédente, puis à la sauvegarde si la base est en cause.
4. Une fois stable plus d'une minute, reprends la file.

## JobPilot refuse de démarrer

| Message | Cause | Quoi faire |
|---|---|---|
| « demande Node.js 24 ou plus récent » | Version de Node trop ancienne, qui ne sait pas chiffrer la base | Installer Node 24, puis relancer. Les données ne sont pas touchées. |
| « Le chiffrement n'a pas pu démarrer » | Première installation, disque plein ou dossier protégé | Libérer de la place ou changer de dossier. Rien n'a été créé. |
| « La clé locale n'est pas celle de ces données » | Clé copiée d'un autre PC, ou base restaurée seule | Restaurer une [sauvegarde complète](SAUVEGARDE_REPRISE.md). |

## Le disque est presque plein

1. Les agents attendent, rien n'est perdu. L'écran Support & exploitation indique la place libre et la taille des données.
2. Libère de la place hors de JobPilot, ou déplace les anciennes sauvegardes sur un autre disque.
3. Atelier → Confidentialité : purge prévisualisée des notifications lues, des tâches finies et des anciens messages. Les dossiers et l'audit sont des preuves : ils ne sont jamais purgés.
4. Ne baisse la réserve (Atelier → Budgets et ressources) qu'en dernier recours : une écriture coupée faute de place est annulée, pas réparée.

## La file des agents est bloquée

1. Écran File des agents : lis l'état, la cause et le nombre de tâches.
2. Si elle est suspendue, cherche qui l'a suspendue dans Activité, puis reprends-la.
3. Si les tâches sont reportées, la mémoire, le processeur ou le disque est saturé : la cause est écrite. Ferme des applications ou choisis un préréglage plus léger.
4. Si une tâche dure trop, arrête-la dans Commandement : elle est close au plus cinq secondes plus tard. Au-delà de sa [durée maximale](MATRICE_PERMISSIONS_AGENTS.md), elle s'arrête seule. En dernier recours, relance JobPilot : elle sera marquée interrompue.
5. Annule les tâches en attente devenues inutiles.

## Les événements n’avancent plus

Une modification et son événement sont écrits ensemble : rien n'est perdu, seule la distribution attend (notifications, Salle des agents, téléphone).

1. Support & exploitation : lis le nombre d'événements à router et l'âge du plus ancien.
2. Cherche `outbox.route_failed` dans le journal technique. Disque plein ou base occupée : traite cette cause d'abord.
3. Arrête proprement puis relance JobPilot : les événements repartent dans l'ordre, une seule fois.
4. Vérifie que `outbox.recovered` apparaît et que le compteur retombe à zéro.

## La sauvegarde est en retard

1. Arrête JobPilot, puis lance `node scripts/maintenance.mjs backup <fichier hors du dossier de données>` avec `JOBPILOT_BACKUP_PASSWORD`.
2. Contrôle-la aussitôt : `node scripts/maintenance.mjs drill <fichier>` la restaure dans un dossier temporaire, puis l'efface.
3. Garde une copie sur un autre disque. Le détail est dans [SAUVEGARDE_REPRISE.md](SAUVEGARDE_REPRISE.md).
4. L'alerte se referme seule à la mesure suivante.

## Redis ne répond plus

Redis est facultatif : il ne porte qu'un battement et des compteurs, périmés après 45 secondes. La file et les données sont dans SQLite. Aucune tâche n'est perdue et rien n'est à restaurer.

1. Vérifie qu'il tourne : `docker compose ps redis`, puis `docker compose restart redis`.
2. Toujours refusé : compare le mot de passe de `infra/secrets/redis_password` et `JOBPILOT_REDIS_PASSWORD_FILE`.
3. L'incident se referme seul au retour. Pour t'en passer, retire `JOBPILOT_REDIS_URL` et relance.

## JobPilot est lent

1. Support & exploitation → Battement et arrêts : lis le retard de la boucle. Commandement → Machine : lis la mémoire libre.
2. Un modèle local occupe la machine : attends la fin de la tâche ou choisis un préréglage plus léger.
3. Beaucoup d'offres : l'usage conseillé s'arrête à 10 000. À 20 000, chaque écriture chiffrée dépasse 30 ms et un cycle quotidien fige l'interface plusieurs secondes. Archive ou purge les anciennes.
4. Erreurs 5xx répétées : ouvre le journal technique, note le numéro de demande et suis « Transmettre un diagnostic ».

## Un envoi est incertain

1. Ne renvoie rien.
2. Ouvre les éléments envoyés de ta messagerie.
3. Déclare le résultat dans le dossier, avec la référence trouvée.
4. Si plusieurs envois sont incertains le même jour, ouvre un incident sur l'une des offres pour suspendre les suivants.

## Une candidature inadaptée est partie

1. Écran Incidents : ouvre l'incident sur l'offre. Les envois suivants du profil sont suspendus.
2. Ouvre la réunion et lis les faits de chaque agent.
3. Ajoute une action au plan, avec un critère modifié si nécessaire, puis approuve-la.
4. Lance la simulation. Le cas doit être bloqué par les nouvelles règles.
5. Clôture. Les dossiers préparés avant le changement doivent être régénérés et validés de nouveau.

## Un appareil mobile est perdu

1. Écran Compagnon mobile : révoque l'appareil. La session est refusée dès la requête suivante.
2. Vérifie les alertes de l'écran Support.
3. Associe un nouvel appareil avec une nouvelle invitation.

## Un secret a fuité

1. Révoque le jeton chez le fournisseur (Google, Microsoft, OpenAI) avant tout autre geste.
2. Déconnecte puis reconnecte le compte dans JobPilot.
3. Si `local.key` a été copiée, restaure dans un nouveau dossier et reconnecte tous les comptes.
4. Si le secret est dans Git, suis `SECURITY.md`.

## Le journal d'audit est altéré

1. Arrête JobPilot et copie le dossier de données tel quel.
2. `npm run audit:verify` indique la première ligne en cause.
3. Compare avec la dernière sauvegarde. Restaure si les données métier diffèrent.

## Se faire dépanner sur ce PC

1. Un mot de passe local doit exister (Confidentialité). Assistance → Mode support : choisis la durée.
2. L'espace du candidat se ferme dans tous les onglets. La personne voit la santé, les incidents, le diagnostic et les journaux, et peut suspendre ou reprendre la file.
3. « Rendre JobPilot au candidat » avec ton mot de passe. Mot de passe oublié : arrête JobPilot, puis `node scripts/maintenance.mjs reset-password`.
4. Assistance → Journal d'audit, action `support` : ce qui a été consulté et fait.

Le téléphone associé et la file continuent de fonctionner pendant ce temps. Suspends la file d'abord si le doute porte sur un envoi.

## Transmettre un diagnostic

Écran Support, bouton « Exporter le diagnostic ». Le fichier contient des états et des compteurs, sans nom, contenu, identifiant ni chemin. Relis-le avant de le partager.

## Escalade

1. Consulte la documentation avec l'agent Documentation.
2. Reproduis avec le mode démonstration (`npm run demo`), qui n'utilise que des données fictives.
3. Ouvre un ticket GitHub avec la version, le système et les étapes. Pour une faille, utilise le canal privé de `SECURITY.md`.
