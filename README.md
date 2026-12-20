# JobPilot

Assistant de recherche d’emploi privé et local : catalogue d’offres, suivi des candidatures, adaptation du CV, relances et messagerie.

**Le dépôt contient uniquement le code source.** Aucun fichier d’offres réel, aucun CV, aucune base ni clé n'est inclus. À la première ouverture, la base est vide.

## Démarrer

Node.js 24+ est requis. Le serveur et le générateur PDF fonctionnent sans dépendances npm. Pour extraire le texte d'un PDF externe, installer facultativement Poppler (`pdftotext`).

    npm start

Ouvrir http://localhost:4375. Sous Windows, double-cliquer sur `Lancer-JobPilot.bat`. Laisser le serveur fonctionner pendant l’utilisation.

    npm test

## Ajouter ses données localement

1. Dans **CV & documents**, créer ou sélectionner un profil métier, saisir/coller le texte de son CV ou importer un PDF et relire le texte extrait avant de l'appliquer. Chaque profil garde son propre PDF source.
2. Dans **Offres d’emploi**, ajouter une offre ou importer un CSV (colonnes `title`, `company` obligatoires ; `location`, `category`, `contract`, `experience`, `salary`, `url`, `skills`, `description` facultatives), ou un JSON contenant une liste d’offres ou un objet avec une propriété `jobs`.
3. Les doublons sont ignorés (URL source ou combinaison entreprise/poste/lieu). Les offres nouvellement importées commencent à l’état « À étudier ».

Les données restent dans `runtime/`, ignoré par Git. Une sauvegarde JSON est disponible dans Paramètres ; sauvegarder le dossier runtime fermé permet de conserver la base, les documents et les réglages sur le même ordinateur. Ne jamais déposer de fichier personnel dans un commit.

## Fonctionnalités

- Tableau de bord, catalogue avec recherche, filtres, favoris et exports.
- Pipeline : préparation, envoi confirmé, réponse, entretien, offre, refus et historique.
- Suivi des échéances et relance proposée à J+7 après un envoi enregistré.
- Analyse de mots-clés CV/offre, écarts, preuves issues du CV et brouillons ciblés ; export texte, téléchargement PDF A4 à texte sélectionnable ou impression navigateur.
- Courriels de candidature et relance ; ouverture du portail d’emploi ou du client mail.
- Messagerie : import manuel, classement et rapprochement suggéré, statut modifié uniquement après validation.
- Connexion Outlook réelle et IA générative facultative, nécessitant configuration et consentement.
- Veille Adzuna France : recherche par mots-clés, zone et ancienneté, aperçu, import sélectif ou planifié ; détection de liens d'annonces dans les alertes mail.
- Jusqu'à 20 profils CV indépendants avec comparaison pour chaque offre ; historique des CV ciblés relié à leur profil source.
- Jusqu'à 10 recherches enregistrées, chacune avec ses critères, sa fréquence et son dernier résultat.
- Sélection d'un CV enregistré de la même offre comme pièce jointe PDF, envoi Outlook confirmé et provenance conservée dans l'historique.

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

Le moteur local fonctionne hors connexion. Une clé OpenAI peut être configurée pour une analyse ou rédaction avancée. Les appels API peuvent être facturés ; uniquement le CV et l’offre sélectionnée sont transmis après chaque consentement. Les brouillons exigent une relecture et ne doivent jamais inventer d'expérience, de diplôme ni de compétence.

## Architecture

- Serveur HTTP natif Node.js 24 + SQLite (`node:sqlite`).
- Client HTML/CSS/JavaScript sans dépendances.
- Architecture mono-utilisateur, écoute localhost, validation Host/Origin et jeton CSRF.
- Secrets chiffrés en AES-256-GCM avec une clé locale. Ils ne sont jamais inclus dans les exports JSON. Le chiffrement ne protège pas contre un accès complet au runtime de la session Windows.

### Vérifications 1.2

`npm test` : 16 tests automatisés couvrent la base, sécurité CSRF, persistance, migration v1.1, profils CV, PDF multipage et extraction native, associations de versions et pièces jointes, planification multi-recherche, extraction de liens, recherche Adzuna simulée, pagination/erreurs Outlook simulées, et rendu des vues principales. L'extracteur Poppler externe est simulé dans les tests ; son exécutable doit être installé pour la validation sur des CV externes. Les services externes restent à valider avec les identifiants et consentements réels de l'utilisateur.

Ce serveur n’est pas conçu pour être exposé directement sur Internet. Les liens source et conditions des offres doivent être vérifiés. Ne pas considérer le score de mots-clés comme une probabilité d’embauche. Les portails externes ne sont pas automatisés et aucun envoi massif n’est effectué.

Voir [ROADMAP.md](ROADMAP.md) pour les prochaines évolutions.
