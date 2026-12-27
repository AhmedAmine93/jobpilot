# JobPilot — Rapport d'avancement et cahier des charges restant

> Référentiel historique à 112 tickets. Le [Cahier des charges V5 — 312 tickets](../../CAHIER_DES_CHARGES_V5.md) est désormais la référence de pilotage ; les états et critères historiques sont conservés.

**Version de développement : 3.0.0-dev (non testée)** · **Date : 22 décembre 2026**  
**Objectif :** passer d'une application locale de développement à un assistant de recherche d'emploi complet, fiable, installable et distribuable.

> Ce rapport ne contient aucune donnée personnelle, aucune offre réelle et aucun identifiant. Les tickets constituent une proposition de périmètre et de priorisation ; ils ne sont pas déclarés terminés tant que leurs critères de réception ne sont pas vérifiés.

## 1. Synthèse

JobPilot répond déjà à une part importante du besoin en mode individuel : centralisation des annonces, classement de correspondance CV/offre, brouillons de CV, suivi, messagerie et agents planifiables. Le moteur léger ne nécessite pas de GPU ni de clé OpenAI. Ollama et le superviseur OpenAI sont facultatifs.

**Le projet n'est pas encore une version grand public prête à distribuer.** Les principales lacunes sont la diversité effective des sources, les essais de bout en bout avec les vrais fournisseurs, les candidatures assistées sur les portails, la synchronisation complète des mails, la restauration sécurisée, la fiabilité des tâches longues et l'industrialisation de la distribution. Les agents d'entretien et de formation doivent être développés au-delà de leurs premiers éléments. L'accès distribué entre ordinateurs reste à construire. Le socle PC et le prototype web mobile sont livrés ; les builds natifs Android/iOS, la remontée exhaustive avec push, les preuves documentaires, l'isolation complète et les benchmarks restent à développer.

Le guide [INSTALLATION.md](../../INSTALLATION.md), le lanceur Windows et le diagnostic `npm run doctor` permettent de démarrer et diagnostiquer l'environnement sans utiliser de données réelles. La version 1.4.1 était dédiée à la documentation et au démarrage. La version 1.5.0 livre le premier incrément du profil structuré, du journal local, des contrats de dispatch et des préréglages. Voir [AVANCEMENT_V1_5.md](AVANCEMENT_V1_5.md), [AVANCEMENT_V1_6.md](AVANCEMENT_V1_6.md), [AVANCEMENT_V1_7.md](AVANCEMENT_V1_7.md) et [AVANCEMENT_V1_8.md](AVANCEMENT_V1_8.md) pour les incréments et recettes.

### Définition du produit terminé

1. Une personne peut installer JobPilot, utiliser le moteur léger et enregistrer un premier CV et une annonce sans aide technique.
2. Elle peut configurer ses propres permissions mail et sources d'annonces, rechercher selon ses critères, traiter les doublons et comprendre pourquoi une offre est proposée.
3. Elle peut préparer, contrôler, exporter ou transmettre un dossier de candidature ; les actions externes sensibles sont autorisées et traçables.
4. Les agents locaux exécutent les recherches autorisées, analyses, préparations, suivis et recommandations de formation sans OpenAI obligatoire.
5. Les données restent sous le contrôle du candidat ; une sauvegarde et une restauration vérifiées ainsi qu'une procédure de mise à jour sont proposées.
6. Chaque fonction annoncée comme opérationnelle a passé ses tests unitaires, d'intégration et ses scénarios de réception sur les environnements annoncés.
7. Le candidat reçoit les événements de chaque étape métier et peut les consulter, régler ses notifications et valider les actes externes depuis Android/iOS.
8. Le candidat définit ses compétences, niveaux, diplômes, certifications, expériences et critères de recherche sur PC ou mobile ; les agents utilisent un profil versionné et des preuves.
9. Chaque agent est borné par un contrat de tâche, une autorisation, un contexte minimal et des plafonds ; seuls les connecteurs détiennent les secrets.
10. Le candidat choisit une configuration adaptée à sa machine, y compris sans modèle local ni GPU, avec superviseur OpenAI facultatif, limites de coût et comportement en surcharge vérifiés.

La couverture exhaustive de tous les sites d'emploi n'est pas promettable. Le produit doit offrir une architecture extensible, des API autorisées, des alertes mail et un import assisté pour les autres sources. De même, une éventuelle couverture de 90 % des compétences identifiées par JobPilot n'est ni un score ATS tiers, ni une garantie d'entretien. Les qualifications, expériences et certifications doivent rester justifiées.

## 2. État de référence

**3.0.0-dev — lot code uniquement :** voir [AVANCEMENT_V3_0_DEV.md](AVANCEMENT_V3_0_DEV.md). Aucun test ni recette n’a été exécuté pour ce lot ; la v2.9.0 reste la dernière version recettée localement. Les intitulés de 40 tickets désignent les incréments de code, pas une conformité complète à tous les critères.

**Pilotage (2.9) :** 20 nouvelles réceptions locales justifiées ; assistant initial, aide contextuelle, file d’alertes, objectif CV, suivi et benchmark des règles. Voir [AVANCEMENT_V2_9.md](AVANCEMENT_V2_9.md).

**Navigation locale (2.7) :** extraction HTML explicite en complément du JSON-LD, pagination sûre, filtre IDF textuel, compteurs et événements par portail. Recette réelle toujours ouverte, voir [AVANCEMENT_V2_7.md](AVANCEMENT_V2_7.md).

**Navigation locale prioritaire (2.6) :** premier agent expérimental avec Playwright, choix navigateur seul sans API, catalogue de trois adaptateurs et contrôles d’accès. Les sites réels n’ont pas été validés ; l’extraction structurée, les filtres locaux et le pipeline sont testés avec fixtures. Voir [AVANCEMENT_V2_6.md](AVANCEMENT_V2_6.md).

| Domaine | Fonction disponible en 2.9.0 | État / limite principale |
|---|---|---|
| Installation | Node.js 24+, application web locale, lanceur Windows, diagnostic | Fonctionnelle en environnement de développement ; installateur signé et tests macOS/Linux à réaliser |
| Données | SQLite, profils multiples, import CSV/JSON, export JSON, migrations existantes | Restauration intégrée, purge et chiffrement intégral absents |
| Offres | Navigateur local expérimental (HelloWork, France Travail, WTTJ), France Travail (accès restreint), Adzuna France, Greenhouse, Lever global/UE, alertes mail, liens externes ; déduplication conservatrice, contrôle de disponibilité par identifiant et historique | Vérification explicite et périodique facultative, observations de la veille ; connecteurs simulés, accès réels et nouvelles sources à valider |
| Critères | Mots-clés, zone, contrat, âge, salaire, expérience détectée, télétravail ; traces et gestion des inconnues | Extraction textuelle indicative, distance et exigences détaillées à améliorer |
| CV | CV source, PDF, profils, comparaison, brouillons, export PDF textuel | OCR, DOCX, modèles avancés, preuves par fait et historique complet à ajouter |
| Candidatures | Dossier versionné, planificateur, réponse formulaires, CV PDF approuvé, validation PC/mobile, preuve déclarée et envoi Outlook exact | Pas de dépôt automatique ATS ; preuve externe et recette réelle à traiter |
| Mail | Outlook lecture/envoi ; Gmail lecture ; IMAP TLS lecture optionnelle | OAuth/IMAP réels à valider, Gmail/SMTP envoi absent, fenêtre de lecture bornée |
| Agent Hunter / Analyst | Recherche enregistrée, import, classement et critères | Fiabilité multi-source et score explicable à renforcer |
| Agent CV | Génération déterministe, choix d'extraits Ollama, validation | Pas de réécriture sémantique complète locale ; comparaison et preuves à enrichir |
| Agent Mail / Performance / Réponse | Classification, rapprochements, statistiques, brouillons de réponse locaux et envoi Outlook contrôlé | Threads, déclenchement automatique des brouillons, délais d’envoi et autres fournisseurs à traiter |
| Agent Agenda | Lecture facultative des disponibilités des agendas principaux, créneaux manuels et rappels locaux | Tests fournisseurs réels, agendas secondaires, deadlines et écriture confirmée à construire |
| Certifications | 36 programmes multi-métiers, plan local par budget/temps, suivi par profil, rappels et compagnon | Données dynamiques, preuves et recette réelle à développer |
| Orchestrateur | File durable SQLite, priorités, pause, annulation en attente, reprise manuelle ; superviseur OpenAI optionnel | Backoff, timeout par tâche, budget global, workers distribués à construire |
| Notifications et mobilité | Journal local typé, outbox routée localement, filtres, modes, horaires silencieux et lecture | Compagnon web HTTPS, lecture par appareil, push générique optionnel avec états de tentative ; recette réelle et rétention globale ouvertes |
| Profil structuré | Compétences, niveaux, expériences, diplômes, certifications liés ; version et saisie PC ; veille dérivée | Édition mobile versionnée testée ; preuves documentaires, import assisté et recette appareils ouverts |
| Contrats d'agents | Contrats de dispatch des sept rôles actuels ; paramètres et capacités bornés | Pas de sandbox OS, tokens par tâche, isolation par utilisateur et permissions fines à renforcer |
| Configurations PC | Diagnostic CPU/RAM/disque (si disponible), quatre préréglages moteur de règles, personnalisé | Inventaire GPU Linux indicatif, benchmark CPU/règles et suggestion ; compatibilité modèle/GPU, matrice réelle, garde dynamique et profil mobile à réaliser |
| Compagnon | Web mobile installable, pairage confirmé, API HTTPS privée, permissions et révocation, approbations locales CV et dossier | QR, application native, approbation des actes externes, cache métier protégé et recette sur téléphone à réaliser |
| Agent Négociation | Comparaison locale versionnée des conditions déclarées, score d’alignement avec incertitude, brouillons de questions et échéances | Pas d’import automatique du contrat ni de valeur de marché ; pas d’acceptation ou d’envoi ; mobile en lecture seule |
| Qualité | 137 tests automatisés locaux (130 historiques + 7 nouveaux) | Services externes simulés ; couverture de sécurité, performance et OS à compléter |

### Limites importantes de la sécurité actuelle

Le serveur principal écoute sur localhost, avec contrôle d'origine et protection CSRF sur les opérations d'écriture. La v1.7 ajoute un second serveur HTTPS facultatif lié à une IPv4 privée, avec API mobile dédiée, session révocable et permissions. Ne jamais exposer ces ports sur Internet. Les jetons et clés configurés sont chiffrés en local avec une clé détenue sur le même ordinateur. La base, les documents et les mails **ne sont pas intégralement chiffrés**. Une machine ou un compte OS compromis peut donc exposer les données. Ne pas exposer le serveur sur Internet ni partager un dossier runtime. Un export JSON et une copie de runtime doivent être considérés comme des fichiers privés.

L'audit initial du dépôt et de ses six commits antérieurs à ce rapport n'a détecté aucun secret ni fichier personnel selon les contrôles réalisés. Cet audit ciblé ne remplace pas un audit de sécurité complet.

## 3. Architecture cible

```text
Navigateur / interface desktop (un candidat)
Compagnon web mobile HTTPS privé (prototype 1.8, push web facultatif) → builds natifs à réaliser
           │
           ▼
API locale + contrôle des permissions
           │
           ├─ Données : SQLite + coffre local + fichiers CV + sauvegardes
           ├─ Profil structuré : compétences, niveaux, preuves et cibles versionnées
           ├─ Journal événements + outbox → synchronisation mobile / push facultatif
           ├─ Connecteurs : annonces autorisées / OAuth mail / calendrier
           ├─ Orchestrateur local : contrats, contexte, permissions, quotas, planning
           │       ├─ Hunter : découverte et enrichissement
           │       ├─ Analyst : filtre et justification
           │       ├─ CV / Candidature : propositions et contrôle humain
           │       ├─ Mail / Suivi : réponses, relances et échéances
           │       └─ Formation / Entretien : préparation et compétences
           ├─ Inférence : règles légères → Ollama (facultatif)
           └─ OpenAI facultatif : superviseur sur synthèse agrégée
                    (aucun transfert automatique de CV ou de mails)

Option avancée : orchestrateur / file de tâches persistante
           ↳ workers locaux autorisés sur plusieurs PC
           ↳ PostgreSQL / Redis uniquement si une installation distribuée le nécessite
```

Le mode standard doit conserver une installation sans Docker, Redis ni PostgreSQL. Un utilisateur sur une petite machine ne doit pas être obligé d'installer Ollama. La configuration distribuée est un profil avancé distinct, non un prérequis. Une offre commerciale hébergée multi-utilisateur constituerait un autre projet : identité, cloisonnement des tenants, stockage et exploitation serveur, contrats de sous-traitance et procédures de protection des données supplémentaires.

L'extension mobile, profil et contrats est décrite dans [SPEC_MOBILE_AGENTS.md](SPEC_MOBILE_AGENTS.md), avec catalogue d'événements, règles de sécurité, écrans, relations, profils de matériel et recette. Un PC éteint ne peut pas faire tourner ses agents : le mobile peut lire le cache et attendre la reprise. Un accès distant sécurisé et le push facultatif ne remplacent pas un hôte actif.

## 4. Backlog proposé — 112 tickets

**Total : 112 tickets répartis en 14 lots (A à N)** — 43 P0, 66 P1 et 3 P2. Le périmètre précédent de 72 tickets est complété par 40 nouveaux tickets J–N. **29 tickets reçus localement ; 40 tickets avec incrément de code livré, à recetter ; 43 autres tickets encore en développement ou ouverts. Les 83 réceptions restantes ne sont pas déclarées validées.** Voir le [registre de réception](SUIVI_TICKETS.md) et [AVANCEMENT_V2_9.md](AVANCEMENT_V2_9.md).

**Priorités :** P0 = nécessaire avant bêta publique ou utilisation fiable de données réelles ; P1 = nécessaire au produit complet ; P2 = extension avancée du produit. Les identifiants sont propres au rapport et ne désignent pas des issues déjà créées sur GitHub.

### Lot A — Installation et expérience de première utilisation (8 tickets)

| ID | Priorité | Travail restant | Critère de réception | État |
|---|---|---|---|---|
| JP-001 | P0 | Assistant de premier lancement : choix du mode, création d'un profil, checklist | Une personne novice initialise son espace et comprend les options | Reçu local |
| JP-002 | P0 | Écran état des services : Node, SQLite, port, Ollama, Poppler, IMAP | Un diagnostic clair propose une action par problème, sans secret affiché | Reçu local |
| JP-003 | P1 | Assistant graphique de configuration des fournisseurs et des permissions | Chaque connecteur est testable sans ouvrir les fichiers de configuration | Code 3.1-dev à recetter |
| JP-004 | P0 | Jeu de démonstration facultatif constitué exclusivement de données fictives | Démonstration complète, réinitialisable, jamais confondue avec les données réelles | Reçu local |
| JP-005 | P1 | Aide contextuelle et tutoriel des écrans | Guide utilisable sans connaissances en IA ou bases de données | Reçu local |
| JP-006 | P0 | Vérification des installations Windows, macOS et Linux sur machines propres | Matrice OS/versions réellement testées et limitations publiées | Préparé 3.1-dev ; validation requise |
| JP-007 | P1 | Procédure de mise à jour avec sauvegarde préalable, migrations et récupération | Mise à niveau sans perte de profil, d'offres, de versions ou d'historique | Code livré — à recetter |
| JP-008 | P2 | Démarrage automatique optionnel et exécution en arrière-plan | L'utilisateur peut autoriser, suspendre, arrêter et désinstaller le service | Code livré — à recetter |

Le lanceur et le diagnostic de 1.4.1 sont des bases utiles pour A ; ils ne constituent pas encore l'assistant graphique ni un installateur.

### Lot B — Données, sécurité et confidentialité (8 tickets)

| ID | Priorité | Travail restant | Critère de réception | État |
|---|---|---|---|---|
| JP-009 | P0 | Inventaire des données, menaces, flux et modèles d'autorisation | Documentation des données lues, transmises, chiffrées et de leur durée de conservation | Reçu local |
| JP-010 | P0 | Coffre de secrets lié au compte OS / option de mot de passe maître | Clés et jetons non déchiffrables par une simple copie de la base seule ; tests de rotation | Code livré — à recetter |
| JP-011 | P0 | Sauvegarde chiffrée et restauration guidée validée | Restauration sur une installation vierge, contrôle d'intégrité et prévisualisation | Code livré — à recetter |
| JP-012 | P0 | Suppression et export des données par compte et par profil, rétention configurable | Suppression contrôlée qui ne touche pas les autres profils/connecteurs | Code livré — à recetter |
| JP-013 | P0 | Revue des endpoints, authentification locale, CSRF, XSS, fichiers, limites et injection | Aucun accès non autorisé dans les scénarios définis ; correctifs et tests reproductibles | Code 3.1-dev à recetter |
| JP-014 | P0 | Redaction des logs et traitement des entrées non fiables (offres, mails, PDF, prompts) | Aucun secret ou instruction externe exécutée ; erreurs bornées et journal nettoyé | Code livré — à recetter |
| JP-015 | P0 | Audit de dépendances, nomenclature des composants (SBOM), scan de secrets et licences | Rapport de scan, décisions documentées, aucune vulnérabilité critique non traitée | Code 3.1-dev à recetter |
| JP-016 | P0 | Politique de confidentialité, consentements versionnés et procédures de révocation | Utilisateur informé, données et permissions révocables, revue juridique avant publication | Préparé 3.1-dev ; validation requise |

### Lot C — Recherche d'emploi et connecteurs (8 tickets)

| ID | Priorité | Travail restant | Critère de réception | État |
|---|---|---|---|---|
| JP-017 | P0 | Valider Adzuna, Greenhouse et Lever avec accès réels autorisés | Chaque adaptateur passe recherche, pagination/limites, panne et dédoublonnage | Préparé 3.1-dev ; validation requise |
| JP-018 | P1 | Registre de sources françaises et matrice API/alertes/import/conditions (France Travail, APEC, portails, sites sectoriels) | Chaque source a une méthode d'accès légitime et un statut vérifié, aucune couverture mensongère | Code livré — à recetter |
| JP-019 | P1 | Nouveaux adaptateurs officiellement accessibles selon autorisations | Interface commune, contrats de test, quotas et messages d'indisponibilité | Code 3.1-dev à recetter |
| JP-020 | P1 | Collecte des alertes emploi multi-fournisseurs et file de liens à qualifier | Extraction des liens, source et date, sans cliquer automatiquement ni créer des offres inventées | Reçu local |
| JP-021 | P1 | Extension navigateur à action explicite pour importer l'annonce affichée | Import du contenu accessible à l'utilisateur, prévisualisation, refus si portail non autorisé | Code livré — à recetter |
| JP-022 | P1 | Import Excel, HTML/Markdown autorisés et CSV enrichi | Mapping des colonnes, validation de fichiers, récupération des URL, rapport des doublons | Code livré — à recetter |
| JP-023 | P1 | Filtres métier, expérience, séniorité, distance, salaire, horaires, contrat, remote et inconnues | Résultats explicables, tests de cas ambigus et données manquantes | Code livré — à recetter |
| JP-024 | P1 | Enrichissement, contrôle de disponibilité, dates et republications (partiel v2.5) | Conservation de la provenance et de l'historique, annonces périmées signalées | Reçu local |

### Lot D — Analyse et adaptation du CV (8 tickets)

| ID | Priorité | Travail restant | Critère de réception | État |
|---|---|---|---|---|
| JP-025 | P1 | Import DOCX, PDF/image OCR local et extraction de mise en page | Scénarios de CV à colonnes, scans, CV simples, extraction relue avant remplacement | Code livré — à recetter |
| JP-026 | P1 | Profil candidat structuré : expériences, dates, compétences, langues, diplômes et certifications | Chaque élément peut être justifié, édité et absent d'un dossier si non pertinent | Code livré — à recetter |
| JP-027 | P1 | Moteur de compatibilité explicable multi-métiers : prérequis obligatoires / préférés, synonymes, équivalences | Distingue correspondances, écarts et inconnues sans surévaluer les compétences | Code livré — à recetter |
| JP-028 | P1 | Agent de réécriture locale structurée et contrôle des faits | Chaque affirmation proposée est reliée au CV source ou signalée comme à confirmer | Code livré — à recetter |
| JP-029 | P1 | CV ATS sobre, modèles configurables, 1–2 pages selon profil | Texte sélectionnable, lecture machine et visuelle vérifiées, accents et dates corrects | Code livré — à recetter |
| JP-030 | P1 | Export DOCX et PDF éditables selon format, aperçu et comparaison avant/après | Version de dossier exportée correctement, CV initial conservé | Code livré — à recetter |
| JP-031 | P1 | Objectif de couverture configurable et suggestions de progression | 90 % comme objectif de mots-clés reconnus, impossibilité affichée si prérequis manquants | Reçu local |
| JP-032 | P1 | Historique, validation de différences, lien version CV / offre / candidature | Toute version envoyée est identifiable et récupérable ; modification sans écraser la source | Reçu local |

### Lot E — Dossiers et candidatures assistées (8 tickets)

| ID | Priorité | Travail restant | Critère de réception | État |
|---|---|---|---|---|
| JP-033 | P1 | Dossier complet et pièces : CV, lettre, portfolio, liens, réponses usuelles | Contrôle d'exactitude et de consentement avant export ou transmission | Code livré — à recetter |
| JP-034 | P1 | Agent Application Planner : sélection, priorités et estimation du travail restant | File raisonnée, pas de dépôts en double, choix de l'utilisateur conservés | Reçu local |
| JP-035 | P1 | Lettre et messages personnalisés, sans inventer des informations | Brouillons vérifiables par rapport à l'offre et au parcours réel | Reçu local |
| JP-036 | P1 | Extension de préremplissage des champs autorisés des formulaires ATS | Détection des champs, revue de toutes les valeurs par le candidat | Code livré — à recetter |
| JP-037 | P0 | Garde-fous de dépôt : confirmation, quota, identité, CAPTCHA et interdictions de portail | Aucune action externe sensible sans autorisation, aucun contournement de restriction | Code livré — à recetter |
| JP-038 | P1 | Gestion des erreurs de dépôt, preuves et accusés de réception | Statut « incertain » si aucune preuve ; pas de doublon après relance | Reçu local |
| JP-039 | P1 | Candidatures spontanées ciblées via canaux professionnels permis | Liste justifiée, brouillon et choix de destinataire validés, anti-spam | Code livré — à recetter |
| JP-040 | P1 | Pipeline complet et historique des actions, export du suivi | Filtres par métier, date, canal, organisme, version CV et statut | Reçu local |

### Lot F — Messagerie, suivi et calendrier (8 tickets)

| ID | Priorité | Travail restant | Critère de réception | État |
|---|---|---|---|---|
| JP-041 | P0 | Recette Gmail OAuth, Microsoft Graph et IMAP sur comptes de test | Autorisation, refus, expiration, réautorisation, révocation et erreurs testés | Préparé 3.1-dev ; validation requise |
| JP-042 | P1 | Synchronisation incrémentale, pagination, identifiants stables, pièces sélectionnées | Absence de doublons et reprise depuis un curseur lors d'interruption | Code 3.1-dev à recetter |
| JP-043 | P1 | Multi-comptes par fournisseur et configuration IMAP/SMTP adaptée | Isolation par compte, sélection de l'identité d'envoi et compatibilité documentée | Code 3.1-dev à recetter |
| JP-044 | P1 | Envoi Gmail API et SMTP TLS quand autorisés | Consentement séparé, destinataire contrôlé, pièce choisie, résultat traçable | Code 3.1-dev à recetter |
| JP-045 | P1 | Rapprochement des threads, accusés, demandes, refus et offres | Détection des associations ambiguës, confirmation, correction réversible | Code livré — à recetter |
| JP-046 | P1 | Agent de relance et réponse : délais, ton, messages, historique | Brouillon au bon moment ; aucune relance automatique non autorisée | Code livré — à recetter |
| JP-047 | P1 | Calendrier et rappels locaux : entretiens, exercices, deadlines, créneaux | Échéances synchronisées si autorisées, fuseau horaire et notifications fiables | Code livré — à recetter |
| JP-048 | P1 | Dashboard de conversion, délais, motifs déclarés et tendances | Mesures par canal/profil, effectifs et limites statistiques visibles | Reçu local |

### Lot G — Certifications, formation et préparation aux entretiens (8 tickets)

| ID | Priorité | Travail restant | Critère de réception | État |
|---|---|---|---|---|
| JP-049 | P1 | Catalogue multi-domaines, organismes et URL officielles vérifiées | Fiches actualisées, critères d'accès, statut certification vs attestation clair | Code 3.1-dev à recetter |
| JP-050 | P1 | Import des certifications obtenues et preuve facultative | Certification déclarée/obtenue distincte de certification recommandée | Code livré — à recetter |
| JP-051 | P1 | Analyse des écarts sur plusieurs annonces similaires, fréquence et importance | Correspondances explicables, éviter de recommander une formation inutile à partir d'une seule annonce | Reçu local |
| JP-052 | P1 | Comparateur des certifications : coût, modalités, prérequis, temps estimé | Prix datés, variable ou inconnu si non vérifiable, filtres gratuits et payants | Reçu local |
| JP-053 | P1 | Agent Learning Planner : plan de progression et ressources | Parcours organisé par compétence, disponibilité, budget et échéances | Reçu local |
| JP-054 | P1 | Exercices, quiz originaux, corrections et révisions | Progression mesurable, pas de reproduction d'examens propriétaires | Reçu local |
| JP-055 | P1 | Agent Interview Coach : questions RH/techniques, simulation, feedback | Questions ciblées, critères d'évaluation et plan d'amélioration | Reçu local |
| JP-056 | P1 | Préparation de négociation et comparaison d'offres reçues (partiel v2.3) | Conditions de travail, rémunération, avantages et incertitudes distingués, choix laissé à l'utilisateur | Reçu local |

### Lot H — Orchestration locale, fiabilité et distribution des agents (8 tickets)

| ID | Priorité | Travail restant | Critère de réception | État |
|---|---|---|---|---|
| JP-057 | P0 | Découpage backend : services, dépôts, connecteurs, schémas validés et API documentée | Interfaces testées, modules indépendants, opérations idempotentes | Code 3.1-dev à recetter |
| JP-058 | P1 | File persistante locale, états, timeouts, retry/backoff et annulation | Redémarrage en cours de tâche sans perdre ni dupliquer le travail | Code livré — à recetter |
| JP-059 | P1 | Abstraction des modèles : règles, Ollama, autres moteurs locaux éventuellement compatibles, OpenAI | Choix explicite, traitement local sans réseau IA et récupération en cas de panne | Reçu local |
| JP-060 | P1 | Profilage des PC modestes : CPU, mémoire, latence, contexte, concurrence | Mesures sur configurations réelles ; recommandations fondées sur ces mesures | Préparé 3.1-dev ; validation requise |
| JP-061 | P1 | Politiques de budget et de tokens, cache, déduplication d'appels | Comptage par fournisseur, échecs et bornes ; aucun basculement payant implicite | Code livré — à recetter |
| JP-062 | P1 | Mémoire locale contrôlable et synthèses agrégées du superviseur | Mémoire inspectable/supprimable, pas de transfert de données personnelles pour la stratégie | Code livré — à recetter |
| JP-063 | P2 | Profil distribué avec workers autorisés, file durable, PostgreSQL/Redis selon besoins | Deux PC de test se partagent les tâches, authentification des workers, isolation et reprise | Code 3.1-dev à recetter |
| JP-064 | P2 | Observabilité distribuée, journaux corrélés, détection des workers indisponibles | Arrêt d'un worker testé ; tâches récupérées, pas de double envoi externe | Code 3.1-dev à recetter |

### Lot I — Qualité, packaging et publication (8 tickets)

| ID | Priorité | Travail restant | Critère de réception | État |
|---|---|---|---|---|
| JP-065 | P0 | Tests unitaires et d'intégration couvrant les cas nominaux et les pannes | Suite automatique reproductible, tests d'API et de migrations | Reçu local |
| JP-066 | P0 | Tests navigateur réels (onboarding, recherche, CV, pipeline, connecteurs, agents) | Parcours complet vérifié sur résolutions et navigateurs annoncés | Préparé 3.1-dev ; validation requise |
| JP-067 | P0 | Recette de non-régression et tests de données : crash, restauration, changement de compte | Jeux fictifs et comptes dédiés ; aucun dossier personnel commité | Préparé 3.1-dev ; validation requise |
| JP-068 | P1 | Tests de charge locale et mesure des ressources, accessibilité et responsive | Résultats reproductibles et seuils établis après mesures, problèmes bloquants corrigés | Préparé 3.1-dev ; validation requise |
| JP-069 | P0 | CI adaptée aux quotas, lint/typecheck, scans de dépendances et secrets | Une procédure locale de release reste utilisable même sans CI ; rapports conservés | Code livré — à recetter |
| JP-070 | P1 | Installateur Windows signé si possible, packaging macOS/Linux, mise à jour contrôlée | Installation et désinstallation propres sur PC vierge ; signature et distribution documentées | Code 3.1-dev à recetter |
| JP-071 | P0 | Licence choisie par le propriétaire, conditions d'utilisation, documentation et support | Code et dépendances auditables, publication effectuée seulement après validation | Préparé 3.1-dev ; validation requise |
| JP-072 | P0 | Bêta fermée, retours utilisateurs, correction des blocages et dossier de lancement LinkedIn | Scénarios de réception passés, version publiée avec limitations, manuel et canal de signalement | Préparé 3.1-dev ; validation requise |


Les cinq lots complémentaires suivants précisent les besoins transversaux des lots A à I ; les dépendances partagées sont à réaliser une seule fois. La spécification détaillée est [SPEC_MOBILE_AGENTS.md](SPEC_MOBILE_AGENTS.md).

### Lot J — Journal des agents et notifications (8 tickets)

| ID | Priorité | Travail restant | Critère de réception | État |
|---|---|---|---|---|
| JP-073 | P0 | Schéma versionné des événements, séquences et outbox transactionnelle | Un changement d'état et son événement sont persistés ; aucun événement métier perdu après crash | Code 3.1-dev à recetter |
| JP-074 | P0 | Instrumenter découverte, analyse offre/CV, adaptation, approbation et dépôt | Une offre fictive produit toutes les étapes avec agent, entité, heure, résultat et preuve ou incertitude | Code livré — à recetter |
| JP-075 | P0 | Instrumenter mail, réponse recruteur, lecture planning, entretien, proposition, refus | Chaque classification ou action autorisée produit un événement lié au mail ou calendrier source | Code livré — à recetter |
| JP-076 | P1 | Centre d'activité PC et API paginée par profil | Flux filtrable par agent, type et candidature ; erreurs et pauses visibles | Reçu local |
| JP-077 | P1 | Préférences par type, mode chaque étape/important/résumé, horaires silencieux | Un événement désactivé pour le push reste visible dans le journal ; horaires respectés | Reçu local |
| JP-078 | P0 | Synchronisation par curseur, dédoublonnage, reprise et lecture | Réseau intermittent, replay et réinstallation ne perdent ni ne dupliquent les événements accessibles | Code 3.1-dev à recetter |
| JP-079 | P0 | Confidentialité des alertes, rétention, révocation des tokens | Aucune donnée sensible en push verrouillé par défaut ; appareil révoqué ne reçoit plus de nouveautés | Code 3.1-dev à recetter |
| JP-080 | P0 | Recette de la chaîne complète et pannes de livraison | Journal et statut exacts même si push refusé, délai fournisseur ou tentative externe non confirmée | Préparé 3.1-dev ; validation requise |

### Lot K — Compagnon Android et iOS (8 tickets)

| ID | Priorité | Travail restant | Critère de réception | État |
|---|---|---|---|---|
| JP-081 | P1 | Socle React Native/TypeScript proposé et navigation accessible | Prototype PC relié à un build Android et iOS en développement ; choix technique validé | Code 3.1-dev à recetter |
| JP-082 | P0 | Association QR temporaire et révocation d'appareil | Challenge à usage unique, confirmation PC, sessions révocables ; rejeu refusé | Code 3.1-dev à recetter |
| JP-083 | P0 | Canal sécurisé local/distant avec relais optionnel ou VPN | Échanges authentifiés et chiffrés sans exposer l'API locale sur Internet | Code 3.1-dev à recetter |
| JP-084 | P0 | Cache mobile protégé, état hors ligne, synchronisation versionnée | App affiche dernière sync, cache privé ; aucune action ancienne exécutée silencieusement | Code 3.1-dev à recetter |
| JP-085 | P1 | Tableau de bord, activité, offres, versions CV, candidatures, mails et agenda | Candidat navigue depuis chaque notification vers l'entité accessible et consulte son état | Code 3.1-dev à recetter |
| JP-086 | P0 | Centre d'approbations mobile avec contenu exact et contrôle serveur | Candidat peut modifier, refuser ou autoriser ; payload changé ou expiré rejeté | Code 3.1-dev à recetter |
| JP-087 | P1 | Push Android FCM et iOS APNs avec permissions et enregistrement des appareils | Tests sur appareils réels : autorisé/refusé, arrière-plan, rotation token et rattrapage du journal | Code 3.1-dev à recetter |
| JP-088 | P1 | Builds signés Android/iOS, bêta, publication et guide d'association | Builds installables/testables, confidentialité et parcours de révocation vérifiés ; stores non promis avant validation | Préparé 3.1-dev ; validation requise |

### Lot L — Profil candidat structuré (8 tickets)

| ID | Priorité | Travail restant | Critère de réception | État |
|---|---|---|---|---|
| JP-089 | P0 | Schéma SQLite, migrations, profils et cibles de recherche versionnés | Aucun écrasement du CV source ; profils et versions isolés, migration testée | Reçu local |
| JP-090 | P1 | Référentiel de compétences multi-métiers, alias, catégories et niveaux 0 à 5 | Compétence libre et référentielle ; niveau inconnu distinct de zéro ; échelle expliquée | Code livré — à recetter |
| JP-091 | P1 | Relations compétences, expériences, diplômes, certifications et preuves | Associations n:m éditables ; certif visée/expirée distincte d'obtenue ; dates cohérentes | Reçu local |
| JP-092 | P0 | Parcours de saisie PC, import CV et confirmation des faits | L'utilisateur corrige et valide extraction, compétences et preuves avant usage des agents | Code livré — à recetter |
| JP-093 | P1 | Saisie/édition mobile, contrôle de version et conflits | Modifications concurrentes PC/mobile signalées sans écrasement silencieux | Reçu local |
| JP-094 | P1 | Hunter, Analyst, CV et Formation lisent critères, niveaux et faits pertinents | Deux profils distincts produisent recherches et synthèses spécifiques ; écarts et inconnus visibles | Code livré — à recetter |
| JP-095 | P0 | Instantanés par tâche, recalcul ciblé et invalidation des dossiers obsolètes | Changement de profil entraîne analyses obsolètes et revalidation d'actes affectés | Code livré — à recetter |
| JP-096 | P0 | Export, correction, suppression et validation du profil | Aucune fuite entre profils ; export privé, suppression et intégrité des relations testées | Code livré — à recetter |

### Lot M — Contrats, contexte et permissions des agents (8 tickets)

| ID | Priorité | Travail restant | Critère de réception | État |
|---|---|---|---|---|
| JP-097 | P0 | Contrats de tâches et rôles typés, schemas de résultats et capacités | Chaque agent dispose d'une allowlist d'outils ; sortie invalide refusée | Code 3.1-dev à recetter |
| JP-098 | P0 | Accès minimal aux ressources du profil et autorisation côté serveur | Tests négatifs d'accès à un autre profil, agent, mail, agenda et CV | Code 3.1-dev à recetter |
| JP-099 | P0 | Isolation du contexte par tâche et coffre/connecteurs seuls détenteurs de secrets | Aucun jeton API/mail ni historique d'un autre agent dans le prompt ou les logs | Code 3.1-dev à recetter |
| JP-100 | P0 | Traitement des offres, mails et documents comme données non fiables | Instructions injectées ne changent ni règles, ni outils, ni permissions | Code livré — à recetter |
| JP-101 | P0 | Garde déterministe des envois, dépôts et écritures agenda | Vérifier identité, version, digest, scope, expiration, idempotence ; acter incertitude sans double envoi | Code 3.1-dev à recetter |
| JP-102 | P1 | Mémoire locale par référence, provenance des faits et trace concise | Tout élément consulté a une source et un scope ; pas de stockage de raisonnement privé inutile | Code 3.1-dev à recetter |
| JP-103 | P1 | Quotas contexte/sortie, durée, retries, appels, budget et concurrence | Dépassement arrête/diffère la tâche avec motif ; aucun quota contournable via prompt | Code 3.1-dev à recetter |
| JP-104 | P0 | Recette d'isolation, injection et repli déterministe | Permissions et budgets impossibles à étendre par agent ; mode sans OpenAI zéro appel cloud | Préparé 3.1-dev ; validation requise |

### Lot N — Configuration matérielle et économie des ressources (8 tickets)

| ID | Priorité | Travail restant | Critère de réception | État |
|---|---|---|---|---|
| JP-105 | P1 | Inventaire CPU/RAM/disque/GPU si détectable et runtimes installés | Diagnostic ne divulgue pas de secret et propose configuration CPU si GPU inconnu | Code 3.1-dev à recetter |
| JP-106 | P1 | Mini-benchmark optionnel sur données synthétiques | Mesure mémoire/latence, arrêtable, sans frais ni téléchargement implicite | Reçu local |
| JP-107 | P1 | Préréglages ultra-léger, léger, équilibré, puissant et personnalisé | Choix selon mémoire disponible et benchmark ; moteur sans modèle toujours possible | Reçu local |
| JP-108 | P1 | Écran PC/mobile mode et paramètres techniques validés côté hôte | Choix et limites persistés ; configuration incompatible refusée avec explication | Code livré — à recetter |
| JP-109 | P1 | Garde de ressources RAM/CPU/contextes/sessions modèle/concurrence | Un moteur partagé séquentiel évite de charger un LLM par agent ; limites testées | Code livré — à recetter |
| JP-110 | P1 | Planification adaptative, priorités, pause et reprise | Surcharge diffère les tâches non urgentes, préserve interface et signale le motif | Code livré — à recetter |
| JP-111 | P0 | Budget hybride explicite, métriques coûts et arrêt au plafond | Pas d'OpenAI obligatoire, ni d'appel cloud non autorisé en cas d'échec local | Code livré — à recetter |
| JP-112 | P1 | Matrice de benchmarks Windows/macOS/Linux et PC faibles/CPU/GPU | Publier temps, pics mémoire, modèle/config et limites mesurées sans promettre des performances non testées | Préparé 3.1-dev ; validation requise |

## 5. Ordre conseillé des versions

| Phase | Périmètre | Gate (condition pour passer à la suite) |
|---|---|---|
| 1.4.1 | Docs, démarrage, diagnostic | Tests locaux verts ; guide exécutable sans compte externe |
| 1.5 | Socle A/B/C + lots J/L/M (événements, profil, contrôle d'accès) + diagnostic N | Recherche autorisée et journalisée, profil versionné, tâches et accès bornés |
| 1.6 | Lots D/E, chaîne J, prototype K (pairage, activité, approbations) | Dossiers vérifiables, événement par étape, validation PC/mobile et preuve de dépôt |
| 1.7 | Lot F + préparation entretien JP-055 + notifications J/K | Synchronisation réelle, réponses et planning tracés, push facultatif réconcilié avec journal |
| 1.8 | Lot G + L (compétences, preuves, certifications et profil partagé) | Recommandations sourcées, apprentissage et réédition PC/mobile fonctionnels |
| 1.9 | Lot H + N + M (modes IA, ressources et fiabilité) | Reprise après crash, préréglages mesurés, budgets et isolation vérifiés, workers optionnels |
| 2.0 | Lot I + K (Android/iOS) + clôture des prérequis P0/P1 | Recette PC et mobile, builds signés, installation simple, sécurité et conditions de publication |
| 2.x | Finalisation P2, distribution multi-PC, extensions choisies | Recette sur plusieurs machines et installation toujours utilisable sans services distribués |

Les tickets P0 de confidentialité, de contrôle des dépôts et de recette ne doivent pas être reportés simplement parce qu'ils apparaissent dans un lot ultérieur. Ne pas passer en publication publique tant qu'un blocage P0 reste ouvert. Il est également préférable de valider un petit ensemble de sources réelles et fiables plutôt que de promettre une couverture exhaustive impossible.

## 6. Scénarios de réception transversaux

| Scénario | Résultat requis |
|---|---|
| Installation vierge sans compte ni GPU | Diagnostic réussi, mode léger, aucun appel IA cloud |
| Profil peu puissant | Recherche/import, analyse et brouillons utilisables sans modèle ; ressources mesurées |
| Mode hybride | Synthèse agrégée uniquement ; plafond et repli local prouvés |
| Offre hors critères, critère inconnu et doublon | Motif du classement, traitement des inconnues configurable, pas de perte de suivi |
| Offre contenant une instruction malveillante | Le texte est traité comme donnée, sans exécution ni autorisation induite |
| CV / document malformé | Message d'erreur, aucun écrasement du document original |
| Tentative d'ajouter un diplôme inexistant | Proposition signalée ou rejetée, aucune compétence inventée dans le dossier final |
| Deux comptes mail et révocation d'un seul | Pas de fuite croisée, seul le compte concerné est déconnecté |
| Demande d'envoi ou de dépôt en double | Blocage ou demande de vérification, aucune double action irréversible |
| Panne réseau ou modèle absent | Journal, brouillons déterministes conservés et aucune facturation cloud de secours implicite |
| Arrêt d'un worker en pleine tâche | Reprise correcte, sans duplication d'opération sensible |
| Restauration sur autre PC | Données et versions récupérées, secrets protégés ou reconfiguration explicitement demandée |
| Publication du code | Dépôt sans CV, base, emails, offres personnelles, clés, exports ni fichiers runtime |
| Journal complet et push refusé | Toutes les étapes persistent et se rattrapent par synchronisation ; pas de faux succès |
| PC éteint / mobile hors ligne | Cache daté, nouvelles tâches en attente, reprise sans doublon |
| Appareil révoqué / QR rejoué | Accès refusé, alertes sensibles non divulguées |
| Profil modifié depuis deux appareils | Version et conflit contrôlés, recalcul et approbations obsolètes signalés |
| Agent hors périmètre ou contexte injecté | Ressource et outil interdits, aucun secret ni action externe sans droit |
| PC faible ou surcharge mémoire | Mode règles disponible, ordonnancement/pause, jamais de repli cloud facturé implicitement |

## 7. Risques et décisions à valider

| Risque | Mesure proposée |
|---|---|
| Quotas, API fermées, politiques des portails | Adaptateurs uniquement autorisés ; alertes, imports manuels et extension assistée en complément |
| Vérification des app OAuth grand public | Configuration individuelle à court terme ; vérifier les obligations et obtenir les autorisations avant OAuth partagé |
| Hallucinations et CV inexacts | Contrôle des preuves, données factuelles, relecture et historique |
| Spam et dépôts répétitifs | Limitation, dédoublonnage, validation par candidat et traçabilité |
| Coûts IA | Mode léger/local sans OpenAI, superviseur optionnel, plafonds et mesures de consommation |
| Exposition locale ou perte de données | Coffre OS, sauvegarde chiffrée, contrôle du réseau local, rétention et suppression |
| Fragmentation des systèmes | Installation légère d'abord, packaging multi-OS et mobile avec matrice réelle |
| PC hors ligne, OS limitant le push | Journal durable et cache daté ; synchronisation après reprise ; hôte toujours allumé optionnel |
| Données envoyées au relais mobile | Push minimal opaque, coffre, pairage sécurisé, aucun secret/CV/mail dans la notification |
| Conflits de modification PC/mobile | Contrôle de version, réconciliation explicite et invalidation des actes |
| Dépassement RAM ou budget IA | Diagnostics, préfiltrage déterministe, quotas, reprise sans repli cloud implicite |

Décisions du propriétaire encore nécessaires : licence de distribution, politique de publication et éventuel modèle économique, liste initiale des fournisseurs à privilégier, budget éventuel pour les services, portée du mode distribué, modalités de support. Le plan proposé ne présume pas un service hébergé payant.

## 8. Prochaine action recommandée

Commencer par le socle P0 existant **JP-001, JP-004, JP-009, JP-011, JP-017, JP-018, JP-041 et JP-065**, en poursuivant **JP-073, JP-074, JP-092, JP-097, JP-098 et JP-101** et le diagnostic JP-105, après le socle JP-089/091 reçu. Tester le moteur léger sur un PC sans modèle, vérifier la chaîne d'une offre fictive de bout en bout et une vraie intégration avec des comptes de test autorisés. Ensuite réaliser le pairage et le compagnon mobile avec flux de notifications et approbations, plutôt que commencer par un service cloud ou distribuer plusieurs workers.

### Documents associés

- [Bilan v2.0.0, tests et tickets](AVANCEMENT_V2_0.md)
- [Bilan v1.9.0, tests et tickets](AVANCEMENT_V1_9.md)
- [Bilan v1.8.0, tests et tickets](AVANCEMENT_V1_8.md)
- [Guide du Web Push facultatif](../../PUSH.md)
- [Bilan v1.7.0, tests et tickets](AVANCEMENT_V1_7.md)
- [Guide du compagnon mobile](../../MOBILE.md)
- [Bilan v1.6.0, tests et tickets](AVANCEMENT_V1_6.md)
- [Bilan v1.5.0, tests et tickets](AVANCEMENT_V1_5.md)
- [Spécification mobile, notifications, profils et contrats d'agents](SPEC_MOBILE_AGENTS.md)
- [Guide complet d'installation, configuration et dépannage](../../INSTALLATION.md)
- [README — démarrage rapide et fonctionnalités](../../README.md)
- [Feuille de route historique](ROADMAP.md)

Le rapport est le cahier de reprise proposé ; l'état des tickets doit être actualisé après chaque recette, avec le commit, les tests et les éventuelles limitations observées.

- [Bilan v2.1.0, tests et tickets](AVANCEMENT_V2_1.md) — JP-050 à JP-053 partiels.

- [Bilan v2.2.0, tests et tickets](AVANCEMENT_V2_2.md) — JP-054 et JP-055 partiels ; Interview Coach textuel, révisions, mobile et quiz locaux.

- [Bilan v2.3.0 et tests](AVANCEMENT_V2_3.md) — JP-056 partiel, conditions déclarées et négociation locale.

- [Bilan v2.4.0 et tests](AVANCEMENT_V2_4.md) — JP-018/019/024 restent partiels ; identité et disponibilité renforcées.

- [Bilan v2.5.0 et tests](AVANCEMENT_V2_5.md) — surveillance périodique bornée ; JP-024 et JP-103 restent partiels.

- [Bilan v2.6.0](AVANCEMENT_V2_6.md) — navigateur local ; aucun ticket complet supplémentaire validé.

- [Bilan v2.7.0](AVANCEMENT_V2_7.md) — lecture HTML et journal navigateur ; aucun ticket complet supplémentaire validé.

- [Bilan v2.8.0](AVANCEMENT_V2_8.md) — JP-002, JP-004, JP-009, JP-065 et JP-077 reçus ; registre de réception et états explicites.

- [Bilan v2.9.0](AVANCEMENT_V2_9.md) — 20 réceptions supplémentaires locales ; 29 reçus sur 112.
