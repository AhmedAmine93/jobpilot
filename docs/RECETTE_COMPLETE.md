# Journal de recette complète

Généré par `npm run recette`. Données fictives, aucun envoi réel, aucun appel payant.

- Date : 2026-12-26T14:16:23.050Z
- Commit de départ : 19932d19a76e1f0c60ad2505b329b52fdcc00ce6 avec modifications non enregistrées
- Machine : linux x64, 2 cœurs, Node v24.24.0
- Résultat : toutes les suites réussissent

| Suite | Commande | Sortie | Détail | Durée |
|---|---|---|---|---|
| Serveur, agents et mobile | `npm test` | réussie | tests 346, pass 346, fail 0 | 51 s |
| Interface Angular, unités | `npm run desktop:test` | réussie | Tests 28 | 11 s |
| Qualité du code Angular | `npm run lint --prefix desktop-ui` | réussie | — | 6 s |
| Parcours de la nouvelle interface | `npm run test:desktop` | réussie | 86 réussis, 0 en échec | 87 s |
| Parcours de l'ancienne interface | `npm run test:parcours` | réussie | — | 33 s |
| Collecte par navigateur, pages fictives | `npm run test:browser` | réussie | — | 2 s |
| Dépendances, licences et alertes | `npm run audit:deps` | réussie | — | 2 s |

## Où chaque domaine est vérifié

| Domaine | Tests et parcours |
|---|---|
| Web et sécurité | recette-jp154-*, recette-securite, http-hardening, recette-angular-p0 |
| Agents | agents, recette-jp038-*, control-room, recette-moteur-local, parcours « agents » |
| Profil | recette-jp155, recette-jp200-profil, parcours « candidate » |
| CV | compatibility, applications, recette-jp095, parcours « cv » |
| Certifications | learning, features, parcours « certifications » |
| Entretiens | interview, parcours « prepare » et « interviews » |
| Négociation | negotiation, parcours « negotiation » |
| Tableau de bord | desktop-ui, parcours « dashboard » et « pilotage » |
| Petits écrans et clavier | parcours « tiennent en largeur », « au clavier » et « accessibilité » |

## Ce que cette recette ne prouve pas

Vraies messageries, vrais sites, vrai modèle Ollama, OpenAI, caméra, micro, téléphone physique, second PC et lecteur d'écran : à qualifier avec Ahmed.
