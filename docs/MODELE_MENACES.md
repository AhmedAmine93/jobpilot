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
| Annonces, mails, pièces jointes, publications | Aucune confiance : données, jamais des instructions | `lib/mail-security.mjs`, `lib/offer-risk.mjs` |
| Modèle de langage, local ou distant | Aucune confiance : ne peut que désigner des extraits existants | `lib/inference.mjs`, `lib/agent-contracts.mjs` |

## Attaquants considérés

- **Contenu hostile** : une annonce, un mail ou un document tente de donner des ordres à un agent.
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
| La base SQLite et les PDF ne sont pas chiffrés par JobPilot : il faut activer le chiffrement du disque | Élevée | JP-123, JP-164 |
| Les agents, l'analyse de documents et le navigateur partagent le compte de JobPilot : pas de bac à sable du système | Élevée | JP-118, JP-158 |
| Pas de mot de passe demandé avant un export ou une suppression | Moyenne | JP-117 |
| Quelqu'un qui contrôle le fichier peut recalculer la chaîne d'audit | Moyenne | JP-143 |
| Aucun test d'intrusion indépendant | Élevée avant diffusion | JP-147, JP-179 |

Aucune diffusion publique tant que les risques élevés ne sont pas traités ou explicitement acceptés par Ahmed.
