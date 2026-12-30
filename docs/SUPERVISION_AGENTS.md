# Superviser les agents, les arrêter, reprendre

Pour la personne qui utilise JobPilot. Les droits exacts sont dans la [matrice des permissions](MATRICE_PERMISSIONS_AGENTS.md).

## L'équipe

**L'équipe** montre les 22 agents, par étape : collecte, vérification, analyse, préparation, suivi, exploitation, coordination.

| Geste | Effet |
|---|---|
| Démarrer l'équipe | Tous partent dans l'ordre de leurs dépendances. Ceux qui ne se gênent pas travaillent en même temps |
| Lancer, sur une carte | Cet agent seul, tout de suite |
| Fréquence | Son rythme, dans des bornes propres à chaque agent |
| Suspendre | Il sort de l'équipe, les autres continuent |
| Mettre en pause | Plus rien ne repart seul. Les tâches en file se terminent |

Un agent « À préparer » dit ce qui lui manque et ouvre l'écran où le régler. Les agents travaillent aussi sans nouvelle offre : relances, sécurité, sauvegardes, formation.

**Navigateur** montre chaque page lue : site, étape, annonces trouvées. Pause, reprise et fermeture à tout moment. Un CAPTCHA ou une connexion est laissé à toi, et n'arrête que ce site.

**Exécutions** garde un passage par ligne : ce qui a été produit, le modèle qui a vraiment répondu, les jetons, la durée, les tentatives, les sources et ce qui reste à faire.

### Reporté, en attente, en échec

| État | Sens | Suite |
|---|---|---|
| Reportée | Quota ou panne passagère d'un service. La source, la raison et l'heure sont affichées | Repart seule, sans perdre de tentative. Les autres sources continuent |
| En attente de toi | Clé ou accès refusé, accord manquant, connexion demandée | Fais l'action affichée. Pour une source refusée : « J'ai vérifié, réactiver » dans Veille. Rien ne repart seul |
| Annulée, « déjà fini quand l'arrêt a pris effet » | L'arrêt est arrivé pendant la dernière étape | Le résultat reste, la suite n'est pas lancée |
| Terminée en partie | Une source n'a pas répondu | Le reste est gardé |
| Terminée en mode réduit | Le modèle n'a pas répondu, les règles ont fait le travail | Voir Exécutions |
| Échec | Erreur | « Nouvelle tentative » |

« Limite de JobPilot » : réglable dans l'Atelier. « Quota atteint » avec le nom d'un service : imposé par lui, JobPilot attend.

## Regarder

Ouvre **Commandement**. L'écran se met à jour chaque seconde tant qu'il est visible.

| Zone | Ce qu'elle dit |
|---|---|
| Pastille en haut | « En direct », ou « Vue périmée depuis N s » : le serveur ne répond plus, ne te fie pas au reste |
| Tâche en cours | L'agent, l'étape, l'heure de départ. Les autres sont dans L'équipe |
| Chronologie | Chaque étape du profil actif : heure, agent, état, moteur, destination, durée. 200 lignes à l'écran, 5 000 lignes ou 30 jours en base |
| Actes vers l'extérieur | Ce qui attend ton accord, ce qui part, ce qui est parti, ce dont le résultat est inconnu |
| Protection sur ce PC | Ce qui enferme vraiment chaque programme sur ce système |

**États.** En attente, en cours, attend ton accord, suspendue, reportée, refusée, arrêt demandé, terminée, échec, annulée, interrompue, résultat inconnu, déclarée par toi.

**Coût.** « OpenAI, payant » s'affiche à chaque appel, avec les jetons déclarés par OpenAI. Sans déclaration : « coût inconnu ». JobPilot ne calcule jamais un montant.

**Ce que l'écran ne montre pas**, exprès : CV, mail, lettre, adresse, texte écrit par un modèle, raisonnement, clé. Le serveur ne les envoie pas ; ils ne sont pas seulement cachés à l'affichage.

**Sur le téléphone** : la même équipe et le même navigateur, avec la permission « L'équipe ». Reporting et les appels demandent la permission « Reporting ». Un téléphone associé avant ce lot garde ses anciens droits : révoque-le puis associe-le de nouveau.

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
| JobPilot redémarré | Une tâche de l'équipe ou planifiée est refaite seule, sans envoi possible. Une tâche lancée à la main t'attend. Une tâche que tu avais arrêtée reste annulée |
| outil hors du rôle, destination non autorisée | Ce n'est pas normal. Arrête tout et [ouvre un signalement privé](../SECURITY.md) |
| quota atteint | Rien : elle repart à l'heure affichée |

## Pour vérifier soi-même

- `npm run test:commandement` : délai réel, arrêt, coupure et deux profils dans un vrai navigateur, sans rien envoyer.
- `node --test tests/recette-agents-*.test.mjs` : droits, témoins, arrêt, confinement du système utilisé.
- `npm run agents:matrice` : la matrice publiée est celle du code.
