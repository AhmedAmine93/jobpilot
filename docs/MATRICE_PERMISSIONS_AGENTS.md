# Matrice des permissions des agents

Écrite par `npm run agents:matrice -- --write` depuis `lib/agent-permissions.mjs` et `lib/confinement.mjs`, le code qui décide. Un essai refuse un document périmé. Ne pas modifier à la main.

## Règles communes

- Refus par défaut : un rôle, un outil, un emprunt ou une destination absent de ces tables est refusé et noté.
- Profil : celui de la session, figé avec sa version au départ de la tâche. Le droit est relu avant chaque étape et avant chaque sortie réseau.
- Un outil emprunté garde les limites de son propriétaire. L'appelant et l'appelé doivent tous deux avoir le droit. Une étape n'en lance pas une autre.
- Une réponse de modèle, un mail, une annonce ou un CV ne peut ajouter ni rôle, ni outil, ni destination.

## Rôle × outil × ressource × action × destination

| Rôle | Outil | Emprunté à | Action | Lit | Écrit | Destinations |
| --- | --- | --- | --- | --- | --- | --- |
| watcher | `scanPublications` | — | réseau | publications, réglages du Guetteur | publications | Page publique, Navigateur, Mastodon, Annuaire public |
| predictive | `score` | — | lecture | offre, profil actif | — | — |
| predictive | `modelStatus` | — | lecture | mesures du modèle | — | — |
| hunter | `hunt` | — | réseau | recherche enregistrée | offres | Greenhouse, Lever, France Travail, Adzuna, Navigateur |
| hunter | `checkAvailability` | availability | réseau | références des offres | état des offres | Greenhouse, Lever, France Travail |
| availability | `checkAvailability` | — | réseau | références des offres | état des offres | Greenhouse, Lever, France Travail |
| analyst | `rank` | — | lecture | offres, profil actif | journal | — |
| cv | `rank` | analyst | lecture | offres, profil actif | journal | — |
| cv | `prepare` | — | brouillon | offres, CV du profil actif | brouillons de CV | — |
| cv | `refineLocal` | — | modèle local | extraits du CV, offre | brouillons de CV | Ollama local |
| cv | `refineCloud` | — | payant | extraits du CV, offre | brouillons de CV | OpenAI |
| mail | `mailReport` | — | lecture | compteurs de la messagerie du profil | — | — |
| skills | `skillsReport` | — | lecture | offres, compétences du profil actif | — | — |
| skills | `planLearning` | — | brouillon | compétences du profil actif | plan de formation | — |
| performance | `performance` | — | lecture | statuts de suivi | — | — |
| interview | `prepareInterview` | — | brouillon | offre, profil actif | séances d’entretien | — |
| interview | `reviewAnswer` | — | brouillon | réponse saisie | séances d’entretien | — |
| negotiation | `compareOffers` | — | lecture | propositions du profil | — | — |
| negotiation | `prepareNegotiation` | — | brouillon | propositions du profil | brouillons de négociation | — |
| reply | `prepare` | — | brouillon | message choisi | brouillons de réponse | — |
| application | `plan` | — | lecture | offres, critères du profil actif | — | — |
| application | `prepare` | — | brouillon | offre, CV du profil actif | dossiers | — |
| calendar | `check` | — | lecture | disponibilités | — | — |
| calendar | `sync` | — | réseau | disponibilités | créneaux occupés | Google, Microsoft |
| quality | `inspectDossier` | — | lecture | dossier du profil actif | — | — |
| antifraud | `assessOffer` | — | lecture | offre | — | — |
| maintenance | `inspectServices` | — | lecture | état des services | — | — |
| diagnostic | `explainFailures` | — | lecture | codes d’erreur | — | — |
| documentation | `searchDocs` | — | lecture | documentation livrée | — | — |
| security | `watchAudit` | — | lecture | journal d’audit sans contenu | alertes | — |
| daily | `rank` | analyst | lecture | offres, profil actif | journal | — |
| daily | `prepare` | cv | brouillon | offres, CV du profil actif | brouillons de CV | — |
| daily | `refineLocal` | cv | modèle local | extraits du CV, offre | brouillons de CV | Ollama local |
| daily | `refineCloud` | cv | payant | extraits du CV, offre | brouillons de CV | OpenAI |
| daily | `mailReport` | mail | lecture | compteurs de la messagerie du profil | — | — |
| daily | `skillsReport` | skills | lecture | offres, compétences du profil actif | — | — |
| daily | `performance` | performance | lecture | statuts de suivi | — | — |
| daily | `supervise` | — | payant | totaux par famille de métier | ordre de traitement | OpenAI |

## Durée maximale d'une tâche

| Rôle | Secondes |
| --- | --- |
| watcher | 600 |
| hunter | 600 |
| cv | 1800 |
| daily | 2700 |
| autres | 300 |

## Ce qu'aucun agent ne peut faire

- envoyer un message ou une candidature
- déposer sur un portail
- accepter ou refuser une proposition
- créer un événement dans un agenda
- lire un secret du coffre
- changer un droit, un quota ou un réglage
- supprimer des données
- lancer une commande du système

Ces actes passent par un écran, avec l'accord du candidat lié au contenu exact.

## Confinement par famille et par système

| Famille | Linux, bubblewrap | Linux, sans bubblewrap | Linux, espaces de noms interdits | macOS | Windows | Sinon |
| --- | --- | --- | --- | --- | --- | --- |
| Agents et règles | Règles du serveur | Règles du serveur | Règles du serveur | Règles du serveur | Règles du serveur | refus de l’étape |
| Analyse des documents reçus | Système et Node | Réseau coupé et Node | Permissions Node | Système et Node | Permissions Node | document refusé |
| Outils PDF et image externes | Système | Refusés | Refusés | Système | Refusés | lecteur PDF intégré |
| Navigateur de recherche et de préremplissage | Bac à sable de Chromium | Bac à sable de Chromium | Bac à sable de Chromium | Bac à sable de Chromium | Bac à sable de Chromium | recherche par API ou import |
| Moteur local Ollama | Aucun confinement | Aucun confinement | Aucun confinement | Aucun confinement | Aucun confinement | règles locales |
| Antivirus du système | Aucun confinement | Aucun confinement | Aucun confinement | Aucun confinement | Aucun confinement | analyse sans antivirus, signalée |
| Autres PC associés | Aucun confinement | Aucun confinement | Aucun confinement | Aucun confinement | Aucun confinement | traitement sur ce PC |

« Aucun confinement » veut dire que JobPilot ne contrôle pas ce programme : il limite seulement ce qu'il lui envoie. Le niveau du PC utilisé s'affiche dans **Commandement → Protection sur ce PC**.
