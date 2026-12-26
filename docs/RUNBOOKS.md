# Runbooks d'exploitation

Chaque fiche suit le même ordre : constater, contenir, corriger, vérifier, clôturer. Aucune étape ne demande d'envoyer des données personnelles.

## Niveaux et objectifs

| Niveau | Exemple | Première action | Objectif de résolution |
|---|---|---|---|
| Critique | Journal d'audit altéré, envois incertains répétés, base endommagée | Suspendre la file, arrêter les envois | Le jour même |
| Important | Connecteur en panne, file bloquée, dossier bloqué à tort | Lire le Diagnostic | Deux jours |
| Mineur | Module facultatif absent, affichage | Ouvrir un ticket | Version suivante |

Objectif de service local : l'application répond sur `/healthz` et la file avance quand l'ordinateur est allumé. Il n'y a pas d'astreinte.

## La file des agents est bloquée

1. Écran File des agents : lis l'état, la cause et le nombre de tâches.
2. Si elle est suspendue, cherche qui l'a suspendue dans Activité, puis reprends-la.
3. Si les tâches sont reportées, la mémoire ou le processeur est saturé : ferme des applications ou choisis un préréglage plus léger.
4. Annule les tâches en attente devenues inutiles.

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

## Transmettre un diagnostic

Écran Support, bouton « Exporter le diagnostic ». Le fichier contient des états et des compteurs, sans nom, contenu, identifiant ni chemin. Relis-le avant de le partager.

## Escalade

1. Consulte la documentation avec l'agent Documentation.
2. Reproduis avec le mode démonstration (`npm run demo`), qui n'utilise que des données fictives.
3. Ouvre un ticket GitHub avec la version, le système et les étapes. Pour une faille, utilise le canal privé de `SECURITY.md`.
