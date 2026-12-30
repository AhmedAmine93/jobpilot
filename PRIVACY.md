# Notice de confidentialité

Notice technique, version `2026-12-30-v3`. Elle décrit ce que le code fait réellement. **Elle n'a pas été relue par un juriste** : cette validation reste ouverte (JP-145) et doit précéder toute publication.

JobPilot fonctionne sur ton PC. Il n'existe aucun serveur JobPilot : ni compte, ni télémétrie, ni collecte par l'auteur. Rien ne sort du PC tant que tu n'actives pas un des flux ci-dessous.

## Ce qui reste sur le PC

| Donnée | Où | Protection | Durée |
| --- | --- | --- | --- |
| Profils, offres, dossiers, entretiens, préparation | base locale `data/` | chiffrée en AES-256-GCM d'office depuis la 3.1 ; une installation plus ancienne l'active dans Sécurité → Protection | jusqu'à suppression par toi |
| PDF des CV | `data/cv/` | chiffrés avec la base | jusqu'à suppression par toi |
| Messages lus | base locale : métadonnées, aperçu et classement, jamais les pièces jointes entières | contenu chiffré, sauf ceux de l'ancien connecteur Outlook, protégés seulement par le chiffrement de la base | durée choisie dans l'Atelier ; suppression toujours confirmée |
| Conversations avec Reporting et préférences retenues | base locale | chiffrées avec la base | durée choisie dans Reporting, 30 jours au départ ; effaçables une par une ou toutes |
| Ta voix pendant un appel | mémoire vive du PC, le temps d'une phrase | jamais écrite sur le disque, jamais envoyée sur Internet | aucune : seul le texte est gardé, avec la conversation |
| Jetons et mots de passe d'application | base locale | toujours chiffrés | jusqu'au retrait du compte |
| Clé de chiffrement | coffre du système, mot de passe maître ou fichier local, au choix | voir `docs/PROTECTION_DES_DONNEES.md` | jusqu'à la rotation |
| Journaux et audit | `logs/` et base locale | expurgés : ni contenu, ni adresse, ni jeton | rotation automatique, audit purgé avec prévisualisation |
| Sauvegardes | dossier de ton choix | toujours chiffrées par le mot de passe que tu donnes | gérées par toi, y compris leur suppression |

La clé est gardée par défaut dans le même dossier : confie-la au coffre du système (Sécurité → Protection), sinon une copie de tout le dossier reste lisible. Une base en clair, venue d'une ancienne version, est lisible par quiconque lit le disque.

## Ce qui peut sortir du PC

Chaque ligne est désactivée au départ. « Accord » renvoie aux décisions de l'Atelier, onglet Confidentialité.

| Flux | Destinataire et adresses contactées | Données transmises | Accord | Comment l'arrêter |
| --- | --- | --- | --- | --- |
| IA cloud | OpenAI — `api.openai.com` | l'offre choisie et le CV du profil, à chaque demande confirmée | cloud | retirer l'accord : tout appel est refusé ; retirer la clé |
| Gmail | Google — `accounts.google.com`, `oauth2.googleapis.com`, `gmail.googleapis.com`, `www.googleapis.com` | autorisation, lecture ; envoi seulement après ta validation de chaque message | mail | retirer l'accord ou le compte ; retirer aussi l'application dans la sécurité du compte Google |
| Outlook | Microsoft — `login.microsoftonline.com`, `graph.microsoft.com` | idem Gmail ; agenda en lecture si tu l'actives | mail | retirer l'accord ou le compte ; retirer aussi l'application dans le compte Microsoft |
| Autre messagerie | le serveur IMAP choisi dans la liste proposée (`lib/mail-providers.mjs`) | identifiant et mot de passe d'application, lecture ; envoi SMTP seulement après ta validation de chaque message | mail | retirer l'accord ou le compte ; supprimer le mot de passe d'application |
| Offres d'emploi | France Travail — `entreprise.francetravail.fr`, `api.francetravail.io` ; Adzuna — `api.adzuna.com` ; Greenhouse — `boards-api.greenhouse.io` ; Lever — `api.lever.co`, `api.eu.lever.co` | mots-clés, lieu et identifiants d'API ; jamais le CV | recruitment | retirer l'accord ; désactiver la source |
| Publications publiques, **suspendues en V1** | Mastodon — `mastodon.social`, `piaille.fr` | aucune tant que la source est suspendue ; sinon, le mot-clé cherché | recruitment | retirer l'accord ; désactiver la source |
| Cabinets de recrutement | annuaire public — `recherche-entreprises.api.gouv.fr` ; page carrière du cabinet que tu choisis | le nom ou le secteur cherché | recruitment | ne pas lancer la recherche |
| Notifications du téléphone | Expo — `exp.host`, ou le service de notification du navigateur | un jeton d'appareil et un message générique : ni offre, ni nom, ni sujet de mail | mobile | révoquer l'appareil ; retirer l'accord révoque tous les appareils |
| Compagnon mobile | ton téléphone, par HTTPS, sur ton réseau | les éléments autorisés pour cet appareil | mobile | révoquer l'appareil sur le PC |
| Agents sur une autre machine | la machine que tu associes | une tâche autorisée et des catégories de compétences ; jeton de 24 h | — | révoquer l'agent |

Le module de voix est téléchargé une fois depuis GitHub, à ta demande ; ensuite il ne parle à personne. Pendant un appel depuis le téléphone, le son passe par ton réseau privé, en HTTPS.

L'IA locale (Ollama) et la supervision locale (Prometheus, Grafana, Redis) restent sur ta machine ou ton réseau. Les métriques n'ont ni contenu ni identifiant de personne.

Le préremplissage d'un formulaire de recrutement se fait dans une fenêtre visible, réseau coupé pendant le remplissage. L'envoi du formulaire est toujours fait par toi.

## Retirer un accord

- L'effet est immédiat et vaut aussi pour les tâches automatiques : lecture, recherche et génération sont refusées avant tout appel réseau.
- Redonner un accord ne lance rien : chaque action garde sa propre confirmation.
- Un retrait n'annule pas un message déjà accepté par un fournisseur, et n'efface pas ce que ce fournisseur a déjà reçu : il faut l'exercer auprès de lui.
- Les décisions sont conservées avec leur date et la version de la notice.

## Tes données

- Tout emporter : Atelier → Confidentialité → exporter le profil (sans jeton ni clé), ou sauvegarde chiffrée complète.
- Tout effacer : prévisualisation puis confirmation. Les sauvegardes déjà faites ne sont pas modifiées.
- Les données d'autres personnes (recruteurs, contacts) restent sous ta responsabilité : garde seulement celles qui servent à ta recherche. Le carnet se corrige, s'exporte et s'efface contact par contact. Après une opposition ou une prise de contact, l'effacement garde l'empreinte du canal, sans nom ni adresse lisibles, pour ne pas recontacter la personne.

## Reste à valider avant publication

Relecture juridique de cette notice, conditions d'utilisation de chaque source et de chaque portail, durées de conservation recommandées, licence et support. Aucun flux réel n'a été qualifié avec un compte réel.
