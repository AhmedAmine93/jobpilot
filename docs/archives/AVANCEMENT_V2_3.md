# JobPilot 2.3.0 — Agent Négociation

21 décembre 2026 · Installation locale individuelle

## Périmètre livré

- Comparaison locale des propositions reçues (saisie déclarative) liées facultativement à une annonce suivie. Historique indépendant du statut de candidature.
- Préférences par profil, poids réglables, compatibilité sous forme d'intervalle et couverture des données. Revenu salarié brut, variable, TJM et CA freelance HT explicitement séparés.
- Brouillons de questions et négociation sur critères déclarés, validation de préparation locale, historique et signalement d'obsolescence. Aucun accès d'agent à l'envoi/acceptation.
- Journal typé, rappels dédupliqués, sauvegarde locale. Interface PC et API mobile HTTPS en lecture seule avec scope dédié.
- Guide [NEGOCIATION.md](../../NEGOCIATION.md). Graphify a servi à la recherche des points d'intégration et tests de la version 2.2 (index de référence c9339ad) ; pas de mesure chiffrée des économies de tokens.

## Backlog

JP-056 devient **partiel** : comparaison et préparation locale implémentées ; restent import assisté de propositions, analyse documentaire, benchmarks facultatifs de marché, validation réelle et interactions avancées.

**112 tickets : 4 reçus sur périmètre local/prototype, 108 ouverts dont 49 partiels (59 autres ouverts).**

## Recette et limites

98 tests automatisés (89 historiques + 9 nouveaux), scénarios web simulés et intégration HTTPS enrichis. Aucun appareil physique ni fournisseur réel testé par cet incrément. Aucun appel IA nécessaire. Les propositions sont des données déclarées ; les calculs ne constituent ni un avis juridique ni un conseil fiscal.

## Suite

Extension des connecteurs et candidatures assistées autorisées, recette réelle OAuth/IMAP, gestion des pièces et preuve externe, installation multiplateforme et applications natives.
