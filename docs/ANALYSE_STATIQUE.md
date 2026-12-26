# Analyse statique et alertes (JP-139)

## Outils

| Outil | Où | Ce qu'il bloque |
|---|---|---|
| CodeQL | configuration par défaut de GitHub, sur chaque PR vers `dev` et `main` | annotation de la PR ; blocage si la protection de branche exige le contrôle |
| Gitleaks | CI, tout l'historique | secret trouvé |
| `npm run audit:deps` | CI | alerte haute ou critique, licence non permissive |
| actionlint, `scripts/ci-syntax.mjs`, ESLint | CI | erreur de workflow, de syntaxe ou de règle |

La liste des alertes GitHub n'est pas lisible par l'IA (accès refusé). Elle a donc été **reproduite localement** avec la même suite de requêtes.

## Refaire l'analyse

```sh
codeql database create /tmp/jobpilot-ql --language=javascript --source-root=. --overwrite
codeql database analyze /tmp/jobpilot-ql codeql/javascript-queries:codeql-suites/javascript-security-extended.qls \
  --format=sarif-latest --output=/tmp/jobpilot.sarif
```

Remplacer `javascript` par `actions` pour les workflows. Version utilisée le 26/12/2026 : CodeQL 2.27.7.

## Qualification du 26/12/2026

17 constats relevés pendant le lot, tous corrigés dans le code. **0 restant** en JavaScript/TypeScript et en workflows. Aucune alerte n'a été ignorée ni masquée.

| Règle | Où | Réel ? | Traitement |
|---|---|---|---|
| Décodage double (`js/double-escaping`) | import, flux et publications | Oui : `&amp;lt;` devenait `<` | un seul passage, `lib/plain-text.mjs` |
| Retrait de balises incomplet (`js/incomplete-multi-character-sanitization`, `js/bad-tag-filter`) | import, flux et publications | Partiel : le texte est réaffiché échappé, mais une balise reconstituée restait visible | retrait répété jusqu'à stabilité |
| Contrôle puis usage d'un fichier (`js/file-system-race`) | clés, base chiffrée, maintenance, tests | Faible : dossier réservé au compte | lecture directe et traitement de l'absence |
| URL incomplètement vérifiée (`js/incomplete-url-substring-sanitization`) | préremplissage | Oui, sans effet constaté | comparaison de l'hôte exact |
| Commande construite (`js/shell-command-injection-from-environment`) | test d'isolation | Non en production | chemins passés en arguments |
| Échappement partiel (`js/incomplete-sanitization`) | `scripts/inventory.mjs` | Non : nom de paquet | remplacement complet |
| Empreinte rapide d'un mot de passe (`js/insufficient-password-hash`) | liste des mots de passe divulgués | Non : aucun stockage | repère non cryptographique (filtre de Bloom), distinct de scrypt |

## Limites

Une analyse statique ne remplace pas un test d'intrusion. Un résultat vide signifie « rien trouvé par ces requêtes ». La vérification dans l'onglet Sécurité de GitHub reste à faire par Ahmed.
