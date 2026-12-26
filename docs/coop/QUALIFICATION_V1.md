# Qualification des 113 tickets V1

Travail du 26/12/2026, PR #32. Point de départ : 113 tickets V1 dont le code existait peut-être, mais sans preuve reliée. Chaque critère a été relu, puis rapproché d'un essai qui existe et qui passe. Quand il n'y en avait pas, l'essai a été écrit. Données fictives, aucun appel payant, aucun envoi réel.

| Catégorie | Tickets | Statut dans le registre |
|---|---|---|
| Déjà développés, critères maintenant testés | 69 | réalisé et testé, réception attendue |
| Réceptions historiques revalidées | 23 | réalisé et testé, réception attendue |
| Partiels, le manque est nommé | 5 | partiel |
| Décision d'architecture à prendre | 7 | en attente de décision |
| Besoin d'un compte, d'un appareil ou d'une personne | 9 | bloqué |

« Testé » veut dire : par un essai automatique que j'ai écrit et lancé. Ce n'est ni ta réception, ni une relecture indépendante.

> **Suite, même jour.** Les décisions demandées plus bas sont prises : sept tickets partent en V2 ([ADR 0009](../adr/0009-perimetre-gele-v1.md)) et les partiels sont terminés ou réduits à une action extérieure. Le bilan à jour est dans le [rapport de livraison](RAPPORT_LIVRAISON_V1.md).

## Ce que la qualification a trouvé

Écrire les essais a fait sortir de vrais défauts. Tous sont corrigés et gardés par un essai.

| Défaut | Effet pour toi | Essai |
|---|---|---|
| Point de reprise périmé chez Gmail ou Outlook | Après une longue absence, la lecture échouait à chaque fois | `recette-messagerie` (JP-042) |
| Deux tables récentes oubliées à la suppression d'un profil | Cabinets suivis et pages carrières restaient dans la base | `recette-carnet` (JP-012/096/331) |
| Export d'un profil avec un carnet illisible | Les contacts sortaient chiffrés, inutilisables ailleurs | `recette-carnet` (JP-319) |
| « Non requis » lu comme « requis » | Une compétence facultative apparaissait en écart obligatoire | `recette-candidat` (JP-027) |
| « Malheureusement, je dois décaler l'entretien » classé en refus | Un entretien reporté semblait perdu | `recette-messagerie` (JP-075) |
| Node trop ancien, ou chiffrement impossible à l'installation | L'application démarrait quand même, en clair | `recette-carnet` (JP-123) |

## Ce qui manquait vraiment

Ajouté dans ce lot :

- **JP-030** : comparaison ligne à ligne entre le CV ciblé et le CV source.
- **JP-319** : corriger, effacer et exporter un contact du carnet. Une opposition survit à l'effacement.
- **JP-085** : chaque alerte du téléphone ouvre l'écran de l'élément qu'elle annonce.
- **JP-314** : une publication de plus de soixante jours passe « à revoir » au lieu d'être annoncée comme une piste.

Toujours absent, et non commencé :

- PostgreSQL et tout ce qui en dépend : JPC-002 à 005, JPC-008.
- File critique dans Redis : JPC-006, et la fin de JP-333.
- Loki pour centraliser les journaux : JPC-007.
- Zones de données brut, propre, signaux et jeux de données : JPC-009.

## Décisions à prendre

| Ticket | Question | Mon avis |
|---|---|---|
| JPC-002 à 005, JPC-008 | PostgreSQL avant ou après la V1 ? | Après. SQLite est chiffré, sauvegardé, restauré et tient 10 000 offres. La migration touche toute la base et n'apporte rien à un utilisateur seul. |
| JPC-006 | Confier une file critique à Redis ? | Non en V1. La file SQLite survit déjà aux coupures, et Redis deviendrait obligatoire sur un petit PC. |
| JPC-007 | Ajouter Loki ? | Optionnel, avec le profil Docker. Utile pour ton portfolio d'exploitation, pas pour l'usage. |
| JPC-009 | Zones de données séparées ? | Avec PostgreSQL, quand il y aura assez de résultats réels pour entraîner un modèle. |

Tant que ces quatre points ne sont pas tranchés, ces tickets restent ouverts.

## Besoin de toi ou d'un tiers

| Ticket | Sujet | Déjà fait | Ce qui manque |
|---|---|---|---|
| JP-016 | Politique de confidentialité, consentements versionnés et procédures de révocation | recette-consentements (JP-145) : accord versionné, retrait immédiat | Relecture juridique de la notice avant publication |
| JP-017 | Valider Adzuna, Greenhouse et Lever avec accès réels autorisés | search-v19, search-v24, connectors : recherche, pagination, quota, panne et doublons simulés | Clés Adzuna et accès réels autorisés d’Ahmed |
| JP-041 | Recette Gmail OAuth, Microsoft Graph et IMAP sur comptes de test | hybrid (OAuth, PKCE), connectors, recette-messagerie : tout simulé | Comptes de test Gmail, Outlook et IMAP d’Ahmed |
| JP-060 | Profilage des PC modestes : CPU, mémoire, latence, contexte, concurrence | npm run benchmark ; benchmark:desktop ; benchmark:matrix ; mesures sur un serveur 2 cœurs seulement | Mesures sur les PC d’Ahmed, dont un modeste |
| JP-071 | Licence choisie par le propriétaire, conditions d'utilisation, documentation et support | docs/DEPENDANCES.md : 1 321 licences permissives, code auditable | Choix de la licence par Ahmed, puis conditions d’utilisation |
| JP-072 | Bêta fermée, retours utilisateurs, correction des blocages et dossier de lancement LinkedIn | docs/RECETTE_COMPLETE.md | Bêta avec de vraies personnes, puis dossier LinkedIn |
| JP-087 | Push Android FCM et iOS APNs avec permissions et enregistrement des appareils | mobile-v18 : chiffrement, réessais et révocation simulés | Projets FCM et APNs, téléphones réels |
| JP-088 | Builds signés Android/iOS, bêta, publication et guide d'association | mobile-natif.yml : paquets construits, non signés | Comptes développeur, clés de signature, magasins |
| JPC-013 | Porte de sécurité avant toute action réelle | Tous les contrôles P0 ont un essai (MATRICE_CONTROLES) ; envois toujours bloqués par défaut | Revue indépendante avant toute action réelle |

## Partiels

| Ticket | Sujet | Prouvé | Manque |
|---|---|---|---|
| JP-018 | Registre de sources françaises et matrice API/alertes/import/conditions (France Travail, APEC, portails, sites sectoriels) | recette-collecte (JP-018) : méthode et état de chaque source, aucune annoncée validée | Conditions d’utilisation de chaque portail à confirmer à la date de publication |
| JP-333 | Redis et évolution du broker | recette-pilotage-local (JP-333) ; ops-runtime ; file SQLite avec reprise (recette-jp176) | File Redis durable : dépend de JPC-005 et JPC-006 |
| JPC-007 | Observabilité et procédures RUN | recette-journaux ; scripts/test-supervision.mjs ; infra-check.yml ; docs/RUNBOOKS.md | Loki absent : centraliser les journaux ou garder ceux de Docker et PM2 |
| JPC-014 | Recette UI Web + mobile et design original | test:desktop, test:mobile, audit axe | Essai sur téléphone réel et avec un lecteur d’écran |
| JPC-016 | CI Windows, packaging et rollback | CI Windows, macOS et Linux ; recette-mises-a-jour ; recette-livraison ; SBOM, CodeQL, Gitleaks, Trivy | Signature officielle, protection des branches, PC Windows neuf |

## Décision d'architecture

| Ticket | Sujet | Existant | À décider |
|---|---|---|---|
| JPC-002 | Abstraction stockage asynchrone SQLite/PG | ADR 0004 ; accès aux données regroupé par module (architecture) | Décision : passer tous les accès en asynchrone avant PostgreSQL |
| JPC-003 | Migration PostgreSQL contrôlée et réversible | ADR 0004 | Décision : date et conditions de la migration PostgreSQL |
| JPC-004 | Schémas SQL, privilèges et PL/pgSQL | ADR 0004 | Dépend de JPC-003 |
| JPC-005 | Outbox PostgreSQL et lien Redis/BullMQ | Événements et file durables existent sur SQLite (recette-journaux, recette-jp176) | Dépend de JPC-003 et JPC-006 |
| JPC-006 | Séparer Redis critique et cache | Redis facultatif, sans donnée métier (recette-pilotage-local, JP-333) | Décision : confier ou non une file critique à Redis |
| JPC-008 | Sauvegarde PG, PITR et restauration | Sauvegarde et reprise SQLite mesurées (recette-reprise) | Dépend de JPC-003 ; objectifs de perte et de durée à fixer |
| JPC-009 | Pipeline RAW/CLEAN/FEATURES/DATASETS | predictive : signaux versionnés, référence simple battue avant tout modèle | Décision : zones brut, propre, signaux et jeux de données, avec ou sans PostgreSQL |

## Réceptions historiques revalidées

| Ticket | Sujet | Preuve | Hors de portée de mes essais |
|---|---|---|---|
| JP-001 | Assistant de premier lancement : choix du mode, création d'un profil, checklist | pilotage (onboarding) ; parcours « créer un profil » ; recette-parcours-complet | — |
| JP-002 | Écran état des services : Node, SQLite, port, Ollama, Poppler, IMAP | recette-pilotage-local (JP-002/003) ; doctor ; recette-support | — |
| JP-004 | Jeu de démonstration facultatif constitué exclusivement de données fictives | demo ; npm run demo vérifié sur /app/ et sur l’ancienne interface | — |
| JP-005 | Aide contextuelle et tutoriel des écrans | pilotage (aide contextuelle) ; parcours « écran » pour les 38 écrans | Lecture par une personne novice : bêta JP-072 |
| JP-009 | Inventaire des données, menaces, flux et modèles d'autorisation | recette-documentation (JP-153) ; MODELE_MENACES, PRIVACY, MATRICE_CONTROLES | — |
| JP-020 | Collecte des alertes emploi multi-fournisseurs et file de liens à qualifier | pilotage (alertes Outlook, Gmail, IMAP) ; connectors | — |
| JP-024 | Enrichissement, contrôle de disponibilité, dates et republications (partiel v2.5) | search-v24 ; availability-schedule ; recette-parcours-complet | — |
| JP-031 | Objectif de couverture configurable et suggestions de progression | pilotage (objectif de couverture) | — |
| JP-032 | Historique, validation de différences, lien version CV / offre / candidature | applications (révisions immuables) ; workflows (CV joint lié à l’offre) | — |
| JP-034 | Agent Application Planner : sélection, priorités et estimation du travail restant | applications (Application Planner) ; agents ; predictive | — |
| JP-035 | Lettre et messages personnalisés, sans inventer des informations | recette-candidat (JP-035) ; core ; recette-securite (JP-160) | — |
| JP-040 | Pipeline complet et historique des actions, export du suivi | pilotage (suivi, export CSV) ; parcours « filtrer le suivi » | — |
| JP-048 | Dashboard de conversion, délais, motifs déclarés et tendances | pilotage (conversion, délais, motifs) ; reporting-projection ; recette-reporting | — |
| JP-055 | Agent Interview Coach : questions RH/techniques, simulation, feedback | interview ; recette-carriere (JP-203) ; parcours « s’entraîner à un entretien » | — |
| JP-059 | Abstraction des modèles : règles, Ollama, autres moteurs locaux éventuellement compatibles, OpenAI | recette-jp111 ; recette-moteur-local ; hybrid | Ollama réel sur le PC d’Ahmed |
| JP-065 | Tests unitaires et d'intégration couvrant les cas nominaux et les pannes | npm test : 479 essais ; recette-contrats ; recette-migrations | — |
| JP-076 | Centre d'activité PC et API paginée par profil | recette-pilotage-local (JP-076/078) ; parcours « marquer l’activité comme lue » | — |
| JP-077 | Préférences par type, mode chaque étape/important/résumé, horaires silencieux | operations (heures silencieuses) ; mobile-v18 ; parcours « préférence de notification » | — |
| JP-089 | Schéma SQLite, migrations, profils et cibles de recherche versionnés | foundation ; recette-migrations ; recette-jp155 | — |
| JP-091 | Relations compétences, expériences, diplômes, certifications et preuves | foundation ; learning ; recette-candidat | — |
| JP-093 | Saisie/édition mobile, contrôle de version et conflits | mobile (conflit PC et mobile refusé) ; recette-angular-p0 (A03) | — |
| JP-106 | Mini-benchmark optionnel sur données synthétiques | pilotage (benchmark) ; demo | — |
| JP-107 | Préréglages ultra-léger, léger, équilibré, puissant et personnalisé | recette-pilotage-local (JP-105/107/108) ; foundation | — |

## Déjà développés, critères testés

| Ticket | Sujet | Preuve | Hors de portée de mes essais |
|---|---|---|---|
| JP-003 | Assistant graphique de configuration des fournisseurs et des permissions | recette-pilotage-local (JP-002/003) ; recette-parcours-complet ; parcours des écrans Connexions et Veille | Connexions réelles : JP-017 et JP-041 |
| JP-007 | Procédure de mise à jour avec sauvegarde préalable, migrations et récupération | recette-mises-a-jour ; recette-migrations (base 2.9, coupures, retour) | Clé officielle : JP-301 |
| JP-010 | Coffre de secrets lié au compte OS / option de mot de passe maître | recette-chiffrement (JP-124, rotation gênée à chaque étape, coffre du système) | — |
| JP-011 | Sauvegarde chiffrée et restauration guidée validée | recette-jp165 ; recette-reprise (JP-341) ; recette-chiffrement (maintenance) | — |
| JP-012 | Suppression et export des données par compte et par profil, rétention configurable | recette-carnet (JP-012/096/331) ; recette-messagerie (JP-043) ; recette-securite (JP-126) | — |
| JP-013 | Revue des endpoints, authentification locale, CSRF, XSS, fichiers, limites et injection | recette-jp154-jp167 ; recette-jp154-reseau ; http-hardening ; recette-securite ; CodeQL 0 alerte | Test d’intrusion indépendant : JP-147 |
| JP-014 | Redaction des logs et traitement des entrées non fiables (offres, mails, PDF, prompts) | recette-journaux ; logger ; recette-jp100 ; mail-security ; recette-isolation | — |
| JP-015 | Audit de dépendances, nomenclature des composants (SBOM), scan de secrets et licences | recette-dependances ; npm run audit:deps ; Gitleaks ; CodeQL ; Trivy en CI | — |
| JP-019 | Nouveaux adaptateurs officiellement accessibles selon autorisations | search-v19 (France Travail) ; search-v24 (Greenhouse, Lever) ; browser-search ; recette-guetteur-sources ; recette-quotas | Accès réels : JP-017 |
| JP-021 | Extension navigateur à action explicite pour importer l'annonce affichée | npm run test:extension : lecture après accord, relecture, export, sites hors liste refusés | Installation dans le vrai Chrome d’Ahmed à recevoir |
| JP-022 | Import Excel, HTML/Markdown autorisés et CSV enrichi | recette-collecte (JP-022) ; recette-isolation (JP-169) | — |
| JP-023 | Filtres métier, expérience, séniorité, distance, salaire, horaires, contrat, remote et inconnues | recette-collecte (JP-023) : 18 cas dont ambigus et absents ; search-v19 | — |
| JP-025 | Import DOCX, PDF/image OCR local et extraction de mise en page | recette-candidat (JP-025) ; recette-lecteur-pdf ; recette-isolation (OCR) | OCR absent sous Windows tant que l’outil n’y est pas isolé : ADR 0008 |
| JP-026 | Profil candidat structuré : expériences, dates, compétences, langues, diplômes et certifications | recette-candidat (JP-025/026/092) ; foundation | — |
| JP-027 | Moteur de compatibilité explicable multi-métiers : prérequis obligatoires / préférés, synonymes, équivalences | recette-candidat (JP-027) ; compatibility. Défaut corrigé : « non requis » compté comme exigé | — |
| JP-028 | Agent de réécriture locale structurée et contrôle des faits | recette-candidat (JP-028) ; hybrid (CV guidé par preuves) ; recette-securite (JP-160) | — |
| JP-029 | CV ATS sobre, modèles configurables, 1–2 pages selon profil | recette-candidat (JP-029) ; workflows ; lecture par Poppler | — |
| JP-030 | Export DOCX et PDF éditables selon format, aperçu et comparaison avant/après | recette-candidat (JP-025/030) ; parcours « comparer le CV ciblé au CV source » (comparaison ajoutée) | — |
| JP-033 | Dossier complet et pièces : CV, lettre, portfolio, liens, réponses usuelles | recette-candidat (JP-033) : archive refusée sans validation, liens dangereux retirés | — |
| JP-036 | Extension de préremplissage des champs autorisés des formulaires ATS | npm run test:extension : champs relus, CAPTCHA et formulaire modifié refusés ; recette-preremplissage | Installation dans le vrai Chrome d’Ahmed à recevoir |
| JP-037 | Garde-fous de dépôt : confirmation, quota, identité, CAPTCHA et interdictions de portail | recette-jp162 ; recette-jp163 ; recette-quotas ; recette-preremplissage ; recette-jp082 | — |
| JP-039 | Candidatures spontanées ciblées via canaux professionnels permis | recette-carriere (JP-321) ; recette-jp316-jp320 (JP-320) ; recette-guetteur-mobile | — |
| JP-042 | Synchronisation incrémentale, pagination, identifiants stables, pièces sélectionnées | recette-messagerie (JP-042). Défaut corrigé : curseur périmé, lecture bloquée après une longue absence | Vraies boîtes : JP-041 |
| JP-043 | Multi-comptes par fournisseur et configuration IMAP/SMTP adaptée | recette-messagerie (JP-043) ; recette-jp155 | Vraies boîtes : JP-041 |
| JP-045 | Rapprochement des threads, accusés, demandes, refus et offres | recette-messagerie (JP-045) ; core | — |
| JP-046 | Agent de relance et réponse : délais, ton, messages, historique | recette-candidat (JP-046) ; recette-parcours-complet | — |
| JP-047 | Calendrier et rappels locaux : entretiens, exercices, deadlines, créneaux | operations (agenda, fuseau, conflits, rappel unique) | Vrai agenda Google ou Outlook : JP-041 |
| JP-057 | Découpage backend : services, dépôts, connecteurs, schémas validés et API documentée | architecture ; recette-contrats ; recette-jp176 | — |
| JP-061 | Politiques de budget et de tokens, cache, déduplication d'appels | recette-quotas (JP-136) ; recette-jp111 ; hybrid | — |
| JP-062 | Mémoire locale contrôlable et synthèses agrégées du superviseur | recette-reporting (JP-185/187) ; hybrid (résumé agrégé) ; recruiter-watch (signaux agrégés) | — |
| JP-066 | Tests navigateur réels (onboarding, recherche, CV, pipeline, connecteurs, agents) | npm run test:desktop (Chromium et Firefox), test:parcours, test:mobile | Vrais téléphones : JP-150 |
| JP-067 | Recette de non-régression et tests de données : crash, restauration, changement de compte | recette-chiffrement, recette-reprise, recette-jp155, recette-migrations ; Gitleaks sur tout l’historique | — |
| JP-068 | Tests de charge locale et mesure des ressources, accessibilité et responsive | npm run benchmark:desktop avec seuils ; audit axe des 38 écrans ; parcours « tiennent en largeur » | Lecteur d’écran réel à essayer |
| JP-069 | CI adaptée aux quotas, lint/typecheck, scans de dépendances et secrets | CI ; npm run recette, utilisable sans CI ; docs/RECETTES.csv | — |
| JP-073 | Schéma versionné des événements, séquences et outbox transactionnelle | foundation (outbox) ; recette-journaux (JP-173) ; recette-contrats (JP-299) | — |
| JP-074 | Instrumenter découverte, analyse offre/CV, adaptation, approbation et dépôt | recette-parcours-complet (JP-170/074) : huit étapes dans l’ordre, acteur, élément, date | — |
| JP-075 | Instrumenter mail, réponse recruteur, lecture planning, entretien, proposition, refus | recette-messagerie (JP-075) ; operations ; negotiation | — |
| JP-078 | Synchronisation par curseur, dédoublonnage, reprise et lecture | recette-pilotage-local (JP-076/078) ; foundation ; recette-mobile-natif | — |
| JP-079 | Confidentialité des alertes, rétention, révocation des tokens | mobile-v18 ; recette-mobile-sessions ; test:mobile (révocation) | — |
| JP-080 | Recette de la chaîne complète et pannes de livraison | mobile-v18 (429, ambiguïté, expiration) ; recette-jp163 | — |
| JP-081 | Socle React Native/TypeScript proposé et navigation accessible | mobile-natif.yml : paquet Android et simulateur iOS construits ; recette-mobile-natif | Choix technique et essai sur téléphone : Ahmed |
| JP-083 | Canal sécurisé local/distant avec relais optionnel ou VPN | mobile ; recette-certificat-mobile ; recette-mobile-natif : HTTPS vérifié, adresses privées et VPN seulement | Essai à travers un vrai VPN |
| JP-084 | Cache mobile protégé, état hors ligne, synchronisation versionnée | npm run test:mobile (hors ligne, rechargement, reprise) ; recette-mobile-sessions | Vrais téléphones : JP-150 |
| JP-085 | Tableau de bord, activité, offres, versions CV, candidatures, mails et agenda | mobile-ui (JP-085) : chaque alerte ouvre l’écran de son élément (ajouté) ; mobile | Vrais téléphones : JP-150 |
| JP-086 | Centre d'approbations mobile avec contenu exact et contrôle serveur | mobile-v18 (validations) ; mobile ; recette-guetteur-mobile | — |
| JP-090 | Référentiel de compétences multi-métiers, alias, catégories et niveaux 0 à 5 | recette-candidat (JP-090, niveau inconnu distinct de zéro) ; foundation | — |
| JP-092 | Parcours de saisie PC, import CV et confirmation des faits | recette-candidat (JP-025/026/092) ; parcours « ajouter une compétence » | — |
| JP-094 | Hunter, Analyst, CV et Formation lisent critères, niveaux et faits pertinents | recette-pilotage-local (JP-094) ; foundation | — |
| JP-096 | Export, correction, suppression et validation du profil | recette-carnet (JP-012/096/331). Défaut corrigé : deux tables récentes gardées après suppression | — |
| JP-098 | Accès minimal aux ressources du profil et autorisation côté serveur | recette-jp155 ; recette-jp200-profil ; recette-mobile-sessions | — |
| JP-099 | Isolation du contexte par tâche et coffre/connecteurs seuls détenteurs de secrets | recette-securite (JP-159) ; recette-jp157 ; recette-moteur-local (contextes séparés) | — |
| JP-101 | Garde déterministe des envois, dépôts et écritures agenda | recette-jp162 ; recette-jp163 ; recette-profil-concurrent | — |
| JP-102 | Mémoire locale par référence, provenance des faits et trace concise | recette-reporting (JP-184) ; recette-jp157 ; foundation (preuves liées) | — |
| JP-103 | Quotas contexte/sortie, durée, retries, appels, budget et concurrence | recette-quotas (JP-136) ; recette-moteur-local ; recette-jp111 | — |
| JP-104 | Recette d'isolation, injection et repli déterministe | recette-jp097-jp200 ; recette-jp100 ; recette-jp111 ; recette-securite (JP-161) | — |
| JP-105 | Inventaire CPU/RAM/disque/GPU si détectable et runtimes installés | recette-pilotage-local (JP-105/107/108) ; foundation (aucun GPU inventé) | — |
| JP-108 | Écran PC/mobile mode et paramètres techniques validés côté hôte | recette-pilotage-local (JP-105/107/108) ; recette-mobile-sessions ; recette-configuration | — |
| JP-109 | Garde de ressources RAM/CPU/contextes/sessions modèle/concurrence | recette-moteur-local (JP-234) | Vrai modèle sur le PC d’Ahmed |
| JP-110 | Planification adaptative, priorités, pause et reprise | recette-quotas (JP-136, tâches différées) ; operations ; recette-jp058 | — |
| JP-314 | Détection des offres déguisées | recette-collecte (JP-314) : publication ancienne à revoir (ajouté) ; recette-guetteur-sources | — |
| JP-317 | Handoff guetteur vers analyste | recette-collecte (JP-317) ; watcher-api | — |
| JP-319 | Carnet professionnel par profil | recette-carnet (JP-319) ; parcours « corriger un contact… ». Correction, effacement et export ajoutés | — |
| JP-326 | Contrat de données versionné | recette-pilotage-local (JP-326/331) ; predictive ; recette-contrats | — |
| JP-331 | Gouvernance des données du pipeline | recette-pilotage-local (JP-326/331) ; recette-carnet ; recette-securite (JP-126) | — |
| JP-332 | PM2 et profils de déploiement | scripts/test-pm2.mjs sur un vrai PM2 ; recette-service | — |
| JP-334 | Docker Compose privé | infra-check.yml : conteneurs démarrés, santé, réseau et secrets vérifiés ; Trivy | — |
| JPC-010 | Facade modèles et quotas journaliers | recette-jp111 ; recette-quotas ; recette-moteur-local ; recette-configuration | — |
| JPC-011 | Mission Control et salle agents minimale | recette-carriere (JP-233/237) ; recette-reporting ; control-room ; parcours « Reporting » et « Salle » | Vrai téléphone : JP-150 |
| JPC-012 | Guetteur minimal et carnet contextualisé | recette-guetteur-sources ; recette-guetteur-mobile ; recette-carnet ; recette-collecte | — |

Les noms d'essais sont ceux du dossier `tests/`, sans `.test.mjs`. Les parcours sont des étapes de `scripts/test-desktop.mjs`.
