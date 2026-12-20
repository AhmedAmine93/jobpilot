# JobPilot

Assistant de recherche d’emploi privé et local : catalogue d’offres, suivi des candidatures, adaptation du CV, relances et messagerie.

**Le dépôt contient uniquement le code source.** Aucun fichier d’offres réel, aucun CV, aucune base ni clé n'est inclus. À la première ouverture, la base est vide.

## Démarrer

Node.js 24+ est requis. Aucune dépendance externe à installer.

    npm start

Ouvrir http://localhost:4375. Sous Windows, double-cliquer sur `Lancer-JobPilot.bat`. Laisser le serveur fonctionner pendant l’utilisation.

    npm test

## Ajouter ses données localement

1. Dans **CV & documents**, saisir ou coller le texte de son CV et enregistrer. Importer le PDF d’origine séparément si souhaité.
2. Dans **Offres d’emploi**, ajouter une offre ou importer un CSV (colonnes `title`, `company` obligatoires ; `location`, `category`, `contract`, `experience`, `salary`, `url`, `skills`, `description` facultatives), ou un JSON contenant une liste d’offres ou un objet avec une propriété `jobs`.
3. Les doublons sont ignorés (URL source ou combinaison entreprise/poste/lieu). Les offres nouvellement importées commencent à l’état « À étudier ».

Les données restent dans `runtime/`, ignoré par Git. Une sauvegarde JSON est disponible dans Paramètres ; sauvegarder le dossier runtime fermé permet de conserver la base, les documents et les réglages sur le même ordinateur. Ne jamais déposer de fichier personnel dans un commit.

## Fonctionnalités

- Tableau de bord, catalogue avec recherche, filtres, favoris et exports.
- Pipeline : préparation, envoi confirmé, réponse, entretien, offre, refus et historique.
- Suivi des échéances et relance proposée à J+7 après un envoi enregistré.
- Analyse de mots-clés CV/offre, écarts, preuves issues du CV et brouillons ciblés ; export texte ou impression PDF.
- Courriels de candidature et relance ; ouverture du portail d’emploi ou du client mail.
- Messagerie : import manuel, classement et rapprochement suggéré, statut modifié uniquement après validation.
- Connexion Outlook réelle et IA générative facultative, nécessitant configuration et consentement.

### Microsoft Outlook

Créer une inscription d'application compatible avec les comptes Microsoft personnels dans Microsoft Entra, de type client public (mobile et bureau). URI de redirection : `http://localhost:4375/oauth/callback`. Permissions Graph déléguées : `User.Read`, `Mail.Read` ; optionnellement `Mail.Send`.

Renseigner le client ID dans Paramètres et autoriser la connexion Microsoft. L’envoi direct requiert une confirmation explicite ; les réponses sont synchronisées par lot de 100 messages récents (option toutes les cinq minutes si le serveur tourne).

### Analyse IA

Le moteur local fonctionne hors connexion. Une clé OpenAI peut être configurée pour une analyse ou rédaction avancée. Les appels API peuvent être facturés ; uniquement le CV et l’offre sélectionnée sont transmis après chaque consentement. Les brouillons exigent une relecture et ne doivent jamais inventer d'expérience, de diplôme ni de compétence.

## Architecture

- Serveur HTTP natif Node.js 24 + SQLite (`node:sqlite`).
- Client HTML/CSS/JavaScript sans dépendances.
- Architecture mono-utilisateur, écoute localhost, validation Host/Origin et jeton CSRF.
- Secrets chiffrés en AES-256-GCM avec une clé locale. Ils ne sont jamais inclus dans les exports JSON. Le chiffrement ne protège pas contre un accès complet au runtime de la session Windows.

Ce serveur n’est pas conçu pour être exposé directement sur Internet. Les liens source et conditions des offres doivent être vérifiés. Ne pas considérer le score de mots-clés comme une probabilité d’embauche. Les portails externes ne sont pas automatisés et aucun envoi massif n’est effectué.

Voir [ROADMAP.md](ROADMAP.md) pour les prochaines évolutions.
