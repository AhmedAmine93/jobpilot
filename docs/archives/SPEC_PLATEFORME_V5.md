# JobPilot V5 — Freefall, ECC, Agent Studio et exploitation locale

23 décembre 2026 · proposition d'intégration, aucune installation exécutée.

## 1. Identification et choix d'architecture

| Projet | Dépôt officiel consulté | Usage dans JobPilot |
|---|---|---|
| Freefall | [walidboulanouar/freefall](https://github.com/walidboulanouar/freefall) | Adaptateur facultatif voix et interaction visuelle de bureau. |
| ECC | [affaan-m/ECC](https://github.com/affaan-m/ECC) | Outils et méthodes de développement avec agents locaux, revue, tests, mémoire technique et audit des configurations. |

Les deux dépôts affichent une licence MIT ; vérifier la licence au commit retenu, les licences des dépendances/modèles, les avis de copyright et les conditions de redistribution avant de réutiliser du code. Freefall documente une version 0.3.0 datée du 17 décembre 2026 ; macOS 14+ Apple Silicon, Windows/Linux en préversion. Son installateur Windows annoncé non signé ne doit pas être distribué sans remédiation. ECC documente un plugin Codex natif et des modes par harness ; la compatibilité effective avec le moteur local choisi doit être mesurée. Ne pas présumer que l'un ou l'autre est intégré, validé, sans coût ou compatible sur toute machine. Ne pas fixer une dépendance sur main/latest. JP-283 et JP-293 demandent une étude de provenance ; les identifiants de référence des lots prévalent sur toute numérotation citée.

### Frontières (deux usages différents)

```text
DÉVELOPPEMENT : ECC (harness local choisi) → agents DEV/QA
                 ↓ lecture code/fixtures ; branches isolées / revue
                 Git dev → intégrateur → tests/release autorisés

PRODUIT : Web + mobile → API JobPilot → orchestrateur → passerelle outils
                     → règles CPU / inférence locale partagée
                     → Playwright (priorité, sources autorisées)
                     → Freefall sidecar optionnel (fenêtre/VM dédiée)
                     → mail/agenda via connecteurs autorisés
                     → Reporting / Interview Lab (audio local optionnel)
         Toutes actions sensibles → validation indépendante candidat
```

Pas de fusion aveugle des deux dépôts, pas de copie intégrale dans le runtime. Préférer un adaptateur local versionné, feature flag désactivé par défaut, interface mock et tests d'absence. Une dépendance optionnelle n'empêche pas l'installation ou l'exécution du moteur léger. ECC ne doit pas être installé sur le PC final pour que JobPilot fonctionne. Les agents développeurs n'ont pas accès aux profils candidats / données de production. Les capacités et outils du produit ne proviennent jamais automatiquement de skills ECC.

## 2. Freefall — intégration produit

### Flux fonctionnels

- **Reporting** : dialogue texte et voix, demande de résultat et planification ; le produit peut réutiliser une couche audio validée, sans partage automatique d'écran. Interview Lab réutilise la même couche audio si les prérequis sont satisfaits ; priorité au micro local STT/TTS et au mode texte.
- **Recherche visuelle** : si un site autorisé nécessite une interface graphique et que Playwright n'est pas adapté, ouvrir uniquement la fenêtre de recrutement prévue dans une session dédiée. Capture/lecture et clics ne sont pas un permis de déposer une candidature ; les actions sensibles sont toujours confirmées dans l'interface JobPilot indépendante. Si le portail interdit l'automatisation, demande une authentification/consentement, CAPTCHA ou action non couverte, suspendre et demander intervention humaine.
- **Assistance visuelle utilisateur** : expliquer l'écran JobPilot choisi, guider les actions, jamais surveiller en permanence le bureau. Pas de prise de contrôle du téléphone via Freefall présumée ; mobile utilise API JobPilot, possibilité de déclencher une tâche sur PC autorisé. Hôte hors ligne = tâche en attente, aucun faux statut.
- **Défaillance** : absence du sidecar ou OS incompatible → repli navigateur/règles/texte, sans service cloud ni frais implicites. Blocage d'une action incertaine = réconcilier avant retry.

### Contrat d'adaptateur à valider (proposition)

```text
probe() -> version, OS, capacities, modelMode
openTask(taskId, profileId, allowedWindow, allowedOrigin, scopes, expiresAt)
observe(taskSession) -> sanitizedObservation, timestamp, windowIdentity
proposeAction(observationRef, actionType, target, safeParameters)
execute(authorizedActionRef) -> confirmed | failed | uncertain
stop(taskSession) -> stopped | uncertain
close(taskSession) -> cleanup receipt
```

Implémenter par protocole supporté à la version retenue, sans présumer ces méthodes upstream. L'adaptateur appartient à la passerelle JobPilot, pas au LLM. Token éphémère, IPC local authentifié, limites taille/délai, processus séparé et accès OS minimal. Arrêt et expiration contrôlés hors modèle. Le candidat confirme séparément capture/micro/partage et action exacte ; afficher un indicateur visible. Un clic sur bouton « approuver » piloté par le sidecar ne doit pas compter comme autorisation utilisateur.

### Contrôle et sécurité

Avant tout code : ADR alternatives (sidecar/protocole, module voix seul, Playwright seul), inventaire de flux et OS, pin SHA/artefact, revue licence et dépendances, scan secrets et sandbox. Limiter capture à fenêtre autorisée et masquer éléments privés avant inférence ; si masquage/isolement pas fiable, refuser la capture. Aucun envoi de contenu écran, CV/mail ou audio brut vers cloud par défaut ; superviseur OpenAI reçoit seulement statistiques agrégées opt-in. Freefall annonce des choix de modèles et capture/consentement ; ce ne sont pas des garanties JobPilot. Vérifier egress et comportement effectifs. Bloquer toute instruction provenant d'un écran ou d'une page hostile, terminal, gestionnaire de mots de passe, boîte mail hors scope, téléchargement/exécution arbitraire, accès autres fichiers, sessions persistantes non autorisées. Aucun contournement de CAPTCHA, MFA ou restriction portail. Les logs sont expurgés, preuve minimale et pas d'enregistrement permanent du bureau. Tests négatifs sur fenêtre fictive, changement focus, injection, arrêt, révocation, doublon et réseau coupé. Pas de tests sur vrai recruteur.

## 3. ECC — agents de développement local

Réutiliser une sélection minimale des capacités officielles et adaptées au harness : planification, TDD, revue indépendante, sécurité, documentation, contextes courts, mémoire technique, diagnostics de build, éventuellement AgentShield. Choisir un seul mode d'installation par harness ; versions officielles épinglées après audit. Ne pas copier des configurations globales ni activer du MCP/hook non revu, ne pas utiliser profils full auto-approve, éviter scripts pipe shell et installateur non signé. Dépendances locales inspectées, secrets en coffre, droits en lecture seule par défaut pour agents d'audit. Les plugins Graphify/Context7 sont facultatifs, sources de contexte ciblées, ne remplacent pas la lecture du code à HEAD. Aucun CV, mail, offre réelle, clé ou donnée personnelle dans contexte, mémoires, traces ou PR.

Ordre pour chaque JP : lire mission et AGENTS.md → vérifier SHA et dépendances → plan court → tests de régression/contrats → implémenter diff minimal → revue indépendante → tests ciblés puis suite appropriée → preuves → PR vers dev autorisée → intégrateur valide. Le propriétaire tranche les décisions d'architecture et release. Toute commande install globale, réseau externe, paiement, modification secrets, permissions Git, force-push ou suppression nécessite accord. Le modèle local choisi doit être testé avec le harness ; ECC est une boîte à outils, pas un modèle local. Ne pas annoncer zéro consommation si le harness utilise un fournisseur payant ; vérifier les réglages et journaux réels.

## 4. Agent Studio

Écrans : catalogue, assistant de création, onglets rôle/intention, ressources, autorisations, fréquence/déclencheurs, aperçu manifeste, simulateur, historique/version et sessions. Un template contient seulement capacités connues et schémas validés. Choix de modèle règles/local/hybride, longueur contexte, RAM/CPU/temps et budget ; limites imposées aussi côté serveur. Un agent ne peut ni éditer ses propres permissions ni créer un autre agent privilégié. Import/export de JSON nettoyé, versionné, sans exécutable. Activation seulement après validation et simulation ; désactivation et rollback préservent les preuves. Refus hors périmètre obligatoire pour tous les templates, y compris importés.

## 5. Workflow Builder et Simulation Lab

Workflow = graphe orienté de nœuds typés, trigger, filtre, agent (capacité explicite), validation humaine, wait/notification, fin ; répétition bornée. Éditeur visuel et alternative accessible. Graphe compilé et validé par l'orchestrateur, pas interprété directement par un LLM. Exemple : offre → analyse → test anti-arnaque → CV → Qualité → approbation → candidature → mail → entretien → Interview Lab → bilan. Chaque nœud a conditions, schéma entrée/sortie, délai, retry, version et règle en cas de panne. Les actes externes restent bloqués sans approbation. Déploiement d'une version validée, rollback, durabilité, trace par tâche, quotas et arrêt. Un workflow tiers n'élargit pas les droits de ses nœuds.

Simulation : remplacer tous connecteurs/actions (envoi, agenda, navigateur, écran, fichier externe) par stubs, stockage séparé, egress fermé ; données synthétiques ou copies autorisées locales, jamais écriture en production. Rejeu de scénarios historiques avec mêmes entrées et versions, comparaison acceptées/rejetées/inconnues, estimations annoncées comme telles. Tester régression avant changement de stratégie. Aucun acte réel, même si un agent ou un workflow malveillant tente de l'ordonner. Motifs des refus connus vs hypothèses vs absence de réponse ; ne pas inventer raison recruteur ni promettre causalité.

## 6. Agents d'assistance et sécurité

Onboarding utilisateur (distinct de l'onboarding nouvel emploi) configure l'app par dialogue ; Maintenance/Diagnostic proposent réparations et preuves, sans shell libre ; Documentation s'appuie sur le guide versionné ; Veille technologique sur sources autorisées ; Mobilité minimise localisation ; Orientation et Évaluation s'appuient sur preuves, résultats inspectables ; Anti-arnaque signale des indices et peut demander confinement via orchestrateur, sans accusation non fondée. Chacun a manifeste JP-197, contexte, droits, outils, refus hors sujet ; pas de secret ni de possibilité d'outrepasser validation du candidat.

## 7. Marketplace et distribution

Commencer par catalogue local exportable, contributions sous licences vérifiées, signatures/manifestes et scan ; données utilisateur jamais incluses. Marketplace en ligne éventuelle = option, validation juridique, gouvernance/modération, hébergement et coût décidés séparément. Pas de téléchargements/installation automatique. Documentation débutant, développeur, SDK/API, procédure MAJ/backup/rollback, aide, signalement privé des vulnérabilités ; publication avec gates et matrice OS réelle. Pas de changement licence/visibilité Git sans décision du propriétaire.

## 8. Sources et limites

- Freefall : [README](https://github.com/walidboulanouar/freefall), [SECURITY](https://github.com/walidboulanouar/freefall/blob/main/SECURITY.md), [releases](https://github.com/walidboulanouar/freefall/releases).
- ECC : [README](https://github.com/affaan-m/ECC), [documentation officielle](https://ecc.tools).

Sources publiques consultées le 23 décembre 2026. Revalider commits, licence, API, installations, limitations et coûts à la date d'implémentation. Ce document est une intention d'architecture et de recette ; ni code upstream importé ni logiciel installé, ni test réel exécuté.
