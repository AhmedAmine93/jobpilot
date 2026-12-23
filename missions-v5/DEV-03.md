# Mission DEV-03 — Recherche, critères et offres

**13 tickets · lots C AR · 23 décembre 2026**

Lire [plan agents](../PLAN_AGENTS_LOCAUX_V5.md), [cahier des charges](../CAHIER_DES_CHARGES_V5.md) et [AGENTS.md](../AGENTS.md). 

Zone proposée : lib/browser-search.mjs, lib/browser-dom.mjs, lib/sources.mjs, lib/france-travail.mjs, lib/criteria.mjs, lib/job-identity.mjs, lib/offer-health.mjs.

Livrables : adaptateurs de navigation, filtre et anti-arnaque ; orientation/évaluation avec DEV-08.

Commencer par les prérequis et les P0 de la première vague disponible. Les statuts sont ceux du référentiel ; vérifier les preuves historiques et ne pas modifier main. Aucun test applicatif exécuté par cette spécification.

| ID | Vague | Prérequis | Priorité | Travail / campagne | Critère de réception | Qualification liée | État |
|---|---|---|---|---|---|---|---|
| JP-017 | 2 | G1 | P0 | Valider Adzuna, Greenhouse et Lever avec accès réels autorisés | Chaque adaptateur passe recherche, pagination/limites, panne et dédoublonnage | — | Préparé 3.1-dev ; validation requise |
| JP-018 | 2 | G1 | P1 | Registre de sources françaises et matrice API/alertes/import/conditions (France Travail, APEC, portails, sites sectoriels) | Chaque source a une méthode d'accès légitime et un statut vérifié, aucune couverture mensongère | — | Code livré — à recetter |
| JP-019 | 2 | G1 | P1 | Nouveaux adaptateurs officiellement accessibles selon autorisations | Interface commune, contrats de test, quotas et messages d'indisponibilité | — | Code 3.1-dev à recetter |
| JP-020 | 2 | G1 | P1 | Collecte des alertes emploi multi-fournisseurs et file de liens à qualifier | Extraction des liens, source et date, sans cliquer automatiquement ni créer des offres inventées | — | Reçu local |
| JP-021 | 2 | G1 | P1 | Extension navigateur à action explicite pour importer l'annonce affichée | Import du contenu accessible à l'utilisateur, prévisualisation, refus si portail non autorisé | — | Code livré — à recetter |
| JP-022 | 2 | G1 | P1 | Import Excel, HTML/Markdown autorisés et CSV enrichi | Mapping des colonnes, validation de fichiers, récupération des URL, rapport des doublons | — | Code livré — à recetter |
| JP-023 | 2 | G1 | P1 | Filtres métier, expérience, séniorité, distance, salaire, horaires, contrat, remote et inconnues | Résultats explicables, tests de cas ambigus et données manquantes | — | Code livré — à recetter |
| JP-024 | 2 | G1 | P1 | Enrichissement, contrôle de disponibilité, dates et republications (partiel v2.5) | Conservation de la provenance et de l'historique, annonces périmées signalées | — | Reçu local |
| JP-258 | 3 | G2; C/L/AG/AJ | P1 | Agent Mobilité | Comparer zones et temps de trajet selon paramètres et source autorisée ou estimation clairement signalée, télétravail et accessibilité ; adresse précise facultative, pas de suivi géographique permanent. | — | Ouvert — à implémenter |
| JP-259 | 3 | G2; C/L/AG/AJ | P1 | Agent Orientation | Étendre moteur de passerelles JP-221 aux métiers voisins, expliquer compétences transférables et preuves, respecter contraintes et choix utilisateur. | — | Ouvert — à implémenter |
| JP-260 | 3 | G2; C/L/AG/AJ | P1 | Agent Évaluation des compétences | Tests gradués par métier, exercices isolés, niveau estimé et incertitude, résultats inspectables ; ne pas transformer un score en diplôme ni gonfler CV. | — | Ouvert — à implémenter |
| JP-261 | 3 | G2; C/L/AG/AJ | P0 | Agent Anti-arnaque — tri explicable | Signaler domaine incohérent, demande de paiement, documents sensibles prématurés, urgence et incohérences ; source et motif, score indicatif, aucune accusation certaine sans preuve. | — | Ouvert — à implémenter |
| JP-262 | 3 | G2; C/L/AG/AJ | P0 | Protection d'une candidature risquée | Suspendre dossier signalé selon politique, expliquer à l'utilisateur, confirmer résolution ; blocage des transmissions de données sensibles ; ni contact ni enquête intrusive. | — | Ouvert — à implémenter |

Remettre une fiche de preuve par JP et une PR ciblée vers dev après revue. Si module ou environnement indisponible : documenter le blocage, sans fausse réception.


## Extension V5.1

- JP-313 (P0) — Collecte navigateur des publications publiques : Adaptateurs par plateforme, recherche de publications et pages carrières; respect accès autorisé, arrêt sur CAPTCHA/login et limites; aucune extraction privée. État : Ouvert — à implémenter.
- JP-314 (P1) — Détection des offres déguisées : Classifier les publications, garder preuve et provenance, dédoublonner, gérer ambiguïté et contenu obsolète. État : Ouvert — à recetter.
- JP-315 (P1) — Veille des cabinets et chasseurs : Explorer sources publiques autorisées; identifier organisation et rôle professionnel sans enrichissement de données privées. État : Ouvert — à implémenter.
- JP-316 (P1) — RSS/Atom et planification : Collecter flux opt-in avec plafonds, DNS public épinglé, pas de redirection ni DTD; pause, journal et reprise. État : Ouvert — à recetter.
