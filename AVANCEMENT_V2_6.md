# JobPilot 2.6.0 — Premier agent navigateur local

Le choix produit est désormais la navigation web locale comme canal principal à développer, et non la dépendance aux API de recrutement. Les intégrations existantes restent disponibles en option. Ce lot est expérimental et ne constitue pas une validation des trois sites.

## Livré

- Catalogue de trois adaptateurs de pages publiques : HelloWork, France Travail (espace candidat) et Welcome to the Jungle. URL de recherche et chemins de fiches bornés ; les URLs sont des hypothèses d'adaptation à vérifier en conditions réelles.
- Playwright/Chromium facultatif, un contexte éphémère par site, aucune session du navigateur personnel ni identifiants de recrutement.
- Recherche via pages web et liens, analyse du DOM et des métadonnées JobPosting, filtrage local des mots-clés/lieux, puis critères existants (publication, expérience, salaire, contrat, télétravail, inconnues).
- Veille : sélection explicite des sites autorisés, choix de désactiver toutes les API de recherche ; le mode navigateur seul fonctionne sans clé de recherche, sans Ollama ni OpenAI. Compatibilité avec les recherches enregistrées et la planification existante.
- Réutilisation de la déduplication, de l'import contrôlé et du journal des agents. Recherche manuelle : l'utilisateur choisit les annonces à importer ; recherche planifiée/hunter autorisée : import existant et événement d'offre enregistrée.
- Budget par site : deux pages de liste, dix fiches, 60 secondes de navigation environ ; délai entre visites, robots.txt conservateur, abandon sur blocage, contrôle d'accès ou quota. Pas de connexion, CAPTCHA, dépôt de candidature ni navigation vers un hôte arbitraire.
- Pas de soumission de formulaire ; GET/HEAD uniquement, pas de requêtes tierces, de WebSocket ni de redirection automatique. Certaines applications JavaScript ne fonctionneront pas avec ces restrictions.

## Démarrer

```bash
npm run setup:browser
npm run doctor
npm start
```

Dans Veille & recherche → Agent navigateur local, sélectionner les sites dont l'usage automatisé est autorisé, confirmer, laisser les API décochées et enregistrer. Choisir ensuite mots-clés, lieu et critères de recherche puis Rechercher. Le mode est global, partagé par les recherches enregistrées ; aucun site n'est sélectionné automatiquement. Les configurations API historiques restent inchangées tant que ce réglage n'est pas enregistré.

## Recette et limites

- 121 tests Node automatisés, dont six nouveaux tests du navigateur avec fixtures ; tests API/UI enrichis.
- Diagnostic local OK ; le scénario supplémentaire `npm run test:browser` utilise Chromium et trois pages fictives sans réseau. Il n'a pas pu s'exécuter ici : le binaire Chromium système n'est pas présent. Le module Playwright est facultatif et son installation complète reste à vérifier sur la machine utilisateur.
- Aucun test réseau réel sur les sites, aucune promesse de couverture ou de correspondance avec tous les résultats. Les recherches localisées sont conservatrices (texte du lieu dans les données structurées), pas de géocodage. Seuls les JobPosting explicites sont importables ; certains sites peuvent ne fournir aucune donnée ou interdire la collecte.
- Consentement de l'utilisateur ne remplace ni les règles des sites ni les permissions requises. En cas de refus, utiliser la navigation manuelle.
- La surveillance d'annonces par références API configurées (2.5) reste une fonctionnalité indépendante, facultative et non modifiée.
- Suites : validation réelle autorisée, adaptateurs de rendu/DOM par portail, navigation visible et reprise humaine, meilleure pagination, filtrage géographique, notifications détaillées par source et dépôt de candidature assisté avec validation.

JP-018, JP-019, JP-021, JP-023, JP-024 restent ouverts ; aucun ticket complet supplémentaire n'est déclaré reçu.
