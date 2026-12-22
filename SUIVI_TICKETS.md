# Registre de réception — JobPilot 2.8.0

22 décembre 2026 · 112 tickets. Le [backlog complet](RAPPORT_RESTE_A_FAIRE.md#4-backlog-proposé--112-tickets) donne l'état et le critère de chaque ticket.

**9 reçus / 103 ouverts (48 partiels, 55 autres).** Réception locale ou sur prototype web, pas une réception multiplateforme ni une validation des services externes. Les identifiants JP sont ceux du backlog, pas des numéros d'issues GitHub.

| Lot | Reçus | Partiels | Autres ouverts |
|---|---:|---:|---:|
| A | 2 | 0 | 6 |
| B | 1 | 0 | 7 |
| C | 0 | 4 | 4 |
| D | 0 | 0 | 8 |
| E | 0 | 6 | 2 |
| F | 0 | 2 | 6 |
| G | 0 | 7 | 1 |
| H | 0 | 1 | 7 |
| I | 1 | 0 | 7 |
| J | 2 | 6 | 0 |
| K | 0 | 7 | 1 |
| L | 3 | 4 | 1 |
| M | 0 | 6 | 2 |
| N | 0 | 5 | 3 |

## Réceptions

| Ticket | Version de réception | Preuve et portée |
|---|---|---|
| JP-002 | 2.8.0 | Diagnostic partagé CLI/UI ; tests doctor, API demo et DOM settings ; port déjà à l'écoute correctement identifié ; recommandations sans identifiants |
| JP-004 | 2.8.0 | `npm run demo` ; scénario tests/demo.test.mjs : CV, offres et mail fictifs, recherche/lecture hors ligne, connexions/envois bloqués, isolement, arrêt et relance |
| JP-009 | 2.8.0 | [Inventaire technique](SECURITE_DONNEES.md) : stockage, rétention, flux, permissions et menaces ; contrôles/correctifs suivis séparément |
| JP-065 | 2.8.0 | `npm run verify` : suite automatique de 130 tests locaux, API, migrations et pannes simulées ; recette réelle et matrice OS séparées |
| JP-076 | 1.5–1.6 | Centre d'activité local, filtre et pagination ; [bilan 1.6](AVANCEMENT_V1_6.md) |
| JP-077 | 2.8.0 | Tests/operations.test, tests/mobile-v18.test : types masqués, journal conservé, important/résumé, horaires silencieux, transport simulé ; test physique de livraison séparé (JP-080/087) |
| JP-089 | 1.5 | Schéma et migration de profil local, tests de profils ; [bilan 1.5](AVANCEMENT_V1_5.md) |
| JP-091 | 1.5 | Relations et qualifications structurées, tests du profil ; [bilan 1.5](AVANCEMENT_V1_5.md) |
| JP-093 | 1.7–1.8 | Édition prototype web mobile, révision et conflits ; [bilan 1.8](AVANCEMENT_V1_8.md) |

## À traiter ensuite

P0 : JP-001 (onboarding), JP-011 (sauvegarde/restauration chiffrée), JP-012 (export/suppression), JP-013 (durcissement), JP-069 (CI et recette release) ; ne pas fermer les JP-017/041/066/087 sans essais réels. Les travaux navigateur restent prioritaires mais partiels jusqu'à validation des sites autorisés et de Chromium.
