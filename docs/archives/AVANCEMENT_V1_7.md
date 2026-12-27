# JobPilot 1.7.0 — Premier compagnon web mobile

21 décembre 2026 · Branche dev · Exécution locale individuelle

## Ce qui a été livré

- **Canal HTTPS privé distinct** : désactivé par défaut ; certificat et clé fournis par l'utilisateur, nom SAN contrôlé, adresse IPv4 privée explicite, API et ressources statiques sur une liste autorisée. API historique toujours sur localhost. Aucune ouverture de port Internet, aucun compte cloud, aucun téléchargement de modèle. Diagnostic étendu.
- **Association PC/téléphone** : invitation 256 bits à usage unique, expiration de 5 minutes, code de comparaison à six chiffres et confirmation sur le PC ; session de sept jours, hachage des secrets, cookie HttpOnly/Secure/SameSite Strict, limites de débit, révocation et permissions liées à un profil. Les sessions revendiquées restent valides après redémarrage, les invitations non finalisées sont invalidées. Aucun secret d'association exporté. Révoquer un appareil bloque la nouvelle requête authentifiée. Pas de QR ni coffre natif.
- **Compagnon web** : cinq écrans responsive, manifeste, icônes et service worker limité aux fichiers statiques ; activité et alertes, suivi (offres, sujets des mails classés, CV enregistrés et agenda), profil professionnel, file d'agents et compte. Le journal est paginé, dédoublonné selon le curseur, lecture par appareil, synchronisation en premier plan. Aucune donnée métier persistée volontairement côté navigateur ; pas de push ni cache métier hors ligne.
- **Profil** : saisie et édition de compétences/niveaux, expériences, diplômes, certifications, relations et critères depuis le mobile, version attendue obligatoire, conflit PC/mobile rejeté. Ne transmet pas le CV source et ne change pas le profil actif.
- **Agents** : contrôle facultatif de la pause globale et lancement des agents déterministes analyse, mail local, compétences et performance. Pas d'envoi de mail, dépôt, écriture calendrier, contrôle des clés ou appels cloud manuels via le mobile. Le profil actif et les critères des tâches restent ceux configurés sur le PC.

La technologie web a été choisie pour fournir un premier compagnon sans nouveau runtime ni achat de services ; l'application native React Native envisagée, FCM/APNs et les builds restent à réaliser. La connexion LAN requiert un certificat de confiance sur le téléphone. Pas de contournement de vérification TLS.

## Backlog (112 tickets)

| État | Tickets |
|---|---|
| Reçus sur le périmètre local/prototype | JP-076, JP-089, JP-091, JP-093 |
| Partiels, notifications/agendas/actions | JP-046, JP-047, JP-058, JP-073, JP-074, JP-075, JP-077, JP-078, JP-079, JP-080, JP-101 |
| Partiels, compagnon | JP-081, JP-082, JP-083, JP-084, JP-085 |
| Partiels, profil | JP-090, JP-092, JP-094, JP-095 |
| Partiels, contrats | JP-097, JP-098, JP-099, JP-103, JP-104 |
| Partiels, matériel/budgets | JP-105, JP-107, JP-108, JP-109, JP-111 |

**4 reçus, 108 ouverts dont 30 partiels** (78 autres ouverts). JP-093 est reçu au niveau du référentiel partagé via compagnon web et du contrôle de concurrence testé ; recette sur appareil natif distincte. JP-081/082/083/084/085 ne sont pas clôturés : absence de build natif, QR, recette VPN, cache métier durable et accès complet aux entités. JP-079 est partiel : sessions révocables, alertes génériques mais aucune recette push/rétention. JP-086/087/088 restent ouverts. Les identifiants originaux ne sont pas modifiés.

## Vérification

Linux Node.js 24 : **52 tests réussis** (48 précédents + 4 nouveaux). Certificat et clé TLS de test générés temporairement par OpenSSL, vérification de chaîne et nom par le client HTTPS (pas de désactivation des vérifications). Test d'invitation expirée, rejeu, confirmation incorrecte, accès sans session, cloisonnement des scopes, refus d'origine et de route, conflit PC/mobile, reprise et révocation. Test du rendu et de l'édition de profil via DOM simulé, aucun test de navigateur sur appareil réel. Aucun compte réel, CV réel, clé IA, offre réelle, certificat ou base d'exécution n'est inclus dans les changements. Sans OpenSSL, le scénario TLS est indiqué comme ignoré.

## Prochaines priorités

1. Exercices sur Android/iOS réels, amélioration du pairage (QR), renouvellement de session et recette transport privé/VPN.
2. Push FCM/APNs avec permissions et alerte générique, réconciliation des événements et preuves de livraison.
3. Centre d'approbations pour les CV puis actes externes avec digest/version/expiration, sans autorisation silencieuse ni rejeu.
4. Connecteurs de recherche supplémentaires, fiabilité des dépôts, agents de formation, budget global, benchmarks et protection des données au repos.

Voir le [guide MOBILE.md](../../MOBILE.md) et [INSTALLATION.md](../../INSTALLATION.md). Le PC ne doit pas être exposé directement sur Internet. Cette version ne constitue pas un audit de cybersécurité ni une publication grand public.
