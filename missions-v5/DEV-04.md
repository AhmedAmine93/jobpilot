# Mission DEV-04 — Profil, CV, candidatures

**24 tickets · lots D E L · 23 décembre 2026**

Lire [plan agents](../PLAN_AGENTS_LOCAUX_V5.md), [cahier des charges](../CAHIER_DES_CHARGES_V5.md) et [AGENTS.md](../AGENTS.md). 

Zone proposée : lib/candidate-profile.mjs, lib/application-docs.mjs, lib/applications.mjs, lib/cv-pdf.mjs, lib/pdf-text.mjs, lib/office-docs.mjs, public/application-pages.mjs.

Livrables : dossiers versionnés, preuve, score et validation.

Commencer par les prérequis et les P0 de la première vague disponible. Les statuts sont ceux du référentiel ; vérifier les preuves historiques et ne pas modifier main. Aucun test applicatif exécuté par cette spécification.

| ID | Vague | Prérequis | Priorité | Travail / campagne | Critère de réception | Qualification liée | État |
|---|---|---|---|---|---|---|---|
| JP-025 | 2 | G1 | P1 | Import DOCX, PDF/image OCR local et extraction de mise en page | Scénarios de CV à colonnes, scans, CV simples, extraction relue avant remplacement | — | Code livré — à recetter |
| JP-026 | 2 | G1 | P1 | Profil candidat structuré : expériences, dates, compétences, langues, diplômes et certifications | Chaque élément peut être justifié, édité et absent d'un dossier si non pertinent | — | Code livré — à recetter |
| JP-027 | 2 | G1 | P1 | Moteur de compatibilité explicable multi-métiers : prérequis obligatoires / préférés, synonymes, équivalences | Distingue correspondances, écarts et inconnues sans surévaluer les compétences | — | Code livré — à recetter |
| JP-028 | 2 | G1 | P1 | Agent de réécriture locale structurée et contrôle des faits | Chaque affirmation proposée est reliée au CV source ou signalée comme à confirmer | — | Code livré — à recetter |
| JP-029 | 2 | G1 | P1 | CV ATS sobre, modèles configurables, 1–2 pages selon profil | Texte sélectionnable, lecture machine et visuelle vérifiées, accents et dates corrects | — | Code livré — à recetter |
| JP-030 | 2 | G1 | P1 | Export DOCX et PDF éditables selon format, aperçu et comparaison avant/après | Version de dossier exportée correctement, CV initial conservé | — | Code livré — à recetter |
| JP-031 | 2 | G1 | P1 | Objectif de couverture configurable et suggestions de progression | 90 % comme objectif de mots-clés reconnus, impossibilité affichée si prérequis manquants | — | Reçu local |
| JP-032 | 2 | G1 | P1 | Historique, validation de différences, lien version CV / offre / candidature | Toute version envoyée est identifiable et récupérable ; modification sans écraser la source | — | Reçu local |
| JP-033 | 2 | G1; C/D/L contrats | P1 | Dossier complet et pièces : CV, lettre, portfolio, liens, réponses usuelles | Contrôle d'exactitude et de consentement avant export ou transmission | — | Code livré — à recetter |
| JP-034 | 2 | G1; C/D/L contrats | P1 | Agent Application Planner : sélection, priorités et estimation du travail restant | File raisonnée, pas de dépôts en double, choix de l'utilisateur conservés | — | Reçu local |
| JP-035 | 2 | G1; C/D/L contrats | P1 | Lettre et messages personnalisés, sans inventer des informations | Brouillons vérifiables par rapport à l'offre et au parcours réel | — | Reçu local |
| JP-036 | 2 | G1; C/D/L contrats | P1 | Extension de préremplissage des champs autorisés des formulaires ATS | Détection des champs, revue de toutes les valeurs par le candidat | — | Code livré — à recetter |
| JP-037 | 2 | G1; C/D/L contrats | P0 | Garde-fous de dépôt : confirmation, quota, identité, CAPTCHA et interdictions de portail | Aucune action externe sensible sans autorisation, aucun contournement de restriction | — | Code livré — à recetter |
| JP-038 | 2 | G1; C/D/L contrats | P1 | Gestion des erreurs de dépôt, preuves et accusés de réception | Statut « incertain » si aucune preuve ; pas de doublon après relance | — | Reçu local |
| JP-039 | 2 | G1; C/D/L contrats | P1 | Candidatures spontanées ciblées via canaux professionnels permis | Liste justifiée, brouillon et choix de destinataire validés, anti-spam | — | Code livré — à recetter |
| JP-040 | 2 | G1; C/D/L contrats | P1 | Pipeline complet et historique des actions, export du suivi | Filtres par métier, date, canal, organisme, version CV et statut | — | Reçu local |
| JP-089 | 1 | G0 | P0 | Schéma SQLite, migrations, profils et cibles de recherche versionnés | Aucun écrasement du CV source ; profils et versions isolés, migration testée | — | Reçu local |
| JP-090 | 1 | G0 | P1 | Référentiel de compétences multi-métiers, alias, catégories et niveaux 0 à 5 | Compétence libre et référentielle ; niveau inconnu distinct de zéro ; échelle expliquée | — | Code livré — à recetter |
| JP-091 | 1 | G0 | P1 | Relations compétences, expériences, diplômes, certifications et preuves | Associations n:m éditables ; certif visée/expirée distincte d'obtenue ; dates cohérentes | — | Reçu local |
| JP-092 | 1 | G0 | P0 | Parcours de saisie PC, import CV et confirmation des faits | L'utilisateur corrige et valide extraction, compétences et preuves avant usage des agents | — | Code livré — à recetter |
| JP-093 | 1 | G0 | P1 | Saisie/édition mobile, contrôle de version et conflits | Modifications concurrentes PC/mobile signalées sans écrasement silencieux | — | Reçu local |
| JP-094 | 1 | G0 | P1 | Hunter, Analyst, CV et Formation lisent critères, niveaux et faits pertinents | Deux profils distincts produisent recherches et synthèses spécifiques ; écarts et inconnus visibles | — | Code livré — à recetter |
| JP-095 | 1 | G0 | P0 | Instantanés par tâche, recalcul ciblé et invalidation des dossiers obsolètes | Changement de profil entraîne analyses obsolètes et revalidation d'actes affectés | — | Code livré — à recetter |
| JP-096 | 1 | G0 | P0 | Export, correction, suppression et validation du profil | Aucune fuite entre profils ; export privé, suppression et intégrité des relations testées | — | Code livré — à recetter |

Remettre une fiche de preuve par JP et une PR ciblée vers dev après revue. Si module ou environnement indisponible : documenter le blocage, sans fausse réception.


## Extension V5.1

- JP-321 (P1) — Candidature spontanée contextualisée : Brouillon lié au profil et aux preuves, version CV exacte, revue humaine. État : Ouvert — à implémenter.
- JP-330 (P0) — Décision candidatant et justification : Score compatible avec politique candidat; motifs, seuils, abstention et validation avant acte externe. État : Ouvert — à implémenter.
