# Protection des données

Ce que JobPilot protège, comment, et ce qui reste à la charge de l'utilisateur. La correspondance avec l'ASVS est dans [ASVS_NIVEAU_2.csv](ASVS_NIVEAU_2.csv), le modèle de menace dans [MODELE_MENACES.md](MODELE_MENACES.md).

## Niveaux de données

| Niveau | Exemples | Exigences |
|---|---|---|
| Secret | clé maîtresse, jetons de fournisseur, mots de passe | chiffré ou haché dans tous les cas, jamais journalisé, jamais renvoyé par l'API, jamais donné à un modèle |
| Privé | CV, profil, dossiers, messages, agenda | local, `Cache-Control: no-store`, expurgé des journaux, chiffré au repos, sortie seulement avec accord |
| Technique | états, compteurs, identifiants aléatoires | peut aller dans les journaux et les métriques, sans contenu |
| Public | offres, catalogue de certifications | aucune exigence de confidentialité |

## Clés

| Clé | Rôle | Algorithme | Où | Fin de vie |
|---|---|---|---|---|
| Maîtresse (256 bits aléatoires) | origine des autres | — | coffre du système, `local.key.enc` (mot de passe) ou `local.key` | `rotate-key` |
| `base` | base chiffrée | AES-256-GCM, HKDF-SHA-256 par génération | mémoire | dérivée |
| `valeurs` | jetons et comptes | AES-256-GCM | mémoire | dérivée |
| Clé des PDF | CV | AES-256-GCM, nom du fichier lié | base, chiffrée | rechiffrée à la rotation |
| Mot de passe maître, sauvegardes | protège la clé ou l'archive | scrypt N=2¹⁷, r=8 ; N=2¹⁵ encore lu pour les anciens fichiers | jamais conservé | `rotate` |
| Mot de passe local | confirme les actions sensibles | scrypt N=2¹⁷, r=8, sel de 16 octets | base, haché | écran Sécurité |
| Sessions mobile, agents, invitations | jetons de 256 bits | SHA-256 | base, hachés | échéance ou révocation |
| Autorité et certificat du compagnon | canal HTTPS du téléphone | ECDSA P-256, TLS 1.2 et 1.3 ; autorité limitée à l'adresse du PC | base, chiffrés | serveur : 397 jours, renouvelé seul ; autorité : 5 ans |
| Jeton gardé par l'application mobile | session du téléphone | trousseau iOS ou Keystore Android, téléphone déverrouillé, hors sauvegarde | téléphone | révocation, 7 jours, 3 jours sans contact |
| Publication | signe une version | Ed25519 | chez Ahmed, hors ligne ; seule la clé publique est dans le programme | [remplacement](MISES_A_JOUR.md) |

Les copies `avant-migration/` contiennent la base entière. Elles sont dans le même format qu'elle (chiffrées si elle l'est), effacées après trente jours, ou tout de suite après un chiffrement ou un changement de clé.

Changer d'algorithme : chaque format porte une version (`JOBPILOT-AES256-GCM-V2`, `v2.`, en-tête de la base). On ajoute une version, on lit les anciennes, on réécrit avec la nouvelle.

Rotation conseillée : une fois par an, et tout de suite après un doute.

## Coffre du système

| Système | Mécanisme | Limite connue |
|---|---|---|
| Windows | DPAPI, compte courant | un logiciel lancé avec ton compte peut lire la clé |
| macOS | Trousseau de session | demande d'autorisation possible après une mise à jour de Node |
| Linux | Secret Service (`secret-tool`) | absent d'un serveur sans session graphique : le mode mot de passe est prévu pour cela |

## Mots de passe et sessions

| Accès | Preuve | Durée | Protection contre les essais |
|---|---|---|---|
| Interface du PC | boucle locale, hôte, origine et jeton CSRF | vie du processus | — |
| Action sensible | mot de passe local, obligatoire (facultatif en démonstration) | 5 minutes, un seul onglet | 5 essais, puis attente qui double |
| Téléphone | association confirmée sur le PC avec un code à 6 chiffres | 7 jours au plus, 3 jours sans contact, 10 appareils | invitation de 5 minutes à usage unique, limite par adresse |
| Agent distant | jeton propre à l'agent | 24 heures | limite par adresse |

Règles du mot de passe local : 10 caractères au moins, 200 au plus, tous les caractères acceptés, aucun renouvellement forcé. Sont refusés les mots de passe trouvés dans des fuites publiques (122 153, comparés sur le PC, sans appel réseau), ceux de moins de cinq caractères différents et ceux qui se réduisent à « jobpilot » ou au nom d'un profil. Un mot de passe oublié s'efface depuis le compte du PC (`reset-password`), pas depuis l'interface.

Rôles et permissions : deux rôles sur le PC. Le **candidat** voit tout. Le **support** (Assistance → Mode support) ne voit que la santé du service, les incidents techniques, les journaux expurgés et la documentation : la liste fermée est dans `server/modules/support/session.mjs`, toute autre route est refusée par le serveur dans tous les onglets. Il s'ouvre pour 15 minutes à 2 heures avec le mot de passe local et ne se referme qu'avec lui ; à la fin du temps, ou après un redémarrage, l'espace du candidat reste fermé. Ce mode ne protège pas contre une personne qui utilise la même session du PC pour lire les fichiers : pour cela, il faut le chiffrement et sa propre session. Les profils séparent les dossiers, pas des personnes. Côté téléphone, chaque route exige une permission nommée et un appareil ne voit qu'un profil.

## Règles de saisie et limites

| Entrée | Limite |
|---|---|
| Corps d'une requête PC | 6 Mo, JSON seulement |
| PDF, DOCX, XLSX importé | 3 Mo ; type vérifié par signature, pas par nom |
| Archive Office | 300 entrées, 12 Mio décompressés, membres connus seulement, ni macro ni entité XML |
| Texte extrait | 60 000 caractères |
| OCR et outils PDF | délai fixe, 16 Mio de sortie, 1,5 Gio de mémoire et 30 s de processeur sous Linux |
| Champs | type vérifié, longueur bornée, listes fermées pour les états ; refus en 400 sans effet |
| Données combinées | offre, dossier, CV et profil doivent correspondre ; sinon 409 |
| Envois | un accord par envoi, lié au contenu et à l'expiration ; 20 par jour au plus tous canaux confondus (0 à 50), 10 par compte de messagerie ; cinq brouillons de candidature spontanée par jour |
| Interface locale | 1 200 requêtes par minute, 48 à la fois |
| Appels externes | 5 000 par jour et par service, 240 par minute, 8 à la fois ; aucune redirection, délai toujours imposé |
| Tâches d'agents | 300 par jour et par profil, un tiers au plus pour un seul agent, 100 en file |
| Disque | les agents attendent sous 512 Mio libres ou au-delà de 4 Gio de données |
| Nom de fichier reçu | jamais utilisé comme chemin ; le nom sur le disque est généré |

## Documents non fiables

Un document reçu est lu dans un processus séparé, qui ne reçoit que ses octets et ne rend que du texte.

| Système | Isolation | Fichiers privés | Réseau |
|---|---|---|---|
| Linux avec bubblewrap | espace de noms, racine en lecture seule | invisibles | coupé |
| Linux avec `unshare` seul, Poppler et Tesseract | espace de noms réseau, disque non confiné : **refusés par défaut** | lisibles si l'utilisateur les autorise | coupé |
| macOS | `sandbox-exec` | refusés | coupé |
| Tous, lecture DOCX, XLSX et PDF par nos lecteurs | permissions de Node : ni fichier, ni processus | refusés | non coupé par Node seul ; le code du processus n'en utilise pas |
| Windows, Poppler et Tesseract | **refusés par défaut** ; si l'utilisateur les autorise : délai, taille et environnement vidé seulement | lisibles | non coupé |

Le réglage « documents : strict » refuse les outils externes dès que le réseau ou le disque n'est pas confiné. Il est actif par défaut sur tous les systèmes ; en sortir demande un choix explicite, confirmé à l'écran. Un choix déjà fait est respecté. Avec bubblewrap ou sous macOS, l'isolation est complète et les outils servent normalement. Sinon, un PDF est lu par le lecteur intégré (`lib/pdf-reader.mjs`) : 30 pages, 48 Mio décompressés, ni image, ni script, ni lien. L'écran Sécurité affiche le niveau réel du PC.

Avant toute lecture, l'antivirus du système contrôle le document s'il existe : Microsoft Defender sous Windows, ClamAV (`clamdscan`) sous Linux et macOS. Un document infecté est refusé. Si le contrôle échoue, l'import s'arrête avec un message clair. Sans antivirus, le document reste lu à part et l'écran Sécurité le signale. `JOBPILOT_ANTIVIRUS=0` coupe ce contrôle ; un chemin complet en choisit un autre.

## Destinations réseau

Les adresses fixes sont dans [PRIVACY.md](../PRIVACY.md). Une adresse absente de cette liste est refusée avant tout appel. Les serveurs de messagerie viennent d'une liste fermée. Deux destinations sont choisies par l'utilisateur : les pages carrières, contrôlées par une vérification d'adresse publique, et les services de supervision de son réseau. Aucune redirection n'est suivie par les connecteurs.

## Ce que JobPilot ne protège pas

Un logiciel malveillant lancé avec ton compte, un PC déverrouillé laissé sans surveillance, un fournisseur compromis, et une sauvegarde dont le mot de passe est connu.
