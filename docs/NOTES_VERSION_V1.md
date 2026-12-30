# Notes de version — JobPilot V1

> **Brouillon. Rien n'est publié.** Version du programme : 3.1.0. Ces notes seront publiées par Ahmed, après la relecture finale et avec l'archive signée.

## En une phrase

JobPilot cherche, trie, prépare et suit tes candidatures depuis ton PC, sans rien envoyer sans ton accord.

## Ce qu'il y a dedans

- **Recherche** : France Travail, Adzuna, Greenhouse, Lever, pages carrières autorisées, alertes mail, imports CSV, Excel, HTML et Markdown. Chaque offre écartée dit pourquoi.
- **Candidature** : CV ciblé sans compétence inventée, lettre, dossier figé, validation de la version exacte, envoi à usage unique ou dépôt déclaré.
- **Suivi** : Gmail, Outlook et IMAP, classement des réponses, relances, agenda, notifications sur PC et téléphone.
- **Préparation** : fiches d'entretien, exercices, formations, comparaison de propositions.
- **Équipe** : 22 agents lancés ensemble ou un par un, chacun à son rythme, avec [suivi en direct, pause et arrêt](SUPERVISION_AGENTS.md). Une source en quota est reportée, les autres continuent.
- **Reporting** : une conversation libre, par écrit ou au téléphone, qui agit quand tu le demandes. Modèle et voix sur ton PC.
- **Navigateur** : France Travail et pages carrières lues dans une fenêtre que tu peux voir, mettre en pause ou fermer.
- **Téléphone** : compagnon web installable, avec l'équipe, Reporting et les appels ; application Android et iOS à construire soi-même, sans ces trois écrans.
- **Exploitation, en option** : PM2, Docker, Prometheus, Grafana, Alertmanager, Redis.

## Sécurité

- Installation neuve chiffrée d'office, mot de passe local pour les actions sensibles.
- Documents lus à part, antivirus du système utilisé s'il existe.
- Mots de passe déjà divulgués refusés, sans appel réseau.
- Appels sortants limités à une liste connue, et à celle de chaque agent. L'arrêt d'urgence coupe aussi la tâche en cours.
- Chaque agent a une [liste fermée de droits](MATRICE_PERMISSIONS_AGENTS.md), relue au moment d'agir.
- 253 exigences OWASP ASVS évaluées par nos soins : 180 conformes, 10 partielles, 2 non conformes, 61 sans objet. **Pas d'audit indépendant.**

## Changements qui peuvent te surprendre

- **HelloWork, Welcome to the Jungle et Indeed ne sont plus lus automatiquement.** Leurs conditions l'interdisent. Alertes mail et import restent possibles.
- La lecture de Mastodon est suspendue, en attendant de relire ses nouvelles conditions.
- L'extension refuse ces sites, ainsi que LinkedIn.
- Sous Windows, les PDF scannés demandent l'outil de capture du système.
- La nouvelle interface est sous `/app/`. L'ancienne reste à la racine.
- Les notifications ne signalent plus chaque étape d'un agent, sauf si tu choisis « Chaque événement ».
- Un téléphone associé avant cette version doit l'être de nouveau pour l'équipe et Reporting.

## Limites connues

- Une personne, un PC. Interface en français seulement.
- Pas encore d'essai avec de vrais comptes, ni d'appel depuis un vrai téléphone : [checklist](CHECKLIST_AHMED.md).
- LinkedIn, Indeed, HelloWork, Welcome to the Jungle et Apec s'ouvrent, mais ne se lisent pas tout seuls : leurs conditions l'interdisent ou n'ont pas pu être lues.
- Pas de visioconférence avec les agents : appel vocal avec Reporting, réunion par écrit.
- Pas de second facteur.
- Les agents tournent dans le processus du serveur : leurs droits sont contrôlés par le code, pas par une cloison du système.
- Une même annonce republiée sur deux sites sans identifiant commun reste en double.
- **Usage conseillé : jusqu'à 10 000 offres.** À 20 000, la page des offres prend 98 à 104 Mo de mémoire pour un objectif de 100, un cycle quotidien fige l'interface plusieurs secondes et les écritures chiffrées ralentissent.
- PostgreSQL, BullMQ, file Redis et Loki : prévus en V2.

## Mettre à jour

Depuis la 2.9 : la base est copiée puis transformée au premier démarrage. Sauvegarde avant. Retour arrière possible : [MISES_A_JOUR.md](MISES_A_JOUR.md).

## Vérifier l'archive

```sh
npm run release -- verify jobpilot-3.1.0.zip
```

Empreinte SHA-256 et inventaire des composants : à joindre par Ahmed au moment de publier.
