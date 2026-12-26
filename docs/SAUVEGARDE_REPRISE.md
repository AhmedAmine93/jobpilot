# Sauvegarde et reprise

## Objectifs

| Mesure | Cible | Comment elle est tenue |
|---|---|---|
| RPO (données perdues au pire) | 7 jours | L'agent Maintenance alerte si la dernière sauvegarde a plus de 7 jours. Sauvegarde plus souvent si tu candidates chaque jour. |
| RTO (temps de remise en route) | 30 minutes | Restauration dans un nouveau dossier puis démarrage. Le temps réel est mesuré par `drill`. |

Ces cibles concernent un poste personnel. Elles ne constituent pas un engagement de service.

## Créer une sauvegarde chiffrée

1. Arrête JobPilot : la sauvegarde refuse de copier une base en cours d'écriture.
2. Choisis une phrase secrète d'au moins 12 caractères et note-la hors de l'ordinateur.
3. Lance `JOBPILOT_BACKUP_PASSWORD="…" node scripts/maintenance.mjs backup /autre/disque/jobpilot.backup`.

Le fichier est chiffré en AES-256-GCM. Il doit être placé hors du dossier de données et hors de Git.

## Vérifier une sauvegarde

- `preview <fichier>` contrôle le chiffrement, les empreintes et la base, sans rien installer.
- `drill <fichier>` fait une restauration complète dans un dossier temporaire, ouvre la base, mesure la durée puis efface le dossier.

Une sauvegarde qui n'a jamais été restaurée n'est pas une sauvegarde : lance `drill` une fois par mois.

## Restaurer

1. Laisse l'ancien dossier en place : c'est ton retour arrière.
2. `JOBPILOT_DATA=/nouveau/dossier JOBPILOT_BACKUP_PASSWORD="…" node scripts/maintenance.mjs restore <fichier>`.
3. Démarre avec `JOBPILOT_DATA=/nouveau/dossier npm start` et vérifie le nombre d'offres et de dossiers.
4. En cas de problème, redémarre sur l'ancien dossier.

La restauration refuse d'écraser un dossier existant. Un fichier modifié ou un mauvais mot de passe est refusé avant toute écriture.

## Perte de la clé ou du mot de passe

- **Mot de passe de sauvegarde perdu** : la sauvegarde est irrécupérable. Il n'existe pas de porte dérobée.
- **Clé perdue, base non chiffrée** : la base s'ouvre toujours, mais les jetons Gmail, Outlook, IMAP et les comptes chiffrés ne sont plus lisibles. Restaure une sauvegarde ou reconnecte chaque compte.
- **Clé perdue, base chiffrée** : tout est illisible. JobPilot refuse de démarrer et ne crée pas de clé neuve à côté. Seule une sauvegarde permet de repartir.
- **Mot de passe maître perdu** : même conséquence que la perte de la clé.
- **Mot de passe local oublié** (celui demandé avant un export) : arrête JobPilot puis `node scripts/maintenance.mjs reset-password`. Aucune donnée n'est perdue.

## Chiffrement et clés

| Commande, JobPilot arrêté | Effet |
|---|---|
| `encrypt` / `decrypt` | chiffre ou déchiffre la base et les PDF |
| `protect` / `rotate` | place la clé sous un mot de passe maître / change ce mot de passe |
| `key-system` / `key-file` | place la clé dans le coffre du système / dans un fichier local |
| `rotate-key` | crée une nouvelle clé et rechiffre tout avec elle |

Une sauvegarde contient la clé, protégée par le mot de passe de sauvegarde : elle se restaure sur un autre PC. Une coupure pendant une conversion ou une rotation est reprise au démarrage suivant. Détails : [PROTECTION_DES_DONNEES.md](PROTECTION_DES_DONNEES.md).

## Droits sur les fichiers

Le dossier de données est créé avec un accès réservé à ton compte. Les sauvegardes sont écrites avec les mêmes droits restreints. Sous Windows, ces droits dépendent du dossier choisi : place les fichiers dans ton profil utilisateur.
