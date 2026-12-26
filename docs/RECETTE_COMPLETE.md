# Journal de recette complète

Généré par `npm run recette`. Données fictives, aucun envoi réel, aucun appel payant.

- Date : 2026-12-26T20:04:12.020Z
- Commit de départ : cad28bd53e1d52298170adbf219b139b63666520
- Machine : linux x64, 2 cœurs, Node v24.24.0
- Résultat : toutes les suites réussissent

| Suite | Commande | Sortie | Détail | Durée |
|---|---|---|---|---|
| Serveur, agents et mobile | `npm test` | réussie | tests 479, pass 477, fail 0 | 162 s |
| Interface Angular, unités | `npm run desktop:test` | réussie | Tests 29 | 11 s |
| Qualité du code Angular | `npm run lint --prefix desktop-ui` | réussie | — | 6 s |
| Parcours de la nouvelle interface | `npm run test:desktop` | réussie | 94 réussis, 0 en échec | 101 s |
| Parcours de l'ancienne interface | `npm run test:parcours` | réussie | — | 32 s |
| Collecte par navigateur, pages fictives | `npm run test:browser` | réussie | — | 3 s |
| Extension navigateur, portails fictifs | `npm run test:extension` | réussie | — | 2 s |
| Compagnon mobile en HTTPS, hors ligne et révocation | `npm run test:mobile` | réussie | 11 réussis, 0 en échec | 61 s |
| Service sous PM2 réel | `node scripts/test-pm2.mjs` | réussie | 4 réussis, 0 en échec | 45 s |
| Alertes, Prometheus et Alertmanager réels | `node scripts/test-supervision.mjs` | réussie | 4 réussis, 0 en échec | 18 s |
| Disque plein réel | `node scripts/test-disk-full.mjs` | réussie | 3 réussis, 0 en échec | 4 s |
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
