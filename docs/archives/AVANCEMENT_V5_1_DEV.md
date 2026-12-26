# Incrément dev — V5.1, guetteur et exploitation

Date : 23 décembre 2026. Base distante dev : a59c4f976970b59fcde35e6645dc2aaef72aef77. Cet incrément n'est pas une release V5.1.

## Code ajouté

- Guetteur : intake public et RSS/Atom autorisés, classement déterministe, piste à qualifier et promotion vers les offres ; événements de coordination et intégration du rôle aux contrats.
- Carnet professionnel par profil, brouillon, envoi individuel via compte mail configuré avec confirmation et CV optionnel, blocage et résultats observés ; téléphone et plateforme en manuel.
- Features prédictives V2 agrégées par entreprise, modèle local sans appel payant.
- Écran support, file et incidents, métriques privées, Redis facultatif. Fichiers PM2, Docker Compose, Kustomize, Prometheus, Grafana et workflow de validation infrastructure.
- Cahier consolidé V5.1 : 348 JP dont 36 supplémentaires ; CSV, missions et guides synchronisés. Aucun ticket déclaré reçu.

## Vérification

Node 24.24.0, fixtures fictives et réseau externe bloqué via ci-network-guard.mjs. Tests ciblés : 10/10 (watcher, API, ops, prédiction). Suite complète : 158/163 réussis, cinq échecs déjà présents sur la base (API initiale, orchestrateur hybride, push, compagnon HTTPS v1.8 et file durable). Diagnostic doctor : prérequis locaux OK, options non installées signalées. Pas de test réel des fournisseurs de messagerie, de plateforme sociale ni de push. Pas de build Docker, exécution PM2, Redis réel ou déploiement K8s/cloud dans cet environnement ; le test Redis utilise un serveur de protocole simulé. Workflow infrastructure ajouté, pas encore exécuté. L'analyse de secrets complète reste au workflow Gitleaks existant ; aucun contenu personnel ou secret de configuration ajouté.

## Conditions restantes

App mobile native, exploration sociale autonome conforme site par site, contact automatique hors mail, collecte de recruteurs assistée, rapprochement mail, calibration modèle, IAM multi-tenant, broker durable et cloud HA restent à développer/recetter. Le mode privé local garde SQLite et une seule instance. Ne pas exposer sur Internet.

Voir [cahier V5.1](../../CAHIER_DES_CHARGES_V5.md), [plan](../../PLAN_AGENTS_LOCAUX_V5.md), [guetteur](../GUETTEUR.md), [exploitation/cloud](../EXPLOITATION_CLOUD.md).
