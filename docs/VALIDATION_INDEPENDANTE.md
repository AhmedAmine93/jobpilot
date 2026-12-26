# Préparer la validation indépendante (JP-147, JP-179)

L'évaluation ASVS de ce dépôt a été faite par l'outil qui a écrit le code. Elle sert à préparer un audit ; **elle n'en est pas un**. Une personne extérieure doit la contredire.

## Résultat de l'auto-évaluation

Référence : OWASP ASVS 5.0.0, niveaux 1 et 2, 253 exigences. Détail, note et preuve de chacune : [ASVS_NIVEAU_2.csv](ASVS_NIVEAU_2.csv).

| Statut | Nombre |
|---|---|
| Conforme selon l'auto-évaluation | 172 |
| Partiel | 17 |
| Non conforme | 3 |
| Sans objet | 61 |

Les trois non-conformités : aucun antivirus (5.4.3), aucun second facteur (6.3.3), aucun envoi des journaux vers un système distinct (16.4.3). Les deux dernières découlent du choix « tout reste sur le PC ».

Le niveau 2 n'est donc **pas atteint**. Les 17 points partiels tiennent surtout à quatre choix ou limites : l'ancienne interface encore livrée, un seul processus et un seul compte sur le PC, la clé gardée par défaut à côté des données, et un certificat privé pas encore essayé sur un vrai téléphone.

## Ce que l'auditeur reçoit

- un commit précis de `dev` et le SBOM (`npm run sbom`) ;
- une instance de démonstration : `npm run demo`, données fictives, aucun fournisseur réel ;
- une installation neuve, chiffrée d'office : `JOBPILOT_DATA=/dossier/neuf npm start` ;
- [MODELE_MENACES.md](MODELE_MENACES.md), [PROTECTION_DES_DONNEES.md](PROTECTION_DES_DONNEES.md), [ANALYSE_STATIQUE.md](ANALYSE_STATIQUE.md), [MATRICE_CONTROLES.csv](MATRICE_CONTROLES.csv).

## À regarder en premier

1. Association, rotation et révocation du téléphone sur un vrai réseau.
2. Passage d'un profil à l'autre, sur le PC et sur le téléphone.
3. Garde des envois : obtenir un envoi sans accord, deux envois pour un accord, un envoi modifié après accord.
4. Documents piégés : PDF, DOCX, XLSX, archive ; sortie du bac à sable sur Linux et macOS, comportement sur Windows.
5. Chiffrement : lecture du disque sans la clé, fichier altéré, retour à une ancienne image.
6. Injection de consignes dans une annonce, un mail ou une publication.
7. Ancienne interface : script stocké par un champ importé.

## Règles

Données fictives seulement. Aucun compte Google ou Microsoft réel, aucun portail d'emploi réel, aucun recruteur contacté. Les constats passent par le signalement privé de [SECURITY.md](../SECURITY.md).

## Rapport attendu

Périmètre et commit, méthode, constats classés avec étapes de reproduction, exigences ASVS contredites, puis nouveau contrôle après correction. JP-147 et JP-179 ne se ferment qu'avec ce rapport.
