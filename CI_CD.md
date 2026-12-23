# JobPilot — intégration, sécurité, qualification et distribution

## Carte des workflows

| Workflow | Déclenchement | Jobs et preuves |
|---|---|---|
| CI - qualité et tests | Push et PR vers dev/main ; manuel | Syntaxe JS, actionlint, inventaire et SBOM ; tests Node 24 sur Linux, Windows et macOS (3 jobs) ; diagnostic d'installation ; Quality gate |
| Sécurité - secrets Git | Push et PR vers dev/main ; manuel ; lundi 04:23 UTC ; réutilisable | Gitleaks sur les références récupérées et HEAD, sortie expurgée, aucun rapport contenant des secrets |
| Qualification | Manuel | Chromium avec fixtures hors ligne, Web Push simulé, benchmark CPU synthétique, TypeScript Expo sur demande |
| Distribution | Manuel sur dev/main | Gitleaks réutilisé ; syntaxe, inventaire, tests et diagnostic obligatoires ; ZIP source vérifié et SHA-256, artefact non signé |

```mermaid
flowchart TD
    A[Push / Pull request] --> Q[Syntaxe + inventaire]
    A --> L[Tests Linux]
    A --> W[Tests Windows]
    A --> M[Tests macOS]
    A --> S[Gitleaks]
    Q --> G[Quality gate]
    L --> G
    W --> G
    M --> G
    L --> R[JUnit + LCOV]
    W --> R
    M --> R
    U[Qualification manuelle] --> B[Chromium + Web Push]
    U --> N[TypeScript Expo optionnel + Benchmark]
    P[Distribution manuelle] --> V[Secrets + tests + diagnostic]
    V --> Z[ZIP source + manifeste SHA-256]
```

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

## Résultat de référence (Node 24.24.0, Linux, 23 décembre 2026)

- Avant ce lot : 131 tests réussis, 6 en échec.
- Après mise à jour du test de version de démonstration et ajout du test de garde réseau : **133 réussis, 5 en échec, 138 au total**.
- Échecs à diagnostiquer : `api.test.mjs` (contrat API), `hybrid.test.mjs` (plafond orchestrateur), `mobile-v18.test.mjs` (regroupement push), `mobile.test.mjs` (visibilité mail), `operations.test.mjs` (résultat file durable).
- Rapports JUnit et LCOV produits ; la couverture ne constitue pas un seuil de validation tant que la référence n'est pas stabilisée. Les tests en échec ne sont ni ignorés ni marqués comme réussis.
- Syntaxe JS, actionlint, diagnostic et contrôle du ZIP local vérifiés. Les autres OS, l'exécution hébergée et les jobs facultatifs doivent encore être vérifiés. L'archive locale a été construite pour tester son vérificateur uniquement, et non pour publier une release.

## Sécurité, coût et gouvernance

- Runners GitHub hébergés, permissions `contents: read`, aucun token personnel, aucune utilisation de `pull_request_target`, aucune installation sur le PC du mainteneur.
- Actions épinglées à des SHA complets et binaires Gitleaks/actionlint à des SHA-256 publiés dans les releases officielles. Dependabot propose des mises à jour mensuelles des actions et des dépendances natives ; revue nécessaire avant fusion.
- Les rapports synthétiques sont des artefacts conservés 7 jours. Aucun dossier personnel ni log applicatif réel n'est collecté. La CI est publique : ne jamais introduire de vraies données dans les fixtures.
- La CI annule les runs obsolètes. Les qualifications lourdes, l'installation Expo et le packaging restent manuels. Les scans de sécurité n'utilisent ni OpenAI ni Copilot Agentic Autofix.
- Le SBOM est déclaratif en l'absence de lockfiles complets ; le typecheck Expo résout des versions à l'installation et n'est pas reproductible à l'identique. Verrouillage des dépendances, tests E2E mobiles, couverture minimale, signatures et publication des releases restent à terminer.
- Protection GitHub active contre le force-push et la suppression de main et dev. Ne rendre le Quality gate et Gitleaks obligatoires dans les rulesets qu'après une première qualification verte, pour ne pas bloquer les corrections. Pas de déploiement automatique, publication npm ni signature fictive.

Consulter les [exécutions GitHub Actions](https://github.com/AhmedAmine93/jobpilot/actions), télécharger les artefacts du run concerné et ouvrir les tickets de correction sans y coller de données personnelles.
