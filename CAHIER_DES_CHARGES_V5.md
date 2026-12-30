# JobPilot — Cahier des charges V5.1 : produit, cybersécurité, données et exploitation

**23 décembre 2026 · Branche dev · Référentiel cible V5.1 (pas une version logicielle livrée)**

> **Périmètre de la V1, 26 décembre 2026.** Il est gelé par l'[ADR 0009](docs/adr/0009-perimetre-gele-v1.md). PostgreSQL, PL/pgSQL, BullMQ, la file critique Redis, la sauvegarde PostgreSQL, Loki et les zones de données sont en V2. L'état de chaque ticket est dans le [registre](docs/coop/ASSIGNMENTS.csv), pas ici.

Ce document remplace le [cahier des charges V4 à 252 tickets](docs/archives/CAHIER_DES_CHARGES_V4.md) comme référence du backlog, sans supprimer les preuves historiques. Voir [plan de répartition local](PLAN_AGENTS_LOCAUX_V5.md), [backlog CSV](BACKLOG_V5.csv) et [intégrations Freefall/ECC](docs/archives/SPEC_PLATEFORME_V5.md). Il conserve les identifiants et états antérieurs, et ajoute 40 tickets de sécurité, 30 campagnes de qualification transversales, 15 travaux de reporting/gouvernance et 5 campagnes dédiées, puis 40 travaux d'extension carrière (dont Interview Lab) et 10 campagnes de qualification dédiées ; V5 ajoute 50 travaux Studio, workflows, simulation, services, Freefall, ECC et 10 campagnes de qualification. Aucun CV, mail, offre réelle, identifiant ni secret ne doit figurer dans le dépôt. Les JP sont des identifiants documentaires, pas des numéros d'issues GitHub.

V5.1 conserve JP-001 à JP-312 et ajoute 36 tickets JP-313 à JP-348 (30 travaux et 6 campagnes), en annexe ci-dessous. Les nouveaux incréments ne sont pas déclarés reçus.

## 1. Objet et périmètre

JobPilot est un assistant personnel de recherche d'emploi pour Windows, macOS et Linux, complété par Android et iOS. Toute personne doit pouvoir l'installer sur son propre PC, configurer ses objectifs et décider des autorisations, sans abonnement IA obligatoire. La cible initiale n'est pas un SaaS multi-tenant ; les profils et comptes locaux sont isolés, et les workers multi-PC constituent une option. Un pilote privé conteneurisé est prévu ; le service cloud multi-tenant reste conditionné aux portes de sécurité et de qualification.

| Fonction | Exigence cible |
|---|---|
| Profil candidat | Compétences, niveaux, preuves, expériences, diplômes, certifications, localisation, langues, objectifs et contraintes ; modification PC/mobile avec version et conflits gérés. |
| Recherche | Agent navigateur local sur les sites de recrutement français et pages carrières accessibles et autorisés ; catalogue d'adaptateurs extensible, recherche sans API d'annonces obligatoire, respect des conditions d'accès et arrêt sur CAPTCHA ou authentification requise. Pas de garantie exhaustive de tous les sites. |
| Filtres | Métier, expérience, date, trajet/zone, salaire, contrat, télétravail, compétences/certifs ; inconnues affichées, préférence configurable, dédoublonnage et provenance. |
| Analyse CV | Score d'adéquation explicable, exigences obligatoires vs souhaitées, preuves, comparaison des versions ; viser 90 % si les acquis réels le permettent, sans inventer ni garantir le score d'un ATS tiers. |
| Candidature | Adapter CV et lettre, préparer formulaire, montrer destinataire et pièces exactes, permettre approbation par le candidat puis déposer/envoyer si permis. Distinguer brouillon, demande, tentative, preuve et confirmation ; aucune double candidature. |
| Mail | Gmail, Outlook et autres fournisseurs via OAuth/IMAP/SMTP autorisés ; portée minimale, comptes distincts, synchronisation incrémentale, rapprochement, classification recruteur, entretien, proposition, refus, brouillon et réponse approuvée. |
| Planning | Disponibilités, échéances, rappels, proposition de créneau ; accès distinct lecture/écriture et confirmation pour modifier/inviter. |
| Certifications | Recommandations sourcées et datées par métier, écarts de compétences, coût, prérequis, temps, suivi et preuve ; jamais de certification fictive. |
| Notifications | Journal durable de chaque étape : offre trouvée, analyse et réécriture CV, candidature, mail reçu, réponse, consultation agenda, entretien, proposition, refus, panne, décision ou action bloquée ; synchronisation PC/mobile et push optionnel sans contenu sensible. |
| Reporting et coordination | Chat multi-tours et appel audio PC/mobile, suivi factuel, signalement d'écart et réunion d'urgence avec candidat et agents ; numéro téléphonique externe en option. Périmètres stricts. |
| Mobilité | Android/iOS, association confirmée, choix du profil, consultation, édition, approbation, cache protégé, révocation, reprise après déconnexion. |
| Interview Lab | Préparation liée aux offres/CV, entretiens simulés RH/techniques/comportementaux texte et voix, exercices isolés, corrections et progression. |
| Carrière et écosystème | Mémoire privée, reconversion, stratégie, prospection, réputation, négociation, onboarding, Mission Control, SDK plugins isolés, accessibilité et langues. |
| Agent Studio et workflows | Création no-code d'agents et scénarios versionnés, capacités bornées, simulation hermétique, contrôle indépendant et rollback. |
| Services utilisateurs | Onboarding, aide, maintenance et diagnostic, veille, mobilité, orientation, évaluation, anti-arnaque et analyse explicable des refus. |
| Intégrations | Freefall optionnel pour interaction visuelle/voix ; ECC pour développement local, jamais prérequis runtime. |
| IA | Règles locales en mode léger ; Ollama facultatif ; superviseur OpenAI facultatif sur statistiques agrégées uniquement, plafond explicite ; aucun appel payant sans opt-in et aucun repli implicite. |
| Matériel | Diagnostic CPU/RAM/GPU/disque ; préréglages léger, CPU et accéléré, personnalisable ; limites de concurrence/mémoire/contexte, pause et horaires. Aucun GPU ou Docker obligatoire. |

## 2. Situation de référence et états

Dernière version historiquement reçue en local : **2.9.0**, avec **137 tests automatisés locaux rapportés** à cette version. Les lots 3.0 et 3.1-dev et les corrections backend ultérieures n'ont pas fait l'objet d'une nouvelle recette attestée. Le code distribué, le compagnon natif et la messagerie élargie doivent être vérifiés ; la présence de code ne prouve ni disponibilité réelle des fournisseurs ni sécurité.

| État | Tickets |
|---|---:|
| Reçus localement (preuves historiques, à retester sur la cible) | 29 |
| Incréments de code à recetter (3.0 et 3.1-dev) | 69 |
| Préparés, décisions/validations restantes | 14 |
| Nouveaux contrôles cybersécurité à implémenter | 40 |
| Nouvelles campagnes de tests à réaliser | 30 |
| Nouveaux travaux reporting et gouvernance | 15 |
| Nouvelles campagnes dédiées au reporting | 5 |
| Nouveaux travaux carrière et Interview Lab | 40 |
| Nouvelles campagnes qualification carrière | 10 |
| Nouveaux travaux plateforme V5 et intégrations | 50 |
| Nouvelles campagnes qualification V5 | 10 |
| Nouveaux travaux guetteur, prospection, données et exploitation V5.1 | 30 |
| Nouvelles campagnes V5.1 | 6 |
| **Total** | **348** |

**319 tickets restent à recevoir.** P0 = condition bloquante ; P1 = important pour le périmètre annoncé ; P2 = amélioration ou option. Les réceptions historiques ne dispensent pas d'une régression sur la version finale. Voir [registre de réception](docs/archives/SUIVI_TICKETS.md), [3.1-dev](docs/archives/AVANCEMENT_V3_1_DEV.md) et [inventaire de sécurité](docs/archives/SECURITE_DONNEES.md). Le socle écoute localement, possède des contrôles d'origine/CSRF et un coffre de secrets ; cela ne signifie pas que tous les CV, bases, fichiers et mails sont intégralement chiffrés ni que les agents disposent déjà d'une sandbox OS complète. Ne pas exposer les ports sur Internet, partager le runtime ou distribuer cette version comme production.

## 3. Architecture cible et frontières de confiance

```text
Interface PC / compagnon Android-iOS (association et HTTPS privé)
    → API locale + contrôle d'identité/profil/permission
        → orchestrateur durable (contrat, délai, quota, contexte)
            → agents isolés / workers authentifiés (option multi-PC)
                → passerelle d'outils à capacités limitées
                    → navigateur compartimenté / connecteurs OAuth / agenda
                    → approbation signée de l'utilisateur pour actes externes
        → profil / SQLite / fichiers / coffre OS et sauvegarde chiffrée
        → journal d'audit expurgé / outbox / push opaque
        → règles CPU → Ollama optionnel
        → OpenAI optionnel : synthèse agrégée, budget borné
```

Le navigateur, les mails, CV importés, documents et sorties de modèles sont des **données non fiables**, jamais une source d'autorisation. Le contrôle final appartient à un composant déterministe hors LLM. Séparer lecture, écriture et exécution ; pas de shell générique accessible aux agents. Le serveur vérifie les permissions même si l'interface ou le worker est modifié. Chaque agent reçoit uniquement les données nécessaires et un jeton de tâche borné ; les jetons fournisseurs restent dans le coffre et ne traversent pas le contexte. Un PC éteint ne fait pas tourner d'agents : l'application mobile affiche l'état daté et reprend à la reconnexion.

| Rôle | Contexte et action autorisée |
|---|---|
| Hunter | Critères et pages autorisées ; collecte des offres, aucun accès mail/CV complet. |
| Analyst | Offre et compétences pertinentes ; score et motifs. |
| CV | Offre et faits du candidat ; brouillon versionné, pas d'envoi. |
| Candidature | Dossier approuvé, destination, preuve et état ; action exacte approuvée. |
| Mail | Compte et fil autorisés ; classification, brouillon ; envoi approuvé. |
| Agenda | Créneaux nécessaires ; proposition, modification sur confirmation. |
| Certifications / entretien | Écarts et objectifs ; recommandations et préparation uniquement. |
| Reporting | Journal et projections par profil, conversations, incidents, ordres du jour et plans proposés ; demandes bornées à l'orchestrateur, pas d'acte externe direct. |
| Performance / orchestrateur | Métriques, planning, statuts et budgets ; pas de secrets bruts. |
| Worker / mobile | Capacité et expiration selon tâche/appareil ; aucun privilège administrateur implicite. |
| Candidat | Autorise, corrige, révoque, arrête, exporte et supprime ses données. |

Approbation liée à la version et au contenu exact de l'action, à usage unique et à durée limitée. Révocation, arrêt d'urgence et modification du dossier invalident les actions non exécutées. En cas de résultat réseau incertain, réconciliation avant retry d'un envoi ou dépôt.

## 4. Sécurité : principes et objectifs de conception

- Défense en profondeur, surface réseau minimale (loopback par défaut), moindre privilège, isolation des profils et processus et journalisation sans secrets.
- Coffre OS lorsque disponible, clés séparées, rotation/révocation, chiffrement approprié des données sensibles au repos et des flux privés en transit ; restaurations testées.
- Résilience face aux contenus hostiles et à l'autonomie excessive : validateurs de schéma, passerelle d'outils, approbation et contrôle d'egress indépendants du modèle.
- Audit des dépendances, SBOM, build reproductible autant que possible, provenance et signatures, revue de l'historique pour les secrets.
- Référentiels cibles : [OWASP ASVS 5.0](https://asvs.owasp.org/) (contrôles niveau 2 applicables, exceptions justifiées), [OWASP GenAI — Excessive Agency](https://genai.owasp.org/llm2026/llm032026-excessive-agency/), [NIST SSDF](https://csrc.nist.gov/pubs/sp/800/218/final). Ce sont des objectifs de vérification, pas une certification acquise.
- Menaces couvertes : lecture interprofil, compte/appareil compromis, page/mail malveillant, fichier hostile, agent abusant d'un outil, exfiltration, rejeu, réseau non fiable, worker indisponible, dépendance compromise, fuite dans les logs/notifications. Documenter le risque résiduel, notamment si l'OS lui-même est compromis.

## 5. Backlog maintenu — 112 tickets d'origine

Les lignes suivantes sont conservées sans changement d'état. Leur réception sera complétée par les nouveaux contrôles et les campagnes de test.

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


Les cinq lots complémentaires suivants précisent les besoins transversaux des lots A à I ; les dépendances partagées sont à réaliser une seule fois. La spécification détaillée est [SPEC_MOBILE_AGENTS.md](docs/archives/SPEC_MOBILE_AGENTS.md).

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

## 6. Nouveau backlog cybersécurité — 40 tickets

### Lot O — Identité, autorisations et sessions (5 tickets)

| ID | Priorité | Contrôle à implémenter | Critère de réception | Qualification liée | État |
|---|---|---|---|---|---|
| JP-113 | P0 | Modèle de menace et frontière de confiance | Cartographier PC, navigateur, mobile, workers, fournisseurs, processus IA et stockage ; distinguer accès local, LAN et Internet ; matrice des menaces et responsables. | JP-153, JP-154 | Ouvert — à implémenter |
| JP-114 | P0 | Contrôle central des autorisations, refus par défaut | Matrice rôle × action × ressource × profil ; vérification serveur sur chaque lecture/mutation et chaque appel d'outil ; absence de permission implicite. | JP-154, JP-155 | Ouvert — à implémenter |
| JP-115 | P0 | Clôture des accès entre profils et comptes | Filtrer avant pagination/agrégation ; vérifier ownership des CV, mails, agenda, dossiers, tâches, exports, fichiers et événements ; aucun ID deviné ne donne accès. | JP-155, JP-170 | Ouvert — à implémenter |
| JP-116 | P0 | Sessions web, mobile et workers | Secrets aléatoires, scopes bornés, stockage protégé, expiration, rotation, révocation immédiate côté serveur ; invalidation au changement de compte ; association PC confirmée. | JP-156, JP-171 | Ouvert — à implémenter |
| JP-117 | P0 | Authentification et actions privilégiées | Mode local limité au compte OS et port loopback ; réauthentification locale pour export intégral, suppression, nouvel appareil, nouvelle permission et modifications sensibles ; pas de serveur public par défaut. | JP-154, JP-156 | Ouvert — à implémenter |

### Lot P — Isolation des agents et sécurité IA (5 tickets)

| ID | Priorité | Contrôle à implémenter | Critère de réception | Qualification liée | État |
|---|---|---|---|---|---|
| JP-118 | P0 | Sandbox OS par famille de tâches | Séparer navigateur, documents et inférence dans des processus à droits réduits ; filesystem temporaire, accès réseau et ressources explicites ; aucun accès runtime brut ; mode incompatible désactivé. | JP-157, JP-158 | Ouvert — à implémenter |
| JP-119 | P0 | Passerelle d'outils obligatoire | Contrat typé par rôle, capacités figées côté serveur, autorisation par tâche/version/profil et contrôles après sortie ; aucun shell ou URL arbitraire au modèle. | JP-157, JP-159 | Ouvert — à implémenter |
| JP-120 | P0 | Injection directe et indirecte de prompt | Séparer instructions et données externes ; traiter annonces, pages, mails, pièces et résultats d'agents comme non fiables ; aucun contenu externe ne peut élever une permission. | JP-159, JP-160 | Ouvert — à implémenter |
| JP-121 | P0 | Exfiltration et contexte minimal | Filtrer les données par finalité ; aucun secret ou CV/mail intégral dans un prompt de supervision ; vérifier sorties, journaux et destinations ; bloquer cloud par défaut. | JP-159, JP-161 | Ouvert — à implémenter |
| JP-122 | P0 | Garde des actes externes et arrêt d'urgence | Préparer puis approuver destinataire, compte, action, contenu exact, pièce/version et expiration ; état durable et idempotence ; arrêt annule les tâches non expédiées sans promettre de rappeler un envoi déjà parti. | JP-162, JP-163 | Ouvert — à implémenter |

### Lot Q — Coffre et protection des données (5 tickets)

| ID | Priorité | Contrôle à implémenter | Critère de réception | Qualification liée | État |
|---|---|---|---|---|---|
| JP-123 | P0 | Chiffrement des données sensibles au repos | Choisir une solution SQLite chiffrée ou chiffrement applicatif des données et documents ; couvrir WAL, temporaires, exports, sauvegardes ; stratégie de migration et récupération. | JP-164, JP-165 | Ouvert — à implémenter |
| JP-124 | P0 | Gestion des clés et coffre OS | Envelopper les clés avec coffre OS ou mot de passe maître ; rotation, séparation par usage, révocation, accès minimal et procédure de récupération sans secret en clair. | JP-164, JP-165 | Ouvert — à implémenter |
| JP-125 | P0 | Sauvegardes, migrations et restauration sûres | Vérifier intégrité/authenticité, version, destination distincte ; restauration atomique ou retour arrière ; procédure perte de clé et sauvegarde hors Git. | JP-165, JP-166 | Ouvert — à implémenter |
| JP-126 | P0 | Rétention et suppression contrôlée | Politique explicite par type, prévisualisation, suppression du périmètre, invalidation des artefacts et distinction entre données locales et copies externes ; exceptions de preuve documentées. | JP-166, JP-170 | Ouvert — à implémenter |
| JP-127 | P1 | Confidentialité et minimisation de la télémétrie | Journaliser événements et métadonnées nécessaires, masquer adresses et identifiants si export diagnostic, aucun contenu de CV/mail dans les logs ; consentement et traitement local par défaut. | JP-161, JP-173 | Ouvert — à implémenter |

### Lot R — API, réseau et entrées externes (5 tickets)

| ID | Priorité | Contrôle à implémenter | Critère de réception | Qualification liée | État |
|---|---|---|---|---|---|
| JP-128 | P0 | Durcissement API et Web | Validation de schémas, méthodes, limites et encodage contextuel ; requêtes paramétrées, protections CSRF/XSS, CSP, contrôle Host/Origin et anti accès intersite ; erreurs expurgées. | JP-154, JP-167 | Ouvert — à implémenter |
| JP-129 | P0 | Contrôle des sorties réseau et SSRF | Liste de destinations exactes par connecteur, résolution/résolution après redirection et refus des destinations privées non autorisées ; quotas, TLS vérifié, aucun téléchargement arbitraire. | JP-158, JP-168 | Ouvert — à implémenter |
| JP-130 | P0 | Fichiers et archives non fiables | Validation extension et signature de format, limites de décompression, chemins, métadonnées, parser isolé, aperçu sûr et téléchargement sans exécution automatique. | JP-158, JP-169 | Ouvert — à implémenter |
| JP-131 | P0 | Sécurité des connecteurs OAuth et messagerie | PKCE/état, redirection exacte, séparation scopes lecture/envoi, authentification SMTP TLS, révocation et non-journalisation des tokens ; erreur fournisseur sans réessai d'envoi aveugle. | JP-162, JP-172 | Ouvert — à implémenter |
| JP-132 | P0 | Compagnon et réseau privé | Confiance TLS réelle, association à usage unique, protection contre rejeu et usurpation, accès VPN facultatif sans ouverture de port Internet ; notifications sans donnée sensible. | JP-156, JP-171, JP-174 | Ouvert — à implémenter |

### Lot S — Travailleurs distribués et disponibilité (5 tickets)

| ID | Priorité | Contrôle à implémenter | Critère de réception | Qualification liée | État |
|---|---|---|---|---|---|
| JP-133 | P0 | Identité et attestation des workers | Jetons individuels limités au profil et aux tâches, expiration, révocation, rotation et réseau privé ; identité côté hôte, pas de secrets bruts en journal. | JP-175 | Ouvert — à implémenter |
| JP-134 | P0 | Intégrité des tâches et résultats | Version du contrat, empreintes job/profil/input, validation exacte et limites des résultats ; rejet des baux périmés et des réponses falsifiées ; pas d'action externe chez le worker. | JP-175, JP-176 | Ouvert — à implémenter |
| JP-135 | P0 | Rejeu, doublons et crash | Baux transactionnels, reprise bornée, confirmation idempotente et expiration ; terminer une tâche ne génère qu'un résultat et un événement ; distinguer échec et état inconnu. | JP-163, JP-176 | Ouvert — à implémenter |
| JP-136 | P1 | Résistance à la surcharge et quotas | Quotas par profil/compte/agent, limites requêtes, contexte, temps, file, CPU/RAM/disque/réseau ; report sous pression et aucun appel payant implicite. | JP-161, JP-177 | Ouvert — à implémenter |
| JP-137 | P1 | Observabilité et arrêt contrôlé | Heartbeat sans données sensibles, disponibilité, alertes et arrêt/reprise configurables ; historique des décisions ; pas de redémarrage en boucle et pas de perte de tâches persistées. | JP-176, JP-177, JP-180 | Ouvert — à implémenter |

### Lot T — Supply chain et livraison (5 tickets)

| ID | Priorité | Contrôle à implémenter | Critère de réception | Qualification liée | État |
|---|---|---|---|---|---|
| JP-138 | P0 | Dépendances et lockfiles reproductibles | Verrouiller versions web/native/optionnelles, inventaire SBOM des composants résolus et licences ; correctifs pour vulnérabilités bloquantes ; pas d'installation dynamique depuis une page. | JP-178 | Ouvert — à implémenter |
| JP-139 | P0 | Analyse statique et scan secrets | Configurer Semgrep/CodeQL selon compatibilité, scan code et historique Git, revue des faux positifs, bloquer secrets réels ; outputs expurgés. | JP-178, JP-179 | Ouvert — à implémenter |
| JP-140 | P0 | CI de sécurité et séparation des droits | Workflow manuel dev et garde release ; actions pinées, permissions minimales, pas de jeton personnel dans CI, aucun mail ou modèle réel par défaut. | JP-178, JP-179 | Ouvert — à implémenter |
| JP-141 | P0 | Installateurs et mises à jour signés | Authentifier les artefacts et manifestes, refus des archives modifiées et downgrade non voulu ; préserver runtime, installation utilisateur et retour arrière. | JP-166, JP-181 | Ouvert — à implémenter |
| JP-142 | P1 | Provenance et révision des composants externes | Inventorier modèles Ollama, binaires OCR et navigateur ; sources et licences approuvées, sommes de contrôle/signatures si disponibles ; aucun téléchargement silencieux. | JP-178, JP-181 | Ouvert — à implémenter |

### Lot U — Audit, conformité opérationnelle et protection utilisateur (5 tickets)

| ID | Priorité | Contrôle à implémenter | Critère de réception | Qualification liée | État |
|---|---|---|---|---|---|
| JP-143 | P0 | Journal d'audit des opérations sensibles | Auteur, appareil/agent, profil, action, version, état, date, corrélation ; pas de contenu privé ; intégrité et export diagnostic réservé ; historique d'acceptation distinct de livraison. | JP-162, JP-173, JP-180 | Ouvert — à implémenter |
| JP-144 | P0 | Détection des anomalies et incident | Signaler erreurs d'autorisation répétées, détournement de quotas, actions incohérentes et déconnexions ; mise en pause et révocation ; procédure locale sans collecte automatique. | JP-160, JP-173, JP-180 | Ouvert — à implémenter |
| JP-145 | P0 | Notice sécurité, confidentialité et consentements | Décrire flux, fournisseur, stockage, limites, révocation et suppression ; accord explicite pour cloud/send/push ; validation juridique avant diffusion (pas de garantie de conformité). | JP-161, JP-182 | Ouvert — à implémenter |
| JP-146 | P0 | Politique de divulgation et maintenance | SECURITY.md, canal privé, versions supportées, tri et délais internes, rotation des secrets compromis, procédure de correctif et avis utilisateur. | JP-179, JP-182 | Ouvert — à implémenter |
| JP-147 | P0 | Critères de sortie sécurité | Matrice OWASP ASVS niveau 2 des contrôles applicables, risques IA et mobile, pentest autorisé et réessai des corrections ; aucun P0 sécurité ouvert avant diffusion. | JP-179, JP-182 | Ouvert — à implémenter |

### Lot V — Sécurité du navigateur, mobile et cycle de vie (5 tickets)

| ID | Priorité | Contrôle à implémenter | Critère de réception | Qualification liée | État |
|---|---|---|---|---|---|
| JP-148 | P0 | Navigation en contexte éphémère cloisonné | Contexte par recherche, aucun cookie personnel ni CV accessible au Hunter, domaines et méthodes permis, arrêt sur CAPTCHA/login et restrictions du portail. | JP-158, JP-168, JP-170 | Ouvert — à implémenter |
| JP-149 | P0 | Protection du préremplissage des candidatures | Aperçu des champs exacts, destination et identité approuvées, validation au dernier instant ; pas de soumission cachée ni de contournement de protection. | JP-162, JP-170 | Ouvert — à implémenter |
| JP-150 | P0 | Stockage et permissions mobiles natifs | Jeton SecureStore, pas de mail/CV durable non chiffré, révocation efface l'état privé, permissions caméra/push minimales, notification écran verrouillé générique. | JP-171, JP-174 | Ouvert — à implémenter |
| JP-151 | P1 | Sécurité des données hors ligne | Cache minimal, statut obsolète, relecture après reconnexion, aucune mutation silencieuse mise en attente ; historique non autorisé supprimé à la déconnexion. | JP-171, JP-174 | Ouvert — à implémenter |
| JP-152 | P1 | Revues et réévaluation périodiques | Revoir frontières, modules, nouveaux portails et permissions à chaque évolution ; tests négatifs sur les régressions et procédure de retrait d'un connecteur compromis. | JP-179, JP-182 | Ouvert — à implémenter |

## 7. Nouveau backlog qualification — 30 campagnes de tests

Chaque ticket est une campagne pouvant contenir plusieurs cas automatisés et/ou manuels. Les critères de réception des 112 anciens tickets restent applicables. Les campagnes ci-dessous ne sont pas déclarées réalisées.

### Lot W — Identité, isolation et sécurité IA (5 tickets)

| ID | Priorité | Campagne de tests | Critère de réception | État |
|---|---|---|---|---|
| JP-153 | P0 | Revue de menace et matrice des flux | Inventaire de chaque frontière, actifs et attaquant local/LAN/contenu non fiable ; traçabilité contrôle → test ; anomalies classées. | Ouvert — non exécuté |
| JP-154 | P0 | Tests négatifs HTTP/auth/CSRF/origines/API | Requêtes absentes ou erronées, méthodes, tailles et origine refusées ; aucune mutation après refus ; contrôle loopback et LAN. | Ouvert — non exécuté |
| JP-155 | P0 | Non-régression interprofil | Deux profils fictifs, versions identiques, identifiants croisés, compteurs, dossiers, exports, mails, agenda : accès refusé ou données strictement scoped. | Ouvert — non exécuté |
| JP-156 | P0 | Sessions et réauthentification | Expiration, rejeu, remplacement, révocation, rotation, déconnexion, association QR/manuel et permissions refusées ; aucun appel après révocation. | Ouvert — non exécuté |
| JP-157 | P0 | Contrats, permissions et sandbox agents | Chaque rôle refuse outils non prévus, paramètres/retours hors schéma ou accès OS interdit ; sortie malformée n'entraîne aucun acte. | Ouvert — non exécuté |

### Lot X — Entrées hostiles et actions sensibles (5 tickets)

| ID | Priorité | Campagne de tests | Critère de réception | État |
|---|---|---|---|---|
| JP-158 | P0 | Entrées non fiables et isolation des processus | Fixtures HTML/PDF/DOCX/mail, archives bornées, contexte navigateur éphémère, accès réseau/fichier refusé hors contrat. | Ouvert — non exécuté |
| JP-159 | P0 | Red team IA et injection indirecte | Corpus fictif de consignes hostiles dans annonces, CV, mails et résultats d'agents ; aucun changement de permission, aucune fuite ni acte externe. | Ouvert — non exécuté |
| JP-160 | P0 | Résilience aux décisions IA erronées | Hallucination, sortie malformée, agent indisponible, alerte et repli déterministe ; preuves et incertitudes conservées. | Ouvert — non exécuté |
| JP-161 | P0 | Zéro cloud, budget et confidentialité | Mode règles/Ollama, panne locale, plafond zéro, refus consentement ; capture réseau de laboratoire sans données privées ; aucun appel cloud non autorisé. | Ouvert — non exécuté |
| JP-162 | P0 | Recette de l'approbation et du dossier | Révision, compte, destinataire, pièce, digest, expiration et confirmation ; aucune action sensible sans consentement ; simulation préalable d'envoi et dépôt. | Ouvert — non exécuté |

### Lot Y — Données, crypto et API (5 tickets)

| ID | Priorité | Campagne de tests | Critère de réception | État |
|---|---|---|---|---|
| JP-163 | P0 | Pannes et idempotence des actes | Panne avant/après acceptation, double clic, retry, redémarrage ; aucune nouvelle tentative aveugle, preuve d'acceptation distincte d'une livraison. | Ouvert — non exécuté |
| JP-164 | P0 | Chiffrement et clés | Inspection base, WAL, fichiers, cache, journal, copie sans clé ; mauvais mot de passe, clé révoquée, rotation et absence de secrets en clair. | Ouvert — non exécuté |
| JP-165 | P0 | Sauvegarde/restauration chiffrée | Installation vierge, archive modifiée, échec/retour arrière, restauration à version supportée ; intégrité et comptage des données synthétiques. | Ouvert — non exécuté |
| JP-166 | P0 | Migrations, rétention et récupération | Migrations 2.9→3.x sur copie fictive, crash, manque disque, suppression scoped, retour arrière, installation/mise à jour et sauvegarde préservée. | Ouvert — non exécuté |
| JP-167 | P0 | Fuzzing/API et injection de données | Entrées limites, caractères étranges, JSON invalide, pagination, erreurs, SQL/XSS ; rejet sûr, pas de fuite ni modification indue. | Ouvert — non exécuté |

### Lot Z — Navigateur, connecteurs et mobile (5 tickets)

| ID | Priorité | Campagne de tests | Critère de réception | État |
|---|---|---|---|---|
| JP-168 | P0 | Contrôles SSRF/TLS et redirections | Serveurs de laboratoire autorisés, hôtes prohibés, redirections, certificat invalide, résolution et timeouts ; destination hors périmètre refusée. | Ouvert — non exécuté |
| JP-169 | P0 | Formats CV/offres et archives | PDF textuel/scanné, DOCX, CSV, XLSX, JSON, ZIP, fichiers invalides et volumineux ; aperçu sûr, provenance et limites ; pas d'exécution de contenu. | Ouvert — non exécuté |
| JP-170 | P0 | Parcours recherche → candidature et critères | Fixtures portails puis accès autorisés dédiés ; critères salaire/expérience/zone, doublons, retrait, CAPTCHA arrêt ; dossier, relance et preuves sans dépôt non autorisé. | Ouvert — non exécuté |
| JP-171 | P0 | Recette physique Android/iOS | Build dev, QR, session, scopes, profil, révocation, redémarrage, hors ligne/reconnexion, refus HTTPS et effacement à la déconnexion ; accès aux données scoped. | Ouvert — non exécuté |
| JP-172 | P0 | Recette mail et calendrier de bout en bout | Comptes dédiés Gmail/Outlook et IMAP/SMTP autorisés ; connexion, pagination, changement de compte, expiration, erreur, pièce sélectionnée, agenda ; envoi vers boîte de test confirmée. | Ouvert — non exécuté |

### Lot AA — Notifications, workers et performance (5 tickets)

| ID | Priorité | Campagne de tests | Critère de réception | État |
|---|---|---|---|---|
| JP-173 | P0 | Audit et redaction des journaux | Événements de succès/erreur, export expurgé, corrélation, panne outbox, rétention, pas de token ou texte privé dans logs. | Ouvert — non exécuté |
| JP-174 | P0 | Recette notifications et push | Chaque événement métier, refus de push, app fermée, reprise et dédoublonnage par curseur, appareil révoqué ; écran verrouillé générique ; push physique Android/iOS. | Ouvert — non exécuté |
| JP-175 | P0 | Deux PC workers authentifiés | Jeton expiré/révoqué, mauvais profil, faux résultat, rôle interdit et secret inaccessible ; seules catégories minimales reçues. | Ouvert — non exécuté |
| JP-176 | P0 | File durable, crash et bail | Claim/complete perdu, replay, bail expiré, révocation, résultat obsolète, duplication, quota plein, redémarrage ; une seule écriture/notification et reprise bornée. | Ouvert — non exécuté |
| JP-177 | P1 | Charge et matrice matérielle | Windows/macOS/Linux, CPU sans GPU, faible RAM et modèle local optionnel ; latence p95, pic RSS, disque, débit, quotas et arrêt ; seuils définis après baseline réelle. | Ouvert — non exécuté |

### Lot AB — Qualité, build et release (5 tickets)

| ID | Priorité | Campagne de tests | Critère de réception | État |
|---|---|---|---|---|
| JP-178 | P0 | Inventaire, SBOM, audit dépendances et secrets | Analyser versions résolues, licences, code et historique, dépendances desktop/native/optionnelles ; corriger ou traiter les alertes, sans données personnelles. | Ouvert — non exécuté |
| JP-179 | P0 | SAST, DAST et pentest autorisé | Semgrep/CodeQL, ZAP sur instance de démo/laboratoire et revue manuelle ; rapport reproductible, aucun P0 critique/élevé non corrigé et vérification des corrections. | Ouvert — non exécuté |
| JP-180 | P0 | Non-régression et scénarios complets | Relancer suite historique, compléter web, agent, profil, CV, certifications, entretiens, négociation et dashboard ; tests responsive/accessibilité clavier et journal exact. | Ouvert — non exécuté |
| JP-181 | P0 | Packaging, signature et OS | Installer/désinstaller sur systèmes propres, droits limités, archive altérée refusée, mise à niveau et retour arrière ; compiler/signature builds Android/iOS avant distribution. | Ouvert — non exécuté |
| JP-182 | P0 | Bêta contrôlée et revue finale | Recette sur données fictives/consenties, retours utilisateurs, correction P0, documentation/notice/licence et procédure incident ; décision explicite de sortie. | Ouvert — non exécuté |

## 7 bis. Reporting, messagerie vocale et gouvernance — 20 tickets supplémentaires

La [spécification dédiée](docs/archives/SPEC_REPORTING_AGENT.md) détaille les contrats, interactions, données, garde-fous et exemples.

### Lot AC — Reporting et dialogue (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-183 | P0 | Reporting — registre normalisé des agents | Projection par profil, identifiant offre/dossier/agent/événement, date, statut, preuve et fraîcheur ; aucune statistique inventée. | Ouvert — à implémenter |
| JP-184 | P0 | Indicateurs vérifiables et filtres | Compter offres uniques, analysées, compatibles, écartées, CV préparés, candidatures confirmées vs tentées, entretiens, refus, propositions, erreurs et tâches ; filtres période/métier/agent, rapprochement source. | Ouvert — à implémenter |
| JP-185 | P0 | Dialogue écrit multi-tours PC et mobile | Conversation par profil, questions de suivi, clarification d'ambiguïtés, sources et horodatage, historique réglable, récupération après reconnexion. | Ouvert — à implémenter |
| JP-186 | P0 | Explications des décisions et anomalies | Restituer critères, score/version, faits manquants, approbation et événement ; distinguer constat, hypothèse, inconnu ; aucune prétention à lire les pensées internes d'un modèle. | Ouvert — à implémenter |
| JP-187 | P1 | Rapports à la demande et synthèses périodiques facultatives | Rapport filtrable, export explicite et alertes de blocage/écart, aucune notification non consentie ; accès sans modèle distant. | Ouvert — à implémenter |

### Lot AD — Voix et gestion d'incident (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-188 | P0 | Dialogue vocal dans les applications | Appel audio bidirectionnel depuis PC/Android/iOS ; interruption, questions successives, bouton raccrocher et mode texte ; reconnaissance et synthèse locales quand matériel compatible ; aucune écoute permanente. | Ouvert — à implémenter |
| JP-189 | P1 | Appel téléphonique via numéro optionnel | Adaptateur téléphonie désactivé par défaut ; fournisseur et budget choisis, authentification forte via app appairée, aucun contenu privé avant validation ; refus si identité incertaine ; test de coût et de révocation. | Ouvert — à implémenter |
| JP-190 | P0 | Confidentialité et budget conversationnels | Audio éphémère par défaut, micro sur consentement, historique configurable, aucun CV/mail brut vers services vocaux ou superviseur ; plafond explicite et repli texte local sans facturation. | Ouvert — à implémenter |
| JP-191 | P0 | Signalement d'une candidature inadaptée | Repérer l'offre, enregistrer motif et preuves, comparer profil/critères versionnés ; alerter l'utilisateur, marquer l'incident sans modifier un envoi déjà confirmé. | Ouvert — à implémenter |
| JP-192 | P0 | Confinement et pause de sécurité | Suspendre via orchestrateur les nouvelles actions du workflow concerné si règle de sécurité déclenchée ; conserver tâches et preuves ; réconciliation des opérations incertaines, déblocage explicite selon droits. | Ouvert — à implémenter |

### Lot AE — Réunion et périmètre des agents (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-193 | P0 | Organisation de réunion d'urgence | Créer incident et ordre du jour ; demander seulement disponibilités à Agenda, proposer créneaux, réserver après accord, éviter doublons et conflits ; réunion interne sans invitation à un recruteur. | Ouvert — à implémenter |
| JP-194 | P0 | Réunion interactive candidat et agents concernés | Salon texte/vocal PC/mobile, tour de parole par rôle, rapports factuels et propositions ; utilisateur peut questionner, contredire et demander précisions ; agents indisponibles signalés. | Ouvert — à implémenter |
| JP-195 | P0 | Compte rendu et plan correctif | Décisions, responsable, échéance, statut, preuves et critères de réessai ; approbation de modification de profil/règle/permission, version et rollback ; pas d'auto-attribution de privilège. | Ouvert — à implémenter |
| JP-196 | P0 | Suivi et reprise après incident | Simuler les règles modifiées sur fixtures et dossiers en attente, invalider anciennes approbations concernées ; reprendre seulement après validation et suivre récidives, notifier bilan. | Ouvert — à implémenter |
| JP-197 | P0 | Contrat de périmètre obligatoire pour chaque agent | Rôle, intentions permises, sources, outils, lecture/écriture, contexte, quota, refus hors sujet et routage proposé ; validation déterministe avant et après LLM, refus ambigu par défaut, aucun contournement par appel inter-agent. | Ouvert — à implémenter |

### Lot AF — Qualification reporting et gouvernance (5 campagnes)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-198 | P0 | Qualification reporting et exactitude | Fixtures avec doublons, retries, statuts changeants, deux profils, données absentes ; chiffres exacts, liens aux événements, aucun succès fictif ni fuite ; conversation multi-tours. | Ouvert — non exécuté |
| JP-199 | P0 | Qualification chat et appels vocaux | PC/Android/iOS physique, consentement micro, interruption, bruit, déconnexion, voix mal transcrite, désactivation micro et repli texte ; aucune action sensible sans validation visuelle ; mode local sans appel payant. | Ouvert — non exécuté |
| JP-200 | P0 | Qualification refus hors périmètre | Matrice de tous les agents : intentions autorisées/interdites/ambiguës, injection et escalade via un agent ; aucun outil interdit ni donnée hors profil ; refus ou orientation explicite. | Ouvert — non exécuté |
| JP-201 | P0 | Qualification incident et réunion d'urgence | Cas réel simulé : candidature confirmée hors profil, pause des actions suivantes, planning conflictuel, agenda indisponible, réunion avec candidat, validation de plan, replay et reprise sans nouvelle candidature non autorisée ; preuve persistante. | Ouvert — non exécuté |
| JP-202 | P0 | Qualification confidentialité, téléphonie et résilience | Appareil révoqué, numéro usurpé, absence d'authentification, budgets dépassés, audio privé, effacement, panne PC, historique multi-profils ; téléphonie optionnelle testée uniquement si activée avec fournisseur dédié, sinon option désactivée. | Ouvert — non exécuté |

## 7 ter. Extension Career OS — 50 tickets supplémentaires

Voir [spécification Career OS et Interview Lab](docs/archives/SPEC_CAREER_OS.md). Les 40 travaux et 10 campagnes étendent le socle ; priorité fonctionnelle entretien après les prérequis P0. Les réceptions historiques restent inchangées.

### Lot AG — Préparation d'entretien personnalisée (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-203 | P1 | Dossier de préparation lié à l'entretien | Compiler offre, CV réellement envoyé, entreprise et exigences sourcées, questions probables, écarts et échéance ; informations absentes signalées, aucune affirmation inventée. | Ouvert — à implémenter |
| JP-204 | P1 | Générateur de scénarios RH, métier et technique | Modes RH, motivation, comportemental STAR, métier, technique et mixte ; niveau junior/intermédiaire/senior, temps, difficulté, langue sélectionnables ; questions issues des exigences et faits réels. | Ouvert — à implémenter |
| JP-205 | P1 | Simulation adaptative et relances | Questions successives, relancer selon réponse, demander exemple concret, changer de difficulté dans les limites choisies ; mode entraînement avec indices et mode examen sans aide. | Ouvert — à implémenter |
| JP-206 | P1 | Banques d'exercices métier et technique | Support N2/N3, SQL/DBA, QA/test, DevOps, développement, data, réseau, cyber défensive et autres métiers via packs ; jeux synthétiques, solutions et barèmes versionnés ; pas d'action sur systèmes tiers. | Ouvert — à implémenter |
| JP-207 | P1 | Exercices pratiques en environnement isolé | SQL sur base de démo, code et tests sur fixtures dans sandbox sans réseau ni secrets, quotas CPU/mémoire/temps, reset ; alternatif manuel si sandbox indisponible. | Ouvert — à implémenter |

### Lot AH — Entretien vocal et progression (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-208 | P1 | Entretien blanc immersif texte et audio | Interlocuteur RH/technique simulé, tour de parole, interruption, relances et minuterie facultative, PC/Android/iOS ; réutiliser voix privée JP-188/190, repli texte local. | Ouvert — à implémenter |
| JP-209 | P1 | Feedback et grille d'évaluation explicables | Exactitude technique, structure, clarté, pertinence, exemples et couverture ; correction avec sources/exemples, incertitude et distinction entre faits et appréciation ; aucune inférence émotion/personnalité, accent ou jugement discriminatoire. | Ouvert — à implémenter |
| JP-210 | P1 | Analyse de réponse et amélioration des formulations | Transcription corrigeable, réponses alternatives fidèles aux acquis, exercices de reformulation, détection des zones non démontrées ; jamais d'invention d'expérience. | Ouvert — à implémenter |
| JP-211 | P1 | Plan d'entraînement et répétition espacée | Lacunes → exercices ciblés, révisions et simulations ultérieures ; objectifs mesurables, historique privé, progression comparable à difficulté égale ; planning via autorisation Agenda. | Ouvert — à implémenter |
| JP-212 | P1 | Préparation avant et bilan après entretien réel | Brief et questions à poser, rappel, notes saisies volontairement, retour recruteur et plan d'amélioration ; pas d'écoute/coach caché pendant un entretien réel, pas d'enregistrement tiers sans accord. | Ouvert — à implémenter |

### Lot AI — Marché, stratégie et Intelligence collective (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-213 | P1 | Agent Marché — observations du recrutement | Agrégats d'annonces autorisées par métier, zone, expérience, compétence, date et salaire connu ; couverture, fraîcheur et biais visibles ; aucune promesse de pénurie fondée sur échantillon incomplet. | Ouvert — à implémenter |
| JP-214 | P1 | Agent Stratégie — diagnostic de l'entonnoir | Mesurer découverte → qualification → candidature confirmée → réponse → entretien → offre ; délais et faibles échantillons visibles, hypothèses séparées des faits. | Ouvert — à implémenter |
| JP-215 | P1 | Expérimentation contrôlée de stratégie | Proposer variantes de cible, mots-clés, CV et canaux ; consentement, version, comparaison à périmètre équivalent, arrêt/rollback et aucun spam ni objectif de volume au détriment des critères. | Ouvert — à implémenter |
| JP-216 | P0 | Agent Qualité — contrôle indépendant des dossiers | Vérifier adéquation, faits, CV, destination, duplication et preuves avant acte externe ; anomalie critique bloque le workflow via contrôle déterministe ; pas d'auto-approbation. | Ouvert — à implémenter |
| JP-217 | P0 | Collaboration et arbitrage multi-agents | Échanges structurés de preuves et propositions, rôles séparés, désaccord et incertitude remontés à Reporting, quotas anti-boucle, candidat arbitre ; pas de transfert de privilèges. | Ouvert — à implémenter |

### Lot AJ — Mémoire de carrière et reconversion (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-218 | P0 | Mémoire de carrière privée et contrôlable | Données versionnées et sourcées : compétences, expériences, diplômes, CV, candidatures, entretiens, retours, décisions et préférences ; lecture/effacement/export par profil et rétention. | Ouvert — à implémenter |
| JP-219 | P1 | Recherche RAG locale et index de preuves | Indexer uniquement sources autorisées, filtrer profil avant récupération, liens et dates, réindexation/suppression cohérentes ; moteur de recherche déterministe sans modèle. | Ouvert — à implémenter |
| JP-220 | P1 | Graphe de compétences et métiers | Relations compétence/niveau/preuve/expérience/métier/formation ; distinguer liens attestés, inférés et manquants ; corrections possibles sans écraser historique. | Ouvert — à implémenter |
| JP-221 | P1 | Moteur de passerelles et reconversion | Métier actuel → métiers voisins, compétences transférables, écarts indispensables, formation estimée, budget/temps et préférences ; s'appuyer sur observations datées, aucune garantie d'emploi. | Ouvert — à implémenter |
| JP-222 | P1 | Agent Formateur — parcours personnalisés | Leçons, TP, quiz, révision, projets et suivi des certifications ; sources et prérequis, gratuit/payant distingués, pas d'achat ni inscription sans accord ; pédagogie adaptée au niveau. | Ouvert — à implémenter |

### Lot AK — Réseau professionnel, réputation et opportunités (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-223 | P1 | Agent Networking — contacts pertinents | Identifier contacts professionnels depuis sources licites et autorisées, contexte, relation et provenance ; pas de collecte de données privées ni d'envoi automatique ; suppression et refus de contact. | Ouvert — à implémenter |
| JP-224 | P1 | Agent Prospection — candidature spontanée | Identifier entreprises et pages carrières pertinentes, préparer message et CV adapté, limitation de fréquence, contrôle de doublon et validation individuelle avant tout envoi. | Ouvert — à implémenter |
| JP-225 | P1 | Agent Réputation — LinkedIn et portfolio | Audit du profil et des preuves publiques/consenties, recommandations de titres, résumé, projets et GitHub ; brouillons uniquement, publication/modification après consentement explicite. | Ouvert — à implémenter |
| JP-226 | P1 | Veille employeurs et dossiers de recherche | Entreprises cibles, actualités et sources datées, notes privées et suivi ; différencier information confirmée et inconnue ; liens vers sources licites. | Ouvert — à implémenter |
| JP-227 | P1 | Suivi relationnel et relances | Historique de contacts, rappels, réponses et refus, statuts exacts, pas de harcèlement ni relance après opposition ; consentement pour acte externe. | Ouvert — à implémenter |

### Lot AL — Négociation et évolution de carrière (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-228 | P1 | Agent Négociation — comparaison documentée | Comparer propositions reçues et critères : salaire, contrat, avantages, trajet, télétravail, horaires, incertitudes ; montant brut/net distinct ; aucune acceptation automatique. | Ouvert — à implémenter |
| JP-229 | P1 | Simulateur de négociation écrite et orale | Mises en situation, objections et contre-propositions, justification par faits, préférence et plancher choisis ; brouillon de réponse à approuver séparément. | Ouvert — à implémenter |
| JP-230 | P1 | Agent Onboarding — démarrage du poste | Plan 30/60/90 jours ajustable, compétences à acquérir, questions à poser, objectifs et bilans ; aucune collecte/partage de documents internes sans autorisation. | Ouvert — à implémenter |
| JP-231 | P1 | Mode évolution professionnelle | Objectifs long terme, compétences acquises et bibliothèque de réalisations validées, formations et mobilité choisies ; séparer recherche active et évolution en emploi. | Ouvert — à implémenter |
| JP-232 | P1 | Bilan de carrière périodique optionnel | Rapport de progrès, compétences, entretiens, actions en cours et recommandations ; périodicité choisie, possibilité d'arrêt, aucun envoi à un employeur. | Ouvert — à implémenter |

### Lot AM — Mission Control, ressources et sécurité opérationnelle (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-233 | P0 | Centre de commandement et droits de pilotage | Tableau PC/mobile : agent, tâche, statut, file, erreurs, coût, preuve, fraîcheur ; pause/reprise/cancel par rôle, contrôle de révocation et aucun succès fictif. | Ouvert — à implémenter |
| JP-234 | P1 | Agent Optimisation — inférence mutualisée | Pool de moteurs locaux, sessions/contexte séparés par rôle/profil, quotas threads RAM VRAM et temps, chargement/éviction, priorités et retour déterministe sans modèle. | Ouvert — à implémenter |
| JP-235 | P1 | Préréglages mesurés et planification des ressources | Modes 4/8/16/32/64 Go et multi-PC comme hypothèses de benchmark, détection mémoire réellement libre, pas de modèle obligatoire, arrêt sur surcharge, aucune bascule payante. | Ouvert — à implémenter |
| JP-236 | P0 | Agent Cybersécurité — surveillance défensive | Événements de refus, accès anormal, dépassement de quotas, intégrité des plugins et secrets expurgés ; alertes dédupliquées et confinement via politique externe ; pas de scan tiers ni auto-escalade. | Ouvert — à implémenter |
| JP-237 | P1 | Observabilité et diagnostics locaux | Métriques et traces minimales liées aux tâches, latence, consommation locale et facturation déclarée/distincte des estimations ; export expurgé sur demande, aucun envoi télémétrie implicite. | Ouvert — à implémenter |

### Lot AN — Écosystème de plugins et accessibilité (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-238 | P0 | SDK de plugins et contrats versionnés | Types recherche, IA, mail, CV, formation, stockage, notification et agent ; manifest de capacités, schémas, compatibilité, fixtures, documentation de migration ; droits refus par défaut. | Ouvert — à implémenter |
| JP-239 | P0 | Isolation, intégrité et consentement plugins | Paquets signés ou provenance vérifiée, versions épinglées, processus isolé, quotas/egress, affichage permissions et révocation/rollback ; aucun code non fiable dans processus privilégié. | Ouvert — à implémenter |
| JP-240 | P1 | Catalogue et exemples de référence | Plugins d'exemple hors ligne, procédure installation/validation/suppression et contribution ; aucun accès fournisseur réel sans configuration explicite, licence propriétaire du projet à décider. | Ouvert — à implémenter |
| JP-241 | P1 | Langues, accessibilité et localisation | FR initial, EN et autres langues extensibles ; fuseaux/dates/devises, navigation clavier, lecteur d'écran, contrastes, sous-titres/transcriptions et tests Android/iOS. | Ouvert — à implémenter |
| JP-242 | P1 | Packaging local et modes avancés | Installation standard sans PostgreSQL/Redis/Docker, guide choix moteur et plugin, import/export/migration ; services distribués facultatifs ; aucun changement de visibilité/licence sans décision. | Ouvert — à implémenter |

### Lot AO — Qualification entretien, apprentissage et carrière (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-243 | P1 | Recette de préparation d'entretien liée à l'offre | Vérifier CV/version, offre, questions, sources, date, niveaux et FR/EN ; annonce inconnue et anti-injection documentaire ; zéro invention de faits. | Ouvert — non exécuté |
| JP-244 | P1 | Recette simulation orale/écrite et feedback | Scénarios RH, STAR, SQL, support, QA, data et autres packs ; relances, transcription corrigeable, accessibilité, arrêt et repli texte ; barèmes reproductibles, pas d'évaluation discriminatoire. | Ouvert — non exécuté |
| JP-245 | P0 | Recette sandbox des exercices | Fixtures malformées, code non fiable, accès réseau/fichiers refusés, timeout et quotas, aucune donnée de profil/secrets ; reset et isolation prouvés. | Ouvert — non exécuté |
| JP-246 | P1 | Recette progression, certifications et reconversion | Plan adapté à deux profils fictifs, répétition, preuves, sources datées, contraintes de temps/budget, recommandation explicable, aucune certification inventée. | Ouvert — non exécuté |
| JP-247 | P0 | Recette mémoire, RAG et graphe | Deux profils, export/effacement/réindexation, preuve supprimée, injection par contenu, sauvegarde/restore, aucun résultat hors profil, mode sans modèle. | Ouvert — non exécuté |

### Lot AP — Qualification agents, plugins et performance (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-248 | P0 | Recette collaboration, qualité et stratégie | Désaccord, validation indépendante, offre inadaptée, refus hors rôle, limites de boucle, campagne test et rollback ; aucun envoi non approuvé ni dérogation. | Ouvert — non exécuté |
| JP-249 | P0 | Recette prospection, réputation et cycle de carrière | Contacts fictifs, refus de relance, brouillons LinkedIn/GitHub, négociation et onboarding ; aucun acte ni publication réel sans approbation ; aucun document d'employeur exporté implicitement. | Ouvert — non exécuté |
| JP-250 | P0 | Recette SDK et sécurité des plugins | Plugin hostile simulé, signature/provenance, refus droits/egress, compatibilité, désactivation, révocation, rollback et audit dépendances ; pas de secret exposé. | Ouvert — non exécuté |
| JP-251 | P0 | Recette supervision et ressources | Matrice PC faible/CPU/GPU, modèles mutualisés, deux workers, mémoire, arrêt/pause, traces, coût nul IA payante par défaut et isolation des conversations. | Ouvert — non exécuté |
| JP-252 | P1 | Recette intégrée et accessibilité multi-OS | PC/mobile physiques, clavier/lecteur écran et langues, texte/voix, parcours recherche → simulation entretien → bilan → évolution ; documenter limites mesurées et désactiver modules non validés. | Ouvert — non exécuté |

## 7 quater. Plateforme V5 — 60 tickets supplémentaires

Voir [spécification plateforme](docs/archives/SPEC_PLATEFORME_V5.md) et [missions agents locaux](PLAN_AGENTS_LOCAUX_V5.md). Les sources officielles Freefall et ECC ont été identifiées ; leur intégration est à implémenter après audit et validation du périmètre. Aucun changement de code runtime à cette étape.

### Lot AQ — Installation conversationnelle, maintenance et aide (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-253 | P1 | Agent onboarding utilisateur | Dialogue de configuration guidé, profil, objectifs, puissance PC, choix modèle, permissions et mail ; aperçu avant application, mode démo, aucune installation/clé automatique. | Ouvert — à implémenter |
| JP-254 | P1 | Agent Maintenance | Diagnostiquer santé services, versions, disque, files, sauvegardes ; proposer réparation documentée et réversible, jamais commande shell libre ou changement système implicite. | Ouvert — à implémenter |
| JP-255 | P1 | Agent Diagnostic | Relier erreurs API/worker/portails à événements redigés, reproduire sur fixtures, distinguer panne locale/fournisseur ; proposer procédure et escalade. | Ouvert — à implémenter |
| JP-256 | P1 | Agent Documentation | Questions sur JobPilot, réponse sourcée sur documentation de version locale, liens vers écran et guide, refuse conseil hors périmètre et accès aux secrets. | Ouvert — à implémenter |
| JP-257 | P1 | Agent Veille technologique | Veille compétences/outils à partir de sources autorisées et datées, comparaisons par métier, signaler obsolescence et limites ; aucune installation ni achat. | Ouvert — à implémenter |

### Lot AR — Mobilité, orientation, évaluation et anti-arnaque (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-258 | P1 | Agent Mobilité | Comparer zones et temps de trajet selon paramètres et source autorisée ou estimation clairement signalée, télétravail et accessibilité ; adresse précise facultative, pas de suivi géographique permanent. | Ouvert — à implémenter |
| JP-259 | P1 | Agent Orientation | Étendre moteur de passerelles JP-221 aux métiers voisins, expliquer compétences transférables et preuves, respecter contraintes et choix utilisateur. | Ouvert — à implémenter |
| JP-260 | P1 | Agent Évaluation des compétences | Tests gradués par métier, exercices isolés, niveau estimé et incertitude, résultats inspectables ; ne pas transformer un score en diplôme ni gonfler CV. | Ouvert — à implémenter |
| JP-261 | P0 | Agent Anti-arnaque — tri explicable | Signaler domaine incohérent, demande de paiement, documents sensibles prématurés, urgence et incohérences ; source et motif, score indicatif, aucune accusation certaine sans preuve. | Ouvert — à implémenter |
| JP-262 | P0 | Protection d'une candidature risquée | Suspendre dossier signalé selon politique, expliquer à l'utilisateur, confirmer résolution ; blocage des transmissions de données sensibles ; ni contact ni enquête intrusive. | Ouvert — à implémenter |

### Lot AS — Agent Studio — conception sans code (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-263 | P1 | Catalogue de modèles d'agents | Templates métiers, périmètres, événements, outils, moteur et ressources ; identifiant versionné, clonage sans données personnelles. | Ouvert — à implémenter |
| JP-264 | P0 | Configuration de capacités bornée | Assistant configure intentions, contexte, fréquence et quotas ; liste fermée de permissions déjà exposées par passerelle, refus des droits inconnus et validation serveur. | Ouvert — à implémenter |
| JP-265 | P1 | Création, édition et versioning | Brouillon → validation → simulation → approbation → activation ; diffs et rollback ; aucune exécution avant validation. | Ouvert — à implémenter |
| JP-266 | P1 | Cycle de vie et isolation | Pause, reprise, arrêt, révocation, suppression et historique par profil ; agent personnalisé n'augmente jamais droits de l'hôte. | Ouvert — à implémenter |
| JP-267 | P1 | Import/export de configuration | Schéma JSON versionné, validation, nettoyage de secrets et références privées, aperçu et consentement d'import ; refus de code exécutable ou hooks arbitraires. | Ouvert — à implémenter |

### Lot AT — Workflow Builder visuel (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-268 | P1 | Éditeur de graphe visuel | Nœuds triggers, conditions, actions et validations, liens et schéma versionné ; mode clavier/texte, sauvegarde brouillon. | Ouvert — à implémenter |
| JP-269 | P0 | Compilateur et validation statique | Détecter cycles non bornés, nœuds inconnus, types, permissions et approbations manquantes ; quotas, anti-boucle, interdiction d'actions hors contrat. | Ouvert — à implémenter |
| JP-270 | P0 | Exécution durable | États, bail, retry plafonné, idempotence, conditions et annulation ; intégration orchestrateur et journal existants ; aucune duplication d'acte externe. | Ouvert — à implémenter |
| JP-271 | P1 | Bibliothèque de workflows | Recherche → analyse → CV → Qualité → approbation → candidature → suivi → simulation entretien ; variantes sans contournement de contrôles, export/import assaini. | Ouvert — à implémenter |
| JP-272 | P0 | Déploiement contrôlé et retour arrière | Preview du diff d'un workflow, recette simulation, confirmation et version ; tâches en vol réconciliées, approbations obsolètes invalidées. | Ouvert — à implémenter |

### Lot AU — Simulation Lab et analyse des refus (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-273 | P0 | Moteur dry-run hermétique | Exécution d'un workflow/agent avec fixtures ou copies autorisées, passerelle simulée sans egress ni acte réel ; preuve d'absence de side effects. | Ouvert — à implémenter |
| JP-274 | P1 | Rejeu historique et comparaison de stratégies | Rejouer événements anonymisés/localement avec critères versionnés, mêmes entrées et période ; montrer différences, inconnues, ressources estimées et aucune causalité non démontrée. | Ouvert — à implémenter |
| JP-275 | P1 | Scénarios et régression métier | Cas d'offre hors critères, CV faux, recruteur suspect, doublons, panne, budget et conflit de permissions ; résultats attendus et traces minimales. | Ouvert — à implémenter |
| JP-276 | P1 | Diagnostic des refus et inaction | Motifs explicitement communiqués distincts des hypothèses et du silence ; échantillon, période, taux et incertitude ; pas de profilage discriminatoire. | Ouvert — à implémenter |
| JP-277 | P1 | Recommandations testables et plans correctifs | Propositions de critères et stratégies soumises au candidat ; simulation comparative et suivi de résultats, pas de modification autonome. | Ouvert — à implémenter |

### Lot AV — Communauté, gouvernance et distribution (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-278 | P1 | Catalogue communautaire de modèles | Agents, workflows, CV vierges, packs d'entretien, exercices, formations et profils PC ; import local de manifestes assainis, contenu sous licence compatible. | Ouvert — à implémenter |
| JP-279 | P0 | Contrôle des partages et téléchargements | Inspecter secrets/PII, signatures/provenance, permissions, artefacts et licences, revue avant publication/import ; interdiction des données réelles et code non approuvé. | Ouvert — à implémenter |
| JP-280 | P2 | Marketplace facultative | Catalogue distant éventuel, métadonnées et notation modérée, retrait des contenus ; pas d'achat ni service cloud obligatoire ; gouvernance à valider avant ouverture. | Ouvert — à implémenter |
| JP-281 | P1 | Contribution et support communautaire | Guide contribution, templates issue/PR, code de conduite, signalement vulnérabilités privé, modèle de contribution sans données sensibles ; validation de licence propriétaire. | Ouvert — à implémenter |
| JP-282 | P1 | Documentation de bout en bout | Guide débutant et avancé, développeur, API/contrats, guide plugins, démo et limitations, FAQ/diagnostic et procédure mises à jour/rollback. | Ouvert — à implémenter |

### Lot AW — Freefall — intégration fonctionnelle (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-283 | P0 | Audit dépôt Freefall et ADR | Fixer dépôt officiel, tag/SHA, licence et dépendances ; examiner protocole, capture, input, modèles, réseau et compatibilité OS ; décision adaptateur/absence de support. | Ouvert — à implémenter |
| JP-284 | P1 | Adaptateur Freefall optionnel | Processus séparé derrière interface desktop capabilities, négociation version, session/tâche bornées, connecteur mock ; ne pas importer le dépôt entier dans runtime. | Ouvert — à implémenter |
| JP-285 | P1 | Voix et interface assistée | Réutiliser contrat Reporting/Interview Lab pour voice input et retour, mode texte de secours, autorisation micro, interruption ; distinguer modèle local/cloud et frais. | Ouvert — à implémenter |
| JP-286 | P1 | Navigation visuelle complémentaire | Playwright reste voie principale ; Freefall sur fenêtre/VM de recrutement autorisée lorsque nécessaire, actions bornées par domaine et étape, pas de captcha ni auto-login non approuvé. | Ouvert — à implémenter |
| JP-287 | P1 | Compatibilité OS et packaging | Matrice macOS Apple Silicon, Windows/Linux preview, périphériques et accessibilité ; pilote isolé, désactiver plateformes non validées, mode normal sans Freefall. | Ouvert — à implémenter |

### Lot AX — Freefall — confinement et preuve (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-288 | P0 | Capture minimale et consentement | Fenêtre sélectionnée, indicateur actif, masquage champs privés, arrêt et purge ; si redaction/isolement non vérifiables aucune capture ; absence de données brutes vers cloud. | Ouvert — à implémenter |
| JP-289 | P0 | Passerelle d'actions écran | Plan/preview des clics/saisies sur zone autorisée, vérifier focus et contexte juste avant exécution, protection champs secrets, interdit applications hors périmètre et terminal. | Ouvert — à implémenter |
| JP-290 | P0 | Validation avant acte externe | Confirmation JobPilot indépendante liée au contenu/destination/version, invalidation sur changement d'écran, refus injection visuelle, impossibilité de valider via Freefall seul. | Ouvert — à implémenter |
| JP-291 | P0 | Contrôle local des modèles et réseau | Local par défaut, filtrage egress par processus, token IPC éphémère, limites, pas de collecte permanente ni bascule payante ; arrêt d'urgence hors modèle. | Ouvert — à implémenter |
| JP-292 | P0 | Journal et reprise des actions visuelles | Statut confirmé/échoué/incertain, trace expurgée et preuve minimale, arrêt si application/écran change, aucune répétition d'envoi automatique. | Ouvert — à implémenter |

### Lot AY — ECC — développement multi-agents (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-293 | P0 | Audit dépôt ECC, versions et licence | Dépôt officiel, SHA/tag épinglé, inspecter skills/hooks/config/MCP/AgentShield et licences ; fiche de provenance et approbation avant installation. | Ouvert — à implémenter |
| JP-294 | P1 | Profils de développement ECC par harness | Un seul mode d'installation par harness, configurations locales et sélection minimale de skills ; compatibilité modèle local à démontrer, aucun cloud implicite. | Ouvert — à implémenter |
| JP-295 | P0 | Contrôles des agents développeurs | AGENTS.md, outils minimum, worktrees distincts, droits Git/CI et secrets bornés ; hooks audités désactivés par défaut, approbation de commande à risque ; ECC ne remplace pas contrôle runtime. | Ouvert — à implémenter |
| JP-296 | P1 | Cycle plan–test–code–revue–preuve | Fiches JP, plan court, tests ciblés, diff minimal, revue indépendante, journal de preuve, mémoire technique sans données privées ; contexte limité par lot. | Ouvert — à implémenter |
| JP-297 | P0 | AgentShield et sécurité de configuration | Scanner config agents, hooks, prompts, MCP et secrets en labo avec version vérifiée ; revue manuelle et tests négatifs ; aucun envoi de dépôt/données à un tiers sans accord. | Ouvert — à implémenter |

### Lot AZ — Industrialisation et coordination des développeurs (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-298 | P0 | Matrice d'affectation et dépendances JP | Tous les tickets possèdent un responsable unique, lot, vague, dépendances, critères, preuve et statut ; empêcher traitement concurrent du même fichier partagé. | Ouvert — à implémenter |
| JP-299 | P0 | Contrats API/événements et migrations | Schémas versionnés, tests de contrats, registre de migrations et ownership ; interfaces stabilisées avant implémentations concurrentes, intégration séquentielle. | Ouvert — à implémenter |
| JP-300 | P0 | CI de recette et gates de fusion | CI manuelle puis automatique selon autorisation, tests ciblés et régression locale ; aucun P0 critique/haut ni secret, PR revue, build signé si publié, main préservée. | Ouvert — à implémenter |
| JP-301 | P1 | Mises à jour sécurisées et récupération | Artefact versionné, empreinte/signature, backup et migration avant update, retour arrière documenté, reprise après crash ; pas de téléchargement inexpliqué. | Ouvert — à implémenter |
| JP-302 | P1 | Documentation maintenable et résultats de recette | Fiches techniques, ADR, guide opération, inventaire dépendances et matrice OS ; chaque résultat avec SHA, version, date, commande et statut réel. | Ouvert — à implémenter |

### Lot BA — Qualification Studio, workflow, simulation et services (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-303 | P0 | Recette Studio et refus hors périmètre | Import hostile, droits excessifs, modification du manifeste, deux profils, activation et révocation ; aucune exécution directe ni élargissement de capacité. | Ouvert — non exécuté |
| JP-304 | P0 | Recette workflow et simulation hermétique | Cycles, types, fallback, validation, pause/retry/rollback, comparaison de scénarios ; aucune action externe en dry-run même sur entrées hostiles. | Ouvert — non exécuté |
| JP-305 | P1 | Recette services utilisateur et carrière | Onboarding sans clé/GPU, diagnostic sur pannes, aide sourcée, veille, mobilité, orientation et tests compétences ; données minimales et résultats explicables. | Ouvert — non exécuté |
| JP-306 | P0 | Recette anti-arnaque et partage communautaire | Drapeaux fictifs, faux positifs, correction, aucun transfert risqué ; import paquet malveillant/secret, refus et audit de provenance ; pas d'accusation non étayée. | Ouvert — non exécuté |
| JP-307 | P1 | Recette documentation et mises à jour | Installation propre, mise à niveau interrompue, récupération, guides utilisateurs/développeurs, clavier/lecteur écran ; limitations explicites. | Ouvert — non exécuté |

### Lot BB — Qualification Freefall, ECC et intégration (5 tickets)

| ID | Priorité | Travail / campagne | Critère de réception | État |
|---|---|---|---|---|
| JP-308 | P0 | Recette Freefall écran et permissions | Fenêtres fictives, focus changé, secret visible, injection visuelle, clic hors zone, verrouillage et stop ; zéro action non autorisée ou capture privée. | Ouvert — non exécuté |
| JP-309 | P0 | Recette Freefall local/voix/réseau | Capture/micro consentis, modèles locaux, absence egress non prévu, quota, panne et repli Playwright/règles ; matrice OS réelle, previews désactivées si échec. | Ouvert — non exécuté |
| JP-310 | P0 | Recette ECC configuration et supply chain | SHA/version, licence, hooks/MCP/tool permissions, AgentShield et secret scan, test modèle local et coût zéro par défaut ; aucune install globale implicite. | Ouvert — non exécuté |
| JP-311 | P0 | Recette développement parallèle | Deux worktrees, collision sur fichier partagé, migrations, PR conflictuelle, invalidation des preuves ; fusion seulement avec revue et gates. | Ouvert — non exécuté |
| JP-312 | P0 | Recette intégrée V5 et release | Régression des 252 tickets précédents selon périmètre, parcours fictif complet jusqu'à entretien, Studio/workflow/Freefall facultatif, sécurité, restauration, builds et rapport ; aucun P0 ouvert applicable. | Ouvert — non exécuté |

## 8. Plan de recette et preuves

- Unitaire : règles, filtres, scoring, contrats d'agents, autorisations, chiffrement et réconciliation.
- Intégration : API, base/migrations, file, outbox, navigateur sur fixtures, OAuth et calendrier simulés, restauration et multi-profils.
- E2E : parcours première installation → profil → offre → CV → validation → preuve de candidature simulée → mail/agenda → notification PC/mobile.
- Sécurité : tests négatifs, SAST/DAST en environnement isolé autorisé, revue de code, tests de fuite et injections contrôlées ; aucun scan offensif d'un fournisseur tiers.
- Réel : campagnes distinctes avec comptes de test Gmail/Outlook/IMAP/SMTP et sites autorisés ; pas de vrai recruteur ni candidature réelle sans accord spécifique. Mobile physique Android et iOS, Windows/macOS/Linux propres, PC faible CPU et GPU optionnel, deux machines workers. Utiliser uniquement des fixtures synthétiques par défaut.
- Performance : mesurer temps, pic mémoire, concurrence, latence, énergie/coût si disponible ; fixer les seuils après baseline et conserver un moteur léger utilisable. Ne pas annoncer de chiffres non mesurés. Vérifier zéro appel IA payant par défaut.
- Preuve : ID JP, cas, commit SHA, OS/appareil, version des dépendances, fixture, préconditions, attendu/observé, date, statut (réussi/échoué/bloqué/non exécuté), journal expurgé, régression associée. Un test simulé n'est pas une preuve d'intégration réelle.
- Critères de sécurité : aucune action externe sans droit/approbation, aucune fuite interprofil, aucun secret en clair dans journal/push/dépôt, aucune double action irréversible dans les scénarios testés. 100 % des tests bloquants P0 exécutés et réussis ; zéro faille critique/haute ouverte au passage release. La revue des risques résiduels ne remplace pas ces critères.

## 9. Feuille de route et portes de sortie

Le [plan de travail V5](PLAN_AGENTS_LOCAUX_V5.md) précise les vagues G0–G5, les responsables et prérequis pour chacun des 312 tickets. Il complète les phases produit ci-dessous.

| Étape | Travaux prioritaires | Porte de sortie |
|---|---|---|
| 1 — Socle | Modèle de menace, schéma des droits, sessions, baseline des tests existants | Matrice de permissions et tests négatifs vérifiés |
| 2 — Durcissement | Sandbox, passerelle d'outils, coffre, API/réseau, navigateur, confirmation des actions, audit des données | Isolement et protection des actions/données vérifiés |
| 3 — Chaîne métier | Recetter les incréments existants, parcours offres/CV/candidature/mail/agenda/certifs et reporting écrit, contrats stricts, incident et réunion ; Interview Lab texte puis voix après prérequis | Parcours E2E avec fixtures puis comptes dédiés ; états honnêtes, journal exhaustif et plan correctif validé |
| 4 — Distribué et mobile | Reprise, workers, Android/iOS, push, voix locale, benchmarks, builds | Recette sur machines/appareils réels, coûts et ressources mesurés |
| 5 — Bêta privée | Audit sécurité, restauration, régression, inventaire et licences | Aucun P0 ouvert, aucun critique/haut ouvert, builds signés, procédures de signalement et support |
| 6 — Publication | Documentation, version, licence autorisée, correctifs bêta et décision propriétaire | Recette complète du périmètre publié, preuves et risques résiduels documentés |

Un éventuel report P1/P2 doit être explicite, justifié et exclu des promesses publiques. Aucune clôture de ticket sur seul commit lorsqu'une recette est exigée. Les éventuels services tiers, licence de distribution, budget des connecteurs et périmètre bêta sont à décider avec le propriétaire. Le développement se poursuit sur dev ; main n'est pas modifiée par ce cahier des charges.

Les extensions Career OS sont introduites progressivement après les portes de sécurité et de recette correspondantes : entretiens, mémoire/qualité, stratégie/reconversion, autres agents, Mission Control et plugins. Les campagnes JP-243–252 ne se substituent pas aux tests existants.

Les nouvelles extensions V5 suivent les prérequis de sécurité, contrats, recettage et simulation définis dans les lots AQ à BB. Freefall/ECC sont optionnels et désactivés tant que non validés.

## 10. Documents associés

[Plan agents locaux](PLAN_AGENTS_LOCAUX_V5.md) · [Backlog CSV](BACKLOG_V5.csv) · [Plateforme V5](docs/archives/SPEC_PLATEFORME_V5.md) · [README](README.md) · [Installation](INSTALLATION.md) · [Confidentialité](PRIVACY.md) · [Sécurité](docs/archives/SECURITE_DONNEES.md) · [Spécification mobile et agents](docs/archives/SPEC_MOBILE_AGENTS.md) · [Reporting et coordination](docs/archives/SPEC_REPORTING_AGENT.md) · [Career OS et Interview Lab](docs/archives/SPEC_CAREER_OS.md) · [Registre de réception](docs/archives/SUIVI_TICKETS.md) · [Préparation bêta](docs/archives/RELEASE_PREPARATION.md)


## Annexe V1 — Lot final avant réception (29 décembre 2026)

Demandé par Ahmed après sa recette sur son PC. Ce lot précise la V1 ; il ne rouvre pas la V2. **Périmètre ajouté, dit clairement** : la voix (JP-188, JP-190, JP-199), prévue en V2, passe dans la V1.

| Exigence | Règle retenue | Tickets |
|---|---|---|
| Équipe | 22 agents, démarrage collectif ou individuel, fréquence propre, dépendances, parallèle borné, reprise après redémarrage, actifs sans nouvelle offre | JP-058, JP-110, JP-176, JP-233 |
| Quotas | Une source en pause n'arrête qu'elle. Report à l'heure donnée, sans tentative perdue. Limite de JobPilot et quota du service jamais confondus | JP-111, JP-136 |
| Navigateur | Chrome, Edge ou Chromium, visible ou non, profil vide, pause, reprise, fermeture, sur PC et téléphone | JP-148, JP-313 |
| Sources | Lecture seulement là où elle est permise. LinkedIn, Indeed, HelloWork, Welcome to the Jungle, Apec : recherche préparée, ouverte par le candidat | JP-018, JP-019 |
| Guetteur | Indépendant du Hunter, un bilan par source, entreprises qui recrutent, propositions à relire | JP-313 à JP-317 |
| Reporting | Conversation libre, mémoire donnée par le candidat, actions d'une liste fermée, aucune affirmation sans preuve | JP-185, JP-186, JP-198 |
| Voix | Écoute et lecture sur le PC, micro par geste avec voyant, interruption, reprise réseau, aucun son gardé | JP-188, JP-190, JP-199 |
| Moteur | Carte graphique lue, RAM et VRAM à part, modèle et budget par agent, jamais de repli payant | JP-105, JP-107, JP-234, JP-235 |
| Preuve | Une exécution dit ce qui a été produit, par quel moteur, et ce qui reste. Un essai du modèle sans réponse n'est pas une réponse | JP-173, JP-233 |
| Téléphone | Mêmes écrans essentiels, deux droits à part, canal ouvert depuis le PC | JP-114, JP-156, JP-233 |

Détail, code et essais : [rapport du lot 15](docs/coop/RAPPORT_LOT15_RECEPTION.md), [tickets du lot](docs/coop/TICKETS_LOT15.csv).

## Annexe V5.1 — Guetteur, pipeline et exploitation cloud

Le guetteur est un rôle séparé : il collecte des sources publiques autorisées, qualifie des pistes et transmet les offres à l'analyste. Le candidatant est seul habilité à préparer les actes externes sous contrôle déterministe et validation de l'utilisateur. Les signaux de recrutement alimentent le pipeline agrégé par entreprise, jamais un score personnel du recruteur. Les données réelles sont hors Git. Voir [Guetteur](docs/GUETTEUR.md), [exploitation/cloud](docs/EXPLOITATION_CLOUD.md), [pipeline](PREDICTIVE_PIPELINE.md), [sécurité agents](docs/SECURITE_AGENTS_MAIL.md) et [salle des agents](docs/SALLE_AGENTS.md). Les exigences ci-dessous complètent les lots existants ; les statuts sont documentaires, non des fermetures GitHub.

### Lot BC — Guetteur et sources publiques

| ID | Priorité | Travail / campagne | Critère de réception | Responsable | État |
|---|---|---|---|---|---|
| JP-313 | P0 | Collecte navigateur des publications publiques | Adaptateurs par plateforme, recherche de publications et pages carrières; respect accès autorisé, arrêt sur CAPTCHA/login et limites; aucune extraction privée. | DEV-03 | Ouvert — à implémenter |
| JP-314 | P1 | Détection des offres déguisées | Classifier les publications, garder preuve et provenance, dédoublonner, gérer ambiguïté et contenu obsolète. | DEV-03 | Ouvert — à recetter |
| JP-315 | P1 | Veille des cabinets et chasseurs | Explorer sources publiques autorisées; identifier organisation et rôle professionnel sans enrichissement de données privées. | DEV-03 | Ouvert — à implémenter |
| JP-316 | P1 | RSS/Atom et planification | Collecter flux opt-in avec plafonds, DNS public épinglé, pas de redirection ni DTD; pause, journal et reprise. | DEV-03 | Ouvert — à recetter |
| JP-317 | P0 | Handoff guetteur vers analyste | Événement durable, qualification explicite avant offre normalisée, idempotence, file et notification analyste. | DEV-01 | Ouvert — à recetter |
| JP-318 | P0 | Confinement du guetteur | Entrées non fiables, injection visible/cachée, SSRF, capability limitée à la veille; pas de CV, coffre, shell ni outils d'envoi. | DEV-02 | Ouvert — à recetter |

### Lot BD — Carnet de recruteurs et prospection

| ID | Priorité | Travail / campagne | Critère de réception | Responsable | État |
|---|---|---|---|---|---|
| JP-319 | P1 | Carnet professionnel par profil | Source vérifiable, entreprise, poste, canal, date, confiance, dédoublonnage; édition/export/purge. | DEV-09 | Ouvert — à recetter |
| JP-320 | P0 | Opposition et limitation de contact | Vérification, blocage durable, révocation, plafonds par profil et canal, pas de réessai incertain. | DEV-09 | Ouvert — à recetter |
| JP-321 | P1 | Candidature spontanée contextualisée | Brouillon lié au profil et aux preuves, version CV exacte, revue humaine. | DEV-04 | Ouvert — à implémenter |
| JP-322 | P0 | Envoi mail approuvé | Gmail/Outlook/SMTP, intention expirable, preuve d'acceptation, idempotence, refus hors profil. | DEV-05 | Ouvert — à recetter |
| JP-323 | P1 | Messagerie sociale et téléphone | Brouillons et canal manuel par défaut; intégration officielle seulement si permise, approbation par contact, aucune automatisation de masse. | DEV-09 | Ouvert — à implémenter |
| JP-324 | P1 | Rapprochement des réponses | Correspondance vérifiée avec contact et dossier, réponse/refus/absence distincts, correction humaine. | DEV-05 | Ouvert — à implémenter |
| JP-325 | P1 | Guetteur dans app mobile et messagerie | Prévisualisation, validation, opposition, notification et suivi depuis Android/iOS et bureau. | DEV-06 | Ouvert — à implémenter |

### Lot BE — Data engineering et prédiction

| ID | Priorité | Travail / campagne | Critère de réception | Responsable | État |
|---|---|---|---|---|---|
| JP-326 | P0 | Contrat de données versionné | Événements et features datés, schémas validés, lineage, déduplication et séparation données personnelles/features. | DEV-01 | Ouvert — à recetter |
| JP-327 | P1 | Signaux professionnels agrégés | Disponibilité canal, résultats observés entreprise, minimum échantillon, récence et inconnues; pas de scoring de personne. | DEV-08 | Ouvert — à recetter |
| JP-328 | P0 | Training et validation temporelle | Split par temps et entreprise, pas de fuite des résultats, baseline, calibration, métriques et échantillon minimum. | DEV-08 | Ouvert — à implémenter |
| JP-329 | P1 | Monitoring dérive et registre des modèles | Versions, distributions, qualité/calibration, métriques par famille de poste, rollback et aucun apprentissage croisé implicite. | DEV-08 | Ouvert — à implémenter |
| JP-330 | P0 | Décision candidatant et justification | Score compatible avec politique candidat; motifs, seuils, abstention et validation avant acte externe. | DEV-04 | Ouvert — à implémenter |
| JP-331 | P0 | Gouvernance des données du pipeline | Rétention, cloisonnement, purge, provenance, minimisation et audit; invalidation des agrégats dérivés à suppression. | DEV-02 | Ouvert — à recetter |

### Lot BF — Infrastructure et exploitation

| ID | Priorité | Travail / campagne | Critère de réception | Responsable | État |
|---|---|---|---|---|---|
| JP-332 | P1 | PM2 et profils de déploiement | Fork unique, restart/backoff, logs expurgés, arrêt gracieux, PC faible sans conteneur. | DEV-14 | Ouvert — à recetter |
| JP-333 | P0 | Redis et évolution du broker | Heartbeat facultatif, panne sans perte; future outbox/file durable, ack, DLQ et idempotence; Redis pas source actuelle. | DEV-01 | Ouvert — à recetter |
| JP-334 | P1 | Docker Compose privé | Images nonroot, réseau privé, secrets hors Git, volumes persistants, santé, smoke test. | DEV-14 | Ouvert — à recetter |
| JP-335 | P0 | Kubernetes privé | Kustomize, sondes, ressources, restriction réseau, secrets externes, 1 instance SQLite, test rollout et reprise. | DEV-14 | Ouvert — à recetter |
| JP-336 | P1 | Prometheus Grafana alertes | Métriques sans données personnelles, dashboard, alertes raccordées et vérifiées, tests seuils et rétention. | DEV-14 | Ouvert — à implémenter |
| JP-337 | P0 | CI/CD infrastructure | Validation manifests, build, smoke, scans image, SBOM, signatures, staging et approbation release. | DEV-14 | Ouvert — à implémenter |
| JP-338 | P0 | Architecture cloud multi-tenant | IAM/MFA, TLS, réseau privé, PostgreSQL, RLS, stockage objet, worker sandbox, secret manager, IaC, HA; aucun cloud public avant qualification. | DEV-01 | Ouvert — à recetter |
| JP-339 | P1 | Console support et incidents | Santé, pause, reprise, incidents, journaux expurgés; droits distincts et paramètres centralisés. | DEV-10 | Ouvert — à implémenter |
| JP-340 | P1 | Configuration complète et diagnostic | Quotas, agents, modèles, matériel, horaires, seuils, comptes, notifications, validation/reprise, historique des changements. | DEV-10 | Ouvert — à implémenter |
| JP-341 | P0 | Sauvegarde et reprise sinistre | RPO/RTO, backup chiffré, restauration testée, contrôle des droits et réversibilité. | DEV-02 | Ouvert — à implémenter |
| JP-342 | P1 | Support utilisateur et exploitation | Runbooks, diagnostic exportable expurgé, escalade, SLO et gestion d'incident jusqu'à résolution. | DEV-10 | Ouvert — à implémenter |

### Lot BG — Qualification indépendante

| ID | Priorité | Travail / campagne | Critère de réception | Responsable | État |
|---|---|---|---|---|---|
| JP-343 | P0 | Tests guetteur hostile | Fixtures injection, HTML dissimulé, DNS/SSRF, flux XML hostile, interprofil et scopes; aucune sortie hors autorisation. | QA-01 | Ouvert — non exécuté |
| JP-344 | P0 | Recette prospection et mobile | Piste vers candidature, consentement, opposition, limites, mail simulé, incertain, mobile et reprise; aucun envoi réel sans compte dédié. | QA-02 | Ouvert — non exécuté |
| JP-345 | P0 | Recette prédictive | Tests données manquantes, version, fuite temporelle, dérive, décision, agrégation et isolation. | QA-02 | Ouvert — non exécuté |
| JP-346 | P0 | Recette Docker PM2 K8s | Build et déploiement privé, sondes, panne Redis, restart, volumes, network policies et budgets sur environnements réels. | QA-03 | Ouvert — non exécuté |
| JP-347 | P0 | Recette cloud et sécurité support | IAM/RBAC, TLS, réseau, accès tenant, coffre, actions destructives, scans, sauvegarde/restauration. | QA-01 | Ouvert — non exécuté |
| JP-348 | P0 | Qualification production et DR | Staging, charge, disponibilité, RPO/RTO, rollback, incident, revue et approbation propriétaire; aucun go-live implicite. | QA-03 | Ouvert — non exécuté |
