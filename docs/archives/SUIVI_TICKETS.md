# Registre de réception — JobPilot 3.1.0-dev

23 décembre 2026 · 312 tickets documentaires. [Cahier des charges V5 — 312 tickets](../../CAHIER_DES_CHARGES_V5.md) est le référentiel courant. Les identifiants JP ne sont pas des numéros d'issues GitHub.

**29 reçus historiquement / 69 incréments à recetter / 14 préparés / 40 contrôles de sécurité ouverts / 30 campagnes de qualification non exécutées / 15 travaux reporting ouverts / 5 campagnes reporting non exécutées / 40 travaux Career OS ouverts / 10 campagnes Career OS non exécutées / 50 travaux V5 ouverts / 10 campagnes V5 non exécutées.** 283 restent à recevoir. Voir [répartition par agent](../../PLAN_AGENTS_LOCAUX_V5.md) et [CSV](../../BACKLOG_V5.csv). Voir [lot 3.1.0-dev](AVANCEMENT_V3_1_DEV.md). Aucune recette nouvelle n'est déclarée. Les preuves ci-dessous restent historiques et les anciens critères demeurent applicables.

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

| JP-001 | 2.9.0 | Assistant de prise en main du profil initial, choix règles/conserver, checklist et état persistant ; tests/pilotage.test.mjs et API demo. |
| JP-005 | 2.9.0 | Aide contextuelle sur chaque écran, guide de démarrage et liens de navigation ; tests/pilotage.test.mjs. |
| JP-020 | 2.9.0 | File locale de liens reconnus issue des aperçus Gmail/Outlook/IMAP, provenance, date, dédoublonnage et qualification réversible ; tests/pilotage.test.mjs (pas de collecte externe réelle). |
| JP-024 | 2.9.0 | Provenance, première publication, retrait présumé et échéance, incidents réseau non assimilés au retrait ; tests/search-v24.test.mjs et availability-schedule.test.mjs, fournisseurs simulés. |
| JP-031 | 2.9.0 | Objectif 90 % modifiable PC et compagnon web, couverture source et déclarations séparées, impossibilité ou inconnue affichée ; tests/pilotage.test.mjs et foundation.test.mjs. |
| JP-032 | 2.9.0 | Dossier/révisions immuables, version approuvée identifiable et récupérable, CV source préservé ; tests/applications.test.mjs. |
| JP-034 | 2.9.0 | Planification filtrée et priorisée, estimation indicative de préparation, choix conservés dans le dossier, unicité ; tests/applications.test.mjs. |
| JP-035 | 2.9.0 | Lettre et messages à relire, réponses et qualifications factuelles, pas d’envoi implicite ; tests/core.test.mjs et applications.test.mjs. |
| JP-038 | 2.9.0 | Preuve déclarée ou acceptation simulée, envoi incertain non rejoué ; tests/applications.test.mjs (aucun dépôt réel automatisé). |
| JP-040 | 2.9.0 | Filtres métier, entreprise, canal, profil, version, statut et période, export CSV des résultats, historique existant ; tests/pilotage.test.mjs. |
| JP-048 | 2.9.0 | Conversions et délais sur données déclarées, effectifs, limites statistiques, motifs, groupements canal/profil/mois ; tests/pilotage.test.mjs. |
| JP-051 | 2.9.0 | Fréquences, mentions directes, écarts explicités et garde contre une formation déduite d’une seule offre ; tests/learning.test.mjs et pilotage.test.mjs. |
| JP-052 | 2.9.0 | Comparaison coût, durée, modalités et prérequis, dates et incertitudes, filtres prix ; tests/learning.test.mjs. |
| JP-053 | 2.9.0 | Plan de formation versionné par profil, budgets et temps cumulés, échéances et vérifications ; tests/learning.test.mjs. |
| JP-054 | 2.9.0 | Quiz originaux, corrections, progression et révisions ; tests/interview.test.mjs. |
| JP-055 | 2.9.0 | Questions RH/techniques ciblées et plan de révision, feedback indicatif ; tests/interview.test.mjs. |
| JP-056 | 2.9.0 | Comparaison locale des propositions, conditions et incertitudes, décision humaine ; tests/negotiation.test.mjs. |
| JP-059 | 2.9.0 | Règles/Ollama/supervision OpenAI explicite, fallback déterministe sans transfert cloud ; tests/hybrid.test.mjs (services simulés). |
| JP-106 | 2.9.0 | Benchmark optionnel synthétique des règles, borné, annulation et mesures RSS/latence, aucun appel réseau ; tests/pilotage.test.mjs. |
| JP-107 | 2.9.0 | Quatre préréglages et personnalisé, suggestion CPU/RAM ajustée par benchmark, règles sans modèle ; tests/foundation.test.mjs et pilotage.test.mjs. |

## Lot de développement 3.0.0-dev — non recetté

[40 tickets et limites détaillés](AVANCEMENT_V3_0_DEV.md).

## Lot de développement 3.1.0-dev — non recetté

[43 tickets repris, code et limites exactes](AVANCEMENT_V3_1_DEV.md).

La prochaine étape est la [réception et préparation bêta](RELEASE_PREPARATION.md), en particulier les accès réels, l'isolation, le mobile physique et les mesures. Pas de fusion main avant accord et validation.
