# Feuille de route JobPilot

> Voir le [rapport de reprise actualisé v2.8.0](RAPPORT_RESTE_A_FAIRE.md) pour le backlog consolidé de 112 tickets, les critères de réception et l'ordre des versions. Cette feuille de route conserve les étapes historiques. Consulter le [registre de réception](SUIVI_TICKETS.md) pour les 9 tickets reçus et les 103 tickets ouverts.

**Priorité revue :** agents de navigation locale sur pages de recrutement autorisées ; les APIs existantes deviennent des sources facultatives. Premier lot expérimental [v2.6](AVANCEMENT_V2_6.md), enrichi par [v2.7](AVANCEMENT_V2_7.md) ; validation réelle, couverture et candidatures assistées à suivre.

## P0 — Utilisation quotidienne fiable

- [x] Outlook : sélection du type de compte, test de connexion, OAuth PKCE, pagination bornée, identifiants immuables, rafraîchissement et reprise limitée des lectures, conservation des imports manuels.
- [x] Export de CV PDF A4 local et multipage avec texte sélectionnable ; conservation intégrale du texte source dans la version ciblée.

- [ ] Connexion Outlook et Gmail : OAuth, tests réels en lecture, révocation, erreurs de jeton, autorisation distincte des envois.
- [ ] Import Excel et Markdown avec récupération des hyperliens, dédoublonnage prudent, validation et aperçu avant import.
- [x] Profils métiers multiples, profil actif, comparaison des CV par offre et attribution des versions.
- [x] Import PDF par profil, extraction native des exports v1.2 et intégration du moteur externe Poppler, aperçu avant remplacement.
- [ ] Valider Poppler sur de vrais PDF externes, ajout d'OCR et gestion des mises en page complexes.
- [ ] Vérification de la présence du descriptif, de la disponibilité et du lien source ; horodatage du dernier contrôle.
- [ ] Édition de chaque annonce, correction des données, archivage réversible.
- [ ] Sauvegarde/restauration chiffrée, migrations SQLite et validation des sauvegardes.
- [ ] Notifications locales d’échéances, suivi des erreurs, tests d’intégration de bout en bout.

## P1 — Recherche assistée et veille

- [x] Connecteur Adzuna France (identifiants privés, 1–2 pages par recherche, import sélectif, planification, dédoublonnage, erreurs de quota).
- [x] Détection de liens d'offres dans les alertes de messagerie, ajout après validation du titre et de l'entreprise.
- [x] Plusieurs recherches enregistrées par famille et planification indépendante, quotas et pause collective.
- [x] Orchestrateur v1.3, Job Hunter connecté à la veille existante, Job Analyst, CV Optimizer, Skills & Certifications et Performance Analyst ; exécutions journalisées.
- [x] Brouillons de CV indépendants avec révision explicite et dédoublonnage, optimisation OpenAI facultative avec consentement et plafond journalier persistant.
- [x] Centre de compétences et certifications : 14 programmes documentés, mise en relation avec les annonces, suivi du prix, examen, obtention et progression.
- [ ] Agent opportunités : filtres d'expérience et rémunération détaillés, diversification des sources et critères de recherche.
- [ ] Assistant de préparation aux certifications : plan d'étude, quiz, échéances et notifications.
- [ ] Filtres expérience et salaire vérifiés, historique détaillé et notifications de veille.

- [x] Adaptateur France Travail (OAuth, recherche paginée et provenance) et traces des filtres ; tests simulés.
- [ ] Valider l’accès réel France Travail ; compléter les autres sources autorisées et les filtres de distance.
- [ ] Collecte planifiée avec quotas et cache ; enrichissement du descriptif et détection de republications.
- [ ] File de priorités explicable selon besoins, salaire, compétences prouvées, conditions et historique.
- [ ] Un agent de veille propose les nouvelles offres ; un agent d’analyse prépare les recommandations ; un agent de suivi détecte les réponses.
- [ ] Prospection ciblée : entreprises, contacts publics professionnels et candidatures spontanées pertinentes.

## P1 — Dossiers de candidature

- [x] Dossier local par offre : planificateur, profil source, CV, lettre, réponses, révisions, validation PC/compagnon, PDF figé et preuve déclarée ; envoi Outlook contrôlé et état incertain (tests simulés).
- [ ] Extension ATS autorisée, dépôt externe prouvé, autres canaux de messagerie, recette réelle et portefeuille de pièces.

- [ ] CV personnalisé réellement restructuré : modèle ATS, CV par famille, versions DOCX/PDF éditables ; comparaison avant/après et preuves du CV source.
- [ ] Lettre, message LinkedIn, courriel, questions de formulaire et préparation à l'entretien adaptés à l'annonce.
- [ ] Détection des prérequis manquants et plan de montée en compétences / certifications.
- [ ] Assistant navigateur de préremplissage des champs autorisés ; revue finale par le candidat. Respect des règles de chaque portail, aucune tentative de contourner CAPTCHA ou limitation.
- [x] Choix d'un CV cible enregistré pour joindre un PDF à un envoi Outlook confirmé, version utilisée et événement d'envoi enregistrés.
- [ ] Journal complet des dépôts sur portails externes, preuve de dépôt et traçabilité des autres pièces jointes.

## P2 — Assistant de suivi

- [ ] Rapprochement des messages, threads, accusés, demandes de pièces, entretiens, refus et offres, avec validation des associations ambiguës.
- [ ] Calendrier des entretiens ; rappels et propositions de créneaux, préparation aux échanges techniques et RH.
- [ ] Brouillons de réponse et de relance selon l’historique ; contrôle des destinataires et envois toujours validés.
- [ ] Statistiques par famille, entreprise, canal, version CV et délai de réponse ; mesure de conversion et retour sur stratégie.
- [ ] Préparation des négociations salariales et comparaison des conditions à partir des offres reçues.

## P3 — Architecture et distribution

- [ ] Découpage backend en modules services/repos/connecteurs/tests ; API documentée OpenAPI et types.
- [ ] Évolution de l'orchestrateur SQLite vers des workers isolés et durables (PostgreSQL/Redis selon les besoins), supervision et intégration de modèles locaux.
- [ ] Pipeline de test local (puis CI si le quota GitHub Actions le permet), tests UI réels, gestion des erreurs et audit de sécurité.
- [ ] Webapp installable ou application desktop, tâche de synchronisation maîtrisée, notifications système, mode hors ligne.
- [ ] Si besoin multi-appareils : authentification, stockage dédié et chiffré, séparation des comptes, sauvegardes et journal d’accès.

## Principe

Automatiser la recherche, la collecte autorisée, la qualification, les brouillons, les préparations et les rappels. Laisser au candidat le contrôle des informations factuelles, des autorisations, des pièces transmises et du dépôt ou de l’envoi final. Ne jamais versionner les données personnelles.


## Lot v1.4 : distribution individuelle et agents hybrides

- [x] Mode léger sans modèle, Ollama local, détection des modèles, taille de contexte et cadence bornées.
- [x] Superviseur OpenAI facultatif : données agrégées uniquement, 1 tentative/jour, priorité et quantité bornées, repli local.
- [x] Journal de tentatives et de tokens déclarés pour Ollama/superviseur ; aucun basculement cloud automatique.
- [x] Recherche Adzuna + tableaux publics Greenhouse/Lever, filtres enregistrés expérience/contrat/salaire/télétravail, politique des données inconnues.
- [x] Gmail OAuth en lecture seule et IMAP TLS optionnel ; séparation des comptes Outlook, Gmail et IMAP ; Mail Analyst local.
- [x] Objectif de couverture et certificats existants ; catégories non IT, compétences explicites.
- [ ] Tests sur comptes réels Gmail/Outlook/IMAP, Adzuna, Lever/Greenhouse, modèles Ollama CPU/GPU.
- [ ] Envoi Gmail avec pièce jointe et consentement distinct ; SMTP sécurisé selon fournisseur ; OAuth/IMAP personnalisé, multi-comptes et synchronisation incrémentale.
- [ ] Gestion de connecteurs de sources supplémentaires selon contrats/API (APEC, sites sectoriels) et recette réelle France Travail, collecte d'alertes avec validation, extension navigateur pour importer l'annonce affichée à la demande.
- [ ] Candidature assistée sur formulaires ATS autorisés, détection de doublons, validation avant dépôt, preuve du dépôt.
- [ ] Agent entretien (questions, préparation et simulation), Agent formations (catalogues plus larges, prix et prérequis actualisés).
- [ ] File persistante Redis/PostgreSQL et agents distribués sur plusieurs PC ; authentification des workers, reprise, observabilité.
- [ ] Installateur natif signé, démarrage optionnel en arrière-plan, benchmark machines modestes, tests de sécurité et accessibilité.
- [ ] Licence choisie par le propriétaire, politique de confidentialité et procédure de support avant le lancement public sur LinkedIn.

## Lot v1.4.1 — Documentation et démarrage

- [x] Guide d'installation pour un PC neuf (Git ou ZIP, Windows/macOS/Linux, port et dossier de données).
- [x] Diagnostic local `npm run doctor` et contrôle avant lancement Windows.
- [x] Première utilisation, configuration facultative des fournisseurs, arrêt, sauvegarde, mise à jour et dépannage.
- [x] Rapport consolidé avec 72 tickets proposés et critères de réception.
- [x] 34 tests automatisés réussis dans l'environnement de développement Windows.
- [ ] Confirmer l'installation sur machines propres Windows/macOS/Linux, ainsi que les connexions réelles autorisées.

## Extension du cahier des charges — compagnon mobile, profil, contexte et matériel

- [x] Spécification et 40 tickets supplémentaires (lots J à N) intégrés au rapport : [SPEC_MOBILE_AGENTS.md](SPEC_MOBILE_AGENTS.md).
- [ ] Lot J : événements métier durables et préférences, notification à chaque étape choisie, erreurs et reprise.
- [ ] Lot K : Android/iOS, association sécurisée, synchronisation, push facultatif et validations mobiles.
- [ ] Lot L : profil candidat partagé PC/mobile, compétences et niveaux, expériences, diplômes et certifications associés, preuves et versionnage.
- [ ] Lot M : contrats spécialisés, contexte minimal, permissions, quotas et contrôle des actes.
- [ ] Lot N : préréglages selon matériel, modèle partagé, benchmarks réels et aucun repli cloud implicite.

Les cinq lots complètent les précédents ; leur documentation ne constitue pas un développement fonctionnel. Un hôte actif est nécessaire pour les agents locaux. À cette étape de documentation, la version logicielle 1.4.1 restait inchangée.

## Version 1.5.0 — socle local (21 décembre 2026)

- [x] Profil candidat, relations structurées, version et gestion des conflits sur PC (JP-089, JP-091).
- [x] Profil de recherche dérivé, classement et certifications tenant compte des compétences déclarées.
- [x] Journal local avec événements typés, outbox, curseurs, lecture et interface.
- [x] Dispatch des rôles et premier diagnostic/préréglages locaux.
- [x] 41 tests : 34 historiques + 7 nouveaux, sans fournisseur externe.
- [ ] Étendre l'outbox au compagnon mobile, les contrats à toutes les opérations et les profils aux preuves/imports structurés ; tester les PC réels.

[Bilan détaillé et tickets restant ouverts](AVANCEMENT_V1_5.md). Les cases décrivent les livrables de l'incrément, pas la clôture de tous les tickets des lots.

## Version 2.1 — Formation multi-métiers

Voir [AVANCEMENT_V2_1.md](AVANCEMENT_V2_1.md). Prochaine priorité : JP-054/055 (quiz originaux et coaching entretien).

## Version 2.2 — Interview Coach local

Voir [AVANCEMENT_V2_2.md](AVANCEMENT_V2_2.md). JP-056 partiellement livré en v2.3 : comparaison, brouillons et rappels locaux, consultation mobile. Voir [AVANCEMENT_V2_3.md](AVANCEMENT_V2_3.md). 

## Version 2.4 — Disponibilité des annonces et identité multisource

- [x] Vérification explicite par identifiant des offres France Travail, Greenhouse et Lever configurés, statut de disponibilité séparé du suivi, historique et journal. Pagination Lever bornée et conservation de résultats partiels.
- [x] Déduplication conservatrice, rapprochements ambigus à examiner et conservation des identifiants/source ATS.
- [x] Vérifications exactes périodiques facultatives dans la file des agents (v2.5).
- [ ] Nouveaux connecteurs autorisés, revue réelle des fournisseurs et candidatures assistées sur les portails.

Voir [AVANCEMENT_V2_4.md](AVANCEMENT_V2_4.md). JP-018/019/024 restent partiels.

## Version 2.5 — Surveillance locale

Voir [AVANCEMENT_V2_5.md](AVANCEMENT_V2_5.md). JP-024 et JP-103 restent partiels. Priorité suivante : réponses aux formulaires ATS et pièces justificatives locales, avec validation avant transmission.
