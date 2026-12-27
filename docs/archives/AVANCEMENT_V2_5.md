# JobPilot 2.5.0 — Surveillance périodique locale

21 décembre 2026 · Installation individuelle

- Surveillance désactivée par défaut, autorisation explicite et paramètres versionnés dans Veille.
- Intervalle de 6 à 168 heures, maximum de 1 à 5 annonces et 8 contrôles logiques par cycle, références configurées uniquement ; annonces à traiter les moins récemment vérifiées prioritaires.
- Rôle dédié à la vérification, file SQLite, déduplication des tâches, pause, arrêt entre références sur retrait du consentement ou modification des paramètres ; reprise prudente après interruption, sans rattrapage de cycles manqués.
- Historique, notifications et lecture mobile existants. Aucun envoi, dépôt, modification du statut de candidature ni appel à un modèle local ou distant.
- Graphify utilisé sur l'index synchronisé de la 2.4 (a820634).

## Recette et limites

115 tests automatisés (109 historiques + 6 nouveaux). Réseau fournisseur simulé, aucun téléphone physique ni compte réel utilisé. Le PC doit rester allumé, le prochain cycle est une échéance minimale et dépend de la file et de la disponibilité des références. Les quotas externes restent applicables. Aucune garantie de coût du service de développement ChatGPT. Voir [SOURCES_EMPLOI.md](../../SOURCES_EMPLOI.md).

## Backlog

112 tickets : 4 reçus sur périmètre local/prototype, 108 ouverts dont 49 partiels (59 autres ouverts). JP-024 et JP-103 restent partiels ; élargissement des sources, recette réelle et industrialisation nécessaires. Prochaine priorité : réponses aux formulaires ATS, pièces locales et preuve de dépôt.
