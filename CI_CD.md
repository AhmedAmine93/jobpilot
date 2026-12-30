# JobPilot — intégration, sécurité, qualification et distribution

## Carte des workflows

| Workflow | Déclenchement | Ce qui est vérifié |
|---|---|---|
| CI - qualité et tests | PR vers dev, main ou un lot ; push sur dev et main ; manuel | Syntaxe, format, actionlint, dépendances ; tests sur Linux, Windows et macOS ; chiffrement, coffre du système et isolation des documents sur les trois ; parcours dans Chromium et Firefox ; compagnon mobile en HTTPS ; Reporting et appel ; Chrome, Edge et voix locale sur un vrai Windows ; Quality gate |
| Sécurité - secrets Git | idem, plus chaque lundi | Gitleaks sur tout l'historique |
| Infrastructure - validation privée | PR qui touche l'infrastructure | Compose, manifestes Kubernetes, démarrage de l'image, alertes de bout en bout avec Prometheus et Alertmanager, PM2 réel |
| Livraison - image, signature et préproduction | PR qui touche l'image ou l'infrastructure ; chaque lundi ; manuel | Vulnérabilités de l'image, inventaire, signature et refus d'une autre clé ; préproduction sur un cluster éphémère, version cassée puis retour arrière |
| Mobile natif - construction | PR qui touche `native-app` ; manuel | Paquet Android et permissions réelles, construction iOS pour simulateur |
| Qualification | Manuel | Web Push, mesures CPU |
| Distribution | Manuel, sur dev ou main | Archive source vérifiée, non signée |

```mermaid
flowchart TD
    A[Pull request] --> Q[Syntaxe et dépendances]
    A --> T[Tests Linux, Windows, macOS]
    A --> C[Chiffrement et isolation, 3 systèmes]
    A --> P[Parcours et mobile web]
    A --> D[Interface Angular, navigateur suivi, Reporting]
    A --> V[Chrome, Edge et voix sous Windows]
    A --> S[Gitleaks]
    A --> X[CodeQL]
    Q & T & C & P & D & V --> G[Quality gate]
    G & S & X --> F[Fusion par Ahmed]
    F --> R[Version signée avec la clé d'Ahmed]
```

Rien n'est publié : l'image, le registre, les clés de signature d'essai et le cluster disparaissent avec le runner. L'approbation d'une version est la [signature hors ligne](docs/MISES_A_JOUR.md) avec la clé d'Ahmed.

Résultats par version et par système : [docs/RECETTES.csv](docs/RECETTES.csv). Portes de fusion : [docs/PROTECTION_BRANCHES.md](docs/PROTECTION_BRANCHES.md).

CodeQL, Dependabot, Secret Protection, Push Protection et signalement privé sont configurés côté GitHub. CodeQL dispose de son propre workflow géré automatiquement par GitHub ; ne pas créer un workflow CodeQL concurrent.

## Exécuter localement

Node.js 24 et Git. OpenSSL est nécessaire à la recette HTTPS. Aucun service cloud ni clé personnelle n'est nécessaire.

```sh
node scripts/ci-syntax.mjs
npm test
npm run doctor
npm run inventory
npm run sbom
```

Pour reproduire les rapports du runner Linux/macOS (Bash, depuis la racine d'un clone propre) :

```sh
mkdir -p .ci-reports
NODE_OPTIONS=--import=./scripts/ci-network-guard.mjs node --test --experimental-test-coverage --test-reporter=spec --test-reporter-destination=stdout --test-reporter=junit --test-reporter-destination=.ci-reports/junit.xml --test-reporter=lcov --test-reporter-destination=.ci-reports/lcov.info tests/*.test.mjs
```

La garde CI interdit les appels `fetch` hors boucle locale et les redirections suivies. Ce n'est pas un pare-feu système ; clients réseau directs et processus tiers ne sont pas isolés. Les tests injectent des fixtures et ne reçoivent aucun secret utilisateur. Les téléchargements de dépendances et d'outils ne sont pas des appels IA.

## Sécurité, coût et gouvernance

- Runners GitHub hébergés, permissions `contents: read`, aucun token personnel, aucune utilisation de `pull_request_target`, aucune installation sur le PC du mainteneur.
- Actions épinglées à des SHA complets et binaires Gitleaks/actionlint à des SHA-256 publiés dans les releases officielles. Dependabot propose des mises à jour mensuelles des actions et des dépendances natives ; revue nécessaire avant fusion.
- Les rapports synthétiques sont des artefacts conservés 7 jours. Aucun dossier personnel ni log applicatif réel n'est collecté. La CI est publique : ne jamais introduire de vraies données dans les fixtures.
- La CI annule les runs obsolètes. Les qualifications lourdes, l'installation Expo et le packaging restent manuels. Les scans de sécurité n'utilisent ni OpenAI ni Copilot Agentic Autofix.
- Trivy est figé en 0.69.3 : les versions 0.69.4 à 0.69.6 ont été compromises. Ne pas monter de version sans lire l'avis et vérifier l'empreinte.
- Protection GitHub active contre le force-push et la suppression de main et dev ; les contrôles obligatoires restent à activer par Ahmed.

Consulter les [exécutions GitHub Actions](https://github.com/AhmedAmine93/jobpilot/actions), télécharger les artefacts du run concerné et ouvrir les tickets de correction sans y coller de données personnelles.
