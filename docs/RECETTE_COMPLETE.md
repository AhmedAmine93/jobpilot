# Journal de recette complète

Généré par `npm run recette`. Données fictives, aucun envoi réel, aucun appel payant.

- Date : 2026-12-27T18:52:20.175Z
- Commit de départ : cc16cc3d6620ed7347adc508159045c4ca5f8933
- Machine : linux x64, 2 cœurs, Node v24.24.0
- Résultat : toutes les suites réussissent

| Suite | Commande | Sortie | Détail | Durée |
|---|---|---|---|---|
| Serveur, agents et mobile | `npm test` | réussie | tests 649, pass 646, fail 0 | 243 s |
| Interface Angular, unités | `npm run desktop:test` | réussie | Tests 35 | 11 s |
| Qualité du code Angular | `npm run lint --prefix desktop-ui` | réussie | — | 7 s |
| Parcours de la nouvelle interface | `npm run test:desktop` | réussie | 97 réussis, 0 en échec | 109 s |
| Commandement : délai, arrêt, coupure, deux profils | `npm run test:commandement` | réussie | 11 réussis, 0 en échec | 77 s |
| Parcours de l'ancienne interface | `npm run test:parcours` | réussie | — | 38 s |
| Collecte par navigateur, pages fictives | `npm run test:browser` | réussie | — | 3 s |
| Extension navigateur, portails fictifs | `npm run test:extension` | réussie | — | 3 s |
| Compagnon mobile en HTTPS, hors ligne et révocation | `npm run test:mobile` | réussie | 13 réussis, 0 en échec | 78 s |
| Service sous PM2 réel | `node scripts/test-pm2.mjs` | réussie | 4 réussis, 0 en échec | 43 s |
| Alertes, Prometheus et Alertmanager réels | `node scripts/test-supervision.mjs` | réussie | 4 réussis, 0 en échec | 16 s |
| Redis réel, coupé puis revenu | `node scripts/test-redis.mjs` | réussie | 6 réussis, 0 en échec | 5 s |
| Disque plein réel | `node scripts/test-disk-full.mjs` | réussie | 3 réussis, 0 en échec | 4 s |
| Installation neuve depuis l'archive de version | `node scripts/test-installation.mjs` | réussie | 7 réussis, 0 en échec | 2 s |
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
