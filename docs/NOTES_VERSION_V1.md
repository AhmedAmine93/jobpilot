# Notes de version — JobPilot V1

> **Brouillon. Rien n'est publié.** Version du programme : 3.1.0. Ces notes seront publiées par Ahmed, après la relecture finale et avec l'archive signée.

## En une phrase

JobPilot cherche, trie, prépare et suit tes candidatures depuis ton PC, sans rien envoyer sans ton accord.

## Ce qu'il y a dedans

- **Recherche** : France Travail, Adzuna, Greenhouse, Lever, pages carrières autorisées, alertes mail, imports CSV, Excel, HTML et Markdown. Chaque offre écartée dit pourquoi.
- **Candidature** : CV ciblé sans compétence inventée, lettre, dossier figé, validation de la version exacte, envoi à usage unique ou dépôt déclaré.
- **Suivi** : Gmail, Outlook et IMAP, classement des réponses, relances, agenda, notifications sur PC et téléphone.
- **Préparation** : fiches d'entretien, exercices, formations, comparaison de propositions.
- **Agents** : règles locales, modèle Ollama facultatif, [suivi en direct, pause et arrêt](SUPERVISION_AGENTS.md), salle des agents, reporting avec preuves.
- **Téléphone** : compagnon web installable et application Android et iOS, à construire soi-même.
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

## Limites connues

- Une personne, un PC. Interface en français seulement.
- Aucun essai avec de vrais comptes, de vrais téléphones ni un vrai modèle d'IA avant la fin de la [checklist](CHECKLIST_AHMED.md).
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
