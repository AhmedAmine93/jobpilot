# Installer, configurer et lancer JobPilot 2.9.0

Ce guide est destiné à une personne qui découvre JobPilot. L'installation standard est **individuelle et locale**. Le moteur léger ne nécessite ni Docker, ni PostgreSQL, ni Redis, ni GPU, ni abonnement OpenAI. Le dépôt est actuellement privé : seuls les comptes GitHub disposant d'un accès autorisé peuvent récupérer le code.

**Nouveautés PC en 1.5.0 :** ouvrir « Profil professionnel » pour renseigner les compétences (0–5), expériences, diplômes et certifications, puis enregistrer. L'action « Créer une veille depuis le profil enregistré » prépare une recherche non planifiée, sans appel externe. Dans « Activité », les étapes enregistrées sont actualisées toutes les quatre secondes lorsque la page est visible. Dans « Agents IA », choisir un préréglage matériel : il applique les limites de contexte et de travail au moteur de règles, désactive les appels automatiques OpenAI et ne télécharge aucun modèle. Le mode local Ollama et hybride restent configurables séparément. Les données existantes sont conservées ; une sauvegarde préalable reste recommandée.

**Nouveautés PC en 1.6.0 :** utiliser « File des agents » pour suivre, suspendre, annuler les tâches en attente ou relancer une tâche interrompue (maximum trois tentatives). « Notifications » permet de choisir les types d’événements, la fréquence et les heures silencieuses. « Agenda » vérifie les conflits d’horaires à partir des calendriers principaux synchronisés et des créneaux saisis localement. « Réponses » centralise les brouillons préparés depuis Messagerie ; relire et enregistrer le texte avant toute autorisation d’envoi Outlook. Le moteur de règles fonctionne toujours sans clé ni modèle.

**Compagnon mobile (1.7.0) :** prototype web installable, canal HTTPS privé facultatif, invitation temporaire, validation PC, permissions et révocation, journal et édition du profil depuis un navigateur mobile. Suivre [MOBILE.md](MOBILE.md) pour le certificat, les variables PowerShell et la procédure d’association. Le diagnostic vérifie aussi le canal mobile s’il est activé. La version 1.8 ajoute la validation des CV depuis le compagnon et le Web Push facultatif : voir [PUSH.md](PUSH.md) (module npm optionnel, désactivé par défaut). Les builds natifs Android/iOS et la recette sur téléphone/service push réel restent à réaliser. Ne pas exposer le serveur sur Internet ; les agents ont besoin d’un PC actif.

## 1. Installation rapide (mode léger)

### 1.1 Prérequis

| Composant | Nécessaire ? | Rôle |
|---|---|---|
| Node.js 24+ | Oui | Serveur et moteur SQLite intégré (version 24 recommandée) |
| Windows, macOS ou Linux / navigateur récent | Oui | Interface de suivi sur localhost |
| Git | Facultatif | Récupération et mise à jour du code ; le ZIP suffit |
| Ollama, Poppler, modules IMAP | Facultatifs | Modèle local, PDF externes, boîtes mail IMAP |
| Clé API OpenAI | Facultative | Superviseur stratégique / génération cloud autorisée |

Installer [Node.js 24 LTS ou supérieur](https://nodejs.org/en/download) (24 recommandé pour reproduire l'environnement testé). Pour la récupération via Git, installer [Git](https://git-scm.com/downloads). Utiliser les sources officielles.

Ouvrir un terminal, PowerShell sous Windows :

```sh
node --version
npm --version
git --version
```

La commande Git est inutile dans la méthode ZIP. Si Node n'est pas reconnu, fermer et rouvrir le terminal après l'installation.

### 1.2 Récupérer le projet

**Option A — Git.** Dans le dossier où installer l'application :

```sh
git clone --branch dev --single-branch https://github.com/AhmedAmine93/jobpilot.git
cd jobpilot
```

La branche `dev` est utilisée pour le développement ; les versions validées sont intégrées à `main`. Utiliser son propre compte GitHub autorisé et le mécanisme de connexion Git officiel. Ne jamais coller un jeton GitHub dans l'URL, le README ni un fichier versionné. Si l'accès est refusé, demander une autorisation au propriétaire.

**Option B — sans Git.** Sur [la branche dev](https://github.com/AhmedAmine93/jobpilot/tree/dev), cliquer sur **Code → Download ZIP**. Décompresser dans un dossier personnel accessible (par exemple Documents), puis ouvrir le dossier contenant `package.json`, `server.mjs` et `Lancer-JobPilot.bat`. Ne pas démarrer depuis l'intérieur du ZIP.

### 1.3 Vérifier l'environnement

Depuis le dossier du projet :

```sh
npm run doctor
```

Si PowerShell bloque `npm.ps1`, utiliser `npm.cmd run doctor` ou `node scripts/doctor.mjs`, sans changer la politique d'exécution ni utiliser les droits administrateur. Les lignes **OK** indiquent un contrôle réussi, **ERREUR** un blocage et **OPTION** un composant non obligatoire. Le diagnostic utilise SQLite en mémoire, vérifie le port et l'accessibilité du répertoire, détecte le port local Ollama et certains outils ; il ne consulte pas la base personnelle et ne teste pas les connexions réelles aux fournisseurs.

### 1.4 Lancer JobPilot

**Windows :** double-cliquer sur `Lancer-JobPilot.bat`. Le lanceur réalise le diagnostic puis démarre le serveur et ouvre le navigateur. Garder la fenêtre du serveur ouverte.

**Windows, macOS et Linux — en ligne de commande :**

```sh
npm start
```

Sur Windows, `npm.cmd start` convient aussi. Alternative directe : `node server.mjs`.

Le terminal affiche `JobPilot : http://localhost:4375`. Ouvrir **http://localhost:4375**. Si le navigateur s'est ouvert trop tôt, attendre le message du serveur puis actualiser.

Le cœur actuel est sans dépendance npm externe : **aucun npm install n'est requis pour le mode léger**. Les deux modules IMAP sont installés séparément si nécessaire (section 5).

### 1.5 Premier parcours sans compte tiers

À la première ouverture, la base est vide et chaque candidat utilise son propre espace. Aucun CV, annonce, compte mail ou exemple personnel n'est livré.

1. Aller dans **CV & documents**. Créer un profil métier et renseigner le texte du CV, ou importer un PDF puis vérifier l'extraction avant de remplacer le texte. Poppler, facultatif, garde mieux les colonnes d'un PDF complexe ; coller le texte reste possible.
2. Aller dans **Offres d'emploi → Ajouter**. Saisir une offre réelle obtenue légitimement, ou utiliser un exemple entièrement fictif pour l'essai : poste « Analyste SQL fictif », entreprise « Entreprise de démonstration », compétences « SQL, Oracle », famille Bases de données. Le CV d'essai doit lui aussi être fictif.
3. Ouvrir la fiche de l'offre, vérifier les compétences correspondantes et les écarts, puis ouvrir **CV & analyse** pour examiner un brouillon ; sauvegarder une version uniquement après relecture.
4. Aller dans **Agents IA**. Laisser le moteur Léger ; enregistrer la fréquence, l'indice minimum et l'objectif de couverture. Cliquer sur **Exécuter le cycle**, vérifier le journal et les brouillons.
5. Ouvrir **Candidatures → Planifier des candidatures** ou l’onglet Candidater d’une offre. Choisir le profil, générer le dossier, relire et enregistrer les réponses ; valider sur PC ou via la permission Dossiers du compagnon. Télécharger le CV, ouvrir le portail puis déclarer le dépôt réel, ou autoriser l’envoi Outlook sur PC. Voir [APPLICATIONS.md](APPLICATIONS.md).
6. Ouvrir **Relances & entretiens** pour suivre les dossiers.
6. Dans **Interview Coach**, préparer une séance locale de révision RH ou technique (voir [INTERVIEW.md](INTERVIEW.md)). Aller dans **Compétences & certifications** pour calculer un plan local par budget, heures et objectifs, puis suivre les étapes. Voir [FORMATION.md](FORMATION.md). La veille automatique et la messagerie sont facultatives et se configurent aux sections suivantes.

Le premier parcours ne transmet aucune donnée à OpenAI. Il ne réclame ni adresse mail connectée ni clé API. La planification cesse si le processus ou l'ordinateur s'arrête.

### 1.6 Paramètres techniques facultatifs

| Variable de l'environnement du serveur | Valeur par défaut | Utilisation |
|---|---|---|
| `PORT` | `4375` | Port HTTP local ; ne pas exposer sur Internet |
| `JOBPILOT_DATA` | `runtime/` dans le projet | Répertoire de données privé propre à cette installation |

Si le port est occupé, ne pas arrêter un processus inconnu. Choisir, par exemple, le port 4380 et ouvrir l'adresse affichée.

Windows (PowerShell) :

```powershell
$env:PORT = "4380"
npm.cmd run doctor
npm.cmd start
```

macOS/Linux (terminal) :

```sh
PORT=4380 npm run doctor
PORT=4380 npm start
```

La nouvelle adresse sera http://localhost:4380. Les URI de redirection OAuth doivent alors utiliser le nouveau port. Garder un port stable après avoir configuré OAuth.

Pour placer les données dans un dossier privé hors dépôt, définir `JOBPILOT_DATA` avant le démarrage, avec un chemin absolu sous le compte utilisateur. Par exemple, sous Windows :

```powershell
$env:JOBPILOT_DATA = Join-Path $HOME "JobPilot-data"
npm.cmd run doctor
npm.cmd start
```

ou sous macOS/Linux :

```sh
JOBPILOT_DATA="$HOME/JobPilot-data" npm run doctor
JOBPILOT_DATA="$HOME/JobPilot-data" npm start
```

Attention : un nouveau chemin crée un espace vide ; il ne déplace ni n'importe les données existantes. Utiliser le même chemin lors de chaque lancement. Ne jamais pointer sur un dossier contenant les données d'une autre personne.

Le dossier `runtime/` est créé automatiquement. Il contient les données personnelles et n'est jamais destiné à Git. Chaque ordinateur possède sa propre base. Ne pas exposer ce serveur à Internet ni l'utiliser comme service multi-utilisateur : c'est une application individuelle locale. Arrêter JobPilot avant de copier son dossier runtime vers un stockage privé protégé. Les clés et jetons sont chiffrés avec une clé locale ; le CV, les messages et la base ne sont pas chiffrés intégralement. Utiliser un compte OS protégé et le chiffrement du disque.

Le moteur léger ne nécessite aucun GPU et aucun téléchargement de modèle. Il utilise Node.js, SQLite, des règles de tri et un générateur de CV textuel ; aucun appel OpenAI automatique par défaut. Les services de veille et messagerie nécessitent Internet. Les tâches planifiées s'arrêtent si le serveur ou l'ordinateur est arrêté.

## 2. Option Ollama (facultative)

Installer [Ollama](https://ollama.com/download) sur le même ordinateur. Pour une configuration réellement locale, désactiver son cloud à l'aide de [la configuration officielle](https://docs.ollama.com/faq) : variable de l'environnement du **serveur Ollama** `OLLAMA_NO_CLOUD=1` ou `disable_ollama_cloud: true` dans son fichier `server.json`. Redémarrer Ollama et vérifier son journal. Ne pas exposer Ollama sur le réseau.

Si Ollama est déjà en cours d'exécution, appliquer sa configuration cloud puis redémarrer l'application Ollama selon sa procédure officielle. Pour démarrer manuellement un serveur Ollama qui n'est pas déjà en cours d'exécution :

Windows (PowerShell, dans un autre terminal) :

```powershell
$env:OLLAMA_NO_CLOUD = "1"
ollama serve
```

macOS/Linux :

```sh
OLLAMA_NO_CLOUD=1 ollama serve
```

Garder ce terminal ouvert. Ne pas lancer un deuxième serveur si le port 11434 est déjà occupé par Ollama. Vérifier la désactivation du mode cloud dans les journaux du serveur.

Depuis un autre terminal, télécharger un modèle local (Internet requis une fois) :

```sh
ollama pull qwen2.5:1.5b
ollama list
```

Le modèle [Qwen2.5 1.5B](https://ollama.com/library/qwen2.5:1.5b) est un point de départ pour les machines modestes. Un modèle 3B ou 7B est une option pour une machine avec davantage de mémoire. La vitesse et la mémoire dépendent des quantifications, du système et des pilotes ; aucun benchmark matériel n'a encore été réalisé. Le mode léger reste préférable sur une machine insuffisante.

Dans **Agents IA → Moteur des agents & budget IA**, choisir Local, détecter les modèles, sélectionner le modèle et enregistrer. Démarrer avec un contexte de 2048 et 3 propositions/jour ; augmenter seulement si la machine le permet. Le moteur local ne charge qu'un modèle à la fois, et limite les réponses à des identifiants d'extraits du CV. Il ne soumet aucun formulaire. En cas d'échec, les brouillons par règles restent disponibles.

## 3. Option superviseur OpenAI (aucune clé obligatoire)

Dans [la plateforme API OpenAI](https://platform.openai.com/api-keys), créer une clé de son propre compte si souhaité. Dans **Paramètres → Analyse IA optionnelle**, saisir cette clé et choisir le modèle disponible sur son compte ; ne jamais la partager ou la mettre dans Git. Cliquer sur Enregistrer la configuration. Dans Agents IA choisir **Hybride** et autoriser la synthèse stratégique. Une seule tentative/jour, avec une sortie de 200 tokens maximum. Le superviseur reçoit exclusivement des statistiques agrégées par famille, et renvoie un identifiant de famille et une limite de brouillons que JobPilot borne. Aucune lettre, annonce, identité, entreprise, CV ou boîte mail n'est transmise pour cette tâche.

L'API est facturée séparément de ChatGPT. Pour éviter tout coût OpenAI, laisser le mode Léger ou Local et ne pas activer les anciennes reformulations cloud, ne pas configurer de clé. Le plafond de 1 appel/jour du superviseur n'est pas une garantie de prix en euros. Les statistiques d'usage affichent les compteurs retournés par les fournisseurs ; un appel échoué peut être facturé même si aucun compteur n'est remonté.

## 4. Sources d'offres

- **France Travail** : demander un accès à son API Offres d’emploi via [France Travail IO](https://francetravail.io/). Après autorisation, créer/configurer son application selon le portail et saisir Client ID et secret dans Veille → France Travail. Confirmer l’autorisation d’usage et lancer une recherche. Les clés sont chiffrées en local. Voir [SOURCES_EMPLOI.md](SOURCES_EMPLOI.md).
- **Adzuna France** : créer des identifiants personnels sur [le portail développeur](https://developer.adzuna.com/) selon les conditions et quotas du compte, puis les saisir dans Veille.
- **Sites carrières Greenhouse et Lever** : repérer l'identifiant public sur le site carrière d'une entreprise, puis configurer un tableau par ligne dans Veille. Par exemple, pour une entreprise fictive, `greenhouse:identifiant:Nom affiché`, `lever:identifiant:Nom affiché` ou `lever-eu:identifiant:Nom affiché`. Chaque tableau interroge uniquement son API documentée ([Greenhouse](https://developers.greenhouse.io/job-board.html), [Lever](https://github.com/lever/postings-api)). Il n'existe pas de recherche globale de tous leurs clients. Les résultats sont bornés et filtrés ; la localisation des tableaux d'entreprise est filtrée textuellement.
- **Alertes mail et autres sites** : configurer des alertes auprès des portails souhaités, ouvrir leurs liens depuis Messagerie ou utiliser le raccourci Portails d'emploi. Importer les annonces obtenues via JSON ou CSV. Aucun scraping de comptes connectés, aucun contournement de restrictions et aucune couverture exhaustive de tous les sites.

Créer et enregistrer les filtres par métier : mots-clés, zone, âge des annonces, contrat, maximum d'expérience requise, salaire brut annuel minimum et télétravail. Les critères affichent leur valeur déduite, le seuil et leur résultat. Le maximum d'expérience compare une estimation textuelle du minimum exigé ; pour une fourchette de 3 à 5 ans, le minimum détecté est 3. Ne pas confondre avec l'expérience réelle du candidat. Une date ou un salaire non mentionné reste inconnu. Les salaires mensuels clairement déclarés sont annualisés sur 12 mois, ou 13–14 si explicitement mentionnés ; les taux horaires/journaliers restent inconnus. Cocher « exclure aussi les offres dont les critères demandés ne sont pas vérifiables » pour appliquer une politique stricte. Les descriptifs incomplets, termes ambiguës et champs déduits doivent être vérifiés.

## 5. Connexions mail

Toutes les autorisations sont propres à l'utilisateur. Les messages sont classés et des associations suggérées, sans changement de statut à l'insu du candidat.

### Outlook / Microsoft 365 / Hotmail

Dans [Microsoft Entra](https://entra.microsoft.com/), créer une inscription d'application compatible (compte personnel ou professionnel selon le besoin), en suivant la [documentation Microsoft](https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-register-app) ; utiliser la redirection mobile/bureau `http://localhost:4375/oauth/callback` et permissions déléguées User.Read, Mail.Read. Mail.Send est facultatif et nécessite une autorisation séparée. Copier uniquement l'ID client (ID d'application) dans **Paramètres → Microsoft Outlook**, choisir le type de compte, enregistrer, puis cliquer sur Se connecter à Microsoft. Une fois autorisé, ouvrir **Messagerie → Synchroniser Outlook**. Activer la lecture planifiée seulement si souhaité. L'envoi n'est réalisé qu'après validation explicite du contenu, du destinataire et de la pièce jointe.

Pour consulter les disponibilités Outlook, ajouter la permission déléguée `Calendars.ReadBasic` ([documentation Graph](https://learn.microsoft.com/en-us/graph/api/calendar-list-calendarview?view=graph-rest-1.0)), activer l’option calendrier dans les paramètres Outlook, enregistrer puis reconnecter le compte. La consultation se lance dans Agenda, sur les sept prochains jours. Seules les plages occupées sont conservées ; les agendas secondaires ne sont pas consultés.

### Gmail

1. Dans [Google Cloud Console](https://console.cloud.google.com/), créer un projet individuel et activer Gmail API.
2. Configurer l'écran de consentement. En mode test, ajouter son adresse en tant qu'utilisateur test et tenir compte des limitations de session du fournisseur.
3. Créer un client OAuth 2.0 de type **Application Web**, URI autorisée : `http://localhost:4375/oauth/gmail/callback` (adapter si le port est modifié).
4. Saisir l'ID client et le secret dans Paramètres > Gmail, puis cliquer sur Connecter Gmail. Consentir à la scope de lecture `gmail.readonly`.
5. Dans Messagerie, synchroniser Gmail ou activer la synchronisation automatique toutes les 15 minutes.

Pour consulter les disponibilités Google, activer également Google Calendar API dans Google Cloud Console, autoriser la scope `https://www.googleapis.com/auth/calendar.freebusy` ([documentation FreeBusy](https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query)), activer l’option calendrier dans JobPilot et reconnecter le compte. Dans Agenda, cliquer sur « Consulter 7 jours ». Les permissions supplémentaires sont facultatives. La vérification ne déclare pas de disponibilité certaine : une lecture doit être complète, couvrir le créneau et dater de moins de 15 minutes. Aucun rendez-vous n’est créé sur les agendas externes.

Les connexions sont locales ; le client OAuth et les jetons ne figurent pas dans un export JSON. Consulter [la documentation Google](https://developers.google.com/workspace/gmail/api/auth/web-server). Pour révoquer complètement l'autorisation, retirer l'application du compte Google en plus de la déconnexion locale. Une distribution grand public avec identifiants OAuth communs nécessiterait de satisfaire les obligations de consentement et de vérification Google. Cette première version permet uniquement la configuration individuelle.

### Autres boîtes par IMAP

Le cœur du projet ne dépend d'aucun module externe ; installer seulement si nécessaire :

```sh
npm install --no-save imapflow mailparser
```

Relancer JobPilot, choisir un fournisseur (Yahoo, iCloud, Orange, Free, Laposte, GMX, Fastmail, Zoho), renseigner un identifiant et un mot de passe d'application quand le service le permet. Le connecteur utilise IMAP TLS sur port 993, vérification de certificat activée et boîte de réception en lecture seule. La compatibilité réelle varie selon le pays, le compte, le fournisseur et ses politiques d'authentification ; pour Gmail et Outlook préférer OAuth. Aucun envoi SMTP n'est encore intégré. L'aperçu IMAP est limité à une lecture partielle du message et ne constitue pas un archivage complet. Le code est testé avec un client simulé ; les dépendances facultatives n'ont pas été installées dans l'environnement de développement actuel.

## 6. Agents et CV

Lancer manuellement un cycle, puis activer l'exécution périodique dans **Agents IA** et les recherches planifiées dans Veille. Le cycle prépare des brouillons séparés, classe les offres, rapporte les mails et rapproche les écarts de compétences du catalogue de certifications. L'objectif de 90 % concerne les mots-clés identifiés, pas une mesure d'un ATS tiers, une promesse d'entretien ni la preuve d'une compétence. Ajouter les compétences réellement détenues au CV source. Réviser chaque proposition, vérifier les dates et diplômes, puis enregistrer le CV adapté et exporter le PDF pour déposer la candidature.

## 7. Arrêter JobPilot, sauvegarder et mettre à jour

- **Arrêt / reprise :** presser Ctrl+C dans le terminal qui exécute le serveur (ou fermer sa fenêtre), puis relancer avec la même valeur de `JOBPILOT_DATA` et le même port. Les tâches ne tournent pas lorsque le serveur est arrêté.
- **Export JSON :** dans Paramètres, « Sauvegarde JSON ». Ce fichier contient des données de candidature et des extraits de messages ; il reste strictement privé. L'export n'est pas une fonction de restauration automatique complète.
- **Copie locale :** arrêter le serveur, puis copier le dossier runtime complet (ou le dossier défini par JOBPILOT_DATA) sur un support privé chiffré. La copie inclut potentiellement la clé locale de chiffrement des secrets : ne pas la partager. Ne pas supprimer l'original avant validation. La restauration intégrée sécurisée est encore à développer.
- **Mise à jour Git :** arrêter le serveur et réaliser une sauvegarde au préalable. Dans le dossier cloné :

```sh
git status
git switch dev
git pull --ff-only origin dev
npm run doctor
npm test
npm start
```

Si `git status` indique des modifications, ne pas les effacer ; enregistrer ou résoudre le travail avant mise à jour. Si la récupération est refusée, demander assistance sans forcer le reset. Avec un ZIP, télécharger la nouvelle branche dans un **nouveau dossier** et ne jamais écraser l'ancien runtime ; copier les données privées localement seulement après sauvegarde. Les migrations sont testées sur des versions antérieures précises, mais une restauration complète est encore à valider.

## 8. Dépannage

| Situation | Solution |
|---|---|
| Node.js non reconnu / version < 24 | Installer Node.js 24 recommandé, rouvrir le terminal, vérifier `node --version` |
| PowerShell refuse npm.ps1 | Exécuter `npm.cmd run doctor`, `npm.cmd start` ou `node server.mjs` |
| Erreur EADDRINUSE / port occupé | Vérifier si votre instance JobPilot est déjà ouverte ; sinon choisir un autre port comme 4380 (section 1.6) |
| Erreur de permission d'écriture | Déplacer le projet ou définir JOBPILOT_DATA sous votre dossier personnel accessible, sans exécuter en administrateur |
| Page inaccessible / hôte non autorisé | Vérifier que le serveur tourne, ouvrir exactement l'URL localhost affichée et le port choisi |
| Ollama non détecté | Lancer Ollama en local, vérifier modèle et port ; mode Léger fonctionne même sans lui |
| Modèle local trop lent / mémoire saturée | Réduire le contexte et le nombre de brouillons, utiliser un petit modèle ou passer en mode Léger |
| Impossible d'extraire un PDF | Le lecteur intégré lit un PDF qui contient du texte, sans rien installer. Pour un scan, coller le texte reconnu par le système (Aperçu sur macOS, Outil Capture d'écran sous Windows 11) |
| IMAP absent | Installer les modules facultatifs, vérifier que le fournisseur autorise IMAP et le mot de passe d'application ; préférer OAuth si proposé |
| Gmail / Outlook refuse l'autorisation | Vérifier l'URI exacte du port, le type d'application et de compte, les permissions et reconnecter ; aucun mot de passe principal n'est requis par OAuth |
| Adzuna ne renvoie rien / quota | Vérifier les clés et permissions, le contrat et les critères de recherche ; ne pas contourner de quota |
| Aucun jeton OpenAI / clé absente | Normal : désactiver le superviseur et utiliser le mode Léger ou Local |
| Les agents ne s'exécutent plus | Vérifier que JobPilot et, le cas échéant, Ollama sont actifs, que la planification est autorisée et lire le journal |
| Besoin d'aide | Consulter README et rapport de reprise ; transmettre uniquement une erreur expurgée, jamais runtime, CV, mails, jetons ou captures montrant des clés |

## 9. Avant de partager publiquement

Lancer `npm test`. La version de développement inclut des scénarios simulés pour les services, mais les essais réels doivent être effectués avec des comptes de test autorisés. Faire une revue de sécurité, de protection des données, de licences et de conformité des fournisseurs avant d'ouvrir le dépôt ou d'annoncer une distribution grand public. Ne jamais publier les données runtime, clés API, identifiants OAuth privés ou sauvegardes. Une licence de distribution reste à choisir avec le propriétaire.

**Propositions & négociation (2.3)** : ouvrir Propositions, renseigner ses propres critères, puis enregistrer les conditions effectivement reçues. Les calculs et brouillons sont locaux, sans configuration IA. Voir [NEGOCIATION.md](NEGOCIATION.md) et [MOBILE.md](MOBILE.md) pour la permission de lecture mobile.

**Contrôler la disponibilité (2.4)** : configurer au moins une source compatible dans Veille, puis ouvrir une offre et choisir **Vérifier la disponibilité** ; la liste Offres propose aussi un lot de cinq. Les liens importés ne sont jamais ouverts automatiquement. Voir [SOURCES_EMPLOI.md](SOURCES_EMPLOI.md).

**Surveillance périodique (2.5)** : dans Veille, active explicitement la surveillance, choisis une fréquence (6, 12, 24, 48 ou 168 heures) et 1 à 5 annonces par cycle. Seules les références des API déjà configurées sont contrôlées ; la pause de la file ou la désactivation empêche les nouveaux contrôles. Le PC doit rester allumé. Voir [SOURCES_EMPLOI.md](SOURCES_EMPLOI.md).


## Agent navigateur (facultatif, v2.6)

Le moteur standard reste sans dépendance de navigateur. Pour utiliser la recherche par pages web, depuis le répertoire JobPilot :

```bash
npm run setup:browser
npm run doctor
npm start
```

Playwright installe Chromium (une connexion internet et de l'espace disque sont nécessaires). Sur Linux, les bibliothèques système et un sandbox Chromium opérationnel sont requis ; au besoin suivre les prérequis Playwright sans désactiver la protection du processus. Les autres modules facultatifs installés via npm --no-save doivent être vérifiés après installation.

Dans **Veille & recherche**, ouvrir **Agent navigateur local**, sélectionner uniquement les sites autorisant la collecte, confirmer et enregistrer avec les API décochées. Puis saisir les mots-clés et le lieu dans la recherche existante et lancer **Rechercher**. Aucun compte de recrutement, clé API ou modèle IA n'est nécessaire. L'option reste expérimentale et hors validation des portails réels ; utiliser l'import manuel si une page est inaccessible.

`npm run test:browser` vérifie le moteur avec des pages fictives hors réseau, après installation de Playwright/Chromium. Voir [AVANCEMENT_V2_6.md](docs/archives/AVANCEMENT_V2_6.md).

En v2.7, une fiche peut aussi être lue à partir de microdonnées HTML ou de champs visibles explicitement libellés. Dans Veille, le bilan par site indique les pages, les liens, les fiches et les éventuels blocages ; dans Activité et Notifications, les événements de navigation sont consultables sur PC et sur le compagnon mobile. Voir [AVANCEMENT_V2_7.md](docs/archives/AVANCEMENT_V2_7.md).


## Essayer la démonstration et diagnostiquer (2.8)

```bash
npm run demo
```

Ouvre http://localhost:4380. Ce mode utilise un espace temporaire indépendant de l'espace normal, affiche une bannière DÉMONSTRATION et n'utilise que des exemples fictifs. Les connexions réelles, les envois et les appels IA sont désactivés. Ne saisis aucune donnée personnelle. Arrête avec Ctrl+C et relance pour réinitialiser. Si un arrêt brutal laisse un dossier `jobpilot-demo-*` dans le répertoire temporaire, il peut être retiré après avoir vérifié que l'instance correspondante est arrêtée.

Pour démarrer ton espace personnel, utilise `npm start` et http://localhost:4375. Dans Paramètres → État des services, clique sur Lancer le diagnostic. `npm run doctor` reste disponible avant lancement ; `npm run verify` lance les tests locaux puis ce diagnostic. Le diagnostic ne prouve pas l'accès aux portails réels.

Voir [le registre des tickets](docs/archives/SUIVI_TICKETS.md) et [la cartographie des données](docs/archives/SECURITE_DONNEES.md).

## Premier lancement (2.9)

Dans le **Centre de pilotage**, nomme le profil initial et conserve les règles locales (sans clé ni GPU). Suis la checklist pour saisir le CV, les compétences, les critères, puis configure éventuellement une messagerie. Le benchmark synthétique est facultatif ; aucun téléchargement ni appel IA. Choisis ensuite le préréglage conseillé dans Agents. Les exports CSV restent privés.

## Développement 3.0.0-dev (non testé)

Utilise un runtime de démonstration ou vierge. L’atelier carrière est disponible dans la navigation. L’extension Chromium se charge manuellement comme extension non empaquetée depuis `extension/`, uniquement après vérification des conditions du portail ; elle ne soumet aucun formulaire. Pour l'OCR local, installer Poppler et Tesseract avec les langues fra/eng, facultatifs.

### Maintenance locale hors ligne

Arrêter complètement JobPilot avant toute maintenance. Définir les mots de passe via variables de session `JOBPILOT_MASTER_PASSWORD`, `JOBPILOT_BACKUP_PASSWORD` (12 caractères minimum), sans les écrire dans le dépôt, ni dans l'historique de commandes. Ne pas les passer en arguments.

- `npm run maintenance -- backup /chemin/prive/jobpilot.jpbak` : sauvegarde runtime chiffrée hors du projet.
- `npm run maintenance -- preview /chemin/prive/jobpilot.jpbak` : vérifier archive et base dans un répertoire temporaire.
- `npm run maintenance -- restore /chemin/prive/jobpilot.jpbak` : définir JOBPILOT_DATA vers un nouveau dossier inexistant ; aucune destination existante écrasée.
- `npm run maintenance -- protect` : envelopper la clé existante avec le mot de passe maître ; conserver une sauvegarde antérieure chiffrée et conserver le mot de passe hors du PC.
- `npm run maintenance -- rotate` : fournir aussi JOBPILOT_NEW_MASTER_PASSWORD ; renouvellement du mot de passe d'enveloppe (pas des jetons).
- `encrypt` / `decrypt`, `key-system` / `key-file`, `rotate-key`, `reset-password` : chiffrement de la base et des CV, emplacement et renouvellement de la clé, mot de passe local oublié. Détails : [docs/SAUVEGARDE_REPRISE.md](docs/SAUVEGARDE_REPRISE.md).

Une installation neuve est chiffrée dès le premier fichier (`JOBPILOT_ENCRYPT=0 npm start` pour refuser, une seule fois, au premier démarrage). Fais une sauvegarde sans attendre : sans la clé, rien ne se relit. Une installation existante ne change pas toute seule ; l'écran **Sécurité → Protection** propose de la chiffrer, avec une sauvegarde d'abord.

Un mot de passe local est demandé à la première action sensible : exporter, supprimer, associer un téléphone, relier une messagerie, enregistrer une clé.

**Isolation des documents.** Linux : installer `bubblewrap`. Ubuntu 24.04 et suivants bloquent les espaces de noms sans profil AppArmor : dans ce cas l'écran Sécurité affiche « Permissions Node seulement » et l'administrateur doit autoriser `bwrap` par un profil AppArmor. macOS : rien à installer. Windows : le système n'isole pas ces outils ; ils sont donc refusés par défaut. Un PDF avec du texte est lu par le lecteur intégré. Pour un scan ou une photo : Outil Capture d'écran → Actions de texte, puis coller le texte. Coffre de clés sous Linux : `libsecret-tools` et une session avec trousseau.
- `npm run update -- install <archive signée> <sauvegarde>` : mise à jour vérifiée, avec retour arrière. Voir [docs/MISES_A_JOUR.md](docs/MISES_A_JOUR.md).
- `npm run prepare:update -- /chemin/prive/jobpilot.jpbak` : sauvegarde préalable avant installation manuelle d'une autre version.

Le verrou .jobpilot.lock interdit deux processus sur le même runtime. Après une coupure, il est repris tout seul si son processus a disparu. S'il vient d'une autre machine ou d'une ancienne version, JobPilot attend vingt minutes sans signe de vie avant de le reprendre. Le démarrage automatique Windows/Linux est facultatif : scripts/background.ps1 ou scripts/background-linux.sh (install/start/stop/status/remove). Le coffre protégé nécessite le mot de passe dans la session de démarrage ; ne pas le stocker dans un service.

Le workflow de qualité est manuel uniquement et n'a pas été lancé dans ce lot.

## 3.1.0-dev : comptes, workers et app native (code non testé)
Les fonctionnalités de ce lot sont nouvelles et expérimentales. Aucun test, build ou compte réel n'a été exécuté pendant la livraison.
### Comptes mail
Dans **Comptes mail**, créer un compte pour le profil actif. Google OAuth (client local et secret) ou Microsoft (client public et PKCE) : enregistrer précisément `http://localhost:4375/oauth/accounts/callback` en remplaçant le port par celui réellement affiché dans l'écran compte. Autoriser les scopes de lecture uniquement ou aussi l'envoi selon le besoin. La lecture automatique est facultative et s'active par compte. IMAP/SMTP : `npm run setup:mail`, fournisseur de la liste et mot de passe d'application si nécessaire. SMTP 465 TLS ou 587 STARTTLS obligatoire. Pas de connexion réelle présumée. La révocation locale est distincte de la révocation fournisseur.
### Workers locaux
Activer le canal HTTPS de MOBILE.md ; au besoin utiliser un réseau privé VPN et un certificat reconnu par les deux PC. Dans **Workers privés**, créer le jeton temporaire, puis sur le PC worker configurer `JOBPILOT_WORKER_ORIGIN` (origine HTTPS exacte) et `JOBPILOT_WORKER_TOKEN` (jeton transmis de façon privée, jamais commité) et lancer `npm run worker`. Une seule tâche déterministe de compatibilité de compétences par worker ; pas d'IA cloud, pas d'accès aux mails/CV bruts. SQLite reste sur le PC hôte ; Redis/PostgreSQL non nécessaires au prototype, pas encore intégrés pour cette file.
### Android/iOS expérimental
Le compagnon web existant reste utilisable. Le nouveau répertoire `native-app` contient React Native/Expo/TypeScript. Sur le PC, `npm run setup:qr` permet un QR local, sinon copier le code manuel. Côté natif, choisir SDK/dépendances compatibles puis installer dans `native-app` et générer un build de développement via Android Studio (Android) ou macOS/Xcode (iOS). Les dépendances sont déclarées sans lockfile ni build validé.
L'application exige un certificat TLS reconnu par le téléphone ; pas de désactivation des contrôles TLS. Sur le téléphone scanner l'invitation et vérifier le code à six chiffres sur le PC. Le jeton, seul état privé durable, est dans SecureStore ; le curseur permet la reprise. Aucun CV/mail brut en cache durable. En cas d'échec de révocation réseau, révoquer l'appareil sur le PC.
Pour le push natif facultatif, un projet Expo EAS configuré par le propriétaire et les identifiants FCM/APNs correspondants sont nécessaires. Activer `JOBPILOT_NATIVE_PUSH=1` sur le PC et autoriser explicitement le relais sur le téléphone. Aucun push réel envoyé pendant le développement. Journal serveur = source de vérité.
### Packaging
`npm run package:dev` produit sur demande une archive source avec manifeste, sans runtime, non signée. Après extraction et revue, scripts `scripts/install-user.ps1` (Windows) / `sh scripts/install-user.sh` (macOS/Linux). Node 24+ reste un prérequis. Pas de remplacement automatique d'installation existante. Voir [préparation bêta](docs/archives/RELEASE_PREPARATION.md).
