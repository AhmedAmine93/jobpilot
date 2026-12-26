# JobPilot 1.6.0 — Agents, suivi et autorisations

21 décembre 2026 · Branche dev · Exécution locale individuelle

## Périmètre livré

- **File durable SQLite** : sept agents existants dispatchés avec paramètres bornés et priorité aux mails, puis aux recherches. Une tâche exécutée à la fois ; déduplication des tâches équivalentes actives, plafond de 100 tâches, pause persistante, annulation uniquement avant exécution. Les tâches en attente survivent au redémarrage. Les tâches interrompues ne sont pas rejouées automatiquement ; reprise explicite au maximum jusqu'à trois tentatives. Aucun envoi externe ne passe par la file. Les tâches lisent le profil courant au démarrage ; les tâches longues ne peuvent pas encore être interrompues en cours d'exécution.
- **Journal / alertes** : filtres par agent, type et offre (événements directement référencés), curseurs par profil, erreurs, pauses et états. Les alertes locales sont routées durablement depuis l'outbox. Mode chaque événement, importants ou résumés périodiques ; types masquables et heures silencieuses par fuseau. Les événements masqués restent consultables ; les historiques antérieurs ne sont pas rejoués en masse. Les préférences concernent les nouveaux routages. L'interface ouverte affiche un compteur et une alerte générique ; pas de push distant.
- **Agenda** : opt-in, Outlook Calendar et Google Calendar, lecture des disponibilités de l'agenda principal uniquement (fenêtre de sept jours, pagination Outlook bornée). Pas de mise à jour des agendas externes. Une information manquante ou de plus de quinze minutes ne permet pas de déclarer une disponibilité ; la réponse est limitée à la couverture consultée. Saisie et rappel d'entretiens locaux dans les 30 minutes précédentes si le PC tourne. Aucun titre de rendez-vous externe n'est stocké.
- **Réponses** : brouillon déterministe selon la classification locale d'un message, indépendamment de ses consignes textuelles. L'utilisateur relit, modifie et enregistre. Envoi Outlook uniquement, sous permission, avec vérification du compte source, du message, de la version et du digest ; autorisation explicite valable cinq minutes, consommée avant l'appel. Une panne ou interruption après lancement correspond à un envoi incertain, sans réessai automatique. Gmail/IMAP/import manuel : copie du brouillon uniquement. Ne confirme ni entretien ni acceptation de proposition automatiquement.
- **Confidentialité** : aucun CV, corps de mail ou clé dans le journal ; export privé étendu aux tâches, alertes, créneaux et brouillons, sans autorisations d'envoi ni jetons. Aucune clé ou donnée personnelle requise pour le moteur léger. Les fichiers d'exécution et sauvegardes restent privés. Pas de chiffrement intégral de la base ni accès réseau distant.

## Backlog (112 tickets)

| État | Tickets |
|---|---|
| Reçus dans le périmètre local | JP-076, JP-089, JP-091 |
| Partiels, notifications/agendas/actions | JP-046, JP-047, JP-058, JP-073, JP-074, JP-075, JP-077, JP-078, JP-080, JP-101 |
| Partiels, profil | JP-090, JP-092, JP-094, JP-095 |
| Partiels, contrats | JP-097, JP-098, JP-099, JP-103, JP-104 |
| Partiels, matériel/budgets | JP-105, JP-107, JP-108, JP-109, JP-111 |

**3 reçus, 109 ouverts dont 24 partiels** (85 autres ouverts). JP-076 est reçu pour le centre PC, les filtres par référence directe et l'API paginée. Les associations indirectes de tous les événements à une candidature et le push restent à enrichir. JP-077 est partiel tant que les préférences n'ont pas été testées avec un vrai canal push. Les autres critères des tâches et notifications (timeouts, backoff, livraison mobile, rétention), relances planifiées et écriture externe restent ouverts.

## Recette

`npm test` sur Linux Node.js 24 : **48 tests réussis** (41 précédents + 7 nouveaux). Tests des états et priorités de file, reprise après redémarrage, filtrage/lecture des alertes, heures silencieuses, formats des créneaux, contrôle de couverture, rappels, approbations expirées et consommées, données source modifiées, incertitude en cas de panne. Nouveau test API avec serveur/SQLite temporaire, brouillon manuel, contrôle CSRF et zéro appel fournisseur. Écrans vérifiés par un DOM simulé. Les requêtes Google/Outlook sont simulées, aucune connexion, boîte personnelle, agenda ou envoi réel n'a été testé. Aucun test de performance ou recette sur Windows/macOS/mobile.

## Priorités suivantes

1. Pairage sécurisé Android/iOS, authentification, révocation, transport chiffré, synchronisation du journal et des paramètres.
2. App mobile et push facultatif, validation des actes depuis le mobile, modes hors ligne et recette sur appareils.
3. Étendre le garde d'approbation aux candidatures et aux actions agenda ; ajout de preuves et adaptation aux formulaires ATS.
4. Recette réelle des connecteurs avec des comptes de test autorisés, nouvelles sources d'offres, isolation, benchmarks et budget global.

Consulter [INSTALLATION.md](../../INSTALLATION.md) pour les étapes d'installation et les permissions facultatives des calendriers.
