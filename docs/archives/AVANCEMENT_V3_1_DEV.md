# JobPilot 3.1.0-dev — 43 tickets repris côté développement
22 décembre 2026. **Aucun test, build, benchmark, appel OpenAI, compte mail réel, navigation d'offres réelle ou déploiement exécuté pendant ce lot.** La version 2.9.0 reste la dernière réception locale ; les travaux 3.0 et 3.1 sont à recetter. Les IDs JP représentent un backlog documentaire, pas des numéros d'issues GitHub.
- **29 tickets avec nouvel incrément de code**, parfois partiel : intégration livrée, réception ouverte.
- **14 tickets avec prérequis, préparation ou décision / validation externe** : ne pas clore sur la base de ce lot.
- Les fonctionnalités historiques restent accessibles. Ni licence choisie ni store publié ; workers déterministes SQLite centralisés, pas de cluster Redis/PostgreSQL. Le SDK Expo et les dépendances natives restent à résoudre et construire. Aucun score de recrutement garanti.
| Ticket | État du lot | Livraison et reste à faire |
|---|---|---|
| JP-003 | Code | Écran Comptes mail (OAuth, IMAP, scopes, synchronisation), guide. Les accès réels restent à configurer. |
| JP-006 | Préparation | Matrice OS et scripts d'installation utilisateur ; installation sur les trois OS non effectuée. |
| JP-013 | Code | Limites HTTP, origine, contenu JSON, allowlist statique et réel chemin ; revue exhaustive et tests négatifs à faire. |
| JP-015 | Code | Inventaire élargi et sortie CycloneDX déclarative ; audit CVE, licences et dépendances résolues non réalisés. |
| JP-016 | Préparation | Notice technique, procédures de révocation et protection ; revue juridique avant diffusion. |
| JP-017 | Préparation | Adaptateurs existants et procédure de recette dédiée ; aucun accès réel. |
| JP-019 | Code | Adaptateur navigateur Indeed expérimental à côté des trois existants, sans API obligatoire ni contournement ; disponibilité et autorisations non vérifiées. |
| JP-041 | Préparation | Nouveau flux par compte et guide ; comptes de test réels, autorisation/expiration/révocation à recetter. |
| JP-042 | Code | Pagination Gmail/historique, delta Outlook, fenêtres UID IMAP et curseurs persistés ; téléchargement Gmail/Graph sélectionné borné à 2 Mo, IMAP métadonnées uniquement. |
| JP-043 | Code | Comptes isolés et chiffrés par profil, identités d'envoi, liste IMAP/SMTP TLS, lecture automatique facultative. |
| JP-044 | Code | Gmail/Graph/SMTP avec intention exacte, consentement, PDF choisi, quotas, états accepté/incertain, pas de réessai automatique. |
| JP-049 | Code | Vérification manuelle déclarée et datée par profil sur le catalogue existant, non assimilée à une vérification par le système. |
| JP-057 | Code | Nouveaux dépôts et routes mail, workers et push séparés ; intégration backend existante. |
| JP-060 | Préparation | CLI de profilage synthétique CPU ; mesures sur machines modestes à réaliser. |
| JP-063 | Code | Workers privés, rôle déterministe limité, token haché 24 h, file SQLite durable, bail ; deux PC non essayés, pas de PostgreSQL/Redis. |
| JP-064 | Code | Journal corrélé, heartbeat, bail expiré et reprise bornée. Aucun envoi possible depuis un worker. |
| JP-066 | Préparation | Parcours navigateur documenté dans RELEASE_PREPARATION.md ; aucun test navigateur. |
| JP-067 | Préparation | Liste de reprise et sauvegarde ; aucun test de crash, restauration ou comptes réels. |
| JP-068 | Préparation | Matrice de charge/accessibilité à recueillir ; interface native avec labels, contrôle non réalisé. |
| JP-070 | Code | Archive source non signée, manifeste SHA256 et installateurs par utilisateur ; aucun paquet généré ni testé. |
| JP-071 | Préparation | Choix licence à faire par le propriétaire ; revue dépendances/conditions requise. |
| JP-072 | Préparation | Plan de bêta et collecte de retours expurgés ; aucune invitation ou publication effectuée. |
| JP-073 | Code | Nouveaux événements à scope explicite, journal/outbox transactionnelle à l'import des mails et fin de tâche distribuée ; état de santé outbox. |
| JP-078 | Code | Curseur natif conservé dans SecureStore, pagination, dédoublonnage par identifiant, lecture serveur ; réception réseau intermittente à faire. |
| JP-079 | Code | Jeton natif chiffré, expiration/révocation/rotation, push générique sans donnée métier, journal d'envoi conservé sept jours. |
| JP-080 | Préparation | Procédure de réception notifications refusées / réseau / incertitude ; livraison physique non validée. |
| JP-081 | Code | Prototype React Native/Expo/TypeScript et navigation, association et écrans. Builds Android/iOS non réalisés. |
| JP-082 | Code | QR local optionnel via qrcode, challenge à usage unique et confirmation PC, session native révocable. |
| JP-083 | Code | Canal HTTPS privé partagé, gestion bearer natif distincte du cookie, guide VPN sans relais API public. |
| JP-084 | Code | SecureStore jeton/curseur, dernière sync, pas de CV/mail persistant ni mutation hors ligne ; fonctionnement offline limité. |
| JP-085 | Code | Tableau de bord natif, suivi, versions, mails des comptes isolés, échéances et accès au suivi depuis l'activité. Navigation fine par entité et agenda multi-compte restent à compléter. |
| JP-086 | Code | Consultation/édition et décision CV locale en deux étapes avec digest du contenu, expiration et scope. Pas d'envoi externe natif. |
| JP-087 | Code | Relais Expo optionnel vers FCM/APNs ; aucun projet EAS, certificat ou téléphone configuré. Pas de preuve de livraison. |
| JP-088 | Préparation | Configuration EAS développement/preview, instructions ; signatures, builds, distribution à faire. |
| JP-097 | Code | Contrat d'entrée/sortie déterministe worker, enveloppe et taille de sortie file ; contrats spécifiques de tous rôles à approfondir. |
| JP-098 | Code | Compte/worker/dossier mobile cloisonné par profil et jetons limités ; tests négatifs interprofil non réalisés. |
| JP-099 | Code | Worker ne reçoit que des libellés de compétences, jetons chiffrés/hachés côté serveur, pas de CV brut ni secrets dans la tâche. |
| JP-101 | Code | Garde d'envoi multi-compte (profil, révision, identité, digest, PDF, expiration, état incertain) ; dépôts portail et écritures agenda pas automatisés par ce lot. |
| JP-102 | Code | Références de tâche profil/version, job/hash, worker et événements corrélés ; mémoire d'autres agents à approfondir. |
| JP-103 | Code | Limites de file, tâches et taille, bail, quotas mail, push, timeout fournisseur ; pas de benchmark ni mesure modèle. |
| JP-104 | Préparation | Protocole d'isolation, injection et zéro cloud ; aucun test lancé. |
| JP-105 | Code | Inventaire passif de runtimes candidats sur PATH, Node, CPU/RAM/disque/GPU indicatif ; pas de commande GPU ni compatibilité réelle validée. |
| JP-112 | Préparation | Script synthétique CPU multi-paramètres, matrice à renseigner avec mesures OS/GPU réelles. |
