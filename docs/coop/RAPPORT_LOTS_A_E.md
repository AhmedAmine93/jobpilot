# Rapport des lots A à E — 28 tickets partiels de la V1

26 décembre 2026. À destination d'Ahmed et de la revue indépendante. L'auteur du code ne réceptionne pas son propre travail : « réalisé et testé » attend une relecture.

## Bilan

| Lot | Tickets | Réalisés et testés | Partiels | Bloqués, action extérieure | PR |
|---|---|---|---|---|---|
| A — sécurité | 9 | 117, 123, 124, 130, 139, 149 | 118, 147 | 145 | [#28](https://github.com/AhmedAmine93/jobpilot/pull/28) |
| B — mobile | 3 | 151 | — | 132, 150 | [#29](https://github.com/AhmedAmine93/jobpilot/pull/29) |
| C — exploitation | 3 | 136, 137, 336 | — | — | [#30](https://github.com/AhmedAmine93/jobpilot/pull/30) |
| D — livraison | 7 | 138 (déjà clos), 299, 302, 337, 339 | — | 300, 301 | [#31](https://github.com/AhmedAmine93/jobpilot/pull/31) |
| E — recette | 6 | 158, 164, 166, 169, 173 | — | 170 | #28, #30, #31 |
| **Total** | **28** | **20** | **2** | **6** | |

Les PR sont empilées : #27 → #28 → #29 → #30 → #31. Rien n'est fusionné. À fusionner dans cet ordre, sans « squash », en changeant la base de chaque PR vers `dev` après la précédente.

### Reste à faire pour la V1

| | Avant | Maintenant |
|---|---|---|
| Tickets V1 | 244 | 244 |
| Clos ou réalisés, réception d'Ahmed attendue | 90 | 109 |
| **Restants** | **154** | **135** |

Les 135 : 113 dont le code est livré mais sans preuve de recette reliée (90 « à qualifier », 23 « historique »), 16 bloqués par une action extérieure, 5 partiels, 1 en revue.

## Lot A — sécurité

| Ticket | Livré | Preuve |
|---|---|---|
| JP-117 | mot de passe local facultatif avant dix familles d'actions, scrypt, essais limités | `tests/recette-reauthentification.test.mjs` |
| JP-118 | documents lus en processus isolé, réseau et disque coupés sous Linux et macOS. **Manque** : isolation système de Poppler et Tesseract sous Windows ; le mode strict les refuse, sa valeur par défaut est à décider | `tests/recette-isolation.test.mjs` |
| JP-123, 124, 164 | base et CV chiffrés (AES-256-GCM), clé par usage, coffre du système, rotation, reprise après coupure. Option désactivée par défaut | `tests/recette-chiffrement.test.mjs`, coffres réels en CI |
| JP-130, 158, 169 | archives, PDF et imports hostiles lus à part, bornés, refusés ou neutralisés | `tests/recette-isolation.test.mjs`, `tests/recette-securite.test.mjs` |
| JP-139 | CodeQL à zéro constat, Gitleaks sur tout l'historique | [ANALYSE_STATIQUE.md](../ANALYSE_STATIQUE.md) |
| JP-145 | accords effectifs et retirables, notice à jour. **Manque** : validation juridique | `tests/recette-consentements.test.mjs` |
| JP-147 | 253 exigences ASVS évaluées. **Manque** : 21 partielles, 3 non conformes, test d'intrusion | [ASVS_NIVEAU_2.csv](../ASVS_NIVEAU_2.csv), [VALIDATION_INDEPENDANTE.md](../VALIDATION_INDEPENDANTE.md) |
| JP-149 | préremplissage visible, réseau coupé jusqu'à l'accord, envoi humain | `tests/recette-preremplissage.test.mjs` |

Fichiers principaux : `server/storage/sealed-*.mjs`, `lib/keys.mjs`, `lib/os-vault.mjs`, `lib/sandbox.mjs`, `server/modules/protection/`, `server/modules/applications/prefill.mjs`, `lib/privacy.mjs`. Commits : `2fcdce9` à `13c0cba`.

## Lot B — mobile

| Ticket | Livré | Preuve |
|---|---|---|
| JP-132 | certificat privé créé depuis l'écran, valable pour ce PC seulement, renouvelé seul. **Manque** : vrai téléphone | `tests/recette-certificat-mobile.test.mjs`, `npm run test:mobile` |
| JP-150 | jeton dans le trousseau, permissions minimales, paquet Android et application iOS construits en CI. **Manque** : vrais appareils | `tests/recette-mobile-natif.test.mjs`, `scripts/check-android.mjs` |
| JP-151 | hors ligne, reprise, effacement après 15 minutes, session expirée ou révoquée | `npm run test:mobile`, 11 scénarios |

Fichiers principaux : `lib/private-ca.mjs`, `server/modules/mobile/certificate.mjs`, `mobile/app.mjs`, `native-app/`, `.github/workflows/mobile-natif.yml`. Commits : `1dbf5d6` à `8781445`.

## Lot C — exploitation

| Ticket | Livré | Preuve |
|---|---|---|
| JP-136 | quotas de requêtes, réseau, disque, tâches et envois | `tests/recette-quotas.test.mjs` |
| JP-137 | battement, arrêt contrôlé, reprise, boucle de démarrages contenue | `tests/recette-service.test.mjs`, `scripts/test-pm2.mjs` |
| JP-336 | dix alertes, réception avec jeton, tableau Grafana, runbooks | `scripts/test-supervision.mjs`, `infra/monitoring/alerts.test.yml` |
| JP-173 (E) | journaux sans contenu privé, rotation, panne d'acheminement | `tests/recette-journaux.test.mjs` |

Les mesures sont faites sur données fictives, sur la machine d'essai seulement. Fichiers principaux : `lib/limits.mjs`, `lib/service-health.mjs`, `server/modules/system/lifecycle.mjs`, `infra/`. Commits : `25390e9` à `aa5971d`.

## Lot D — livraison

| Ticket | Livré | Preuve |
|---|---|---|
| JP-299 | registre des migrations, copie avant migration, schéma, API et événements figés | `tests/recette-contrats.test.mjs`, [contrats](../contrats/README.md) |
| JP-300 | règle prête à activer, contrôles exigés cohérents avec la CI. **Manque** : l'activation | [PROTECTION_BRANCHES.md](../PROTECTION_BRANCHES.md) |
| JP-301 | archive signée, essai à part, échange réversible, coupure à chaque étape. **Manque** : ta clé de publication | `tests/recette-mises-a-jour.test.mjs`, [MISES_A_JOUR.md](../MISES_A_JOUR.md) |
| JP-302 | index, ADR 0007, runbooks, résultats par commit et par système | [docs/README.md](../README.md), [RECETTES.csv](../RECETTES.csv) |
| JP-337 | scan, inventaire et signature de l'image avec une clé jetable, préproduction Kubernetes éphémère, version cassée puis retour arrière | `.github/workflows/livraison.yml`, `scripts/ci-staging.sh` |
| JP-339 | rôle support : onze droits, tout le reste refusé dans tous les onglets, journaux filtrables, lectures tracées | `tests/recette-mode-support.test.mjs`, parcours « mode support » |

Commits : `7194398` à la tête de la branche.

## Lot E — recette

JP-158, 164 et 169 ont été terminés avec le lot A, JP-173 avec le lot C, JP-166 avec le lot D.

- **JP-166** : les données d'une vraie version 2.9 (fictives) sont reprises ; processus tué, disque plein réel, retour arrière. `tests/recette-migrations.test.mjs`, `scripts/test-disk-full.mjs`.
- **JP-170** : recherche, critères, doublon, site protégé, CV, dossier, dépôt déclaré, relance et retrait, d'un seul tenant sur le vrai serveur. `tests/recette-parcours-complet.test.mjs`. **Les portails sont fictifs** : aucun vrai site n'a été interrogé, aucun dépôt fait.

## Défauts réels trouvés et corrigés en chemin

| Défaut | Lot |
|---|---|
| Un verrou laissé par une coupure empêchait tout redémarrage | B |
| PM2 prenait un processus tué pour un arrêt voulu, et cachait les erreurs de démarrage | C |
| Après un redémarrage du PC, un verrou pouvait sembler tenu par un autre programme portant le même numéro | C |
| Un disque plein laissait un verrou vide | D |
| Une page étrangère pouvait remplir sans fin le journal d'audit avec des demandes refusées | D |
| Le paquet source oubliait des fichiers nécessaires au démarrage | D |
| La réparation d'une mise à jour ne faisait rien si on la lançait à travers un lien (cas courant sur macOS) | D |
| L'image Docker contenait npm et ses 22 vulnérabilités hautes, et pas l'interface Angular | D |
| Une annonce retirée restait « non confirmée » quand France Travail citait le tableau de l'entreprise | E |

## Refaire les essais

```sh
npm test                                   # suite complète
JOBPILOT_ENCRYPT=1 npm test                # la même, base chiffrée
npm run contracts                          # contrats inchangés
npm run test:desktop && npm run test:parcours && npm run test:mobile
npm run recette                            # tout, avec un journal
node docs/coop/check-assignments.mjs       # registre cohérent
```

Résultats du poste : [RECETTE_COMPLETE.md](../RECETTE_COMPLETE.md). Résultats de GitHub sous Linux, Windows et macOS : [RECETTES.csv](../RECETTES.csv).

## Anomalies résiduelles

- Verrou sous Windows : si JobPilot est tué net et que Windows redonne aussitôt son numéro à un autre programme, le démarrage suivant est refusé avec un message clair. La marche à suivre est dans les runbooks.
- JP-117 : une coupure réseau inexpliquée (`ECONNRESET`) vue une fois en CI, jamais reproduite en douze essais.
- L'ancienne interface est encore livrée et construit son HTML à la main ; elle échappe tout, mais c'est la partie la plus fragile.
- Les machines macOS de GitHub manquent : des jobs ont été abandonnés par GitHub sans démarrer, puis relancés. RECETTES.csv les note « interrompu », pas « réussi ».
- Le guetteur (JP-313, JP-325) et les préréglages mesurés (JP-235) restent partiels : vrais sites, vrai téléphone et vrai modèle nécessaires. Ils ne faisaient pas partie des 28.

## Décisions pour Ahmed

1. Fusionner #27, puis #28 à #31 dans l'ordre, après relecture.
2. Activer la protection des branches : une commande, dans [PROTECTION_BRANCHES.md](../PROTECTION_BRANCHES.md).
3. Chiffrement activé par défaut pour les nouvelles installations, ou en option comme aujourd'hui.
4. Mot de passe local obligatoire ou facultatif.
5. Sous Windows, refuser par défaut les outils non isolés (mode strict), ou les garder.
6. Créer la clé de publication et choisir la première version signée.
7. Fournir les essais réels : téléphones Android et iOS, compte mail dédié, accès aux portails, Ollama sur ton PC.
8. Validation juridique et test d'intrusion.
9. Date de retrait de l'ancienne interface.
