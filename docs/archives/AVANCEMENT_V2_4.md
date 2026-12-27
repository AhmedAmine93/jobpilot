# JobPilot 2.4.0 — Identité et disponibilité multisource

21 décembre 2026 · Installation locale individuelle

## Périmètre livré

- Identifiants de tableaux ATS structurés (Greenhouse, Lever global et EU), indépendants du libellé de l'entreprise ; déduplication prudente par références et liens, refus des fusions ambiguës, rapport de conflits et conservation du suivi existant. L'ajout manuel retourne la fiche existante lorsqu'une correspondance non ambiguë est trouvée.
- Recherche Lever paginée (trois pages maximum, 100 résultats par page du fournisseur). Pannes de pages et résultats partiels signalés ; prise en compte des dates de première publication Greenhouse quand fournies.
- Contrôle explicite de la disponibilité par identifiant France Travail, Greenhouse et Lever configurés. Toute URL non couverte reste non vérifiée. Aucune conclusion de retrait à partir d'une recherche vide, d'une erreur ou d'une réponse incohérente. Lot jusqu'à cinq annonces / huit contrôles logiques distants.
- Cache de références dans le lot et pause ATS partagée de recherche et vérification sur 429, Retry-After pris en compte ; les autres sources continuent. L'agent Hunter ne peut appeler que les capacités de recherche et vérification, pas envoyer de message ni déposer un dossier.
- Nouvelle observation lors de la veille serveur ; historique des contrôles, journal, alertes et écran PC, affichage de disponibilité et date dans le compagnon PWA. Statut de candidature non modifié ; aucune suppression ni archivage automatique.
- Guide [SOURCES_EMPLOI.md](../../SOURCES_EMPLOI.md). Graphify utilisé avec index synchronisé sur la version 2.3 (cf38752) pour rechercher les points d'intégration et tests.

## Backlog consolidé

JP-018, JP-019 et JP-024 étaient déjà partiels : améliorés sans les déclarer intégralement reçus. JP-056 reste partiel. **112 tickets : 4 reçus sur périmètre local/prototype, 108 ouverts dont 49 partiels (59 autres ouverts).**

## Recette et limites

109 tests automatisés (98 historiques + 11 nouveaux) ; tests de fournisseurs simulés, API locale, HTTPS mobile et interfaces simulées enrichis. Pas de clé ni de donnée réelle dans les fixtures. Aucun appel IA. La vérification de détail nécessite une action explicitement confirmée sur le PC ; la veille planifiée enregistre seulement les observations positives. Les dates, retraits présumés, limites de couverture ne sont pas des garanties. Aucun compte réel, fournisseur réel ou téléphone physique testé. Pas d'adaptateur automatisé supplémentaire pour les portails fermés, pas de soumission de candidature.

## Suite

Étendre les accès de recherche autorisés et les vérifications périodiques via la file persistante, puis l'import assisté des pièces et des réponses aux formulaires ATS, les preuves de dépôt, la recette OAuth/IMAP réelle et les applications natives.
