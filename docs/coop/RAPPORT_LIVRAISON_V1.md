# Rapport de livraison V1

26 décembre 2026, complété le 27 après la revue de ChatGPT. La suite est dans le [rapport de stabilisation](RAPPORT_STABILISATION_V1.md) : PR #37, version à tester. À destination d'Ahmed et de la revue finale indépendante de ChatGPT.

**La V1 n'est pas livrée.** Le code est prêt pour la revue. Rien n'est fusionné, rien n'est publié, et 31 tickets attendent une action que je ne peux pas faire. L'auteur du code ne réceptionne pas son propre travail.

## 1. Où en est le dépôt

| Repère | Valeur |
|---|---|
| `dev` sur GitHub | `19932d19a76e1f0c60ad2505b329b52fdcc00ce6`, avant toute fusion de ces lots |
| `main` | `89b87238ed88c6a5a33873b864a91bb8bd73eef7`, inchangée |
| Code du 26 décembre | `992364a95258996ad81cdaf9d280ca60f06005b9`, base des essais du § 5 |
| Tête du code à relire | le dernier commit de la PR #34, branche `coop/local/v1-lot12-livraison` |
| **SHA final de `dev`** | **Pas encore connu** : il n'existera qu'après les fusions autorisées par Ahmed. À écrire ici à ce moment-là |
| Version du programme | 3.1.0-dev. Elle devient 3.1.0 au moment de signer |

## 2. Bilan des tickets

| Catégorie | Nombre | Détail |
|---|---|---|
| Tickets V1 | 237 | 244 au départ, moins les 7 reportés |
| Réalisés et testés, réception attendue | 206 | dont 4 terminés dans ce lot : JP-018, JP-333, JPC-001, JPC-007 |
| Reçus par Ahmed | 0 | les réceptions d'avant la V1 ont été réexaminées et attendent ta confirmation |
| Bloqués par une action extérieure | 31 | 28 d'avant, plus JP-147, JPC-014 et JPC-016, dont la partie faisable est finie |
| Partiels ou à décider | 0 | — |
| Reportés en V2 le 26/12/2026 | 7 | JPC-002, 003, 004, 005, 006, 008, 009 |

« Réalisé et testé » veut dire : un essai automatique, écrit et lancé par moi, passe. Le registre [ASSIGNMENTS.csv](ASSIGNMENTS.csv) donne la preuve de chaque ticket. Un essai refuse que ce tableau diffère du registre.

Les 31 tickets bloqués sont dans une seule liste ordonnée, avec les commandes : [CHECKLIST_AHMED.md](../CHECKLIST_AHMED.md).

## 3. Reporté en V2

PostgreSQL et PL/pgSQL, BullMQ, file critique Redis, outbox PostgreSQL, sauvegarde PostgreSQL et retour à un instant donné, Loki, zones de données. **Aucun de ces éléments n'est réalisé.** Pourquoi SQLite suffit à la V1, ses limites et les étapes de migration : [ADR 0009](../adr/0009-perimetre-gele-v1.md).

## 4. Ce que ce lot a changé

| Sujet | Résultat | Preuve |
|---|---|---|
| Sources (JP-018) | Conditions des sites lues et datées. HelloWork, Welcome to the Jungle et Indeed interdisent la lecture automatisée : lecteurs retirés. Mastodon suspendu. L'extension refuse aussi LinkedIn. **Incomplet** : ces sites passaient encore comme « page carrières » ou comme flux. Trouvé par ChatGPT, corrigé dans la PR #33 | `tests/recette-collecte.test.mjs`, [SOURCES_EMPLOI.md](../../SOURCES_EMPLOI.md) |
| Sécurité (JP-147) | 8 exigences ASVS corrigées, une améliorée | [VALIDATION_INDEPENDANTE.md](../VALIDATION_INDEPENDANTE.md) |
| Redis (JP-333) | Absent, coupé, revenu, caches expirés, avec un vrai serveur | `scripts/test-redis.mjs` |
| Observabilité (JPC-007) | Chaque alerte a sa procédure, chaque courbe une vraie mesure | `tests/recette-observabilite.test.mjs` |
| Interface (JPC-014) | 38 écrans comparés aux 28 de la maquette, clair et sombre, PC et étroit | [RECETTE_INTERFACE.md](../RECETTE_INTERFACE.md) |
| Installation (JPC-016) | Archive identique à l'octet près, installée dans un compte neuf | `scripts/test-installation.mjs` |
| Référentiel (JPC-001) | Rôles, portes, dépendances et conventions à jour | [CLAIMS.md](CLAIMS.md), `tests/recette-referentiel.test.mjs` |
| Cycle complet | 18 étapes, du profil à la restauration | `tests/recette-cycle-de-vie.test.mjs` |

### Défauts réels trouvés en chemin

| Défaut | Effet pour l'utilisateur |
|---|---|
| L'archive de version oubliait la liste des mots de passe divulgués. Défaut né dans ce lot, corrigé avant toute diffusion | Impossible de choisir un mot de passe, donc d'exporter ou d'associer un téléphone |
| Le script d'installation refusait une version signée. Son texte contenait aussi une apostrophe que PowerShell 7 peut lire comme une fin de texte : corrigé par précaution, non reproduit | Installation à faire à la main |
| Refus courants (« nous avons décidé de ne pas retenir… ») classés « réponse potentielle » | Un refus passait pour une piste |
| Salle des agents claire en thème sombre ; entrée du menu cachée après un lien direct ; titre coupé | Lisibilité |
| Bouton « Recharger » de l'ancienne interface bloqué | Page figée après une erreur |
| Codes de refus réseau annoncés dans les journaux, mais filtrés | Diagnostic incomplet |
| Six écrans avec l'aide d'un autre écran | Aide fausse |
| CI Windows en échec sans essai en échec, à cause d'un relevé de couverture vide | Fausse alerte |
| **Trouvé le 27 décembre.** Le CV adapté, la lettre et les réponses citaient le nom de nos catégories au lieu des mots du CV : « incidents » devenait « ITSM / RUN », « .NET » devenait « C# », « maintenance applicative » devenait « GMAO ». 49 compétences sur 86 étaient touchées | Une affirmation que le candidat n'a pas écrite. Corrigé : seuls les mots du CV sont repris. Le Contrôle Qualité arrête les anciens brouillons |

## 5. Essais

### Réussis sur mon poste

Linux, 2 cœurs, Node 24.24.0. Journal : [RECETTE_COMPLETE.md](../RECETTE_COMPLETE.md).

| Commande | Résultat |
|---|---|
| `npm run recette` | 14 suites sur 14 réussies, dont 96 parcours Angular, 11 mobiles, PM2, Prometheus, Alertmanager, Redis et disque plein réels |
| `npm test` | 514 essais : 511 réussis, 0 échec, 3 non applicables ici |
| `JOBPILOT_ENCRYPT=1 npm test` | 514 essais : 511 réussis, 0 échec, 3 non applicables ici |
| `npm run doctor`, `contracts`, `audit:deps`, `inventory`, `sbom` | réussis |
| `npm run audit:verify` | intègre, sur un dossier d'essai. Refuse à raison un clone sans données |
| `npm run benchmark:desktop`, `matrix:desktop` | sous les seuils, à 1 000 et 10 000 offres |
| `node docs/coop/check-assignments.mjs` | cohérent |
| Format, lint, syntaxe, actionlint | aucun défaut |
| CodeQL, Gitleaks | un constat dans un essai, corrigé ; 0 secret |

Après la correction du 27 décembre : `npm test` compte 518 essais, 515 réussis, 0 échec, 3 non applicables ici. La recette complète n'a pas été relancée sur mon poste ; la CI de la PR rejoue les essais, les parcours et l'installation.

`npm run verify` enchaîne `npm test` et `doctor`, lancés séparément.

Les 3 essais non applicables : le vrai antivirus, absent ici, essayé à part avec ClamAV et sous Windows en CI avec Microsoft Defender ; le vrai coffre du système, essayé en CI sur les trois systèmes ; un contrôle réservé à la CI.

### Réussis sur GitHub

Commit `992364a9` : tous les contrôles réussissent, en Linux, Windows et macOS pour les essais, le chiffrement et l'installation neuve. S'y ajoutent Chromium et Firefox, l'image Docker (Trivy, signature jetable), la préproduction Kubernetes éphémère et Gitleaks.

Résultats détaillés, une ligne par contrôle et par système : [RECETTES.csv](../RECETTES.csv).

### Échoués pendant ce lot, puis corrigés

- Trois essais du serveur et un parcours attendaient l'ancien comportement : liste des modules, sites cités, faux navigateur sans analyseur HTML, texte du refus d'un mot de passe.
- Une première recette complète a donc fini en échec sur ce parcours. Elle a été relancée entière.
- Sous Windows, l'essai « mise à jour coupée » a échoué une fois sur GitHub. Il lisait en lecture seule une base tuée en pleine écriture, ce que SQLite refuse. Cause reproduite, essai corrigé, données jamais en danger.
- Sur le commit suivant, qui ne changeait que la documentation, trois essais Windows ont dépassé leur délai de 30 secondes. Ils en prennent d'ordinaire 8 à 19 : la machine de GitHub était lente ce jour-là. Le délai, qui sert seulement à repérer un blocage, passe à 90 secondes.

### Non exécutés

Vrais Gmail, Outlook, IMAP, Adzuna, France Travail et portails. Vrai modèle Ollama. Vrais téléphones, VPN, notifications. Safari, lecteur d'écran. PC modeste ou jamais utilisé. Version signée avec la clé officielle. **Aucun de ces essais n'est présenté comme fait.**

## 6. Cycle d'une candidature

Un seul essai enchaîne tout sur le vrai serveur, avec un fournisseur de messagerie, des portails et un agenda **fictifs** : profil, CV, recherche, filtrage et doublons, compatibilité, CV adapté, lettre, dossier, validation, transmission autorisée, réponses, relance, entretien, calendrier, notifications sur PC et téléphone, reporting, incident, sauvegarde et restauration.

Il ajoute les accidents : saisie invalide, double clic, rejeu, dossier rouvert après accord, réseau coupé pendant l'envoi, message piégé, arrêt d'urgence depuis le téléphone, processus tué, redémarrage. Dans tous les cas : jamais deux envois, jamais de reprise seule.

Les 18 étapes sont réunies en 17 contrôles. La transmission est simulée : elle ne prouve rien sur un vrai fournisseur.

## 7. PR et commits

À fusionner dans cet ordre, sans « squash », après un accord écrit.

| PR | Contenu | Commits | État |
|---|---|---|---|
| [#27](https://github.com/AhmedAmine93/jobpilot/pull/27) | Moteur local, sources publiques, Guetteur mobile | 3 | verte |
| [#28](https://github.com/AhmedAmine93/jobpilot/pull/28) | Chiffrement, isolation, mot de passe, ASVS | 9 | verte |
| [#29](https://github.com/AhmedAmine93/jobpilot/pull/29) | Certificat et reconnexion du téléphone | 8 | verte |
| [#30](https://github.com/AhmedAmine93/jobpilot/pull/30) | Quotas, supervision, PM2 | 10 | verte |
| [#31](https://github.com/AhmedAmine93/jobpilot/pull/31) | Contrats, migrations, mises à jour | 18 | verte |
| [#32](https://github.com/AhmedAmine93/jobpilot/pull/32) | Validation et qualification | 9 | verte |
| [#34](https://github.com/AhmedAmine93/jobpilot/pull/34) | Ce lot | 17 | voir ses contrôles, au dernier commit |
| [#33](https://github.com/AhmedAmine93/jobpilot/pull/33) | Téléphone, règle unique des sources, vérification du ZIP | 14 | verte à `83c0d0a` ; complétée par #37 |
| [#37](https://github.com/AhmedAmine93/jobpilot/pull/37) | Stabilisation : CV sans invention, verrou, disque plein, sources, session native | 8 | voir le [rapport de stabilisation](RAPPORT_STABILISATION_V1.md) |

Avant la première fusion : pages 2 à 4 du guide de recette réussies par Ahmed, protection des branches active, accord écrit. Accord ChatGPT et Claude du 27 décembre ; le reste du guide conditionne la publication, pas la fusion dans `dev`.

Pour chaque PR après #27 :

1. Remplacer sa base par `dev` : `gh pr edit N --base dev`.
2. CodeQL n'analyse que les PR vers `dev` et `main` : **seule #27 l'a déjà été sur GitHub**. S'il ne démarre pas, fermer puis rouvrir la PR.
3. Attendre tous les contrôles, puis `gh pr merge N --merge`.
4. Attendre la CI verte de `dev` avant la suivante. S'arrêter au premier échec.

### PR #33, ouverte par ChatGPT

Association par QR, guide VPN, reconnexion, règle unique des sources et vérification du ZIP avant extraction. Relue le 27 décembre à `83c0d0a`, dans une copie jetable : 538 essais, 535 réussis, 0 échec, 3 non applicables. CI verte sur les trois systèmes.

- **Nécessaire à la V1** : sans elle, un site interdit peut encore être ajouté comme page carrières ou comme flux (JP-018).
- Corrigé dans #37 : `indeed.fr`, `indeed.co.uk`, les liens courts `lnkd.in` et d'autres serveurs Mastodon passaient encore.
- Corrigé dans #37 : l'application native renouvelle sa session seule, une fois par jour, comme le web (JP-116).

Je n'ai pas modifié sa branche. Elle passe après #34.

### PR Dependabot

| PR | Avis |
|---|---|
| #1, #5 (`checkout`, `setup-node`) | Vertes. À prendre après les lots, elles touchent les mêmes fichiers |
| #2 (`upload-artifact`) | En échec, sur une vieille base. À relancer après les lots |
| #3, #4, #6 (Expo 58) | Ne pas fusionner une par une : [#36](https://github.com/AhmedAmine93/jobpilot/issues/36) |
| #26 (TypeScript 7) | En échec. Attendre qu'Angular la prenne en charge |

## 8. Décisions d'architecture

Neuf décisions, toutes indexées : [ADR](../adr/README.md). Nouvelle dans ce lot : [0009](../adr/0009-perimetre-gele-v1.md), périmètre gelé. Précisée : 0004, SQLite puis PostgreSQL.

## 9. Limites et risques

### Risques résiduels

253 exigences ASVS de niveau 1 et 2 : 180 conformes, 10 partielles, 2 non conformes, 61 sans objet, **selon ma propre évaluation**. Le niveau 2 n'est pas atteint. Pas de second facteur, journaux gardés sur le même PC, un seul processus : le tableau complet, avec ce qui réduit chaque risque, est dans [VALIDATION_INDEPENDANTE.md](../VALIDATION_INDEPENDANTE.md).

### Limites connues

- Une personne, un PC, interface en français.
- Une écriture chiffrée prend 32 ms à 20 000 offres. Au-delà, purger.
- Un modèle local et les réglages selon la mémoire reposent sur des hypothèses, pas sur des mesures réelles.
- Le certificat du téléphone n'a jamais été installé sur un vrai appareil.
- Les conditions des sites ont été lues le 26/12/2026 par une IA. Celles de l'APEC n'ont pas été trouvées. Un juriste doit confirmer.
- L'ancienne interface est encore livrée, jusqu'à ton accord sur l'équivalence.
- Un verrou pouvait rester tenu, ou être pris à une instance active : [#35](https://github.com/AhmedAmine93/jobpilot/issues/35), corrigé dans #37.
- Une coupure réseau (`ECONNRESET`) vue une fois en CI, jamais reproduite.

### Protection des branches

Pas encore active pour les fusions : GitHub réserve ce réglage au propriétaire. Une commande, étape 0.1 de la [checklist](../CHECKLIST_AHMED.md).

## 10. Refaire les essais

```sh
git fetch origin && git switch coop/local/v1-lot12-livraison
npm run doctor
npm test
JOBPILOT_ENCRYPT=1 npm test
JOBPILOT_ENCRYPT=0 npm test                  # base en clair, anciennes installations
npm run contracts && npm run audit:deps
npm run desktop:build && npm run desktop:test
npm install --no-save --package-lock=false playwright@1.57.0 && npx playwright install chromium
npm run test:desktop && npm run test:parcours && npm run test:browser
npm run test:mobile && npm run test:extension
node scripts/test-installation.mjs
node --test tests/recette-cycle-de-vie.test.mjs
npm run benchmark:desktop
node docs/coop/check-assignments.mjs
npm run recette                              # tout, avec un journal
```

PM2, Prometheus, Alertmanager, Redis et le petit disque demandent chacun une variable `JOBPILOT_TEST_…`. Sans elle, la recette écrit « non exécutée », jamais « réussie ».

## 11. Installer

Guide complet pour Windows, macOS et Linux : [INSTALLATION.md](../../INSTALLATION.md). En bref, avec Node 24 :

```sh
git clone --branch dev --single-branch https://github.com/AhmedAmine93/jobpilot.git
cd jobpilot
npm run desktop:build
npm run doctor
npm start          # http://localhost:4375/app/
```

Avant les fusions, remplace `dev` par `coop/local/v1-lot12-livraison`.

## 12. Livrables

| Demandé | Où |
|---|---|
| README | [README.md](../../README.md) |
| Installation | [INSTALLATION.md](../../INSTALLATION.md) |
| IA locale | [IA_LOCALE.md](../IA_LOCALE.md) |
| Android et iOS | [ANDROID_IOS.md](../ANDROID_IOS.md) |
| Sauvegarde et restauration | [SAUVEGARDE_REPRISE.md](../SAUVEGARDE_REPRISE.md) |
| Sécurité | [GUIDE_SECURITE.md](../GUIDE_SECURITE.md) |
| Manuel | [MANUEL_UTILISATEUR.md](../MANUEL_UTILISATEUR.md) |
| API | [API.md](../API.md), écrite depuis le code |
| Schémas | [SCHEMAS.md](../SCHEMAS.md) |
| Notes de version | [NOTES_VERSION_V1.md](../NOTES_VERSION_V1.md), brouillon |
| Inventaire | [DEPENDANCES.md](../DEPENDANCES.md), `npm run sbom` |
| Support et exploitation | [RUNBOOKS.md](../RUNBOOKS.md), [EXPLOITATION_CLOUD.md](../EXPLOITATION_CLOUD.md) |
| Recette réelle | [CHECKLIST_AHMED.md](../CHECKLIST_AHMED.md) |
| Signature | [MISES_A_JOUR.md](../MISES_A_JOUR.md) |
| Artefacts d'installation | Fabriqués et essayés en CI avec une clé jetable. L'archive officielle attend la clé d'Ahmed |

## 13. Pour la relecture finale

1. Contester les statuts : prendre dix tickets au hasard et lire leur preuve.
2. Chercher un envoi sans accord, ou deux envois pour un accord.
3. Chercher un site interdit encore lu.
4. Installer avec le seul guide.
5. Lire les risques résiduels et dire lesquels bloquent.

## 14. Correctifs après revue de la section 13 — PR #33, 27 décembre 2026

Les chiffres de la section 2 restent ceux du périmètre gelé. Aucun accord de réception ajouté.

- JP-018 : avant correction, la page carrières acceptait cinq sources manuelles ou suspendues. Les pages et flux appliquent désormais le registre avant enregistrement et avant accès réseau, y compris pour les sources déjà en base. Essai isolé dans `tests/recette-v1-correctifs.test.mjs`. Une nouvelle page d’entreprise reste soumise à l’accord explicite de l’utilisateur. Les conditions de chaque source restent à relire avant publication.
- JP-116 : dans le compagnon natif, ouvrir « Notifications et compte » puis « Renouveler la session ». Le PC invalide l’ancien jeton. Le téléphone conserve le curseur et remplace le jeton uniquement si l’association est toujours la même. En cas de réponse perdue, vérifier la session sur le PC et réassocier si nécessaire. Essais côté client avec coffre et réseau simulés, sans validation matérielle.
- JPC-016 : le guide utilise désormais un vérificateur indépendant du ZIP avant extraction. Les essais emploient une clé éphémère. La clé officielle, les protections de branches et les machines vierges restent à fournir.
- JP-001 et JP-083 : demander à une personne novice de créer un profil sans aide et d’expliquer les consentements proposés (JP-072). Essayer ensuite l’association Wi-Fi puis le passage au VPN mobile hors Wi-Fi, la révocation depuis le PC et le refus de reconnexion (JP-132). Consigner appareil, système, version et résultat sans secret.
