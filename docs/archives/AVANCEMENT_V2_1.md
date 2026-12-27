# JobPilot 2.1.0 — Formations et certifications multi-métiers

21 décembre 2026 · Branche dev · Exécution locale individuelle

## Périmètre livré

- Catalogue de 36 références (22 nouvelles) avec type, organisme, lien officiel, compétences, conditions d'accès, données datées quand disponibles ; filtres et saisie des coûts complets, temps et conditions.
- Agent Skills / Learning Planner local : analyse des compétences observées, objectifs explicites, recommandations triées selon couverture marginale, budget et temps cumulés ; sépare inconnues, qualifications déclarées détenues ou expirées et programmes non retenus. Aucun appel IA.
- Suivi isolé par profil, migration du suivi historique vers le profil principal, révisions et confirmation avant conservation ; historique et signalement des données modifiées, sauvegarde privée enrichie.
- Déclaration d'obtention réelle puis copie explicite dans le profil sans inventer des compétences. Rappels d'examen typés dans le journal et intégrés aux alertes existantes.
- Menu Formation du compagnon avec permission dédiée ; lecture du plan du profil associé et édition limitée du pourcentage de progression. Contrôles de révision et d'autorisation.
- Guide [FORMATION.md](../../FORMATION.md), [AGENTS.md](../../AGENTS.md) (contexte minimal et Graphify facultatif).

## Backlog consolidé

Les 4 tickets reçus local/prototype (JP-076, JP-089, JP-091, JP-093) et les 42 tickets partiels précédents restent. JP-050, JP-051, JP-052 et JP-053 passent à **partiel** : restent notamment l'import de preuves réelles, la vérification dynamique des conditions et données de marché, les formations externes, les échéances et une recette réelle des parcours.

**112 tickets : 4 reçus, 108 ouverts dont 46 partiels (62 autres ouverts).**

## Recette et limites

81 tests automatisés (72 précédents + 9 nouveaux), avec extensions des scénarios PC, mobile et HTTPS. Le catalogue est initial, les prix et temps incomplets sont exclus du budget ; les disponibilités, coûts locaux et prérequis doivent être vérifiés. L'agent ne s'inscrit pas à une formation et ne certifie pas l'obtention. Les tests de rendu utilisent un DOM simulé ; aucun test sur smartphone physique, aucune inscription externe. Le push et les fournisseurs réels restent non testés sur compte utilisateur. Pas de donnée personnelle dans le code ou les fixtures.

## Priorités suivantes

1. JP-054 et JP-055 : quiz originaux, entraînement et coach d'entretien ciblé par offre, correction et progression.
2. Connecteurs réels autorisés, saisie assistée sur ATS, preuves et suivi des candidatures.
3. Builds Android/iOS, recette physique, installation, sécurité, restauration et benchmarks matériels.
