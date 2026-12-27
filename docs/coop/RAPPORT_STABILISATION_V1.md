# Rapport de stabilisation V1

27 décembre 2026. À destination d'Ahmed et de la contre-revue de ChatGPT. Il complète le [rapport de livraison](RAPPORT_LIVRAISON_V1.md).

**Remplacé pour la recette par le [lot 14](RAPPORT_LOT14.md), qui corrige la contre-revue : code `16ab374`.** Ce qui suit décrit le lot 13.

**La copie de test est prête pour la recette de ce soir.** Rien n'est fusionné, rien n'est publié. Aucun ticket n'est réceptionné : c'est le rôle d'Ahmed.

## 1. Départ et arrivée

| Repère | SHA |
|---|---|
| Lot 12, PR #34 | `c74b58f06d2256d085f1c23beaff2ee53bc33b5f` |
| Lot mobile de ChatGPT, PR #33 | `83c0d0a6648cf02460f1c1305b2a8ed29e2a1d0a` |
| Départ de ce lot, les deux réunis | `4adeb4f` |
| **Code à tester et à relire** | `6bb2cc8fd63fdf0fcdacc0efb224b4813ccfdf6a` |
| `dev` | `19932d19a76e1f0c60ad2505b329b52fdcc00ce6`, inchangée |
| `main` | `89b87238ed88c6a5a33873b864a91bb8bd73eef7`, inchangée |

Les commits suivants de la branche ne changent que la documentation.

Le registre a été recompté : 237 tickets V1, dont 206 faits et testés en attente de réception et 31 bloqués, plus 7 reportés en V2. Ces nombres n'ont pas bougé. **Trois tickets comptés comme faits ne l'étaient pas vraiment** : JP-018, JP-035 et JP-137. Ils le sont maintenant, avec leur preuve.

## 2. Branche et PR

`coop/local/v1-lot13-stabilisation`, [PR #37](https://github.com/AhmedAmine93/jobpilot/pull/37), empilée sur #34. Elle contient #33 par une fusion ordinaire. La branche de ChatGPT n'a pas été modifiée.

## 3. Fichiers modifiés

| Domaine | Fichiers |
|---|---|
| CV et lettre | `public/core.mjs`, `lib/applications.mjs`, `lib/quality-gate.mjs`, `lib/recruitment-tools.mjs`, `lib/certifications.mjs`, `lib/distributed-workers.mjs`, `lib/agents.mjs`, les deux écrans du dossier |
| Stockage | `lib/runtime-lock.mjs`, `server/storage/sealed-file.mjs`, `scripts/maintenance.mjs`, `scripts/update-swap.mjs` |
| Serveur | `server/http/app.mjs`, `server/config.mjs`, `lib/crash-guard.mjs`, `lib/task-queue.mjs`, `lib/inference.mjs`, `lib/recruiter-watch.mjs` |
| Sources et téléphone | `lib/source-policy.mjs`, `native-app/src/client.ts`, `native-app/App.tsx` |
| Livraison | `scripts/prepare-install.mjs`, `compose.yaml`, `infra/kubernetes/monitoring.yaml`, `scripts/benchmark-desktop.mjs` |
| Essais | 5 fichiers nouveaux, 6 complétés ou rendus fiables |
| Documents | registre, matrice des contrôles, `RUNBOOKS.md`, `INSTALLATION.md`, `SOURCES_EMPLOI.md`, ce rapport |

## 4. Tickets réellement corrigés

JP-018, JP-027, JP-028, JP-035, JP-116, JP-123, JP-125, JP-136, JP-137, JP-166, JP-216 et le ticket GitHub [#35](https://github.com/AhmedAmine93/jobpilot/issues/35). Leur statut ne change pas ; leur preuve est complétée dans [ASSIGNMENTS.csv](ASSIGNMENTS.csv).

Le message du commit `55ac5a1` cite JP-134 pour la sauvegarde. Le bon ticket est JP-125.

## 5 à 7. Défauts reproduits, corrections, preuves

Chaque essai a été écrit avant la correction, et vu en échec.

| # | Défaut reproduit | Effet | Correction | Avant | Après |
|---|---|---|---|---|---|
| 1 | « Pas d'expérience en Docker » donnait une lettre qui cite Docker | Affirmation fausse envoyée à un recruteur | Cinq réponses distinctes : déclarée, suggérée, à confirmer, niée, absente. Seuls les mots du CV sont repris | 8 essais sur 9 en échec à `cbd06b9`, 6 à `c74b58f` | 9 sur 9 |
| 2 | Une écriture tronquée par un disque plein, sans erreur du système, remplaçait la base chiffrée | **Perte possible de toutes les données** | Écriture jusqu'au bout ou erreur ; l'ancien fichier reste | 2 sur 2 en échec, et 65 536 octets écrits sur 100 000 sans erreur sur un vrai petit disque | 2 sur 2, et ancien fichier intact sur le même disque |
| 3 | #35 : numéro de processus réattribué après un arrêt brutal | JobPilot refusait de démarrer | Une garde tenue par le système, rendue quand le processus meurt | 5 sur 5 en échec | 5 sur 5 |
| 4 | Dans quatre situations, une seconde instance prenait le verrou d'une instance **active** (horloge avancée, fichier effacé, conteneurs, autre espace de processus) | Deux programmes sur la même base | La même garde | idem | idem |
| 5 | Une sauvegarde sur une clé pleine laissait un fichier tronqué au nom définitif | Fausse sauvegarde, et nouvel essai refusé | Le nom n'apparaît qu'une fois tout écrit | échec | réussi |
| 6 | Avec le chiffrement, l'agent d'analyse écrivait une transaction par offre | Interface figée 4 à 9 s pour 1 000 offres | Une seule transaction | 13 s pour 2 000 offres | 0,8 s |
| 7 | Indeed, HelloWork et Mastodon acceptés sous d'autres domaines | Site interdit encore lu | Une règle par société, liens courts et fils de comptes compris | échec | réussi |
| 8 | Session native renouvelée seulement à la main | Secret gardé trop longtemps | Une fois par jour, après une synchronisation réussie | échec | réussi |
| 9 | Démarrer deux fois n'affichait qu'une ligne technique | Personne ne comprend | La cause et la suite, sans chemin ni donnée | échec | réussi |
| 10 | « Navigateur absent », « Ollama ne répond pas » remplacés par une phrase générale | Aucune piste | Le message préparé arrive à l'écran ; une vraie erreur interne reste muette | échec | réussi |
| 11 | Erreur interne sur un contact sans identifiant | Réponse 500 | Réponse 404 | 500 | 404 |
| 12 | Grafana 12.0.0, supervision facultative : [CVE-2025-4123](https://grafana.com/security/security-advisories/cve-2025-4123/) | Faille de gravité haute | 12.0.6 | — | Compose et Kubernetes réels verts en CI |

**Le classement des offres ne change pas.** 1 872 combinaisons comparées avec l'ancien code : aucun écart. Seule exception voulue : une compétence niée ne compte plus comme acquise.

Essais nouveaux : `recette-affirmations-cv`, `recette-verrou`, `recette-ecriture-courte`, `recette-messages-utiles`, `recette-cycle-volumineux`.

### Revue du serveur et des agents

- **51 360 requêtes mal formées** sur toutes les routes, dix tirages : aucun arrêt, aucune lenteur, une seule erreur interne (ligne 11).
- **Sans Internet ni Ollama** : analyse, CV, messagerie, compétences, résultats, cycle quotidien et Guetteur terminent. La seule connexion tentée vise Ollama sur le PC. Aucun appel payant.
- Pause, annulation et reprise de la file : conformes. Dix modifications simultanées d'un profil : une acceptée, neuf refusées.
- Deux offres sans lien ni description ne sont pas considérées comme la même. C'est un choix déjà écrit et testé, gardé tel quel.

### Essais fragiles réparés

- Un processus d'essai tué pendant qu'il écrivait son relevé de couverture faisait échouer toute la CI Linux.
- Un instantané pris pendant le passage d'une horloge interne échouait sur un Windows lent.
- L'essai de migration effaçait le verrou à la main sous Windows. Ce contournement est retiré, et Windows passe.
- Le banc de mesure butait sur la limite de requêtes d'un PC rapide.

## 8. Recette et CI

### Sur mon poste

Linux, 2 cœurs, Node 24.24.0, sur l'ensemble fusionné du § 11. Journal : [RECETTE_COMPLETE.md](../RECETTE_COMPLETE.md).

| Commande | Résultat |
|---|---|
| `npm run recette` | 14 suites sur 14 : 564 essais, 96 parcours Angular, 11 mobiles, PM2, Prometheus, Alertmanager, Redis et disque plein réels |
| `npm test`, base chiffrée puis en clair | 564 essais chaque fois : 561 réussis, 0 échec, 3 ignorés |
| `doctor`, `contracts`, `audit:deps`, `inventory`, `sbom`, `check-assignments` | réussis |
| Parcours de ce soir dans un vrai navigateur, base chiffrée | 19 étapes sur 19 : profil, CV en PDF, deux offres, doublon, dossier, agents, sauvegarde, restauration |
| CodeQL étendu, Gitleaks, actionlint | 0 constat, 0 secret, aucun défaut |

Les 3 essais ignorés : le vrai antivirus et le vrai coffre du système, essayés en CI, et un contrôle réservé à la CI.

### Sur GitHub

Commit `6bb2cc8` : **20 contrôles sur 20 réussis**. Une ligne par contrôle : [RECETTES.csv](../RECETTES.csv).

| Contrôle | Linux | Windows | macOS |
|---|---|---|---|
| Essais, Node 24 | réussi | réussi | réussi |
| Chiffrement, coffre du système, isolation | réussi | réussi | réussi |
| Installation neuve depuis l'archive | réussi | réussi | réussi |
| Interface Angular, parcours dans le navigateur | réussi | non prévu | non prévu |
| Docker, Compose, Kubernetes, PM2, Prometheus, Redis | réussi | non prévu | non prévu |
| Applications natives | Android construit | — | iOS construit pour simulateur |

Deux contrôles macOS ont été relancés une fois : GitHub n'avait pas de machine libre, ils n'avaient pas commencé.

**Échoués pendant ce lot, puis corrigés** : la CI des commits `286edcc` et `55ac5a1`, à cause de deux essais fragiles décrits au § 5. Aucun essai n'a été supprimé ni allégé.

### Non exécuté

Vrai PC Windows d'Ahmed, vrais téléphones et VPN, vrai Ollama, vraies boîtes mail, vrais portails, lecteur d'écran, signature officielle. **Bloqués par une dépendance externe**, aucun n'est présenté comme fait. CodeQL de GitHub n'a pas analysé cette PR : il ne regarde que celles qui visent `dev` ou `main`. L'analyse locale, plus sévère, donne 0 constat.

## 9. Dépendances

0 alerte connue sur les trois ensembles : interface, application mobile, modules facultatifs du serveur. Le serveur lui-même n'a aucune dépendance.

| Classe | Quoi | Pourquoi |
|---|---|---|
| **A. Avant livraison** | Grafana 12.0.6 | Fait dans ce lot |
| **B. Avant publication** | Playwright 1.57 vers la version courante | Il embarque un Chromium d'un an, qui ouvre des pages publiques. À monter avec les parcours complets |
| B | #1 `checkout`, #5 `setup-node` | Vertes. Après les lots, elles touchent les mêmes fichiers |
| B | #2 `upload-artifact` | En échec sur une vieille base. À relancer après les lots |
| B | `nodemailer` 11.4.1, `mailparser` 3.15.15 | Correctifs mineurs, à prendre avec les vrais essais de messagerie |
| **C. Après V1** | #3, #4, #6 : Expo 54 vers 58, en une fois | [#36](https://github.com/AhmedAmine93/jobpilot/issues/36). Pas pendant les essais sur téléphone |
| C | `web-push` 4 | Version majeure, aucun défaut connu dans la nôtre |
| **D. Incompatible** | #26 TypeScript 7 | Angular 22.3 et typescript-eslint exigent une version inférieure à 6.1 |

Versions utilisées : Angular 22.3.4, TypeScript 6.0.3, Node 24, Expo 54, React Native 0.81.5. Aucun lockfile n'a changé, aucune PR Dependabot n'a été fusionnée.

### Infrastructure

Réussis avec les vrais programmes : PM2, Redis coupé puis revenu, Prometheus, Alertmanager, disque plein. En CI : image Docker, Compose, Kubernetes éphémère avec panne et retour arrière. Rien de tout cela n'est obligatoire pour un utilisateur local.

## 10. Performances

**Mesures de ma machine**, 2 cœurs à 2,3 GHz sous Linux, base chiffrée, données inventées. Elles ne disent rien du PC d'Ahmed.

| Serveur | 0 offre | 1 000 | 10 000 | 20 000 |
|---|---|---|---|---|
| Démarrage | 0,2 s | 0,3 s | 1,4 s | 2,5 s |
| Reprise après un arrêt brutal | 0,2 s | 0,3 s | 1,6 s | 3,1 s |
| Import de toutes les offres | — | 0,1 s | 1,3 s | 3,5 s |
| Réponse d'accueil | 3 ms | 21 ms | 138 ms | 276 ms |
| Agent d'analyse | 15 ms | 0,1 s | 1,8 s | 3,6 s |
| Cycle quotidien complet | 10 ms | 0,4 s | 4,2 s | 9,2 s |
| Mémoire au repos | 106 Mio | 132 Mio | 346 Mio | 504 Mio |
| Mémoire au plus haut | 107 Mio | 270 Mio | 903 Mio | 1,1 Gio |
| Processeur au repos | 0,4 % | 0,7 % | 1,7 % | 2,2 % |
| Base sur le disque | 3 Mio | 9 Mio | 59 Mio | 117 Mio |

| Interface | 1 000 | 10 000 | 20 000 | Seuil |
|---|---|---|---|---|
| Ouverture | 287 ms | 423 ms | 908 ms | 2 000 |
| Frappe dans la recherche | 36 ms | 30 ms | 38 ms | 150 |
| Changer un statut | 4 ms | 16 ms | 30 ms | 80 |
| Tableau de bord | 126 ms | 101 ms | 121 ms | 800 |
| Mémoire de la page | 14 Mo | 30 Mo | **104 Mo** | 100 |

À 20 000 offres, la mémoire de la page dépasse le seuil de 4 %, et un cycle quotidien fige l'interface plusieurs secondes. **Usage conseillé : jusqu'à 10 000 offres.** Une seule tâche d'agent tourne à la fois, par choix. Le journal d'une session de mesure pèse 7 Kio.

Le banc matériel `benchmark:matrix` s'exécute, mais il ne mesure ni carte graphique ni modèle d'IA. Aucun Ollama n'est installé ici.

## 11. Répétition des fusions

Dans une copie isolée partie de `dev`, sans toucher à une branche partagée : #27, #28, #29, #30, #31, #32, #34, #33, #37.

- Neuf fusions, aucun conflit. Les neuf têtes sont bien dans le résultat.
- Le résultat est identique à la tête du lot 13, à l'octet près.
- Aucun fichier d'essai perdu : 113 à l'arrivée.
- Schéma de données 2. Démarrage sans données, reprise d'une base 2.9 fictive, mise à jour coupée dix fois, retour arrière : réussis.
- Archive candidate `3.1.0-dev` fabriquée, vérifiée, installée dans un compte neuf, démarrée. Signée avec une clé jetable, détruite ensuite. **Ce n'est pas une version officielle.** Aucun tag, aucune publication.

`3.1.0-dev` est le numéro technique. « V1 » désigne le périmètre.

L'ordre et les gestes de fusion sont au § 7 du [rapport de livraison](RAPPORT_LIVRAISON_V1.md).

## 12. Risques résiduels

- **Vrai Windows** : la CI passe sous Windows, mais personne n'a encore ouvert JobPilot sur le PC d'Ahmed.
- La négation dans un CV est reconnue par des règles, en français et en anglais. Une tournure rare peut passer. Le Contrôle Qualité et la relecture restent nécessaires.
- Un serveur Mastodon inconnu, ouvert ailleurs que sur le fil d'un compte, dépend de la confirmation de l'utilisateur.
- Sur un disque sans verrou système (certains partages réseau), les anciennes règles du verrou s'appliquent.
- Un verrou laissé par une version d'avant ce lot peut encore demander un geste, une fois.
- Une réponse perdue pendant le renouvellement de session oblige à réassocier le téléphone.
- ASVS niveau 2 non atteint, selon ma propre évaluation.
- La protection des branches n'est toujours pas active.

## 13. Encore faisable par une IA

1. Contre-revue de ce lot, par ChatGPT.
2. Guide de recette : remplacer le SHA par `6bb2cc8`.
3. Playwright et son Chromium, puis #1, #5 et #2, après les fusions.
4. Corriger ce que la recette de ce soir trouvera.
5. Après V1 : Expo 58, mémoire à 20 000 offres, retrait de l'ancienne interface une fois acceptée.

## 14. Ce qui attend Ahmed

1. Recette de ce soir : § 16, puis pages 2 à 4 du guide.
2. Protection des branches : étape 0.1 de la [checklist](../CHECKLIST_AHMED.md).
3. Accord écrit pour les fusions.
4. Plus tard : licence, clé de signature, comptes de test, téléphones, Ollama.

## 15. Ce qui attend un tiers

Un testeur de sécurité indépendant (JP-147, JP-179, JPC-013), un juriste (JP-016, JP-145), des bêta-testeurs (JP-072, JP-182).

## 16. Démarrer sous Windows

Dans PowerShell, sans droits administrateur. Il faut Git et Node.js 24.

```powershell
Set-Location $HOME
git clone https://github.com/AhmedAmine93/jobpilot.git JobPilot-Recette
Set-Location .\JobPilot-Recette
git fetch origin refs/pull/37/head
git switch --detach 6bb2cc8fd63fdf0fcdacc0efb224b4813ccfdf6a
npm.cmd run desktop:build
npm.cmd run doctor
npm.cmd run demo
```

Ouvre http://localhost:4380/app/. `Ctrl+C` arrête et efface la démonstration.

Pour garder les essais, avec PowerShell 7 et **dans une seule fenêtre** :

```powershell
$env:JOBPILOT_DATA = Join-Path $HOME "JobPilot-Donnees-Recette"
npm.cmd start
```

Ouvre http://localhost:4375/app/, crée le profil fictif, puis `Ctrl+C` avant la sauvegarde :

```powershell
$f = Join-Path $HOME "essai-recette.backup"
$env:JOBPILOT_BACKUP_PASSWORD = Read-Host "Phrase d'au moins 12 caractères" -MaskInput
node scripts/maintenance.mjs backup $f
node scripts/maintenance.mjs preview $f
node scripts/maintenance.mjs drill $f
Remove-Item Env:JOBPILOT_BACKUP_PASSWORD
```

Ces commandes ont été suivies sous Linux. Leur équivalent passe en CI sous Windows, mais elles n'ont pas été tapées sur un vrai PC Windows.

**Deux choses normales à l'écran.** Dans un dossier, « Thèmes communs CV / offre » peut afficher « ITSM / RUN » : c'est notre classement interne, il n'entre ni dans le CV ni dans la lettre. Et si le PC est très chargé, un agent attend et le dit.

## 17. Verdict pour ce soir

**Prêt pour la recette d'Ahmed, avec des données fictives.** Profil, CV, offre, dossier sans invention, agents et sauvegarde passent de bout en bout.

**Pas prêt pour** : une vraie candidature, un vrai envoi, une publication. Il manque la réception d'Ahmed, la revue indépendante et la clé officielle.
