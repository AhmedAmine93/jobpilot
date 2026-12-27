# JobPilot — Personal AI Career Operating System

**Vision produit étendue · 22 décembre 2026 · spécification cible, non livrée**

Ce document complète le [cahier des charges V5](../../CAHIER_DES_CHARGES_V5.md) et la [spécification Reporting](SPEC_REPORTING_AGENT.md). Les fonctionnalités préexistantes sont enrichies, non remplacées. Le périmètre de base demeure local, installation individuelle, sans abonnement IA obligatoire. La vision open source et la distribution publique restent soumises au choix de licence du propriétaire et à la recette. Les exemples ci-dessous sont fictifs.

L'extension plateforme V5 ([spécification](SPEC_PLATEFORME_V5.md)) précise Studio, Workflow Builder, Simulation Lab et Freefall/ECC sans modifier les tickets Career OS.

## 1. Interview Lab — priorité fonctionnelle après le socle sécurité

### Parcours candidat

1. Choisir un entretien du planning, une offre enregistrée ou un métier cible (entretien libre).
2. Construire un dossier de préparation : descriptif d'offre, version du CV utilisée si connue, faits vérifiés du candidat, compétences requises, informations entreprise et sources datées, points à clarifier, format et durée.
3. Choisir le mode **RH / technique / comportemental / métier / mixte / négociation**, type de recruteur simulé, niveau, difficulté, langue, durée, texte ou voix ; afficher les limites et autorisations micro.
4. Effectuer un entretien blanc en mode entraînement (indices/correction immédiate) ou examen (retours à la fin). Questions et relances adaptées à la réponse, interlocuteur simulé signalé, pause/reprise et interruption. Aucun appel vers un recruteur.
5. Pour le technique, ouvrir un exercice isolé sur données synthétiques : SQL, diagnostic d'incident, code, tests, log ou étude de cas. Pas de connexion à une production ni à un serveur tiers.
6. Recevoir un compte rendu : questions, réponses/transcription corrigeable, points solides, erreurs, connaissances manquantes, exemples de réponse factuels et plan d'entraînement. Programmer une nouvelle simulation avec Agenda sur confirmation.
7. Avant l'entretien réel, afficher une fiche de révision et les questions à poser au recruteur. Après, proposer un bilan via notes volontaires et retours reçus. Interdiction de l'écoute cachée ou de l'assistance dissimulée pendant un recrutement réel.

### Bibliothèque initiale de packs

| Pack | Exemples de sujets / exercices |
|---|---|
| RH et motivation | Présentation 90 secondes, parcours, motivation, disponibilité, prétentions, situation difficile, questions au recruteur. |
| Comportemental | STAR (situation, tâche, action, résultat), collaboration, gestion d'erreur, escalade, priorités. |
| Support applicatif N2/N3 | Qualification incident, analyse log, API, diagnostic SQL, SLA, RCA, escalade, communication métier, MCO/RUN. |
| SQL / DBA | Jointures, transactions, index, plans d'exécution sur fixtures, sauvegardes/restauration, privilèges, dépannage Oracle/PostgreSQL/SQL Server et NoSQL selon pack. |
| QA / Testeur | Cas de test, régression, API, reproduction de bug, risque, automatisation sur projet fictif. |
| Développement | Node/Python/Java ou pack choisi, revue de code, tests, architecture, traitement d'erreur. |
| DevOps | CI/CD, Docker, observabilité, rollback, incident de déploiement, configuration de laboratoire. |
| Data | Pipelines, qualité de données, SQL, ETL, modélisation, statistiques et validation. |
| Réseau / cyber défensive | Adressage, DNS, diagnostic de connectivité, contrôle d'accès, gestion d'incident dans labo autorisé. |
| Autres métiers | Packs métier extensibles (fonctionnel, gestion, hôtellerie, etc.) sans présumer une expertise du candidat. |

Les packs sont versionnés, leurs solutions/rubriques vérifiées ; le candidat peut choisir les compétences et le niveau. Les questions générées complètent les banques, ne remplacent pas leur validation. L'exécution de code/SQL est restreinte à une sandbox éphémère sans secret, sans réseau, sans accès hôte, avec limites strictes. Sans sandbox adéquate : réponse écrite et correction, pas d'exécution risquée.

### Barème explicable

Critères observables par question : exactitude, pertinence et couverture, structure (STAR si pertinent), exemples fondés sur le profil et clarté. Exemple d'évaluation indicative sur 100 : 40 exactitude, 25 pertinence/couverture, 15 structure, 10 preuves, 10 clarté ; barème configurable et adapté au pack, pas un score de recrutement ni une prédiction d'embauche. Montrer les motifs, preuves et incertitudes ; un transcript erroné peut être corrigé avant recalcul. Aucun jugement d'accent, de traits psychologiques, d'âge, de genre, d'origine ou d'émotion inférée ; pas de reconnaissance biométrique. Ne jamais inventer d'expérience ni présenter un exemple pédagogique comme un accomplissement réel.

Exemple de restitution fictive : « Votre explication de la jointure est correcte. Vous n'avez pas justifié l'index ; voici l'exercice et la correction. Refaire une simulation du même niveau pour mesurer la progression. » L'entraînement peut être planifié dans le calendrier uniquement via Agenda et ses permissions.

## 2. Agents et collaboration

| Rôle ajouté ou renforcé | Entrées minimales / sorties autorisées | Hors périmètre |
|---|---|---|
| Marché | Annonces autorisées agrégées, période/zone/métier → tendances, couverture et limites | Accéder aux mails, garantir l'emploi |
| Stratégie | Entonnoir agrégé, objectifs et contraintes → hypothèses et propositions de campagne | Modifier les règles ou postuler sans approbation |
| Networking | Contacts professionnels autorisés et objectifs → suggestions et brouillons | Collecte privée, envoi direct, relance après opposition |
| Prospection | Entreprises et cibles autorisées → dossiers spontanés à approuver | Contourner un portail ou envoyer en masse sans validation |
| Réputation | Profil/publications/portfolio sélectionnés → audit et brouillons | Publier, modifier compte ou inventer réalisations |
| Formateur | Écarts et objectifs → cours, exercices, quiz, projets et certifications | Inscrire, acheter ou attester un acquis non démontré |
| Interview | Dossier et choix d'entraînement → simulation et bilan | Écouter une réunion réelle à l'insu d'autrui, agir auprès du recruteur |
| Négociation | Conditions et préférences → comparaison et simulation, brouillons | Accepter/refuser une proposition ou envoyer sans accord |
| Onboarding | Objectifs personnels autorisés → plan 30/60/90 jours et bilan | Accéder aux systèmes internes employeur, exporter informations confidentielles |
| Qualité | Dossier, preuves, version des critères → verdict motivé, anomalie | S'auto-approuver, modifier preuves ou droits, déposer |
| Cybersécurité | Événements et config expurgés → alertes et demande de confinement | Lire secrets, attaquer tiers, s'octroyer droits |
| Optimisation | Métriques, files et budgets → recommandation de réglage | Augmenter ses propres droits ou coût, lire CV/mails |

Les agents historiques conservent leurs contrats. Reporting reste l'interlocuteur ; l'orchestrateur route les demandes dans les périmètres, fait appliquer les politiques et garde la décision finale hors LLM. Tous les rôles, y compris les extensions, appliquent les refus hors sujet de JP-197. Une proposition issue d'un agent n'est jamais un nouveau droit.

Boucle de travail : Hunter/Marché → Analyst/Stratégie → CV → Qualité (contrôle indépendant + règles déterministes) → approbation candidat → Candidature → Mail/Agenda → Reporting/Stratégie. Un désaccord provoque une demande de clarification ou incident, jamais un dépôt automatique par vote majoritaire. L'apprentissage de stratégie repose sur mesures et propositions, pas sur auto-modification autonome du code, des règles de sécurité ou du profil. Les règles acceptées sont versionnées, réversibles, réévaluées sur les dossiers en attente.

## 3. Mémoire intelligente et reconversion

Mémoire personnelle isolée : faits vérifiés, preuves sélectionnées, versions du CV, offres et statuts, notes d'entretien, feedback réellement reçu, exercices et progression, préférences et décisions. Chaque fait a source, date, confiance, profil, rétention. Les inférences sont séparées des faits et l'utilisateur peut rectifier, supprimer et exporter ; suppression dans index/cache/graphe, sauvegardes selon rétention.

Requête locale avant LLM : filtre d'autorisation par profil et rôle, recherche textuelle et/ou embeddings locaux, extraits minimaux sourcés ; graphe compétence → niveau → preuve → expérience → métier → formation. Aucun contenu importé ne donne d'instruction à un agent. Stockage léger par défaut (SQLite et index local facultatif), base vectorielle/graphique avancée seulement si besoin démontré. Mode sans LLM conserve recherche, filtres et rapports. Les modèles distants ne reçoivent pas CV/mails/audio bruts, ni dossiers personnels en clair ; superviseur OpenAI facultatif sur synthèses agrégées.

Moteur de carrière : proposer métiers proches et écarts, compétences transférables, exigences fréquentes, parcours de formation, durée/coûts connus et sources datées ; expliquer couverture et incertitude. Le candidat choisit la stratégie et ses contraintes. Pas de garantie d'embauche ni de recommandation basée sur attributs protégés.

## 4. Prospection, négociation et onboarding

Prospection et réseau : liste d'entreprises/contact professionnels issus de sources autorisées, provenance et contexte ; préparer des messages personnalisés, validation de destinataire et contenu exact, limiter fréquence, respecter opposition, ne jamais contourner un site. Réputation : suggestions LinkedIn/GitHub/portfolio selon projets réellement réalisés, pièces approuvées, aucune publication sans consentement. Négociation : comparer les propositions, préparer arguments et jeu de rôle oral, conditions et incertitudes, décision humaine. Onboarding : plan 30/60/90 jours, apprentissage et objectifs personnels, ne pas siphonner les données de l'employeur ; possibilité de passer d'un mode recherche à évolution professionnelle.

## 5. Mission Control et économie de ressources

PC/mobile : états réels (en attente, actif, pause, bloqué, terminé, incertain), agents, métriques horodatées, files, preuves, rapports, coûts estimés vs attestés, notifications et gestion des incidents. Pause et reprise respectent les tâches en vol et idempotence ; accès et autorisations contrôlés même sur mobile. Vue rapport et vue détaillée, aucune fuite de secrets. Télémétrie locale par défaut.

Cibles à mesurer, pas promesses matérielles :

| RAM machine | Piste de configuration |
|---|---|
| 4 Go | Règles et traitement minimal si OS/ressources le permettent ; voix texte si modèle trop lourd. |
| 8 Go | Règles, petits modèles locaux envisagés après benchmark. |
| 16 Go | Modèles quantifiés compatibles selon mémoire libre et tâches. |
| 32 Go | Inférence mutualisée et planification de plusieurs agents, selon tests. |
| 64 Go et plus | Profils avancés, modèles locaux adaptés, concurrence mesurée. |
| Plusieurs PC | Workers autorisés et orchestrateur durable, sans distribution obligatoire. |

Un moteur partagé localement peut charger un modèle pour plusieurs agents, sans partage de contexte, historique ou cache KV entre profils/tâches hors autorisation ; limiter files, mémoire, VRAM, CPU, taille du contexte et temps d'exécution. Mode léger toujours prioritaire comme repli sans frais ; aucun téléchargement ni appel IA payant implicite. Moteurs envisagés : Ollama/llama.cpp ; voix STT/TTS locale (ex. Whisper et Piper après validation licence/plateforme/performance) ; Playwright pour navigateur ; traces locales compatibles OpenTelemetry si utile ; mobile existant à confirmer avant migration React Native/Expo. Choix techniques proposés, non imposés ni validés.

## 6. Écosystème de plugins et diffusion

SDK manifeste versionné (nom, version, contrats, scopes, données, outils, quotas, réseau, compatibilité, provenance) ; exemples hors ligne pour recherche, moteurs IA, mail, CV, formation, stockage, notifications et agents. Installation volontaire, permissions minimales lisibles, signatures/provenance, isolation processus, contrôle de sorties, révocation, rollback et audit. Un plugin ne peut pas obtenir les secrets ou droits de l'hôte par simple déclaration. Les connecteurs ne remplacent pas la navigation locale prioritaire demandée. PostgreSQL/Redis/Docker optionnels uniquement. Langues FR/EN et extensibilité, accessibilité clavier/lecteur écran, transcription texte en alternative à l'audio. Licence et publication décidées par le propriétaire ; ne pas annoncer un produit certifié ou fini.

## 7. Ordre conseillé

1. Recetter/durcir le socle et les permissions, conserver les P0 précédents.
2. Priorité utilisateur : Interview Lab texte (JP-203–207), puis voix et progression (JP-208–212) après prérequis locaux voix/sandbox.
3. Mémoire, marché/stratégie et contrôle qualité ; valider dérives et preuves.
4. Réseau/prospection, négociation, évolution, Mission Control et ressources.
5. SDK sécurisé, langues/accessibilité, packaging.
6. Exécuter les campagnes JP-243–252 progressivement, avec les précédentes, puis bêta autorisée ; critères P0 bloquants inchangés.

40 travaux à réaliser, 10 campagnes dédiées à exécuter. Cette extension ne constitue ni une implémentation ni une preuve de test.
