# Rapport des lots A à E et de leur validation

26 décembre 2026. À destination d'Ahmed et de la revue indépendante. L'auteur du code ne réceptionne pas son propre travail : « réalisé et testé » attend une relecture.

## Bilan

| Lot | Tickets | Réalisés et testés | Partiels | Bloqués, action extérieure | PR |
|---|---|---|---|---|---|
| A — sécurité | 9 | 117, 123, 124, 130, 139, 149 | 147 (118 : voir #32) | 145 | [#28](https://github.com/AhmedAmine93/jobpilot/pull/28) |
| B — mobile | 3 | 151 | — | 132, 150 | [#29](https://github.com/AhmedAmine93/jobpilot/pull/29) |
| C — exploitation | 3 | 136, 137, 336 | — | — | [#30](https://github.com/AhmedAmine93/jobpilot/pull/30) |
| D — livraison | 7 | 138 (déjà clos), 299, 302, 337, 339 | — | 300, 301 | [#31](https://github.com/AhmedAmine93/jobpilot/pull/31) |
| E — recette | 6 | 158, 164, 166, 169, 173 | — | 170 | #28, #30, #31 |
| Validation | 118 terminé | 118 | — | — | [#32](https://github.com/AhmedAmine93/jobpilot/pull/32) |
| **Total** | **28** | **21** | **1** | **6** | |

Les PR sont empilées : #27 → #28 → #29 → #30 → #31 → #32. Rien n'est fusionné, et rien ne le sera sans ton accord final. À fusionner dans cet ordre, sans « squash », en changeant la base de chaque PR vers `dev` après la précédente.

### Reste à faire pour la V1

| | Avant les lots | Après les lots A à E | Maintenant |
|---|---|---|---|
| Tickets V1 | 244 | 244 | 244 |
| Clos ou testés, ta réception attendue | 90 | 109 | 202 |
| **Restants** | **154** | **135** | **42** |

Les 42 :

| | Tickets | Ce qui les bloque |
|---|---|---|
| Action extérieure | 28 | Tes comptes, téléphones et PC, une clé, un juriste, un testeur indépendant, des bêta-testeurs |
| Décision d'architecture | 7 | PostgreSQL, Redis critique, zones de données : JPC-002 à 006, 008, 009 |
| Partiels | 6 | JP-018, JP-147, JP-333, JPC-007, JPC-014, JPC-016 |
| En revue | 1 | JPC-001 |

Le détail des 113 tickets qualifiés, avec la preuve de chacun, est dans [QUALIFICATION_V1.md](QUALIFICATION_V1.md).

## Validation des lots, PR #32

### Observations de la revue, reproduites d'abord

| Observation | Reproduite ? | Suite |
|---|---|---|
| JP-234, délai dépassé pendant le retrait d'un modèle | **Oui.** La tâche ne rendait jamais la main et bloquait la file | Corrigé, ainsi qu'une course entre deux modèles trouvée au passage |
| JP-123 et JP-166, compaction en échec après une écriture sûre | **Oui.** L'écriture était annoncée perdue alors qu'elle était gardée | Corrigé. L'essai a aussi trouvé une vraie perte possible : une rotation de clé gênée pouvait jeter la nouvelle clé alors que la base l'utilisait déjà |
| JP-155, changement concurrent de profil | **Non pour les données.** Aucune écriture au mauvais profil : contrôle et écriture se font d'un seul tenant | Un seul écart réel : le journal d'audit pouvait nommer le mauvais profil. Corrigé |
| JP-147, écarts ASVS corrigeables | **Oui, quatre** | 172 exigences conformes au lieu de 168. Restent 17 partielles et 3 non conformes. La validation indépendante n'est pas faite |

### Tes décisions

| Décision | État |
|---|---|
| Protéger `dev` et `main` | **Pas active.** GitHub refuse cette action à ma session. Une commande à lancer par toi : [PROTECTION_BRANCHES.md](../PROTECTION_BRANCHES.md) |
| Chiffrement d'office des nouvelles installations | Actif, après essais de récupération et mesures : [ADR 0008](../adr/0008-protections-par-defaut.md). Une installation qui ne peut pas être chiffrée est refusée |
| Mot de passe obligatoire pour les actions sensibles | Actif, sauf en démonstration. Il est choisi à la première action sensible |
| Outils PDF et OCR non isolés refusés sous Windows | Actif. Un lecteur PDF intégré et isolé prend le relais. Pour une image scannée, l'application explique comment copier le texte avec Windows |
| Garder l'ancienne interface | Gardée, à la racine. Elle gère aussi le nouveau mot de passe |
| Procédure de signature | Prête : [MISES_A_JOUR.md](../MISES_A_JOUR.md). Aucune clé officielle créée |

### Essais

| | Résultat |
|---|---|
| **Réussis sur mon poste Linux** | Suite serveur 479 essais (477 réussis, 2 non applicables), la même sur base en clair, 29 essais Angular, 94 étapes de la nouvelle interface, ancienne interface, collecte, extension navigateur, compagnon mobile, PM2, Prometheus et Alertmanager, disque plein, dépendances. Journal : [RECETTE_COMPLETE.md](../RECETTE_COMPLETE.md) |
| **Réussis ailleurs** | CI GitHub sous Linux, Windows et macOS : [RECETTES.csv](../RECETTES.csv). `doctor`, `audit:verify`, `inventory`, `sbom`, CodeQL (0 alerte), Gitleaks (0 secret) |
| **Échoués puis corrigés** | Un essai de panne disque sans équivalent sous Windows. Trois nouveaux essais qui dépendaient de la charge de la machine, de Poppler ou du réglage de chiffrement |
| **Échoués et ouverts** | Aucun |
| **Non exécutés** | Vrais Gmail, Outlook, IMAP, Adzuna, France Travail et portails ; vrai modèle Ollama ; vrai téléphone ; vrai VPN ; Safari ; lecteur d'écran ; PC modeste ; version signée |
| **Validations externes manquantes** | Test d'intrusion, relecture juridique, bêta, relecture du code par une autre personne |

Les essais Chromium du compagnon ne valent pas un essai sur un vrai téléphone.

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
JOBPILOT_ENCRYPT=0 npm test                # la même, base en clair comme les anciennes installations
npm run contracts                          # contrats inchangés
npm run test:desktop && npm run test:parcours && npm run test:mobile && npm run test:extension
npm run benchmark:desktop                  # 1 000 et 10 000 offres, avec seuils
npm run recette                            # tout, avec un journal
node docs/coop/check-assignments.mjs       # registre cohérent
```

Résultats du poste : [RECETTE_COMPLETE.md](../RECETTE_COMPLETE.md). Résultats de GitHub sous Linux, Windows et macOS : [RECETTES.csv](../RECETTES.csv).

## Anomalies résiduelles

- Verrou sous Windows : si JobPilot est tué net et que Windows redonne aussitôt son numéro à un autre programme, le démarrage suivant est refusé avec un message clair. La marche à suivre est dans les runbooks.
- JP-117 : une coupure réseau inexpliquée (`ECONNRESET`) vue une fois en CI, jamais reproduite en douze essais.
- L'ancienne interface est encore livrée et construit son HTML à la main ; elle échappe tout, mais c'est la partie la plus fragile.
- Les machines macOS de GitHub manquent : des jobs ont été abandonnés par GitHub sans démarrer, puis relancés. RECETTES.csv les note « interrompu », pas « réussi ».
- Le guetteur (JP-313, JP-325) et les préréglages mesurés (JP-235) attendent de vrais sites, un vrai téléphone et un vrai modèle.
- Gmail et Outlook reliés : seul l'objet d'un message sert au classement tant que tu ne l'as pas ouvert. C'est voulu : l'extrait donné par le fournisseur n'est pas vérifié.
- Base chiffrée : chaque écriture coûte un temps proportionnel à la taille de la base, 32 ms à 20 000 offres.

## Ce qui t'attend

1. **Protéger les branches** : lancer la commande de [PROTECTION_BRANCHES.md](../PROTECTION_BRANCHES.md), avant la première fusion.
2. **Autoriser les fusions** : #27, puis #28 à #32, sans « squash ». Je change la base de chaque PR vers `dev`, j'attends la CI de `dev` après chacune et je m'arrête au premier échec.
3. **Créer la clé de publication** toi-même, hors du dépôt, de la CI et de toute conversation avec une IA.
4. **Trancher les quatre questions d'architecture** de [QUALIFICATION_V1.md](QUALIFICATION_V1.md).
5. **Choisir la licence** du projet (JP-071).
6. **Essayer pour de vrai** : téléphones Android et iOS, comptes mail de test, clé Adzuna, extension dans ton Chrome, Ollama sur ton PC, un PC modeste.
7. **Faire relire** : juriste pour la notice, testeur indépendant pour la sécurité.
