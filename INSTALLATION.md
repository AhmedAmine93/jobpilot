# Installer JobPilot

Pour une personne, sur son PC. Pas besoin de Docker, de carte graphique ni d'abonnement.

| | Minimum | Confortable |
|---|---|---|
| Système | Windows 10, macOS 13, Linux récent | — |
| Node.js | 24 | 24 |
| Mémoire | 4 Go | 8 Go, ou 16 Go avec un modèle local |
| Disque | 500 Mo libres | 2 Go |

Ces valeurs viennent de mesures sur un serveur de 2 cœurs. Elles restent à confirmer sur des PC ordinaires.

## 1. Installer Node.js 24

| Système | Méthode |
|---|---|
| Windows | `winget install OpenJS.NodeJS.24`, ou la version 24 choisie dans la liste de [nodejs.org](https://nodejs.org/en/download) |
| macOS | Installateur de [nodejs.org](https://nodejs.org/en/download), ou `brew install node@24` |
| Linux | Paquet de ta distribution s'il est en version 24, sinon [nodejs.org](https://nodejs.org/en/download) |

Ferme puis rouvre le terminal, et vérifie :

```sh
node --version
```

La réponse doit commencer par `v24`. Une version plus ancienne est refusée au démarrage. Une version plus récente n'est pas essayée : le bouton « LTS » du site propose déjà la suivante.

## 2. Récupérer JobPilot

### Avec une version signée

Aucune version signée n'est encore publiée. Quand elle existera :

1. Obtiens une copie de confiance du dépôt officiel à une révision vérifiée indépendamment du ZIP. Confirme la clé publique de `lib/release-keys.mjs` auprès de l’éditeur par un canal indépendant. Si la clé manque ou ne correspond pas, arrête-toi. N’utilise jamais le vérificateur ni une clé fournis par le ZIP à contrôler.
2. Télécharge le ZIP à côté du dépôt, sans le décompresser. Depuis la racine du dépôt de confiance, remplace X.Y.Z par la version téléchargée, puis lance cette commande dans un dossier privé :

```sh
node scripts/prepare-install.mjs ../jobpilot-X.Y.Z.zip ../jobpilot-verifie
```

3. Attends la confirmation de signature et d’empreintes. En cas d’erreur, arrête-toi, même si un ancien dossier existe. Le vérificateur refuse toute destination existante et extrait seulement les fichiers vérifiés. Ne remplace rien dans ce dossier.
4. Depuis la même racine, lance immédiatement la commande de ton système. Sous Windows, utilise `powershell -NoProfile -ExecutionPolicy Bypass -File ..\jobpilot-verifie\scripts\install-user.ps1`. Sous macOS ou Linux, utilise `sh ../jobpilot-verifie/scripts/install-user.sh`.

Les scripts de copie seuls ne vérifient pas la signature. Ils refusent d’écraser une installation existante.

### Avec Git, en attendant

```sh
git clone --branch dev --single-branch https://github.com/AhmedAmine93/jobpilot.git
cd jobpilot
npm run desktop:build
```

La dernière commande construit la nouvelle interface. Elle télécharge les outils Angular, une seule fois.

## 3. Vérifier et lancer

### Windows

Double-clique sur `Lancer-JobPilot.bat`. Il vérifie le PC, démarre JobPilot et ouvre le navigateur. Garde la fenêtre ouverte.

En ligne de commande, si PowerShell bloque `npm` : `npm.cmd run doctor`, puis `npm.cmd start`.

### macOS et Linux

```sh
npm run doctor
npm start
```

### Ensuite

| Adresse | Interface |
|---|---|
| http://localhost:4375/app/ | La nouvelle, à utiliser |
| http://localhost:4375/ | L'ancienne, gardée jusqu'à la fin de la recette |

L'installation neuve est **chiffrée** dès le premier fichier. Si le chiffrement est impossible, JobPilot refuse de démarrer et dit pourquoi.

## 4. Modules facultatifs

JobPilot marche sans eux. Une seule commande, avec tous les modules voulus : elle garde ceux déjà installés.

```sh
npm run setup -- browser qr mail push voice
```

| Module | Sert à | Téléchargement |
|---|---|---|
| `browser` | Job Hunter et Guetteur : lire les pages autorisées. Chrome ou Edge déjà présent est utilisé | Module seul, ou 170 Mo sans Chrome ni Edge |
| `voice` | Appeler Reporting, sur PC et téléphone. Écoute et voix calculées sur ce PC | 0,3 à 0,7 Go selon la mémoire |
| `mail` | Messageries IMAP et SMTP | Moins de 5 Mo |
| `qr` | QR d'association du téléphone | Moins de 1 Mo |
| `push` | Alertes du téléphone, JobPilot fermé | Moins de 5 Mo |

Sous Windows, si PowerShell bloque `npm` : `npm.cmd run setup -- browser qr voice`.

## 5. Premiers pas

1. **Centre de pilotage** : crée ton profil.
2. **CV et documents** : colle ton CV ou importe un PDF, puis relis.
3. **Offres → Ajouter une offre** : commence avec une offre à la main.
4. **Sécurité** : choisis ton mot de passe local. Il est demandé avant chaque action sensible.
5. Fais une première [sauvegarde](docs/SAUVEGARDE_REPRISE.md).

La suite est dans le [manuel](docs/MANUEL_UTILISATEUR.md). Les messageries, agendas et sources se relient plus tard : [CONNEXIONS.md](docs/CONNEXIONS.md).

## 6. Démarrer avec la session

| Système | Installer | Retirer |
|---|---|---|
| Windows | `powershell -ExecutionPolicy Bypass -File scripts\background.ps1 install` | `… background.ps1 remove` |
| Linux avec systemd | `sh scripts/background-linux.sh install` | `sh scripts/background-linux.sh remove` |
| macOS | Pas de script : lance `npm start` | — |

Pour une exploitation suivie, voir [PM2 et Docker](docs/EXPLOITATION_CLOUD.md).

## 7. Mettre à jour

| Installation | Commande, JobPilot arrêté |
|---|---|
| Version signée | `npm run update -- install /chemin/jobpilot-X.Y.Z.zip /autre/disque/avant.jpbak` |
| Clone Git | sauvegarde, puis `git pull --ff-only`, `npm run desktop:build`, `npm run doctor`, `npm start` |

La base est copiée dans `avant-migration/` avant toute transformation. Retour arrière : `npm run update -- rollback`, ou `npm run maintenance -- undo-update` avec un clone Git. Détails : [MISES_A_JOUR.md](docs/MISES_A_JOUR.md).

## 8. Désinstaller

1. Fais une dernière sauvegarde si tu veux garder tes données.
2. Retire le démarrage automatique s'il est installé.
3. Révoque l'accès de JobPilot dans tes comptes Google et Microsoft.
4. Efface le dossier de JobPilot. Les données sont dans `runtime/`, sauf si tu as choisi un autre dossier.

Rien n'est écrit ailleurs, sauf la clé si tu l'as confiée au coffre du système. Dans ce cas, `npm run maintenance -- key-file` la ramène d'abord dans le dossier.

## 9. Réglages facultatifs

| Variable | Défaut | Effet |
|---|---|---|
| `PORT` | 4375 | Port local. Garde-le stable après avoir relié une messagerie |
| `JOBPILOT_DATA` | `runtime/` | Dossier des données. Un nouveau chemin crée un espace vide |
| `JOBPILOT_ENCRYPT` | chiffré | `0` au tout premier démarrage : base en clair |
| `JOBPILOT_MOBILE` | selon l'écran | `1` ouvre le canal HTTPS du téléphone, `0` le ferme, quel que soit le choix fait dans Compagnon mobile |
| `JOBPILOT_VOICE_DIR` | `voix/` | Dossier des modèles de voix |
| `JOBPILOT_ANTIVIRUS` | automatique | `0` coupe le contrôle ; un chemin choisit un autre antivirus |
| `JOBPILOT_LOG` | `info` | `debug`, `info`, `warn`, `error` |

```powershell
# Windows
$env:PORT = "4390"; npm.cmd start
```

```sh
# macOS et Linux
PORT=4390 npm start
```

### Composants en option

| Besoin | Commande |
|---|---|
| Lire une page carrières avec un navigateur | `npm run setup:browser` |
| Boîte mail IMAP ou SMTP | `npm run setup:mail` |
| QR code d'association du téléphone | `npm run setup:qr` |
| Notifications dans le navigateur du téléphone | `npm run setup:push` |
| Modèle d'IA local | [IA_LOCALE.md](docs/IA_LOCALE.md) |
| Poppler et Tesseract, pour les PDF scannés sous macOS et Linux | gestionnaire de paquets du système |

## 9. Dépannage

| Symptôme | Que faire |
|---|---|
| `node` introuvable | Rouvre le terminal après l'installation |
| « Node.js 24 ou plus récent est requis » | Une vieille version passe devant : désinstalle-la |
| `EADDRINUSE`, port occupé | JobPilot tourne peut-être déjà. Sinon, choisis un autre `PORT` |
| La page ne s'ouvre pas | Utilise exactement `localhost`, pas l'adresse du PC |
| `/app/` affiche une erreur | Interface non construite : `npm run desktop:build` |
| « Clé absente » ou « clé étrangère » | N'efface rien. Voir [perte de la clé](docs/SAUVEGARDE_REPRISE.md) |
| Un verrou `.jobpilot.lock` bloque | JobPilot tourne sans doute déjà : ferme l'autre fenêtre. Après une coupure, le verrou est repris seul. S'il vient d'un autre PC, vérifie que rien n'y tourne, puis efface-le. Ne touche pas à `.jobpilot.garde` |
| Mot de passe local oublié | `npm run maintenance -- reset-password`, JobPilot arrêté |
| Autre erreur | **Assistance → Diagnostic**, puis les [runbooks](docs/RUNBOOKS.md) |

Ne partage jamais `runtime/`, une clé, un jeton ou ton CV pour demander de l'aide. **Assistance** produit un rapport expurgé, fait pour cela.

## 10. Ce qui est vérifié

`node scripts/test-installation.mjs` fabrique l'archive de version, l'installe dans un compte neuf au nom difficile (espaces, accents, parenthèses), démarre, redémarre, sauvegarde, restaure et désinstalle. La CI le lance sous Windows, macOS et Linux à chaque PR.

Reste à faire à la main, sur des PC jamais utilisés pour le développement : la partie « Machines neuves » de la [checklist](docs/CHECKLIST_AHMED.md).
