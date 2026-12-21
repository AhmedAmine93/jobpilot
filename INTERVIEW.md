# Interview Coach — JobPilot 2.2

L'agent Interview Coach exécute ses calculs sur le PC, sans OpenAI, Ollama ni fournisseur externe. Il n'envoie aucun message et ne change ni CV, ni profil, ni candidature.

## Préparer une séance sur PC

1. Choisir le profil professionnel cible ; renseigner des compétences et niveaux réels.
2. Ouvrir **Interview Coach** dans le menu, ou depuis la fiche d'une annonce avec **Préparer un entretien**. Sélectionner l'offre ou l'entraînement général, la famille de métier, le mode RH, technique/métier ou mixte, et de 2 à 12 questions souhaitées.
3. Les 34 questions originales couvrent les 13 familles de métier et la préparation RH : informatique/support, SQL, développement, data, QA, hôtellerie, finance, commerce, logistique, RH, social et industrie notamment. Le moteur priorise les mots-clés reconnus dans l'annonce, le métier choisi et les compétences déclarées à renforcer. En entraînement général il peut utiliser les objectifs du profil. Le nombre retenu peut être inférieur au nombre demandé : pas d'invention de questions à partir d'une annonce.
4. Répondre aux quiz et situations. Les choix des quiz sont mélangés par séance. Avant la réponse, le corrigé n'est pas transmis par l'API ; ensuite, l'explication est disponible. Les réponses libres sont relues à l'aide de repères de mots-clés et d'une grille visible : **ce n'est ni une évaluation sémantique fiable, ni une note de compétence ou une prédiction d'embauche**. Les exemples sont des pistes à adapter à des faits réels et non un historique du candidat.
5. Les réponses sont enregistrées par question (sans écrasement), avec contrôle de révision. La séance peut être reprise sur PC ou compagnon. Si le profil ou les données pertinentes de l'annonce ont changé, l'écran avertit ; on peut terminer la séance historique ou en créer une nouvelle. Le bilan distingue le nombre de quiz justes des repères de relecture des scénarios. Une révision cible les points non couverts de la séance précédente ; le rappel est prévu 24 h après une séance avec un point à revoir, sinon 72 h.
6. Dans **Activité & notifications**, les créations, réponses, fins de séances et échéances de révision sont journalisées. Selon les préférences et la disponibilité du PC, les notifications locales sont proposées ; les alertes de révision sont dédupliquées, et seules les dernières séances par profil/métier sont prises en compte. Le compteur de quiz n'est pas un indice ATS.

## Compagnon Android/iOS

Le module **Entretiens** est accessible aux appareils associés possédant la permission facultative **Entraînement aux entretiens**. Révoquer et réassocier un appareil existant pour lui accorder cette permission. Le compagnon voit uniquement les séances de son profil, permet de reprendre et enregistrer une réponse, et affiche la correction. Les nouvelles séances et révisions sont préparées sur le PC. Vérifications de permission, révision et CSRF ; aucun accès à la messagerie, aucun dépôt et aucune modification du profil depuis ces routes. Le PC doit rester accessible par le réseau privé et HTTPS. Ce compagnon est une PWA, pas un build natif.

## Confidentialité et limitations

Les séances persistent dans SQLite, identifiants de profil, instantanés des questions et réponses compris ; elles sont incluses dans le backup privé. Le catalogue ne stocke aucune donnée réelle. Ne pas saisir de secrets, de données personnelles de tiers ou de documents confidentiels dans les réponses et ne jamais mettre le backup sur Git. Maximum de 100 séances par profil dans cette version, sans suppression automatique. Les API mobiles ne sont pas mises en cache.

Ni appel rémunéré ni changement d'état de candidature. Il s'agit d'une banque initiale de questions textuelles ; pas de reconnaissance vocale, de chronomètre d'entretien, d'analyse sémantique par modèle, de questions propriétaires de certification ni de validation pédagogique externe. Les exercices sont fictifs, les retours ne garantissent pas la réussite à un entretien.

## Tests

`npm test` : tests de la banque originale, de la pertinence et des limites, du mélange/correctif, de l'isolation, absence de corrigé caché transmis, version et rejeu, invalidation de contexte, révision, rappels, contrat d'agent, tests PC/mobile simulés et intégration HTTPS. Aucun test de smartphone physique.
