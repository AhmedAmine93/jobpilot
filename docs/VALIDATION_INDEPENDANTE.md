# Préparer la validation indépendante (JP-147, JP-179)

L'évaluation ASVS de ce dépôt a été faite par l'outil qui a écrit le code. Elle sert à préparer un audit ; **elle n'en est pas un**. Une personne extérieure doit la contredire.

## Résultat de l'auto-évaluation

Référence : OWASP ASVS 5.0.0, niveaux 1 et 2, 253 exigences. Détail, note et preuve de chacune : [ASVS_NIVEAU_2.csv](ASVS_NIVEAU_2.csv).

| Statut | Nombre |
|---|---|
| Conforme selon l'auto-évaluation | 180 |
| Partiel | 10 |
| Non conforme | 2 |
| Sans objet | 61 |

Le niveau 2 n'est donc **pas atteint**. Le 26/12/2026, huit points partiels ont été corrigés, et l'absence d'antivirus ramenée de non conforme à partielle. Chaque correction a un essai négatif : rendu de l'ancienne interface, antivirus du système, mots de passe divulgués, destinations réseau, filtres hors des adresses, motif des refus dans les journaux, audit dans une base authentifiée.

## Risques résiduels

Ce qui reste ne se corrige pas par du code dans le périmètre de la V1. Ahmed accepte ces risques ou demande une suite.

| Exigence | Ce qui manque | Risque concret | Ce qui le réduit aujourd'hui | Pour le lever |
|---|---|---|---|---|
| 6.3.3 Second facteur | Aucun | Une personne qui utilise ta session ouverte et connaît le mot de passe local agit à ta place | Boucle locale seulement, session du système, mot de passe demandé pour chaque action sensible | Décision produit : code à usage unique, V2 |
| 16.4.3 Journaux hors du PC | Rien ne part | Un logiciel qui contrôle ton compte peut effacer les traces | Journaux expurgés, audit chaîné en base chiffrée, copie dans les sauvegardes | Loki, V2 |
| 5.4.3 Antivirus | Absent si le PC n'en a pas | Un document piégé inconnu | Lecture en processus isolé, formats actifs refusés, écran Sécurité qui l'annonce | Installer ClamAV sur Linux et macOS |
| 12.2.2 et 12.3.4 Certificat du téléphone | Autorité privée, jamais essayée sur un vrai appareil | Mauvaise installation du certificat | Autorité limitée à l'adresse du PC, code à 6 chiffres | Essai physique, voir la checklist |
| 12.3.1 et 12.3.3 HTTP local | Interface, Ollama et supervision en HTTP sur la boucle locale | Un autre compte du même PC écoute la boucle | Aucun port ouvert au réseau, jeton CSRF, accès limité au compte | Accepté pour un poste personnel |
| 13.2.2 et 13.3.2 Séparation | Un seul processus, un seul compte | Une faille du serveur donne accès à toutes les clés | Documents lus à part, clé par usage, aucun code tiers dans le serveur | Changement d'architecture, V2 |
| 13.3.1 Coffre | Clé dans un fichier local par défaut | Copie du dossier entier, clé comprise | Droits du fichier réservés au compte | `npm run maintenance -- key-system`, voir la checklist |
| 15.2.3 Ancienne interface | Encore livrée | Surface de code inutile | Rendu nettoyé, Trusted Types | Accord d'Ahmed sur l'équivalence Angular |
| 15.3.1 Réponse de démarrage | Offres entières envoyées à l'interface | Lecture par une extension malveillante du navigateur | Même origine seulement, `no-store` | Découper la réponse, V2 |

Aucun de ces points n'a été masqué ou reclassé pour atteindre un niveau.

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
7. Ancienne interface : script stocké par un champ importé, contournement du rendu nettoyé (`public/mount.mjs`).
8. Antivirus : document infecté accepté, contrôle interrompu, antivirus lent ou absent.

## Règles

Données fictives seulement. Aucun compte Google ou Microsoft réel, aucun portail d'emploi réel, aucun recruteur contacté. Les constats passent par le signalement privé de [SECURITY.md](../SECURITY.md).

## Rapport attendu

Périmètre et commit, méthode, constats classés avec étapes de reproduction, exigences ASVS contredites, puis nouveau contrôle après correction. JP-147 et JP-179 ne se ferment qu'avec ce rapport.
