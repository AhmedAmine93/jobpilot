# Mises à jour (JP-301)

JobPilot ne télécharge rien. Une mise à jour est une archive signée, que l'utilisateur obtient et choisit lui-même.

## Installer

JobPilot arrêté, avec une phrase de sauvegarde dans `JOBPILOT_BACKUP_PASSWORD` :

```sh
npm run update -- install /chemin/jobpilot-3.2.0.zip /autre/disque/avant-3.2.0.jpbak
```

| Étape | Refus ou échec : ce qui se passe |
|---|---|
| Signature, puis empreinte de chaque fichier | refus, rien n'est touché |
| Version plus récente, schéma et Node compatibles | refus, rien n'est touché |
| Sauvegarde chiffrée, relue et vérifiée | refus, rien n'est touché |
| Essai de la nouvelle version à part, sur données fictives | refus, l'installation n'a pas bougé |
| Échange des dossiers, par renommages | retour automatique à la version d'avant |
| Nouvel essai en place | retour automatique à la version d'avant |
| Premier vrai démarrage | copie de la base dans `avant-migration/` avant toute écriture |

Coupure de courant pendant l'échange : `node .jobpilot-update/recover.mjs` remet l'ancienne version. Ce fichier ne dépend de rien d'autre.

Un dossier de développement Git est refusé : il se met à jour avec Git.

## Revenir en arrière

`npm run update -- rollback`, JobPilot arrêté. L'ancienne version revient, et la base d'avant avec elle si le schéma avait changé. Ce qui a été saisi depuis la mise à jour est gardé dans `avant-migration/remplacee-…`, mais n'est plus visible dans l'ancienne version.

## Publier une version signée — à faire par Ahmed

Aucune clé de publication n'existe encore. Tant que `lib/release-keys.mjs` est vide, toute archive est refusée.

1. `npm run release -- keygen /dossier/hors/depot` crée la clé privée Ed25519. Garde-la hors ligne, avec une copie. Ne la mets ni dans Git, ni dans la CI, ni dans un message.
2. Ajoute la clé publique affichée dans `lib/release-keys.mjs`, dans une PR relue.
3. Change la version dans `package.json`, fais passer la CI, puis fusionne.
4. Sur ton PC, à jour : `npm run desktop:build`, puis `npm run release -- build jobpilot-X.Y.Z.zip /dossier/hors/depot/jobpilot-publication.pem`.
5. `npm run release -- verify jobpilot-X.Y.Z.zip`, puis publie l'archive.

Changer de clé : ajoute la nouvelle à côté de l'ancienne, publie une version signée par l'ancienne, puis retire l'ancienne à la version suivante. Clé volée : retire-la, publie avec une nouvelle clé et préviens les utilisateurs de réinstaller à la main.

## Ce qui est essayé, et ce qui ne l'est pas

`tests/recette-mises-a-jour.test.mjs` signe avec une clé éphémère, installe une vraie copie de JobPilot sur des données de la version 2.9, coupe l'échange à chaque renommage et tue le processus au milieu, sous Linux, Windows et macOS. Aucune version officielle n'a été signée ni publiée.
