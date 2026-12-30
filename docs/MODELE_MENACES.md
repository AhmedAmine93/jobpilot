# Modèle de menace

Périmètre : version de développement sur un poste personnel, avec compagnon mobile et connecteurs facultatifs. Ce document décrit les contrôles présents et leurs tests. Ce n'est ni un audit externe ni une certification.

## Ce qu'on protège

CV, profil, dossiers, messages, agenda, jetons des fournisseurs, clé locale, historique de recherche et réputation du candidat (aucun envoi non voulu).

## Frontières de confiance

| Frontière | Niveau de confiance | Responsable du code |
|---|---|---|
| Compte du système d'exploitation et dossier de données | Confiance : quiconque contrôle ce compte contrôle JobPilot | `server/storage`, `lib/vault.mjs` |
| Navigateur du PC vers l'API locale | Boucle locale, origine et jeton CSRF vérifiés | `server/http` |
| Téléphone vers le compagnon | Réseau privé en HTTPS, session et permission par route | `lib/mobile-server.mjs` |
| Worker distant vers le PC | Jeton court, tâche et empreinte vérifiées | `lib/distributed-workers.mjs` |
| Fournisseurs (Google, Microsoft, IMAP, API d'emploi) | Destinations fixes, TLS vérifié, réponse bornée | connecteurs de `lib/` |
| Annonces, mails, pièces jointes, publications | Aucune confiance : données, jamais des instructions ; documents lus dans un processus isolé | `lib/mail-security.mjs`, `lib/offer-risk.mjs`, `lib/sandbox.mjs` |
| Modèle de langage, local ou distant | Aucune confiance : désigne des extraits existants, ou parle sans pouvoir agir. Il ne donne aucun fait : l'application les écrit, et une phrase qui en affirme un est retirée | `lib/inference.mjs`, `lib/assistant.mjs`, `lib/agent-contracts.mjs` |
| Page lue par le Hunter ou le Guetteur | Aucune confiance : profil vide, domaine et robots.txt vérifiés, adresse publique épinglée | `lib/browser-service.mjs`, `lib/career-sites.mjs` |
| Micro et phrase transcrite | Une phrase dictée est répétée avant d'agir, et attend un « oui ». Mêmes refus qu'à l'écrit. Micro ouvert par geste, voyant permanent | `public/voice-call.mjs`, `lib/voice.mjs` |

## Attaquants considérés

- **Contenu hostile** : une annonce, un mail ou un document tente de donner des ordres à un agent.
- **Phrase piégée** : une annonce, un mail ou une voix voisine tente de faire agir Reporting. Il n'a aucune action d'envoi, de suppression ou de droit, et n'agit que sur un ordre. Un accord ne sert qu'une fois.
- **Réseau local** : un appareil du même réseau tente d'appeler l'API ou de rejouer une association.
- **Site web** : une page ouverte dans le navigateur tente une requête vers la boucle locale.
- **Recruteur frauduleux** : une annonce cherche de l'argent ou des documents.
- **Erreur interne** : crash, double clic ou agent défaillant provoque un envoi non voulu.

Hors périmètre : un logiciel malveillant qui tourne déjà avec ton compte, un accès physique à un disque non chiffré et la compromission d'un fournisseur.

## Contrôles et preuves

La liste complète, avec le test de chaque contrôle, est dans [MATRICE_CONTROLES.csv](MATRICE_CONTROLES.csv). `tests/recette-documentation.test.mjs` échoue si un test cité n'existe plus.

## Risques acceptés pour l'instant

| Risque | Gravité | Ticket |
|---|---|---|
| Une installation d'avant décembre 2026 reste en clair tant que l'utilisateur ne l'active pas | Élevée jusque-là | JP-123, ADR 0008 |
| La clé est gardée par défaut à côté des données : une copie de tout le dossier reste lisible | Moyenne ; le coffre du système la retire | JP-124, ADR 0008 |
| Windows n'a pas de bac à sable système pour Poppler et Tesseract : refusés par défaut, lecteur PDF intégré à la place ; un utilisateur peut les autoriser | Faible par défaut | JP-118 |
| Le navigateur de recherche partage le compte de JobPilot ; il garde son propre bac à sable Chromium | Moyenne | JP-118 |
| Quelqu'un qui contrôle le fichier peut recalculer la chaîne d'audit | Moyenne | JP-143 |
| Quelqu'un parle à ta place pendant un appel : il peut lancer ou suspendre des agents, rien de plus | Faible | JP-190 |
| Aucun test d'intrusion indépendant | Élevée avant diffusion | JP-147, JP-179 |

Aucune diffusion publique tant que les risques élevés ne sont pas traités ou explicitement acceptés par Ahmed.
