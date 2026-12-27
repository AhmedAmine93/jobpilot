# JobPilot 2.9.0 — Réception locale de 20 tickets

22 décembre 2026. **29/112 reçus ; 83 encore ouverts.** Les tickets JP sont les entrées du backlog, pas des issues GitHub. Les réceptions de ce lot combinent développements nouveaux et vérification de fonctions existantes.

- Centre de pilotage : onboarding, aide et checklist, qualification des liens d’alertes des boîtes synchronisées, suivi filtrable et CSV, conversion et délais déclaratifs.
- Objectif CV configurable (90 % par défaut) dans le profil PC et compagnon web : un objectif de mots-clés reconnus, jamais une garantie ATS. Acquis manquants et incertains signalés.
- Planificateur : estimation heuristique du temps de préparation, pas un temps mesuré.
- Formation : aucune recommandation de parcours automatique sur une seule annonce sauf objectif personnel explicite.
- Benchmark optionnel du moteur de règles sur données fictives, annulation entre lots, durée et RSS ; résultat indicatif, pas un benchmark LLM/GPU, aucune dépense IA.

## Réceptions et preuves

| Ticket | Preuve |
|---|---|
| JP-001 | Assistant de prise en main du profil initial, choix règles/conserver, checklist et état persistant ; tests/pilotage.test.mjs et API demo. |
| JP-005 | Aide contextuelle sur chaque écran, guide de démarrage et liens de navigation ; tests/pilotage.test.mjs. |
| JP-020 | File locale de liens reconnus issue des aperçus Gmail/Outlook/IMAP, provenance, date, dédoublonnage et qualification réversible ; tests/pilotage.test.mjs (pas de collecte externe réelle). |
| JP-024 | Provenance, première publication, retrait présumé et échéance, incidents réseau non assimilés au retrait ; tests/search-v24.test.mjs et availability-schedule.test.mjs, fournisseurs simulés. |
| JP-031 | Objectif 90 % modifiable PC et compagnon web, couverture source et déclarations séparées, impossibilité ou inconnue affichée ; tests/pilotage.test.mjs et foundation.test.mjs. |
| JP-032 | Dossier/révisions immuables, version approuvée identifiable et récupérable, CV source préservé ; tests/applications.test.mjs. |
| JP-034 | Planification filtrée et priorisée, estimation indicative de préparation, choix conservés dans le dossier, unicité ; tests/applications.test.mjs. |
| JP-035 | Lettre et messages à relire, réponses et qualifications factuelles, pas d’envoi implicite ; tests/core.test.mjs et applications.test.mjs. |
| JP-038 | Preuve déclarée ou acceptation simulée, envoi incertain non rejoué ; tests/applications.test.mjs (aucun dépôt réel automatisé). |
| JP-040 | Filtres métier, entreprise, canal, profil, version, statut et période, export CSV des résultats, historique existant ; tests/pilotage.test.mjs. |
| JP-048 | Conversions et délais sur données déclarées, effectifs, limites statistiques, motifs, groupements canal/profil/mois ; tests/pilotage.test.mjs. |
| JP-051 | Fréquences, mentions directes, écarts explicités et garde contre une formation déduite d’une seule offre ; tests/learning.test.mjs et pilotage.test.mjs. |
| JP-052 | Comparaison coût, durée, modalités et prérequis, dates et incertitudes, filtres prix ; tests/learning.test.mjs. |
| JP-053 | Plan de formation versionné par profil, budgets et temps cumulés, échéances et vérifications ; tests/learning.test.mjs. |
| JP-054 | Quiz originaux, corrections, progression et révisions ; tests/interview.test.mjs. |
| JP-055 | Questions RH/techniques ciblées et plan de révision, feedback indicatif ; tests/interview.test.mjs. |
| JP-056 | Comparaison locale des propositions, conditions et incertitudes, décision humaine ; tests/negotiation.test.mjs. |
| JP-059 | Règles/Ollama/supervision OpenAI explicite, fallback déterministe sans transfert cloud ; tests/hybrid.test.mjs (services simulés). |
| JP-106 | Benchmark optionnel synthétique des règles, borné, annulation et mesures RSS/latence, aucun appel réseau ; tests/pilotage.test.mjs. |
| JP-107 | Quatre préréglages et personnalisé, suggestion CPU/RAM ajustée par benchmark, règles sans modèle ; tests/foundation.test.mjs et pilotage.test.mjs. |

## Recette et limites

`npm run verify` : 137 tests locaux, diagnostic OK pour les prérequis. Les tests ajoutés couvrent les nouvelles fonctions et la recette API de démonstration a été enrichie. Aucune connexion réelle aux sites emploi, aux boîtes mail ou aux modèles payants. Aucun dossier réel ni CV personnel dans ce lot. JP-105 reste partiel (inventaire GPU et runtimes incomplet en dehors des environnements détectables) ; JP-112 reste ouvert (matrice matérielle/OS), ainsi que les réceptions externes, les builds mobiles natifs et les tests physiques. Le moteur de règles et les mesures de suivi ne garantissent pas des résultats de recrutement.

Prochain lot : stockage et restauration sécurisés, export/purge, durcissement, contrôle des portails et industrialisation.
