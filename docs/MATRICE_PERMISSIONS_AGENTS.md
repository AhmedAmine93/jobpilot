# Matrice des permissions des agents

Écrite par `npm run agents:matrice -- --write` depuis `lib/agent-permissions.mjs` et `lib/confinement.mjs`, le code qui décide. Un essai refuse un document périmé. Ne pas modifier à la main.

## Règles communes

- Refus par défaut : un rôle, un outil, un emprunt ou une destination absent de ces tables est refusé et noté.
- Profil d'une tâche : celui de la session, figé avec sa version au départ. Le droit est relu avant chaque étape et avant chaque sortie réseau.
- Un outil lancé depuis un écran travaille sur le profil actif. Une requête qui nomme un autre profil est refusée à l'entrée du serveur (403). Deux exceptions seulement, sans outil d'agent : comparer le CV d'un autre profil à une offre, et supprimer un profil.
- Un outil emprunté garde les limites de son propriétaire. L'appelant et l'appelé doivent tous deux avoir le droit. Une étape n'en lance pas une autre.
- Une réponse de modèle, un mail, une annonce ou un CV ne peut ajouter ni rôle, ni outil, ni destination.

## Rôle × outil × ressource × action × destination

| Rôle | Outil | Emprunté à | Action | Lit | Écrit | Destinations | Transmis |
| --- | --- | --- | --- | --- | --- | --- | --- |
| watcher | `scanPublications` | — | réseau | publications, réglages du Guetteur, contacts recruteurs, offres, dossiers | publications, offres, fenêtres du navigateur | Page publique, Navigateur, Mastodon, Annuaire public | adresses des pages suivies |
| predictive | `score` | — | lecture | offres, profil actif, résultats de candidature, contacts recruteurs | — | — | — |
| predictive | `modelStatus` | — | lecture | résultats de candidature | — | — | — |
| hunter | `hunt` | — | réseau | offres, pauses des sources | offres, derniers états, pauses des sources, fenêtres du navigateur | Greenhouse, Lever, France Travail, Adzuna, Navigateur | mots-clés et critères de la recherche |
| hunter | `checkAvailability` | availability | réseau | offres, pauses des sources | offres, pauses des sources | Greenhouse, Lever, France Travail | référence publique de l’annonce |
| availability | `checkAvailability` | — | réseau | offres, pauses des sources | offres, pauses des sources | Greenhouse, Lever, France Travail | référence publique de l’annonce |
| analyst | `rank` | — | lecture | offres, profil actif | — | — | — |
| cv | `rank` | analyst | lecture | offres, profil actif | — | — | — |
| cv | `prepare` | — | brouillon | offres, profil actif, brouillons de CV | brouillons de CV | — | — |
| cv | `refineLocal` | — | modèle local | offres, profil actif, brouillons de CV | brouillons de CV, compteurs d’appels IA | Ollama local | extraits du CV, texte de l’offre |
| cv | `refineCloud` | — | payant | offres, profil actif, brouillons de CV, compteurs d’appels IA | brouillons de CV, compteurs d’appels IA | OpenAI | extraits du CV, texte de l’offre |
| mail | `mailReport` | — | lecture | messagerie | — | — | — |
| skills | `skillsReport` | — | lecture | offres, profil actif, certifications | — | — | — |
| skills | `planLearning` | — | brouillon | offres, profil actif, certifications, plan de formation | plan de formation | — | — |
| performance | `performance` | — | lecture | offres | — | — | — |
| interview | `prepareInterview` | — | brouillon | offres, profil actif, séances d’entretien | séances d’entretien | — | — |
| interview | `reviewAnswer` | — | brouillon | offres, séances d’entretien | séances d’entretien | — | — |
| negotiation | `compareOffers` | — | lecture | propositions | — | — | — |
| negotiation | `prepareNegotiation` | — | brouillon | propositions, brouillons de négociation | brouillons de négociation | — | — |
| reply | `prepare` | — | brouillon | messagerie, brouillons de réponse | brouillons de réponse | — | — |
| application | `plan` | — | lecture | offres, profil actif, dossiers, envois passés, résultats de candidature, contacts recruteurs | — | — | — |
| application | `prepare` | — | brouillon | offres, profil actif, dossiers, envois passés, résultats de candidature, contacts recruteurs, brouillons de CV | dossiers | — | — |
| calendar | `check` | — | lecture | disponibilités | — | — | — |
| calendar | `sync` | — | réseau | disponibilités | disponibilités | Google, Microsoft | période à lire |
| quality | `inspectDossier` | — | lecture | offres, profil actif, dossiers, constats de qualité | — | — | — |
| antifraud | `assessOffer` | — | lecture | offres | — | — | — |
| maintenance | `inspectServices` | — | lecture | file des tâches, appareils associés | appareils associés | — | — |
| diagnostic | `explainFailures` | — | lecture | file des tâches | — | — | — |
| documentation | `searchDocs` | — | lecture | documentation livrée | — | — | — |
| security | `watchAudit` | — | lecture | alertes de sécurité, journal d’audit, file des tâches | alertes de sécurité | — | — |
| daily | `rank` | analyst | lecture | offres, profil actif | — | — | — |
| daily | `prepare` | cv | brouillon | offres, profil actif, brouillons de CV | brouillons de CV | — | — |
| daily | `refineLocal` | cv | modèle local | offres, profil actif, brouillons de CV | brouillons de CV, compteurs d’appels IA | Ollama local | extraits du CV, texte de l’offre |
| daily | `refineCloud` | cv | payant | offres, profil actif, brouillons de CV, compteurs d’appels IA | brouillons de CV, compteurs d’appels IA | OpenAI | extraits du CV, texte de l’offre |
| daily | `mailReport` | mail | lecture | messagerie | — | — | — |
| daily | `skillsReport` | skills | lecture | offres, profil actif, certifications | — | — | — |
| daily | `performance` | performance | lecture | offres | — | — | — |
| daily | `supervise` | — | payant | compteurs d’appels IA | compteurs d’appels IA, derniers états | OpenAI | totaux par famille de métier |
| daily | `coordinate` | — | lecture | pauses des sources, disponibilités | — | — | — |
| reporting | `brief` | — | lecture | file des tâches, offres, dossiers, brouillons de CV | — | — | — |
| reporting | `converse` | — | modèle local | — | compteurs d’appels IA | Ollama local | faits du suivi, ta question, l’échange en cours |

Tous lisent en plus un socle commun : `cv_profiles`, `settings`, `privacy_consents`, `resource_egress`, `career_queue_config`, `career_queue_profile_pauses` (profil actif, réglages, accords, plafonds, pauses). Tous écrivent le journal : `career_activity`, `career_activity_outbox`, `agent_trace`.

## Ce que recouvre chaque donnée

Un essai fait tourner les outils et relève les tables vraiment lues et écrites : une table absente d'ici le fait échouer, un droit déclaré mais jamais utilisé aussi.

| Donnée | Tables |
| --- | --- |
| offres | `jobs`, `events` |
| profil actif | `cv_profiles` |
| certifications | `certifications`, `certification_profile_progress`, `certification_link_reviews` |
| plan de formation | `career_learning_plans` |
| brouillons de CV | `agent_drafts` |
| compteurs d’appels IA | `agent_cloud_calls`, `resource_ai_calls`, `inference_calls` |
| dossiers | `career_applications`, `career_application_revisions` |
| envois passés | `sends` |
| résultats de candidature | `predictive_outcomes` |
| contacts recruteurs | `recruiter_contacts`, `recruiter_outreach` |
| publications | `recruiter_publications`, `recruiter_feeds`, `watch_publication_sources`, `watch_firms` |
| réglages du Guetteur | `recruiter_watch_settings` |
| messagerie | `mails`, `mailbox_accounts`, `mailbox_messages` |
| brouillons de réponse | `career_reply_drafts` |
| disponibilités | `career_calendar_blocks`, `career_calendar_snapshots` |
| séances d’entretien | `career_interviews` |
| propositions | `negotiation_offers`, `negotiation_preferences` |
| brouillons de négociation | `negotiation_drafts` |
| constats de qualité | `quality_resolutions` |
| file des tâches | `career_tasks` |
| pauses des sources | `provider_pauses` |
| fenêtres du navigateur | `browser_sessions` |
| appareils associés | `mobile_devices`, `mobile_invites` |
| alertes de sécurité | `security_alerts` |
| journal d’audit | `audit_log` |
| derniers états | `settings` |
| documentation livrée | fichiers livrés |

Limite : la mesure s'arrête à la table. `cv_profiles` porte le CV et l'identité : un outil qui n'y cherche que l'identifiant du profil actif apparaît comme les autres.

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

## Ce que Reporting peut faire quand tu le demandes

Liste fermée (`lib/assistant-intents.mjs`). La demande est lue par des règles dans ta phrase, jamais dans la réponse du modèle.

- Lancer toute l’équipe
- Mettre l’équipe en pause
- Lancer un agent
- Changer la fréquence d’un agent
- Remettre un agent dans l’équipe
- Sortir un agent de l’équipe
- Chercher des offres
- Demander plus de pistes au Guetteur
- Réunir les agents
- Terminer la réunion
- Préparer un entretien
- Retenir une préférence
- Oublier une préférence
- Tout arrêter

## Droits d'un téléphone

Refus par défaut. Chaque permission se coche sur le PC au moment d'associer l'appareil ; une nouvelle permission n'est jamais donnée aux appareils déjà associés.

| Permission | Lit | Peut faire |
| --- | --- | --- |
| `activity` | Journal, alertes, notifications | — |
| `career` | Offres liées au profil, sujets des mails, versions de CV, échéances | — |
| `profile` | Profil professionnel | Modifier ce profil, sur la version lue |
| `control` | File, salle, incidents, commandement | Suspendre la file, lancer quatre agents locaux, tout arrêter |
| `approvals` | Brouillons de CV | Valider ou écarter, texte exact |
| `applications` | Dossiers préparés | Valider une révision, sans envoi |
| `learning` | Plan de formation | Déclarer une progression |
| `interview` | Séances d’entretien | Répondre |
| `negotiation` | Propositions, brouillons | — |
| `watcher` | Pistes et contacts | Envoyer une prise de contact relue, une par une |
| `team` | Les 22 agents, leur navigateur, leurs exécutions | Démarrer, régler, suspendre ; mettre en pause ou fermer une page |
| `assistant` | Conversations avec Reporting et faits du profil | Écrire, appeler, demander une action de la liste ci-dessous |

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
