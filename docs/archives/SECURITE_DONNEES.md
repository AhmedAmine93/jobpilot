# JobPilot — Inventaire des données, flux et risques (2.8.0)

> **Photographie de la version 2.8.0, conservée pour l'historique.** L'état actuel est dans [PRIVACY.md](../../PRIVACY.md) (flux) et [docs/PROTECTION_DES_DONNEES.md](../PROTECTION_DES_DONNEES.md) (chiffrement, clés, mots de passe, limites).

Date de référence : 22 décembre 2026. Périmètre : application PC locale, compagnon HTTPS privé optionnel et connecteurs facultatifs actuels. Ce document est un inventaire technique (JP-009), pas un audit de sécurité, une garantie de conformité réglementaire ou une autorisation de publication.

## 1. Inventaire et rétention réelle

Les données du candidat résident par défaut dans `runtime/`, ou dans le chemin local JOBPILOT_DATA. Ce dossier et ses copies doivent rester privés et hors Git. La démo utilise un autre répertoire temporaire, indépendamment de JOBPILOT_DATA.

| Données | Stockage / protection actuelle | Conservation et suppression actuelles |
|---|---|---|
| CV texte, champs de profil, compétences, diplômes, expériences, certifications, cibles | SQLite (`settings`, `cv_profiles`), non chiffré intégralement | Jusqu'à modification ou suppression manuelle de l'espace ; pas de purge générale par profil |
| PDF CV source, versions CV et lettres/dossiers | PDF locaux, SQLite (`versions`, dossiers et approbations) ; contenu non intégralement chiffré | PDF source remplacé après validation/extraction ; versions et historique conservés ; pas de rétention générale configurable |
| Offres, URLs, scores, notes, statuts, observations de disponibilité, recherches | SQLite (`jobs`, `events`, paramètres et historique) | Persistants ; doublons rapprochés, pas de suppression automatique générale des offres expirées |
| Mails importés ou synchronisés, expéditeur, objet, aperçu, lien, brouillons et associations | SQLite (`mails`, dépôts réponses), contenu en clair dans la base | Persistants ; retrait des messages synchronisés selon le fournisseur lors des opérations de déconnexion prévues ; mails manuels distincts ; pas de rétention universelle |
| Agenda, indisponibilités et entretiens | SQLite, instantanés de créneaux, blocs locaux, sessions d'entretien | Disponibilités mises à jour/effacées selon la source ; historique local conservé, pas de purge générale |
| Certifications, apprentissage, propositions salariales | SQLite, données déclarées et historique | Persistants ; aucune donnée de marché distante automatique requise, pas de rétention globale |
| Activité, file, notifications, tentatives et métriques IA | SQLite (événements typés, outbox, tâches, compteurs, états) | Journal/file persistants ; pas de rétention globale, lire une alerte ne supprime pas l'événement |
| Clés API, jetons OAuth, configuration secrète IMAP, clés VAPID | Valeurs scellées AES-256-GCM dans SQLite ; clé de chiffrement dans `local.key` sur ce même PC | Jusqu'au retrait/reconnexion du fournisseur ; copier la base **avec** la clé peut exposer les secrets ; coffre OS/rotation complète restant à développer |
| Sessions navigateur web JobPilot et authentification OAuth en cours | Jeton CSRF en mémoire par démarrage, états OAuth temporaires | Renouvellement au redémarrage ; états OAuth bornés dans le temps |
| Compagnon : invitations, appareils, sessions, approbations | SQLite, empreintes des secrets de session/invitation ; scopes ; empreintes des données à approuver | Invitations valides 5 min, sessions 7 jours maximum, révocation possible ; expiration des approbations ; rétention historique globale non finalisée |
| Push Web optionnel : souscriptions et livraison | SQLite ; endpoint et clés de souscription chiffrés ; empreintes et événements | Souscriptions inactives/expirées retirées, état des livraisons purgé après 7 jours ; journal métier conservé |
| Export JSON / copies manuelles | Fichiers choisis par l'utilisateur, non chiffrés par JobPilot | Hors contrôle de JobPilot après export ; sauvegarde chiffrée et restauration intégrée restent ouvertes |
| Démonstration | Base et clé dans un dossier temporaire unique, jeu fictif ; aucun usage de l'espace normal | Suppression à l'arrêt normal ; un arrêt brutal peut laisser un dossier temporaire, à supprimer manuellement ; ne jamais y importer de documents personnels |

Une durée « persistante » signifie qu'aucune rétention automatique générale n'est actuellement mise en œuvre. Les mécanismes de suppression doivent être testés plus complètement avant publication (JP-011/012/096). Les sauvegardes JSON n'incluent pas tous les fichiers locaux ni les secrets ; ne pas les présenter comme restauration intégrale.

## 2. Flux réseau et autorisations

| Flux | Données transmises / reçues | Condition et limites |
|---|---|---|
| PC → API JobPilot | Profil, dossiers, données d'interface | HTTP sur localhost, vérification Host, Origin et CSRF pour mutations ; accès local sans compte multi-utilisateur |
| Navigateur agent → portails | Mots-clés et éventuellement lieu, métadonnées HTTP ; pages d'offres en retour | Sites sélectionnés/autorisation explicite, contexte éphémère, GET/HEAD, hôtes bornés, refus sur contrôles d'accès, règles robots.txt, budgets ; pas de CV/mail/identifiants transmis ; recette réelle ouverte |
| API emploi optionnelles | Critères, identifiants API personnels ou jeton, références d'annonces | Activation par utilisateur ; quotas, sources historiques facultatives et disponibilité indépendante |
| Gmail, Outlook, IMAP | Autorisations OAuth ou identifiants IMAP, messages et métadonnées ; disponibilité agenda si activée | Connexion distincte par fournisseur ; lecture et synchronisation selon permissions ; Gmail/IMAP lecture seule dans cette version |
| Outlook → recruteur | Adresse, sujet, texte, CV PDF choisi le cas échéant | Scope Mail.Send, confirmation/validation du dossier ou de la réponse, identité/état contrôlés ; acceptation Graph ≠ livraison ou dépôt ATS |
| Ollama local | Données factuelles/extraits nécessaires au brouillon | Mode local choisi ; endpoint loopback, modèle choisi ; les caractéristiques et la sécurité du moteur externe restent à vérifier |
| OpenAI (optionnel) | Supervision hybride : synthèse agrégée ; génération directe ou revue cloud explicitement activée : CV et annonce nécessaires | Clé et choix explicites ; aucun recours cloud obligatoire ; le superviseur ne doit pas recevoir CV/mails ; les appels directs historiques ne bénéficient pas tous du même budget ; politiques fournisseur non garanties par JobPilot |
| Compagnon HTTPS → PC | Événements et données autorisées, approbations selon scopes | Hôte IPv4 privée, HTTPS/TLS, confiance du certificat à établir, association et révocation ; ne pas exposer les ports sur Internet |
| Web Push | Transport, souscription et signal générique de notification | Facultatif ; pas de CV, mail, intitulé d'offre ni contenu sensible dans le push verrouillé par défaut ; le détail se consulte via la session |
| Export/diagnostic | Export volontaire local ; diagnostic ne lit pas les CV/mails ni secrets | Export JSON privé ; diagnostic du processus, base mémoire, port, modules et permissions du répertoire, TCP localhost pour Ollama |

Les portails et fournisseurs peuvent conserver leurs propres journaux. JobPilot ne contrôle pas leur rétention. Aucun engagement juridique n'est formulé ici.

## 3. Menaces et contrôles

| Menace | Contrôles actuellement en place | Risque résiduel / ticket |
|---|---|---|
| Accès réseau externe ou CSRF | Écoute localhost, contrôle Host/Origin/CSRF, API mobile séparée et périmètre HTTPS privé | Pas de service SaaS, pas de compte local multi-utilisateur ; tests négatifs à étendre (JP-013/083/098) |
| Vol de base, de fichiers ou de session OS | Secrets scellés, clé locale distincte, exports explicites | Base/PDF non chiffrés, clé sur le même PC, malware ou compte OS compromis ; coffre, sauvegarde chiffrée, suppression (JP-010/011/012) |
| Injection d'instructions via offre, mail, CV ou modèle | Règles déterministes, contrats d'agents, extraction bornée, prompts qui séparent instructions et données, validation humaine | Filtrage/validation ne constituent pas une isolation OS ; sécurité des PDF/HTML, logs et prompts à auditer (JP-013/014/100/104) |
| Envoi ou dépôt non voulu / double envoi | Confirmation, version/digest et états, références identifiables, absence de dépôt navigateur, incertitude sur échec | Tests providers réels et quotats exhaustifs encore ouverts (JP-037/038/041/101) |
| Appareil mobile perdu ou réinstallé | Scopes, secret d'association temporaire, hash session, révocation, push générique | Réinstallation, stockage natif sécurisé, tests appareils physiques à réaliser (JP-078/079/080/084/087) |
| Quotas ou surcharge | Paramètres bornés, file locale, pauses, moteur de règles sans IA | Benchmark, backoff et budget global cohérent à compléter (JP-058/060/103/109/111) |
| Fuite dans Git ou export | Exclusions runtime, fixtures fictives, scan de motifs de secrets avant commit | Ne prouve pas l'absence de toute donnée sensible ; SBOM, audit des dépendances et procédure de release à compléter (JP-015/069) |
| Écrasement de données par la démo | Répertoire temporaire indépendant, données fictives, connecteurs externes interdits, bannière | Arrêt brutal ou fichiers personnels saisis par erreur : respecter avertissement et nettoyer le dossier temporaire si nécessaire |

## 4. Points d'accès pour l'utilisateur

- Paramètres : connecter/déconnecter un fournisseur, ne pas autoriser l'envoi s'il n'est pas nécessaire ; diagnostic local.
- Veille : sélectionner seulement les sites autorisés, désactiver les API si souhaité. Autoriser la vérification périodique séparément.
- Compagnon : confirmer l'association, accorder les scopes nécessaires et révoquer un appareil perdu.
- Notifications : masquer les types, choisir résumé/important/toutes étapes et les horaires silencieux. Le journal reste distinct.
- Agents et CV : conserver le moteur de règles si aucun transfert IA n'est souhaité, relire les documents avant envoi.
- Sauvegarde JSON : traiter comme donnée privée. Ne pas copier `runtime` ni `local.key` dans Git, une archive publique ou un répertoire partagé.

JP-009 reçu en tant qu'inventaire et modèle technique documenté. Les contrôles et les tests réels associés sont suivis séparément ; aucune déclaration de conformité ni d'audit complet.

## JP-128 — durcissement de l'API et du web (à recetter)

`tests/http-hardening.test.mjs` vérifie sur un serveur local réel : contrôle Host/Origin et intersite, CSRF, méthodes refusées, type et taille des corps, JSON invalide, traversée de chemins, adresse mal encodée (400), absence de chemin ou de pile dans les erreurs, CSP et en-têtes, aucune mise en file après refus.

Non couvert par ce test : revue exhaustive de l'encodage XSS dans chaque écran, fuzzing étendu (JP-167), accès LAN du compagnon mobile (JP-154).
