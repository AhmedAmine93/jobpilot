# Correctifs ciblés 3.1.0-dev
22 décembre 2026 — révision de code uniquement. Aucun test, build, exécution de worker ou appel IA n'a été effectué.

| Zone | Incohérence relevée dans 3.1 | Modification |
|---|---|---|
| Baux des workers | Le nettoyage était annulé lorsque la même transaction rejetait une requête. Sans consultation ni nouveau claim, les baux pouvaient rester affichés comme attribués. | Nettoyage transactionnel séparé après authentification, maintenance périodique locale (15 s), trois tentatives maximum conservées. |
| Résultat perdu | Si la réponse HTTP de complete était perdue après l'enregistrement, le worker ne pouvait pas confirmer l'état. | Le même worker et le même bail peuvent confirmer le résultat identique déjà enregistré, sans nouvelle écriture ni notification ; retries bornés sur panne réseau/5xx. |
| Comptage | Réessayer une création existante pouvait être rejeté par le plafond avant la déduplication. | Nettoyage des tâches en attente obsolètes et déduplication avant plafond. |
| Profil candidat | Le worker utilisait seulement le texte CV. | Ajout des compétences déclarées de niveau positif reconnues par le dictionnaire, sans texte libre ni justificatif transmis. Cette couverture indicative n'est pas une preuve ATS. |
| Contexte | Une création de tâche ne vérifiait que la révision, laquelle peut être identique sur deux profils. | Identifiant du profil explicite et vérifié au moment de la mutation, écran et jeton liés au profil, canal privé obligatoire en mode réel. |
| Résultats de file locale | L'enveloppe d'un agent pouvait être acceptée sans contrat complet ; la vérification d'annonces a une forme distincte. | Contrat d'enveloppe pour les agents, validation spécifique du résultat disponibilité et de son statut. |
| Compagnon | Le filtre du profil intervenait après les 100 tâches et les compteurs étaient globaux. | Filtre côté dépôt avant pagination et agrégation. |

La révision du calcul de compatibilité rend les anciens travaux v1 obsolètes : les résultats historiques restent conservés et signalés, les nouvelles tâches utilisent le contrat v2. Les clients PC et workers doivent être mis à jour ensemble. Les anciennes réponses de completion ne contenant pas de bail conservé ne sont pas rejouables. Un claim perdu reste récupéré par expiration de son bail, pas par réémission immédiate. La pause de la file reste globale ; la couche mobile ne renvoie que les compteurs du profil autorisé.

Prochaine recette : coupure réseau avant/après complete, expiration/révocation, changement de profil/version, ancien résultat, file pleine, compteurs sur plusieurs profils et contrats de résultats. Aucun de ces scénarios n'a été exécuté pendant cette livraison. La dernière version reçue localement reste 2.9.0.
