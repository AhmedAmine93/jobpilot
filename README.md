# JobPilot

[![CI](https://github.com/AhmedAmine93/jobpilot/actions/workflows/ci.yml/badge.svg?branch=dev)](https://github.com/AhmedAmine93/jobpilot/actions/workflows/ci.yml) [![Secrets](https://github.com/AhmedAmine93/jobpilot/actions/workflows/security.yml/badge.svg?branch=dev)](https://github.com/AhmedAmine93/jobpilot/actions/workflows/security.yml)

[Architecture CI et qualification](CI_CD.md) · [Signalement de sécurité](SECURITY.md)

Assistant de recherche d’emploi privé et local : catalogue d’offres, suivi des candidatures, adaptation du CV, relances et messagerie.

**Le dépôt contient uniquement le code source.** Aucun fichier d’offres réel, aucun CV, aucune base ni clé n'est inclus. À la première ouverture, la base est vide.

## Pipeline prédictif local

[Architecture, score, boucle d’apprentissage et limites](PREDICTIVE_PIPELINE.md) : le planificateur propose une décision explicable, sans envoi automatique ni clé API.

## Cahier des charges et sécurité V5

[Cahier des charges V5.1 — 348 tickets](CAHIER_DES_CHARGES_V5.md) : 252 tickets conservés, 50 nouveaux travaux plateforme et 10 campagnes de tests. 36 tickets supplémentaires guetteur, pipeline, exploitation et qualification ; 29 réceptions historiques, 319 restent à recevoir. Voir [missions agents locaux](PLAN_AGENTS_LOCAUX_V5.md), [backlog CSV](BACKLOG_V5.csv), [Freefall/ECC et extensions](docs/archives/SPEC_PLATEFORME_V5.md), [Interview Lab et Career OS](docs/archives/SPEC_CAREER_OS.md), [Reporting](docs/archives/SPEC_REPORTING_AGENT.md). Ce référentiel n'est pas une version logicielle livrée.

## Version 3.1.0-dev — qualification partielle

[Les 43 tickets traités côté développement](docs/archives/AVANCEMENT_V3_1_DEV.md) : nouveaux comptes mail isolés, workers privés, compagnon natif, QR et notifications, durcissement, diagnostic et packaging. Voir [installation](INSTALLATION.md#310-dev--comptes-workers-et-app-native-code-non-testé), [confidentialité](PRIVACY.md) et [préparation bêta](docs/archives/RELEASE_PREPARATION.md). Le lot n'est pas intégralement recetté ni publié sur les stores ; [état des tests et limites](CI_CD.md).

## Version 3.0.0-dev — développement non testé

[Lot de 40 tickets de code](docs/archives/AVANCEMENT_V3_0_DEV.md) : atelier carrière, coffre et sauvegarde, imports, extension, preuves, budgets et ordonnanceur. La dernière version validée localement est 2.9.0. Ne pas utiliser ce lot en production avant recette.

JobPilot est conçu pour une installation **individuelle sur son ordinateur**. Aucun compte JobPilot, GPU, abonnement OpenAI ou serveur distant n'est nécessaire pour le moteur léger. Les connecteurs Internet sont facultatifs. Voir [le guide d'installation](INSTALLATION.md).

| Mode | Travail effectué | Appels OpenAI |
|---|---|---|
| Léger (par défaut) | Analyse, classement, CV ciblé, suivi, certifications et relances par règles locales | 0 par défaut |
| Local | Règles + sélection d'extraits du CV par un modèle Ollama installé sur le PC | 0 automatique |
| Hybride | Idem, plus un superviseur stratégique facultatif qui reçoit seulement des statistiques de volumes par famille et fixe une priorité de traitement | 1 tentative maximum par jour, si autorisée |

Les agents locaux continuent même en cas d'échec du modèle ; aucun basculement automatique vers l'API OpenAI. Le mode historique de reformulation complète OpenAI reste facultatif, uniquement en mode léger sur consentement distinct (désactivé par défaut). Le mode hybride n'envoie ni CV ni annonce ni mail à OpenAI. Les tokens réellement remontés par Ollama et le superviseur OpenAI, les tentatives et plafonds sont visibles dans Agents IA. Le prix de l'API est distinct de l'abonnement ChatGPT.

**Recherche multisource :** France Travail (API à accès restreint, après autorisation), Adzuna sur clé personnelle, et tableaux carrières publics Greenhouse / Lever (global ou UE) configurés par l'utilisateur. Recherche enregistrée par mots-clés, zone, période, expérience minimale exigée maximale, contrat, rémunération annuelle et télétravail. Les critères non disponibles sont signalés et peuvent être exclus ; chaque résultat expose les critères évalués et les sources. L'extraction reste indicative. Les alertes emploi reçues par mail, les recherches externes et les imports complètent les sources accessibles. Le projet ne peut pas collecter l'intégralité des sites en France ni passer outre les restrictions d'accès.

**Mail :** Outlook via Microsoft Graph (lecture, envoi explicitement autorisé), Gmail via OAuth Google (lecture seule), IMAP TLS pour plusieurs fournisseurs, avec mots de passe d'application quand autorisés. Les sources coexistent, leurs messages sont distingués ; un agent local rapproche et classe les réponses. Gmail et IMAP sont limités aux 50 messages récents par synchronisation, Outlook à 300 ; l'envoi direct Gmail/SMTP et la synchronisation incrémentale complète restent à faire.

**CV :** objectif configurable de couverture (90 % par défaut) des compétences reconnues dans le CV source, distinct de l'indice de tri. Les compétences non justifiées restent des écarts. Ollama sélectionne seulement des extraits existants, sans inventer de faits ; la version produite reste modifiable et séparée du CV source. Aucun score universel ATS ni résultat de recrutement ne peut être garanti. Les catégories incluent maintenant les métiers non informatiques, et les compétences explicites peuvent être saisies sur chaque offre.

## Démarrer — pour un nouvel utilisateur

**1. Installer [Node.js 24+](https://nodejs.org/en/download).** Node 24 est recommandé pour reproduire la configuration testée. Git est facultatif. Pour le moteur léger, pas de Docker, de base externe, de GPU, d'Ollama, de clé API OpenAI ni d'installation npm nécessaire.

**2. Récupérer la branche dev** (dépôt public, version de développement) :

```sh
git clone --branch dev --single-branch https://github.com/AhmedAmine93/jobpilot.git
cd jobpilot
```

Sans Git : télécharger le ZIP de la branche dev, le décompresser puis ouvrir le dossier contenant package.json.

**3. Vérifier puis lancer :**

```sh
npm run doctor
npm start
```

Nouvelle interface PC en Angular, à construire une fois puis après chaque mise à jour : `npm run desktop:build`, puis http://localhost:4375/app/. L'interface historique reste à la racine pendant la transition ([décision](docs/adr/0005-interface-angular.md), [guide](desktop-ui/README.md)).

Sous Windows, double-cliquer sur `Lancer-JobPilot.bat` : le lanceur réalise le diagnostic puis démarre l'application. Si PowerShell bloque npm.ps1, utiliser `npm.cmd run doctor` et `npm.cmd start`, ou directement `node scripts/doctor.mjs` puis `node server.mjs`. Aucun droit administrateur n'est nécessaire.

**4. Ouvrir [http://localhost:4375](http://localhost:4375).** Garder le serveur ouvert. Ajouter son CV et ses offres, puis lancer un agent en mode léger. Arrêter avec Ctrl+C.

**5. Configurer uniquement les connecteurs nécessaires** dans Paramètres, Veille et Agents IA. Voir le [guide complet d'installation, configuration, mise à jour et dépannage](INSTALLATION.md) : port personnalisé, stockage privé, Ollama facultatif, configuration OpenAI opt-in, Outlook, Gmail, IMAP et sources d'emploi.

Pour exécuter les tests :

```sh
npm test
```

Le dépôt contient le code uniquement. Les données restent dans runtime (ou JOBPILOT_DATA). Si le port est déjà utilisé, le diagnostic explique le problème ; ne pas fermer un service inconnu.

### Plan de développement

Le [rapport de reprise et cahier des charges restant](docs/archives/RAPPORT_RESTE_A_FAIRE.md) décrit le périmètre actuel, l'architecture cible, **112 tickets proposés (14 lots)**, les priorités, les critères de réception et les étapes jusqu'à une version distribuable. La [feuille de route historique](docs/archives/ROADMAP.md) est conservée en complément.

**Nouveautés 1.5.0 :** profil professionnel versionné sur PC (compétences 0–5, expériences, diplômes et certifications liés), critères réutilisables en veille, couverture du profil déclaratif distincte de celle du CV source, journal d'activité persistant et préréglages matériels en mode règles. Le dispatch des sept agents actuels est limité à des capacités fixes côté serveur. Voir le [bilan de l'itération](docs/archives/AVANCEMENT_V1_5.md).

**Nouveautés 1.6.0 :** file SQLite persistante à priorité (un agent à la fois, pause, annulation avant démarrage, reprise manuelle), préférences de notifications locales et heures silencieuses, filtres d’activité, brouillons de réponse aux recruteurs avec autorisation d’envoi à usage unique depuis Outlook, consultation facultative des disponibilités des agendas principaux Google/Outlook et rappels locaux d’entretien. Voir le [bilan 1.6](docs/archives/AVANCEMENT_V1_6.md) et le [guide](INSTALLATION.md). Les tâches en attente utilisent le profil courant à leur démarrage. Aucun accès calendrier ni envoi automatique n’est activé par défaut.

**Nouveautés 1.7.0 :** prototype de compagnon web mobile installable sur navigateur compatible, canal HTTPS privé séparé et désactivé par défaut, invitations temporaires confirmées sur PC et appareils révocables. Journal et alertes synchronisés, suivi en lecture, édition versionnée du profil lié et contrôle facultatif de quatre agents locaux. Voir [MOBILE.md](MOBILE.md) et [AVANCEMENT_V1_7.md](docs/archives/AVANCEMENT_V1_7.md). Les tests TLS et API sont réels en environnement de test, pas une recette sur téléphone.

**Nouveautés 2.9.0 :** Centre de pilotage (prise en main, aide, alertes mail, suivi CSV et statistiques), objectif CV configurable sur PC/mobile, benchmark local sans frais ; [20 tickets reçus](docs/archives/AVANCEMENT_V2_9.md), 29/112 au total.

**Nouveautés 2.8.0 :** diagnostic dans Paramètres, démonstration isolée sans clé ni réseau emploi/IA (`npm run demo`, http://localhost:4380), [inventaire des données et limites de sécurité](docs/archives/SECURITE_DONNEES.md) et [registre de clôture](docs/archives/SUIVI_TICKETS.md) des tickets. Toutes les données d'exemple sont fictives.

**Nouveautés 2.7.0 :** lecture HTML explicite en complément du JSON-LD, pagination contrôlée, filtres géographiques franciliens et bilan détaillé par site ; notifications locales et compagnon mobile. Les trois adaptateurs navigateur restent expérimentaux. Voir [le bilan v2.7](docs/archives/AVANCEMENT_V2_7.md).

**Nouveauté 2.6.0 :** agent navigateur local expérimental, sans API de recrutement ni IA obligatoire. Navigue dans les pages publiques autorisées, extrait les fiches JobPosting et applique les critères existants. Voir [le bilan et les limites](docs/archives/AVANCEMENT_V2_6.md).

**Nouveautés 2.5.0 :** surveillance périodique facultative des annonces ouvertes au traitement, avec consentement, fréquence et taille du lot configurables, file SQLite, budget borné et reprise prudente après interruption. Aucun appel IA. Voir [AVANCEMENT_V2_5.md](docs/archives/AVANCEMENT_V2_5.md).

**Nouveautés 2.4.0 :** déduplication conservatrice des références multisources, identifiants ATS stables, conflits d’identification à examiner, pagination Lever jusqu’à trois pages, contrôle par identifiant de la disponibilité (France Travail, Greenhouse, Lever), historique et alertes de retrait présumé, suivi mobile. Aucun appel IA ; aucun site non configuré interrogé. Voir [SOURCES_EMPLOI.md](SOURCES_EMPLOI.md) et [AVANCEMENT_V2_4.md](docs/archives/AVANCEMENT_V2_4.md).

**Nouveautés 2.3.0 :** agent local de comparaison des propositions d’emploi, rémunération brute distincte du TJM HT, critères pondérés, fourchette de compatibilité lorsque des informations manquent, suivi des révisions, brouillons de négociation et rappels, compagnon mobile en lecture seule. Voir [NEGOCIATION.md](NEGOCIATION.md) et [AVANCEMENT_V2_3.md](docs/archives/AVANCEMENT_V2_3.md).

**Nouveautés 2.2.0 :** Interview Coach local : 34 questions originales RH et métiers, préparation liée à une offre, quiz, grilles de relecture, historique versionné, révisions et rappels, permission mobile dédiée. Voir [INTERVIEW.md](INTERVIEW.md) et [AVANCEMENT_V2_2.md](docs/archives/AVANCEMENT_V2_2.md).

**Nouveautés 2.1.0 :** catalogue de 36 programmes multi-métiers, Learning Planner local chiffré selon profil, budget et disponibilité, suivi par révision, rappels d’examens, déclaration d’obtention et suivi mobile dédié. Voir [FORMATION.md](FORMATION.md) et [AVANCEMENT_V2_1.md](docs/archives/AVANCEMENT_V2_1.md).

**Nouveautés 2.0.0 :** planificateur et dossier de candidature local (CV adapté, lettre, réponses explicites, historique), validation de la révision sur PC ou compagnon avec permission dédiée, PDF figé, export privé, déclaration de dépôt et envoi Outlook avec autorisation exacte, prévention des répétitions et état incertain. Voir [APPLICATIONS.md](APPLICATIONS.md) et [AVANCEMENT_V2_0.md](docs/archives/AVANCEMENT_V2_0.md).

**Nouveautés 1.9.0 :** connecteur France Travail OAuth, filtrage explicable, conversions prudentes des durées et salaires déclarés, conservation des références et du suivi lors des réimports. Voir [SOURCES_EMPLOI.md](SOURCES_EMPLOI.md) et [AVANCEMENT_V1_9.md](docs/archives/AVANCEMENT_V1_9.md).

**Nouveautés 1.8.0 :** validation locale des brouillons CV depuis le compagnon, permission dédiée, autorisation unique à durée courte, refus des brouillons obsolètes et du texte modifié. Web Push facultatif, générique, routage persistant par appareil, regroupement, désabonnement/révocation et traitement borné des refus 429 ; provider et chiffrement testés via substituts. Installer le module optionnel et suivre [PUSH.md](PUSH.md), voir [AVANCEMENT_V1_8.md](docs/archives/AVANCEMENT_V1_8.md). Aucun push n'est activé par défaut.

**Extensions non encore disponibles :** builds natifs Android/iOS, recette push réelle, QR et association hors réseau privé, écriture calendrier, automatisation générale des dépôts, isolation complète des agents, mesures GPU et benchmark. Les événements locaux existent pour les étapes actuellement prises en charge. Voir la [spécification détaillée](docs/archives/SPEC_MOBILE_AGENTS.md). Le compagnon web nécessite un hôte actif et authentifié ; le push sera facultatif, le journal durable restera la référence, et aucune exposition du serveur local sur Internet n'est recommandée.

## Ajouter ses données localement

1. Dans **CV & documents**, créer ou sélectionner un profil métier, saisir/coller le texte de son CV ou importer un PDF et relire le texte extrait avant de l'appliquer. Chaque profil garde son propre PDF source.
2. Dans **Offres d’emploi**, ajouter une offre ou importer un CSV (colonnes `title`, `company` obligatoires ; `location`, `category`, `contract`, `experience`, `salary`, `url`, `skills`, `description` facultatives), ou un JSON contenant une liste d’offres ou un objet avec une propriété `jobs`.
3. Les doublons sont rapprochés par identifiants de source ou liens canoniques ; des annonces sans référence commune peuvent subsister. Les offres nouvellement importées commencent à l’état « À étudier ».

Les données restent dans `runtime/`, ignoré par Git. Une sauvegarde JSON est disponible dans Paramètres ; sauvegarder le dossier runtime fermé permet de conserver la base, les documents et les réglages sur le même ordinateur. Ne jamais déposer de fichier personnel dans un commit.

## Fonctionnalités

- Tableau de bord, catalogue avec recherche, filtres, favoris et exports.
- Pipeline : préparation, révisions et validation des dossiers, preuve déclarée ou acceptation Outlook, réponse, entretien, offre, refus et historique.
- Suivi des échéances et relance proposée à J+7 après un envoi enregistré.
- Analyse de mots-clés CV/offre, écarts, preuves issues du CV et brouillons ciblés ; export texte, téléchargement PDF A4 à texte sélectionnable ou impression navigateur.
- Courriels de candidature et relance ; ouverture du portail d’emploi ou du client mail.
- Messagerie : import manuel, classement et rapprochement suggéré, statut modifié uniquement après validation.
- Connexion Outlook réelle et IA générative facultative, nécessitant configuration et consentement.
- Veille Adzuna France : recherche par mots-clés, zone et ancienneté, aperçu, import sélectif ou planifié ; détection de liens d'annonces dans les alertes mail.
- Jusqu'à 20 profils CV indépendants avec comparaison pour chaque offre ; historique des CV ciblés relié à leur profil source.
- Jusqu'à 10 recherches enregistrées, chacune avec ses critères, sa fréquence et son dernier résultat.
- Sélection d'un CV enregistré de la même offre comme pièce jointe PDF, envoi Outlook confirmé et provenance conservée dans l'historique.
- Orchestrateur local : six agents spécialisés, exécutions manuelles et planifiées, journal persistant, classement des offres, propositions CV à valider et suivi des résultats.
- Centre de compétences et certifications : références officielles, mentions dans les annonces, écarts de mots-clés, progression, échéances et budget personnel.

### Veille France Travail

Demander un accès autorisé à l’API Offres d’emploi sur [France Travail IO](https://francetravail.io/). Après acceptation, saisir son identifiant et secret client dans Veille → France Travail, confirmer l’autorisation puis lancer une recherche. Aucun accès n’est fourni par JobPilot. Voir [le guide des sources](SOURCES_EMPLOI.md).

### Veille Adzuna

1. Obtenir un App ID et une App Key sur [Adzuna Developer](https://developer.adzuna.com/), en vérifiant les conditions et quotas du compte. La recherche personnelle est un usage autorisé ; le niveau gratuit est destiné à l'évaluation de l'API.
2. Ouvrir **Veille & recherche** et saisir les deux identifiants, les mots-clés et le lieu. Cliquer sur Rechercher, ouvrir les annonces et sélectionner celles à importer.
3. Créer d'autres recherches (ex. DBA, support, QA, data), chacune avec sa zone, ses mots-clés et sa fréquence. Les identifiants sont communs ; retirer les clés désactive toutes les recherches planifiées.
4. Optionnel : activer la collecte planifiée pour les recherches souhaitées (12 à 168 h, deux pages de 20 résultats au maximum par exécution). Le serveur traite une recherche arrivée à échéance à la fois, chaque minute au maximum. Vérifier le quota global du fournisseur. Une erreur de quota suspend les recherches pendant six heures ; un refus d'accès les suspend pendant une heure. L'automatisation ne fonctionne que lorsque le serveur tourne. Aucune candidature n'est envoyée.

Les résultats sont attribués à Adzuna. Les champs absents restent inconnus et le descriptif API peut être abrégé. Les doublons sont ignorés, sans toucher au suivi existant. Les identifiants ne quittent pas le serveur local, sauf pour la requête HTTPS vers Adzuna. Respecter les [conditions d'utilisation](https://developer.adzuna.com/docs/terms_of_service) et retirer les annonces acquises si les conditions d'accès l'exigent. La clé peut être retirée dans Veille pour stopper la collecte.

Les alertes déjà reçues dans Outlook (ou importées) offrent une autre méthode : ouvrir **Message complet & liens**, puis ajouter les annonces directes reconnues. Les liens ne sont jamais visités par le serveur. Les redirections de tracking ou liens non reconnus restent à ouvrir manuellement. Aucun accès non autorisé aux sites d’emploi.

L'API France Travail requiert une autorisation réservée aux organismes éligibles ; elle n'est pas activée pour un candidat particulier.

### Microsoft Outlook

Créer une inscription d'application compatible avec les comptes Microsoft personnels (ou comptes d'organisation selon le type sélectionné) dans Microsoft Entra, de type client public (mobile et bureau). URI de redirection : `http://localhost:4375/oauth/callback`. Permissions Graph déléguées : `User.Read`, `Mail.Read` ; optionnellement `Mail.Send`.

Renseigner le client ID dans Paramètres, choisir le type de compte et autoriser la connexion Microsoft. Tester la connexion, puis synchroniser depuis Messagerie. L’envoi direct requiert une confirmation explicite. La synchronisation lit jusqu'à trois pages de 100 messages récents de la boîte de réception (option toutes les cinq minutes si le serveur tourne), pas l'intégralité de la boîte. Elle indique les nouveaux messages, les mises à jour et l'atteinte éventuelle de la limite. Elle conserve les associations existantes sur les identifiants stables, rafraîchit les jetons et gère les erreurs temporaires sans rejouer un envoi. Les messages importés manuellement sont conservés à la déconnexion.

Pour joindre un CV, enregistrer d'abord la version ciblée dans l'onglet **CV & analyse** de l'offre, puis la sélectionner dans **Candidater / relancer**. Télécharger le PDF pour le vérifier. À l'envoi confirmé, le serveur génère le PDF à partir de cette version enregistrée et vérifie qu'elle appartient à l'offre. Un fichier manuel peut être joint à la place. Le journal enregistre la version jointe après l'acceptation de l'envoi par Outlook.

### Profils CV

Créer un profil distinct pour chaque famille visée. On peut dupliquer le texte d'un profil existant puis l'adapter sans modifier le CV d'origine. Le profil actif détermine les scores de la liste des offres ; dans une fiche d'offre, les indices de plusieurs profils sont comparés et le candidat choisit explicitement le profil source. Les indices reposent sur les mots-clés communs, pas sur une appréciation réelle du recruteur.

Les anciennes données de la v1.1 sont migrées automatiquement : le profil historique devient « CV principal », son PDF reste associé, ses versions sont reliées au profil principal et la recherche précédente devient la recherche principale. Aucun changement de statut de candidature n'est effectué. Avant toute mise à niveau, fermer l'app et sauvegarder le dossier `runtime/`.

### Import et extraction de PDF

Un PDF exporté par JobPilot v1.2 peut être réimporté et son texte extrait directement sans outil supplémentaire. Les PDF externes nécessitent le moteur local Poppler. Installer une version maintenue de Poppler et vérifier que `pdftotext -v` fonctionne dans PowerShell. Si le binaire n'est pas présent dans le PATH, définir son emplacement exact avant le démarrage :

    $env:JOBPILOT_PDFTOTEXT = "C:\chemin\vers\pdftotext.exe"
    npm start

Dans **CV & documents**, choisir le profil, importer un PDF (3 Mo maximum) et contrôler le texte extrait avant de sélectionner **Utiliser ce texte**. Le PDF reste disponible même si l'extraction échoue. Le moteur ne lit que les 30 premières pages, avec un délai maximal de 15 secondes ; il ne réalise pas d'OCR sur les documents numérisés. Les colonnes et sauts de ligne peuvent nécessiter une correction. Le texte du CV existant n'est jamais remplacé sans validation. Le moteur Poppler est facultatif, local et n'est pas téléchargé automatiquement.

### CV PDF

Dans **CV & documents** ou **CV & analyse** d'une offre, vérifier le texte et cliquer sur Télécharger PDF. Le modèle A4 local, à une colonne, utilise du texte sélectionnable, des titres et une pagination automatique. Aucune donnée n'est envoyée à un service externe pour générer le PDF. Les caractères français et latins courants sont pris en charge ; pour les autres écritures, l'impression navigateur reste disponible. Le CV ciblé conserve chaque ligne source et identifie l'intitulé de l'offre comme objectif, non comme expérience acquise. Vérifier le PDF et les informations avant l'envoi.

### Analyse IA

Le moteur local fonctionne hors connexion. Une clé OpenAI peut être configurée pour une analyse ou rédaction avancée. Les appels API peuvent être facturés ; uniquement le CV et l’offre sélectionnée sont transmis après un consentement individuel ou l'autorisation facultative d'optimisation automatique ci-dessous. Les brouillons exigent une relecture et ne doivent jamais inventer d'expérience, de diplôme ni de compétence.

### Agents et automatisations (v1.4)

Ouvrir **Agents IA**. L'orchestrateur exécute des workflows locaux déterministes et persiste leur état dans SQLite :

| Agent | Effet |
|---|---|
| Job Hunter | Exécute une recherche multisource enregistrée et importe les résultats autorisés, sans doublons. Les recherches déjà planifiées dans Veille passent par le journal des agents. |
| Job Analyst | Classe les offres à étudier, à reprendre ou à préparer selon les mots-clés retrouvés dans le meilleur des profils CV. |
| CV Optimizer | Propose des CV ciblés indépendants, limites configurables et dédoublonnage par empreinte de la source. Il ne modifie pas les CV source. |
| Skills & Certifications | Agrège les compétences des offres en cours et les rapproche du profil actif et du catalogue. |
| Performance Analyst | Compile les candidatures enregistrées, les réponses selon le statut actuel, les relances dues et les statistiques par famille. |

Le bouton **Exécuter le cycle** lance les traitements locaux (analyse, CV, messagerie, compétences et performance). Pour la recherche autonome, activer les recherches planifiées dans **Veille** avec au moins une source configurée. Une recherche et un cycle ne sont pas exécutés simultanément. Activer ensuite le cycle automatique dans Agents (6 à 168 heures). Le serveur doit rester en fonctionnement ; un arrêt du processus suspend les tâches et un run en cours est marqué interrompu au redémarrage.

Les agents créent au plus 1 à 10 nouveaux brouillons par cycle, 100 en attente au maximum, et un indice minimal configurable. Les brouillons sont séparés des versions de CV. Ouvrir une proposition, la corriger et confirmer **Valider comme version CV**. Si les données source ont changé, une relecture explicite est requise. L'approbation enregistre uniquement une version locale ; elle ne dépose ni n'envoie aucune candidature.

**Ancien mode de rédaction OpenAI facultatif (mode léger uniquement) :** configurer OpenAI dans Paramètres. On peut reformuler un brouillon individuellement après consentement, ou autoriser les reformulations automatiques dans Agents IA. Cette seconde option est désactivée par défaut ; elle envoie uniquement le CV source et l'annonce au fournisseur, avec un plafond persistant de 1 à 3 tentatives automatiques par jour. Les appels manuels ne sont pas compris dans ce plafond et tous les appels peuvent être facturés ; ce plafond compte les appels, pas un montant garanti en euros. Les propositions OpenAI sont stockées séparément du brouillon local ; il faut les sélectionner, les relire et les valider. Les agents n'ont pas accès aux mots de passe, aux jetons de messagerie, ni à un outil d'envoi automatique.

Le journal conserve les 250 dernières exécutions (40 affichées) ; il indique les erreurs et les exécutions interrompues. Les indices restent indicatifs et la stratégie de suivi n'établit pas de causalité entre un CV et une réponse. Une analyse approfondie des résultats par version, des entretiens et des formulaires est à développer.

### Centre de compétences et certifications

Ouvrir **Certifications**. Le catalogue initial propose 36 programmes de types distincts, avec liens vers les organismes officiels référencés les 20 et 21 décembre 2026. Le plan de progression local compare écarts, coûts complets, durée et prérequis, selon le budget et la disponibilité. Voir [FORMATION.md](FORMATION.md). ITIL Foundation (Version 5), ISTQB CTFL, Oracle SQL, EDB PostgreSQL, ServiceNow, Microsoft, AWS, HashiCorp, Linux Foundation, Databricks et des attestations de cours Redis en font notamment partie. On peut ajouter ses propres programmes avec leurs mots-clés et liens officiels.

Le tableau distingue :

- **Nom/code cité** : au moins un identifiant ou nom reconnu dans une offre, compte unique par annonce. Une mention n'implique pas que la certification soit obligatoire.
- **Offres liées** : compétences associées au programme retrouvées dans le texte de l'offre.
- **Écarts CV** : annonces associées dont au moins une compétence n'a pas été retrouvée dans le profil actif. Si le CV est vide, la valeur est inconnue.

Le tri utilise cinq points par mention directe et un point par annonce avec écart de compétence. L'absence de mot-clé ne prouve pas l'absence de compétence. Le programme peut être filtré par famille de métier et statut personnel. Les offres sans descriptif complet sont signalées ; les fréquences sont propres à la base locale, pas une statistique nationale.

Le suivi comporte statut, progression, prix vérifié en euros et date de vérification, examen prévu, date d'obtention/expiration et notes. Une certification n'est marquée obtenue qu'après une déclaration explicite avec date. Quelques tarifs publics de référence sont renseignés dans leur devise d'origine ; ils sont indicatifs et peuvent évoluer ou exclure taxes, formation et frais locaux. Le prix personnel en euros est à renseigner après vérification auprès de l'organisme. Aucune inscription ou dépense n'est réalisée par l'application.

## Architecture

- Serveur HTTP natif Node.js 24 + SQLite (`node:sqlite`).
- Client HTML/CSS/JavaScript sans dépendances.
- Architecture mono-utilisateur, écoute localhost, validation Host/Origin et jeton CSRF.
- Secrets chiffrés en AES-256-GCM avec une clé locale. Ils ne sont jamais inclus dans les exports JSON. Le chiffrement ne protège pas contre un accès complet au runtime de la session Windows.

### Vérifications

`npm test` : 137 tests automatisés à la réception 2.9.0 (non exécutés sur 3.0.0-dev) couvrent la base, sécurité CSRF, persistance, migration v1.1, profils CV, PDF, pièces jointes, planification multi-recherche, extraction de liens, nouveaux agents, contrôle de consentement et plafond OpenAI persistant, validation des brouillons, centre de certifications, et rendu simulé des interfaces. La v2.5 ajoute six tests de planification, consentement, budget, persistance, interruption et capacités. La v2.4 avait ajouté onze tests sur les identités, la pagination, les vérifications, la conservation du suivi et les quotas. La v2.3 avait ajouté neuf tests de calcul, validation, versionnage, rappel et limitation de capacités. La v2.2 avait ajouté huit tests de préparation d’entretien, de correction, de révision, d’isolation, de contexte et de contrat, et étend la recette PC et HTTPS/mobile. La v2.1 ajoute neuf tests de planification de formation, coût, isolation, migration, révision, progression et déclaration, ainsi que l’extension des tests UI/HTTPS. La v2.0 ajoute les tests du dossier versionné, des faits, de la permission mobile, de la validation, de l’autorisation d’envoi Outlook simulé, du refus des replays et de la reprise incertaine. La v1.9 ajoute OAuth et pagination France Travail simulés, traçabilité, défauts de données et dédoublonnage conservateur. La v1.8 ajoute contrôles d'approbation CV, routage push, permissions/révocation, refus et états incertains, et test du service worker ; pas d'appel réel push ni module installé dans l'environnement de test. La v1.7 ajoute les tests d'association, scopes, HTTPS avec certificat temporaire vérifié, révocation, conflits PC/mobile et rendu simulé du compagnon. Le scénario TLS est ignoré si OpenSSL est absent. La v1.6 ajoute les tests de file durable, préférences, agenda et envoi contrôlé (fournisseurs simulés). La v1.5 ajoute les tests de profil versionné, références, contexte, événements, diagnostic et reprise de bout en bout. Adzuna, Greenhouse, Outlook, Gmail, IMAP, Ollama et OpenAI sont testés avec des substituts ; les connexions réelles restent à valider avec les identifiants et consentements de l'utilisateur. L'extracteur Poppler externe doit être installé pour les CV externes. La v1.4 ajoute des tables SQLite sans effacer les tables précédentes.

Ce serveur n’est pas conçu pour être exposé directement sur Internet. Les liens source et conditions des offres doivent être vérifiés. Ne pas considérer le score de mots-clés comme une probabilité d’embauche. Les portails externes ne sont pas automatisés et aucun envoi massif n’est effectué.

Voir [ROADMAP.md](docs/archives/ROADMAP.md) pour les prochaines évolutions.

### Sécurité du dialogue et de la messagerie

Voir [les protections, limites et règles de quarantaine](docs/SECURITE_AGENTS_MAIL.md).

### Salle des agents

[Mode opératoire, objectifs, réunions et sécurité](docs/SALLE_AGENTS.md).


### Guetteur et exploitation (incrément dev)

- [Guetteur : publications, carnet et prospection contrôlée](docs/GUETTEUR.md).
- [Runbook PM2, Redis, Docker, Grafana, Kubernetes et trajectoire cloud](docs/EXPLOITATION_CLOUD.md).
- Le mode local Node reste disponible sans IA payante. Les manifests sont destinés à un pilote privé, pas à une exposition Internet.
