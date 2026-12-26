# Interface PC (Angular)

Depuis la racine du dépôt :

| But | Commande |
|---|---|
| Construire l'interface | `npm run desktop:build`, puis `npm start` et http://localhost:4375/app/ |
| Développer avec rechargement | `npm start` dans un terminal, `npm start --prefix desktop-ui` dans un autre, puis http://localhost:4200 |
| Qualité du code | `npm run lint --prefix desktop-ui` |
| Mesure avec 1 000 et 10 000 offres | `npm run benchmark:desktop` |
| Tests unitaires | `npm run desktop:test` |
| Parcours dans un navigateur | `npm run setup:browser`, puis `npm run test:desktop` |

## Où trouver quoi

- `src/app/core/` : accès au serveur (`api.ts`), données communes (`store.ts`), messages et fenêtres (`ui.ts`), formulaires (`editable.ts`), chargement d'un écran (`live.ts`), menu et textes d'aide (`menu.ts`).
- `src/app/shared/kit.ts` : boutons, panneaux, lignes, listes déroulantes.
- `src/app/features/` : un dossier par groupe du menu, un fichier par écran.

## Ajouter un écran

1. Une entrée dans `core/menu.ts`.
2. Une route dans `app.routes.ts` (un test vérifie que les deux correspondent).
3. Un composant qui charge ses données avec `live(...)` et ses formulaires avec `editable(...)`.

## Règles

- `form.save(...)` pour tout enregistrement : une modification faite dans un autre onglet n'est jamais écrasée en silence.
- Les réponses liées à un envoi passent par `core/contracts.ts`.
- `[jpAct]` pour toute action : le bouton se bloque pendant l'appel et l'erreur s'affiche.
- Aucun envoi, suppression ou dépôt sans `ui.confirm(...)`. Le serveur revérifie toujours.
- Jamais de `innerHTML` : le texte venant d'une offre ou d'un mail n'est pas fiable.
