# Superviser les agents, les arrêter, reprendre

Pour la personne qui utilise JobPilot. Les droits exacts sont dans la [matrice des permissions](MATRICE_PERMISSIONS_AGENTS.md).

## Regarder

Ouvre **Commandement**. L'écran se met à jour chaque seconde tant qu'il est visible.

| Zone | Ce qu'elle dit |
|---|---|
| Pastille en haut | « En direct », ou « Vue périmée depuis N s » : le serveur ne répond plus, ne te fie pas au reste |
| Tâche en cours | L'agent, l'étape, l'heure de départ. Une seule tâche tourne à la fois |
| Chronologie | Chaque étape du profil actif : heure, agent, état, moteur, destination, durée. 200 lignes à l'écran, 5 000 lignes ou 30 jours en base |
| Actes vers l'extérieur | Ce qui attend ton accord, ce qui part, ce qui est parti, ce dont le résultat est inconnu |
| Protection sur ce PC | Ce qui enferme vraiment chaque programme sur ce système |

**États.** En attente, en cours, attend ton accord, suspendue, reportée, refusée, arrêt demandé, terminée, échec, annulée, interrompue, résultat inconnu, déclarée par toi.

**Coût.** « OpenAI, payant » s'affiche à chaque appel, avec les jetons déclarés par OpenAI. Sans déclaration : « coût inconnu ». JobPilot ne calcule jamais un montant.

**Ce que l'écran ne montre pas**, exprès : CV, mail, lettre, adresse, texte écrit par un modèle, raisonnement, clé. Le serveur ne les envoie pas ; ils ne sont pas seulement cachés à l'affichage.

**Sur le téléphone** : tâche en cours et dernières étapes, en lecture seule, au moment de l'actualisation. Seuls gestes permis : suspendre la file, lancer quatre agents locaux, tout arrêter.

## Arrêter

| Geste | Effet | Ce qui continue |
|---|---|---|
| **Arrêter** une tâche | L'appel en cours est coupé, aucune étape suivante. « Demandé », puis « confirmé par le serveur » | Les autres tâches |
| **Mettre ce profil en pause** | Ses tâches et ses envois attendent. Survit à un redémarrage | Les autres profils, tes lectures |
| **Suspendre la file** | Aucune nouvelle tâche. Celle en cours finit son travail local, sans nouvelle sortie réseau | Tes gestes à l'écran |
| **Tout arrêter** | Tous les envois et toutes les sorties réseau sont refusés. Tâche en cours arrêtée, tâches en attente et accords annulés, réseau de la fenêtre de portail recoupé. Survit à un redémarrage | Les fonctions locales : offres, CV, PDF, modèle Ollama |

Un clic n'est pas un arrêt : attends « Arrêt confirmé ». Une tâche qui ne répond plus est close cinq secondes après la demande.

### Ce qui ne peut pas être annulé

- Un message déjà remis à Gmail, Outlook ou IMAP, même si la réponse n'est pas revenue. Il passe en « résultat inconnu » : vérifie tes messages envoyés. JobPilot ne le renvoie jamais seul.
- Un formulaire que tu as envoyé toi-même dans la fenêtre du portail.
- Un appel OpenAI déjà reçu par OpenAI : il est coupé ici, il peut être facturé là-bas.
- Ce que fait Ollama après la coupure : c'est un programme séparé.
- Une notification déjà remise au service de notification du téléphone.

## Fiche de reprise

1. **Lis pourquoi.** Commandement → Chronologie : la dernière ligne rouge ou orange donne la raison.
2. **Vérifie les envois.** S'il y a un « résultat inconnu », ouvre tes messages envoyés, puis note le résultat dans le dossier.
3. **Lève l'arrêt** : Commandement → Lever l'arrêt. Le mot de passe local est demandé. Rien ne repart seul.
4. **Reprends** la file ou le profil. Les tâches annulées ne reviennent pas : relance celles que tu veux.
5. **Redonne tes accords** : ceux d'avant l'arrêt sont expirés, dossier par dossier.
6. Si le problème revient : arrête de nouveau, puis [transmets un diagnostic](RUNBOOKS.md#transmettre-un-diagnostic).

| Raison affichée | Que faire |
|---|---|
| arrêtée à ta demande | Relance si tu veux |
| arrêt d'urgence | Étapes 1 à 5 |
| profil modifié | Relance : la tâche utilisera la nouvelle version |
| file suspendue | Reprends la file, puis relance |
| durée maximale atteinte | Regarde **Machine** ; un modèle local trop lourd est la cause la plus fréquente |
| JobPilot redémarré | Relance : une tâche interrompue n'est jamais rejouée seule |
| outil hors du rôle, destination non autorisée | Ce n'est pas normal. Arrête tout et [ouvre un signalement privé](../SECURITY.md) |
| quota atteint | Attends demain, ou change la limite dans l'Atelier |

## Pour vérifier soi-même

- `npm run test:commandement` : délai réel, arrêt, coupure et deux profils dans un vrai navigateur, sans rien envoyer.
- `node --test tests/recette-agents-*.test.mjs` : droits, témoins, arrêt, confinement du système utilisé.
- `npm run agents:matrice` : la matrice publiée est celle du code.
