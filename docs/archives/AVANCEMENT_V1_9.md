# JobPilot 1.9.0 — Recherche France Travail et critères explicables

21 décembre 2026 · Branche dev · Exécution locale individuelle

## Livré

- Adaptateur France Travail v2 : configuration séparée et consentement d'accès, OAuth client_credentials, jeton temporaire en mémoire, deux pages de 50 maximum, traitement des réponses vides, renouvellement unique sur 401, pause 429, messages bornés sans secrets. Sources combinables (Adzuna, Greenhouse/Lever) et planification conservée si un autre connecteur est actif.
- Normalisation des champs connus (intitulé, entreprise, publication, contrat, expérience, compétences et rémunération explicitement annoncée), lien France Travail et lien d'origine quand présent. Région IDF et codes départementaux, recherche textuelle de ville partielle.
- Filtres : preuve de sélection par critère (valeur, seuil, état), durée en mois, salaire mensuel annualisé, date de publication distincte d'actualisation, gestion stricte ou permissive des données inconnues ; avertissements par source même sans résultat.
- Dédoublonnage après filtrage par identifiant de source/lien canonique. Deux offres de même intitulé restent distinctes sans preuve d'identité ; doublons rapprochés à l'import sans écraser le suivi. Liens de provenance visibles.
- Guide [SOURCES_EMPLOI.md](../../SOURCES_EMPLOI.md) : installation, autorisations, quotas, matrice des modes d'accès et limites des sources.

## Backlog (112 tickets)

Les 4 tickets reçus sur le périmètre prototype local restent JP-076, JP-089, JP-091, JP-093. Les 32 tickets partiels de v1.8 restent partiels. JP-018 (registre initial), JP-019 (nouveau connecteur), JP-023 (filtres explicables), JP-024 (source/date/provenance) passent à **partiel**, pas à reçu : recette fournisseurs réelle, couverture des sources, séniorité/distance/horaires, disponibilité et republications restent à traiter. 
**4 reçus, 108 ouverts dont 36 partiels (72 autres ouverts).**

## Recette et limites

Node.js 24 : **65 tests réussis** (58 précédents, 7 nouveaux). Tests de mapping, OAuth/pagination/cache, 401/204/429, erreurs épurées, ville/IDF, critères explicables, identités et provenance, résilience multi-source. Les scénarios API locaux couvrent la confirmation d'accès, les clés fictives chiffrées, leur absence du bootstrap/backup, continuité de planification et préservation de l'état lors d'un doublon. Le rendu de Veille reste testé par DOM simulé.

Aucun accès France Travail réel n'a été testé et aucun identifiant réel d'API, CV, offre réelle, base locale ou clé n'est publié. L'API est à accès restreint, soumis à autorisation ; la mise en service doit être vérifiée par un utilisateur disposant des droits. Les autres portails restent accessibles par les méthodes existantes, non exhaustives. La source et le résultat d'un critère sont des indications, pas une preuve d'éligibilité définitive. Les données privées restent propres à l'installation individuelle ; pas de serveur multi-utilisateur ni publication publique du dépôt.

## Suite

1. Candidatures assistées : dossier versionné, validation des actes externes et preuve de dépôt.
2. Connecteurs réels autorisés et alertes à qualifier, extension navigateur déclenchée par le candidat.
3. Recommandations de formations/certifications par métier et écarts, objectifs mesurables.
4. Recette mobile réelle et ergonomie native, durcissement et sauvegarde/restauration chiffrée, benchmarks des configurations modestes.
