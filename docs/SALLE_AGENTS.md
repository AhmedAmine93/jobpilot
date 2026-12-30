# Salle des agents — V1

## Accès
- Bureau : menu **Salle des agents** dans JobPilot.
- Mobile web : compagnon HTTPS privé associé au profil, permission **Agents (control)**.
- Application Expo Android/iOS : nouvelle vue Salle des agents, même API HTTPS et permission. Les dépendances natives existantes sont inchangées ; les builds et essais sur appareils restent à effectuer.

## Surveillance et objectifs
- Actualisation au premier plan toutes les 2,5 s (web), 3 s (client natif) ; arrêt des requêtes périodiques de la salle en quittant l'écran. Il s'agit d'une vue quasi temps réel, pas d'un transport WebSocket.
- Statuts issus exclusivement de la file de tâches : travail, attente, file suspendue et absence de tâche active. Une pause laisse la tâche en cours finir son travail local, sans nouvelle sortie réseau. Les autres PC associés ne reçoivent plus de tâche pendant une pause ou un arrêt d'urgence ; celle qu'ils ont déjà se termine. Arrêter une tâche : [supervision](SUPERVISION_AGENTS.md).
- Objectifs par profil : analyses de CV sur offres distinctes, brouillons de CV distincts, dossiers distincts acceptés par le fournisseur ou déclarés par le candidat. Une acceptation fournisseur n'est pas une preuve de livraison ; une déclaration n'est pas une preuve de dépôt.
- Valeurs initiales 10/10/10 ; période civile Europe/Paris. Objectifs configurables de 0 à 100. Ce sont des cibles de suivi, pas des instructions d'envoi ni des maxima obligatoires du moteur existant. Les autorisations humaines d'envoi ne changent pas.
- Les échanges internes sont limités à 60/jour au départ, réglables de 0 à 200. Une fois les objectifs atteints ET les tâches locales/distribuées terminées, une revue de pause déterministe est produite au plus une fois par jour, si le budget restant le permet. Aucune conversation fictive en boucle.

## Bus de communication
Les événements métier journalisés, associés à un profil, déclenchent des transmissions typées à destinataire fixe. Exemples : offre découverte → analyste, offre analysée → CV, CV à valider → candidature, mail suspect → reporting. La provenance réelle est conservée (candidat, connecteur ou agent). Lorsqu'un agent métier démarre, il accuse réception de son propre inbox, au plus 30 transmissions. Un accusé ne signifie pas que le CV a été traité ni qu'un dossier a été envoyé. Aucun message libre ne peut exécuter une tâche, accéder à un secret, changer de rôle ou envoyer une candidature. Les rôles sans exécution connectée au bus peuvent garder des notices non lues.

Le serveur conserve les 3 000 messages les plus récents par profil ainsi que les transmissions du jour nécessaires au quota. L'écran montre les 120 derniers. Les messages et réunions sont inclus dans l'export et la suppression du profil. Les sessions mobiles révoquées ne peuvent pas accéder à la salle.

## Convocations et dialogue
Reporting participe à chaque réunion. Un candidat peut convoquer un agent, ou la totalité de l'équipe, poser les commandes autorisées et clôturer la réunion. Chaque participant donne un compte rendu déterministe construit sur les faits enregistrés. Une réunion ne met pas automatiquement en pause les agents ni ne bloque les autres tâches. Les demandes hors contexte sont rejetées avant la lecture des données et ne sont pas conservées. Les réponses et refus utilisent 0 appel OpenAI/Ollama. Les commandes acceptées sont enregistrées sous leur formulation canonique, pas en texte arbitraire. Quotas : 20 questions acceptées/minute, 10 réunions/heure.

## Média et confidentialité
- Avatars originaux stylisés, animation de parole liée à la synthèse réelle, indication d'écoute liée à la dictée réelle.
- Web bureau et compagnon : écoute facultative d'une réponse avec une voix française annoncée locale par le système. Pas de voix distante en secours. Dictée facultative uniquement avec `SpeechRecognition.processLocally=true` et un modèle français déjà disponible ; pas de téléchargement automatique. L'utilisateur doit valider et envoyer le texte transcrit.
- La caméra facultative affiche seulement l'image locale du candidat (vidéo sans son). Elle n'est ni transmise au PC ni analysée ni enregistrée par JobPilot. Arrêt des pistes et de la dictée en quittant la salle, en masquant l'écran ou en fermant la réunion. La politique de permissions du web autorise caméra/micro uniquement à l'origine de JobPilot ; les accès sont déclenchés par une action explicite et restent soumis aux permissions du navigateur.
- La reconnaissance vocale locale est expérimentale et dépend du navigateur/plateforme. Si indisponible, la messagerie reste fonctionnelle. Les tests automatisés couvrent l'API et les droits, pas les périphériques physiques ni les moteurs vocaux.
- Le client natif présente les avatars, les messages et les réunions mais ne propose pas encore de caméra ou de synthèse/dictée.

## Parler à l'équipe
L'appel vocal se fait avec Reporting (écran Reporting, PC et compagnon web) : écoute et voix calculées sur le PC, visage animé, interruption, reprise après coupure. En appel ou par écrit, « réunis l'équipe » ouvre la réunion de cette salle.

## Phase suivante
Visioconférence avec plusieurs agents qui parlent à tour de rôle, partage d'écran, et appel dans l'application native Android/iOS. Ajouter un canal WebSocket authentifié avec reprise de curseur si la charge justifie le remplacement de l'actualisation. Définir un ordonnanceur de quotas journaliers pour les tâches (sans contourner les validations externes), un bus d'inbox pour tous les rôles et un mode de coordination autonome sous budget après objectifs, avec contrôle d'accès OS par processus. La V1 ne réalise pas une conversation libre entre LLM ni une conférence réseau WebRTC.

Références : [Web Speech API — traitement local](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/processLocally), [disponibilité des modèles locaux](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/available_static).
