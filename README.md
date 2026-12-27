# JobPilot

[![CI](https://github.com/AhmedAmine93/jobpilot/actions/workflows/ci.yml/badge.svg?branch=dev)](https://github.com/AhmedAmine93/jobpilot/actions/workflows/ci.yml) [![Secrets](https://github.com/AhmedAmine93/jobpilot/actions/workflows/security.yml/badge.svg?branch=dev)](https://github.com/AhmedAmine93/jobpilot/actions/workflows/security.yml)

Un assistant de recherche d'emploi qui tourne **sur ton PC** : il trouve et trie les offres, adapte ton CV sans rien inventer, prépare tes candidatures, suit les réponses et t'entraîne aux entretiens. Rien ne part sans ton accord.

> **État.** Version 1 en fin de livraison, non publiée. Tous les essais utilisent des données fictives. Les vrais comptes mail, téléphones et portails restent à essayer : voir le [rapport de livraison](docs/coop/RAPPORT_LIVRAISON_V1.md).

## Essayer en deux minutes

Il faut [Node.js 24](https://nodejs.org/en/download) ou plus récent, et rien d'autre.

```sh
git clone --branch dev --single-branch https://github.com/AhmedAmine93/jobpilot.git
cd jobpilot
npm run desktop:build
npm run demo
```

Ouvre http://localhost:4380/app/. La démonstration est fictive et s'efface à l'arrêt. Pour t'en servir vraiment : [guide d'installation](INSTALLATION.md).

## Ce qu'il fait

| Étape | Ce que fait JobPilot | Ce que tu décides |
|---|---|---|
| Chercher | Interroge les sources permises, trie, retire les doublons, explique chaque rejet | Tes critères et tes sources |
| Analyser | Compare l'offre à ton CV, montre les écarts et les preuves | Ce qui est vrai |
| Préparer | CV ciblé, lettre, réponses, dossier complet | Relecture et validation de la version exacte |
| Transmettre | Un envoi par accord, valable cinq minutes, jamais deux fois | Chaque envoi |
| Suivre | Classe les réponses, propose les relances, vérifie ton agenda | Les réponses et les relances |
| Se préparer | Fiches d'entretien, exercices, formations, négociation | Ton rythme |

Des agents exécutent ces étapes. Ils suivent des règles écrites dans le code. Un modèle [Ollama](docs/IA_LOCALE.md) installé sur ton PC peut les aider, mais il n'est pas obligatoire et ne fait que choisir des extraits de ton CV.

## Principes

- **Local.** Une base chiffrée sur ton disque. Aucun compte JobPilot, aucun serveur à nous.
- **Honnête.** Aucune compétence inventée. Un chiffre renvoie à ses preuves, une incertitude est dite.
- **Prudent.** Pas de contournement de CAPTCHA. Les sites qui interdisent la lecture automatisée ne sont pas lus : [registre des sources](SOURCES_EMPLOI.md).
- **Sobre.** Fonctionne sans carte graphique, sans Docker et sans abonnement.

## Sous le capot

```mermaid
flowchart LR
    PC[Interface Angular] -->|boucle locale| API[Serveur Node.js modulaire]
    TEL[Compagnon Android, iOS] -->|HTTPS, réseau privé| API
    API --> BASE[(SQLite chiffré)]
    API --> FILE[File de tâches durable]
    FILE --> AGENTS[Agents : règles, Ollama facultatif]
    API --> GARDE{Garde des envois}
    GARDE -->|un accord, un envoi| EXT[Messagerie, sources d'offres]
    API -.-> OBS[Prometheus, Grafana, Alertmanager]
```

Angular et TypeScript pour l'interface, Node.js sans dépendance d'exécution pour le serveur, SQLite chiffré en AES-256-GCM, React Native pour le téléphone. En option : Redis, PM2, Docker, Prometheus et Grafana. Pourquoi ces choix : [décisions d'architecture](docs/adr/README.md). Autres schémas : [SCHEMAS.md](docs/SCHEMAS.md).

## Qualité

| Contrôle | Commande |
|---|---|
| Essais du serveur et des agents | `npm test` |
| Parcours dans un vrai navigateur | `npm run test:desktop` |
| Installation neuve depuis l'archive | `node scripts/test-installation.mjs` |
| Tout, avec un journal exact | `npm run recette` |

La CI refait ces contrôles sous Linux, Windows et macOS, avec CodeQL, Gitleaks, Trivy et un inventaire des composants. Résultats par version : [RECETTES.csv](docs/RECETTES.csv).

## Documentation

| Tu veux… | Lis |
|---|---|
| Installer, mettre à jour, désinstaller | [INSTALLATION.md](INSTALLATION.md) |
| Utiliser JobPilot au quotidien | [Manuel](docs/MANUEL_UTILISATEUR.md) |
| Relier une messagerie, un agenda, des sources | [Connexions](docs/CONNEXIONS.md) |
| Installer un modèle d'IA local | [IA locale](docs/IA_LOCALE.md) |
| Ajouter ton téléphone | [Android et iOS](docs/ANDROID_IOS.md) |
| Sauvegarder et restaurer | [Sauvegarde](docs/SAUVEGARDE_REPRISE.md) |
| Protéger tes données | [Sécurité](docs/GUIDE_SECURITE.md), [confidentialité](PRIVACY.md) |
| Développer | [Architecture](ARCHITECTURE.md), [API](docs/API.md), [contribuer](AGENTS.md) |
| Exploiter | [Runbooks](docs/RUNBOOKS.md), [supervision et conteneurs](docs/EXPLOITATION_CLOUD.md) |
| Tout le reste | [Index](docs/README.md) |

## Limites connues

- Une personne, un PC. Pas de mode multi-utilisateur.
- PostgreSQL, BullMQ, file Redis et Loki sont prévus en V2 : [ADR 0009](docs/adr/0009-perimetre-gele-v1.md).
- Aucune promesse d'emploi, de score ATS ou de couverture complète des offres.

Une faille ? [Signalement privé](SECURITY.md), jamais de ticket public. La licence n'est pas encore choisie : tous droits réservés en attendant.
