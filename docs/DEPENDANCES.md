# Dépendances, licences et alertes

Le serveur n'a aucune dépendance npm. Trois dossiers ont chacun un verrou `package-lock.json` :

| Dossier | Contenu |
|---|---|
| `desktop-ui` | Interface de bureau Angular |
| `native-app` | Application mobile Expo |
| `optional-deps` | Versions des modules installés à la demande par `npm run setup:*` |

- `npm run audit:deps` : alertes connues et licences. La CI échoue sur une alerte haute ou critique, ou une licence non permissive.
- `npm run sbom` : SBOM CycloneDX, avec licences et empreintes.
- `npm run inventory` : inventaire, empreintes des fichiers et recherche de secrets.
- Gitleaks lit tout l'historique Git à chaque PR.

## Module de voix, facultatif

`npm run setup -- voice` télécharge depuis GitHub, vérifie l'empreinte SHA-256 inscrite dans `lib/voice-packs.mjs`, puis refuse tout fichier différent. JobPilot ne redistribue rien.

| Composant | Rôle | Licence |
|---|---|---|
| `sherpa-onnx-node` 1.13.8 | Moteur local | Apache-2.0 |
| Whisper, taille choisie selon la mémoire | Écoute | MIT |
| Voix Piper « siwis » | Lecture | CC BY 4.0, corpus SIWIS (Université d'Édimbourg, EPFL) |
| Données espeak-ng, dans l'archive de la voix | Prononciation | GPL-3.0 |

La version 2 de `sherpa-onnx-node` retire espeak-ng et ne sait plus lire cette voix : la version est donc fixée. Licences à faire relire avec JP-145.

## Audit du 26/12/2026

| Constat | Traitement |
|---|---|
| Mobile natif : 9 alertes, dont 3 hautes (`tar`, `postcss`, `image-size`), dans les outils de construction | Versions corrigées imposées par `overrides`. 0 alerte ensuite. TypeScript et les paquets Android et iOS se construisent toujours |
| La version sûre de `tar` a une autre interface : `expo prebuild` ne marchait plus | Appel traduit par `native-app/scripts/tar-compat.cjs` ; projets Android et iOS générés et construits en CI |
| `npm run setup:mail` n'installait pas `mailparser`, pourtant obligatoire pour IMAP | Corrigé |
| Modules optionnels sans version figée | Versions fixées, scripts d'installation désactivés |
| 2 paquets sans licence dans le verrou | Licence lue dans le paquet : `scripts/licences-verifiees.json` |
| Secrets et données personnelles dans le code et l'historique | Aucun trouvé |

Non couvert : la liste des alertes CodeQL, que l'IA n'a pas le droit de lire, et un avis juridique sur les licences.
