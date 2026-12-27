# JobPilot 1.8.0 — Web Push facultatif et validation mobile des CV

21 décembre 2026 · Branche dev · Exécution individuelle et locale

## Périmètre livré

- **Web Push optionnel** : activation explicite sur le PC (module web-push officiel à installer séparément), contact VAPID, génération de clés par la bibliothèque, coffre local, abonnement au navigateur sous consentement. Endpoints HTTPS de fournisseurs prédéfinis, clés validées, redirections refusées, transport borné. Aucun contenu métier dans le signal générique, service worker affichant un message fixe. Le PC n'est pas exposé sur Internet.
- **Routage et livraison** : journal et outbox existants comme référence ; alertes différées et types masqués respectés au routage, heures silencieuses vérifiées avant envoi. Déduplication par événement et abonnement, regroupement, lecture mobile avant envoi, fenêtre 24h, rétention d'états de 7 jours. Maximum trois tentatives pour refus 429 ; respect de Retry-After (pas de réessai avant le délai). Timeout, erreur fournisseur ambiguë ou interruption classée non confirmée sans rejeu automatique. 404/410 invalide la souscription, révocation/expiration de session interdit les nouvelles transmissions. Un envoi accepté n'est pas une preuve de livraison ; les signaux déjà acceptés peuvent encore être délivrés.
- **Compagnon — validation des CV** : nouvelle permission séparée liée au profil sélectionné. Consulter et éditer un brouillon, préparer l'acte exact (enregistrement local d'une version ou rejet), confirmer une autorisation à usage unique de cinq minutes. Contrôles de digest, appareil, profil, texte, statut et obsolescence ; refus d'une décision modifiée, expirée ou rejouée. Le CV d'origine et le statut de candidature restent intacts. Aucun envoi de mail, dépôt, écriture calendrier ou changement des droits par ce canal.
- **Interface** : écran CV et lien direct depuis les événements de demande de validation ; état push et consentement/désabonnement dans Compte ; désactivation et révocation par appareil sur PC. Guide [PUSH.md](../../PUSH.md), [MOBILE.md](../../MOBILE.md) et diagnostic mis à jour. Le mode local reste sans dépendance npm obligatoire.

## Backlog (112 tickets)

| État | Tickets |
|---|---|
| Reçus sur le périmètre local/prototype | JP-076, JP-089, JP-091, JP-093 |
| Partiels, notifications/agendas/actions | JP-046, JP-047, JP-058, JP-073, JP-074, JP-075, JP-077, JP-078, JP-079, JP-080, JP-101 |
| Partiels, compagnon | JP-081, JP-082, JP-083, JP-084, JP-085, JP-086, JP-087 |
| Partiels, profil | JP-090, JP-092, JP-094, JP-095 |
| Partiels, contrats | JP-097, JP-098, JP-099, JP-103, JP-104 |
| Partiels, matériel/budgets | JP-105, JP-107, JP-108, JP-109, JP-111 |

**4 reçus, 108 ouverts dont 32 partiels** (76 autres ouverts). JP-086 est amorcé pour les actes locaux sur CV, pas pour les actes externes. JP-087 est amorcé via Web Push (non natif, non recetté sur appareil). JP-077/079/080 restent partiels malgré les tests du routage, du service worker, des préférences et de la révocation. Les identifiants sont inchangés.

## Recette et limites

Linux Node.js 24 : **58 tests réussis** (52 précédents + 6 nouveaux). Les nouveaux tests couvrent digest et rejeu d'approbation, autorisation et profil, permission/refus d'origine, validation d'endpoint, transport simulé, payload générique, chiffrement local des souscriptions, regroupement/différé/lecture, 429/410/timeout et absence de rejeu automatique, service worker avec VM simulée. La recette HTTPS API existante a été étendue : version CV réellement créée en SQLite via le compagnon, CV source et candidature inchangés, permission refusée, push désactivé par défaut. Écrans testés sur DOM simulé.

La bibliothèque optionnelle web-push n'est pas installée dans l'environnement de développement ; génération VAPID, construction de requête et réponse fournisseur ont été substituées dans les tests. Le script facultatif `npm run test:push` permet de vérifier ensuite le chiffrement de la bibliothèque réellement installée sans appel externe ; il n'a pas été exécuté module présent ici. Aucun appel vers un service push réel, aucune permission système testée sur appareil Android/iOS, aucune connexion à une boîte personnelle. Le certificat HTTPS de recette est temporaire et ne figure pas dans Git. Aucune clé VAPID, clé OpenAI, token de messagerie, CV réel ou offre réelle n'a été publiée. L'intégration de transport et le parcours de réception nécessitent une recette réelle, pas un audit de cybersécurité.

## Priorités suivantes

1. Connecteur France Travail et autres sources autorisées, filtres d'expérience/salaire/ancienneté et preuves de source ; compléter la recherche élargie.
2. Recetter réellement le Web Push Android/iOS, QR d'association, sessions et builds natifs.
3. Étendre l'approbation versionnée aux réponses et candidatures assistées, avec autorisation exacte, pièces jointes et preuve externe.
4. Renforcer le suivi des certifications, les budgets des agents, la restauration sécurisée et les benchmarks sur machines modestes.
