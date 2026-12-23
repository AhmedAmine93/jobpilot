# Mission DEV-13 — Adaptateur Freefall

**10 tickets · lots AW AX · 23 décembre 2026**

Lire [plan agents](../PLAN_AGENTS_LOCAUX_V5.md), [cahier des charges](../CAHIER_DES_CHARGES_V5.md) et [AGENTS.md](../AGENTS.md). 

Zone proposée : nouveau répertoire integrations/freefall/ proposé, contrats/fixtures isolés ; aucune écriture directe du cœur.

Livrables : audit upstream, sidecar visuel/voix, consentement et confinement.

Commencer par les prérequis et les P0 de la première vague disponible. Les statuts sont ceux du référentiel ; vérifier les preuves historiques et ne pas modifier main. Aucun test applicatif exécuté par cette spécification.

| ID | Vague | Prérequis | Priorité | Travail / campagne | Critère de réception | Qualification liée | État |
|---|---|---|---|---|---|---|---|
| JP-283 | 3 | G2; ADR et P/R/V | P0 | Audit dépôt Freefall et ADR | Fixer dépôt officiel, tag/SHA, licence et dépendances ; examiner protocole, capture, input, modèles, réseau et compatibilité OS ; décision adaptateur/absence de support. | — | Ouvert — à implémenter |
| JP-284 | 3 | G2; ADR et P/R/V | P1 | Adaptateur Freefall optionnel | Processus séparé derrière interface desktop capabilities, négociation version, session/tâche bornées, connecteur mock ; ne pas importer le dépôt entier dans runtime. | — | Ouvert — à implémenter |
| JP-285 | 3 | G2; ADR et P/R/V | P1 | Voix et interface assistée | Réutiliser contrat Reporting/Interview Lab pour voice input et retour, mode texte de secours, autorisation micro, interruption ; distinguer modèle local/cloud et frais. | — | Ouvert — à implémenter |
| JP-286 | 3 | G2; ADR et P/R/V | P1 | Navigation visuelle complémentaire | Playwright reste voie principale ; Freefall sur fenêtre/VM de recrutement autorisée lorsque nécessaire, actions bornées par domaine et étape, pas de captcha ni auto-login non approuvé. | — | Ouvert — à implémenter |
| JP-287 | 3 | G2; ADR et P/R/V | P1 | Compatibilité OS et packaging | Matrice macOS Apple Silicon, Windows/Linux preview, périphériques et accessibilité ; pilote isolé, désactiver plateformes non validées, mode normal sans Freefall. | — | Ouvert — à implémenter |
| JP-288 | 3 | G2; AW/P/R/V | P0 | Capture minimale et consentement | Fenêtre sélectionnée, indicateur actif, masquage champs privés, arrêt et purge ; si redaction/isolement non vérifiables aucune capture ; absence de données brutes vers cloud. | — | Ouvert — à implémenter |
| JP-289 | 3 | G2; AW/P/R/V | P0 | Passerelle d'actions écran | Plan/preview des clics/saisies sur zone autorisée, vérifier focus et contexte juste avant exécution, protection champs secrets, interdit applications hors périmètre et terminal. | — | Ouvert — à implémenter |
| JP-290 | 3 | G2; AW/P/R/V | P0 | Validation avant acte externe | Confirmation JobPilot indépendante liée au contenu/destination/version, invalidation sur changement d'écran, refus injection visuelle, impossibilité de valider via Freefall seul. | — | Ouvert — à implémenter |
| JP-291 | 3 | G2; AW/P/R/V | P0 | Contrôle local des modèles et réseau | Local par défaut, filtrage egress par processus, token IPC éphémère, limites, pas de collecte permanente ni bascule payante ; arrêt d'urgence hors modèle. | — | Ouvert — à implémenter |
| JP-292 | 3 | G2; AW/P/R/V | P0 | Journal et reprise des actions visuelles | Statut confirmé/échoué/incertain, trace expurgée et preuve minimale, arrêt si application/écran change, aucune répétition d'envoi automatique. | — | Ouvert — à implémenter |

Remettre une fiche de preuve par JP et une PR ciblée vers dev après revue. Si module ou environnement indisponible : documenter le blocage, sans fausse réception.
