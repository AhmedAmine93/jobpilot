# JobPilot 1.8 — Notifications Web Push facultatives

Le compagnon de JobPilot peut demander au navigateur de recevoir une alerte générique en arrière-plan. Il s'agit de **Web Push** pour l'application web, pas d'un build natif Android/iOS. Cette fonction est désactivée par défaut, ne requiert aucune clé OpenAI et ne dépend pas d'un abonnement JobPilot. Elle nécessite le service push du navigateur/système, l'accès sortant du PC à ce service et un navigateur compatible. Les tests de cette version simulent le service et la bibliothèque d'envoi ; une recette sur de vrais appareils est indispensable avant de la déclarer opérationnelle en production.

## 1. Configuration du PC

1. Installer JobPilot 1.8, vérifier `npm run doctor`, et configurer le compagnon HTTPS privé en suivant [MOBILE.md](MOBILE.md). Ne jamais exposer le port du serveur historique ni le port HTTPS sur Internet.
2. Installer seulement si tu veux activer le push, depuis la racine du projet :

   ```powershell
   npm run setup:push
   npm run test:push
   ```

   Cette commande installe le paquet officiel [web-push](https://www.npmjs.com/package/web-push) en version 3.6.7 sans modifier package.json ni créer un lockfile. L'installation nécessite un accès au registre npm. Le second script vérifie la génération VAPID et le chiffrement avec le module réellement installé sans joindre le fournisseur. Ce contrôle n'a pas été exécuté avec le module présent dans notre environnement de développement. Le moteur PC et les fonctionnalités locales restent utilisables sans ce module. Le paquet réalise la création des données VAPID et le chiffrement standard Web Push ; JobPilot utilise un transport HTTPS avec délai borné et redirections refusées.

3. Dans le terminal où les variables du compagnon HTTPS sont déjà configurées :

   ```powershell
   $env:JOBPILOT_PUSH = "1"
   $env:JOBPILOT_PUSH_SUBJECT = "mailto:ton-contact@example.invalid"
   npm run doctor
   npm start
   ```

   Remplacer l'adresse fictive par un contact valide que tu acceptes de communiquer au fournisseur push (ou une URL HTTPS valide que tu contrôles). Ne jamais y mettre une clé. Le contact fait partie des informations VAPID transmises au service push. Ne pas inscrire ce paramètre dans Git. La paire VAPID est générée une seule fois par le module et stockée dans le coffre chiffré du PC ; seule la clé publique est envoyée au navigateur. Elle n'est pas ajoutée à l'export JSON.

4. Le serveur historique reste sur localhost. Dans **Compagnon mobile**, vérifier que le push est disponible. S'il ne l'est pas, le diagnostic indique un module/configuration manquants sans afficher les clés. En l'absence de canal mobile HTTPS actif, aucun push ne part.

Pour désactiver globalement le push, arrêter le serveur, faire `Remove-Item Env:JOBPILOT_PUSH -ErrorAction SilentlyContinue`, relancer JobPilot. Les abonnements précédemment autorisés sont conservés chiffrés et pourront reprendre si le push est réactivé ; pour retirer un consentement, utiliser les commandes de révocation/désabonnement.

## 2. Sur Android et iOS

1. Associer l'appareil à JobPilot via le réseau privé et un certificat HTTPS reconnu. Le navigateur doit prendre en charge le service worker, Push API et Notifications API.
2. Sur iPhone/iPad, le support Web Push décrit par [WebKit](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) concerne les web apps ajoutées à l'écran d'accueil sur iOS/iPadOS 16.4 ou ultérieur ; ouvrir l'app installée, pas seulement la page dans Safari. Le parcours réel dépend de l'OS et du navigateur. Sur Android utiliser un navigateur prenant en charge Web Push et, si proposé, installer l'app web.
3. Dans **Compte → Notifications push**, cliquer sur « Autoriser les notifications » et accepter la demande du système. La permission n'est jamais demandée automatiquement. Si refusée, les événements restent dans le journal ; consulter les réglages du navigateur/système pour modifier le choix.
4. Si nécessaire, fermer les anciennes fenêtres du compagnon et le relancer après mise à jour. La souscription existante d'un autre PC peut nécessiter un remplacement.
5. Pour désactiver : dans Compte, demander la désactivation du push ou, sur le PC, choisir **Désactiver push** pour l'appareil associé. Révoquer un appareil bloque sa session et ses nouveaux push. En cas de perte du téléphone, révoque-le immédiatement sur le PC.

## 3. Fonctionnement

- Les alertes proviennent uniquement des événements déjà routés par le centre de notifications (types masqués, importants ou résumés). Le PC ne transmet rien avant la fin des heures silencieuses configurées ; le regroupement des événements évite une alerte système par micro-étape. Le détail de toutes les étapes reste dans le journal. Les préférences du PC continuent de s'appliquer aux nouveaux routages.
- Un abonnement ne rejoue pas les événements antérieurs à son activation. Les alertes lues sur cet appareil sont ignorées ; le journal reste récupérable à la reconnexion. Les événements accessibles à un profil sont sélectionnés avant l'envoi. Les événements globaux de l'espace individuel restent partagés.
- Le PC envoie uniquement un signal chiffré de type générique. L'écran verrouillé peut afficher « Une nouvelle activité est disponible » ; aucun intitulé d'offre, CV, salaire, adresse, expéditeur, entretien, catégorie ou contenu de mail ne figure dans le payload. Le service push reçoit les informations indispensables au routage (endpoint, métadonnées réseau et contact VAPID).
- La souscription (endpoint et clés du navigateur) est chiffrée dans la base locale et ne figure pas dans l'export JSON. Le service accepte uniquement des endpoints HTTPS de fournisseurs prédéfinis (Google FCM, Mozilla, domaine push.apple.com) ; les autres sont refusés. Les redirections sont refusées. Ce premier périmètre ne garantit pas chaque variante de navigateur.
- Livraison persistante par appareil et événement, regroupement jusqu'à 100 événements, minimum 30 s entre tentatives par appareil, fenêtre d'événements récente de 24 h. Les tentatives explicitement refusées par 429 sont différées selon Retry-After, jusqu'à trois tentatives ; si le délai dépasse la fenêtre, l'alerte n'est pas rejouée. Timeout/réponse serveur incertaine/arrêt en cours n'est pas rejoué automatiquement. 404/410 invalide l'abonnement. Les états de tentative sont conservés temporairement (7 jours), indépendamment du journal.
- « Acceptée par le service push » n'est **pas** une preuve de réception ni de lecture sur le téléphone. La durée maximale de rétention demandée au service pour un push est dix minutes ; les notifications déjà acceptées avant une révocation ne sont pas forcément rétractables, et peuvent encore apparaître. Elles restent génériques.
- Le PC doit être actif et le service connecté à Internet pour produire et transmettre les nouveaux événements. Une notification peut être reçue hors du LAN si le téléphone joint son service push, mais ouvrir les détails exige une connexion au réseau privé ou un VPN autorisé. Aucun relais Internet ni VPN n'est fourni. Le système peut retarder ou refuser les notifications (permissions, veille, réseau). Aucun envoi réel à un fournisseur n'a été testé ici.

## 4. Recette recommandée avec un appareil de test

- Activer le canal HTTPS sur un réseau de confiance, associer le téléphone avec le profil fictif et vérifier que le journal se met à jour.
- Désactiver/activer les préférences et les heures silencieuses ; générer des événements fictifs locaux, vérifier les états dans l'application et l'absence d'éléments privés à l'écran verrouillé.
- Fermer l'application et vérifier la réception sur Android et iOS ; cliquer sur une notification et comparer au journal.
- Révoquer l'appareil et vérifier qu'aucune nouvelle notification n'est produite. Tester les pannes réseau et le désabonnement. Ne pas utiliser de boîte mail ou de candidatures réelles pour cette recette.

Références : [Web Push sur iOS/iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/), [PushManager.subscribe (MDN)](https://developer.mozilla.org/fr/docs/Web/API/PushManager/subscribe), [web-push](https://github.com/web-push-libs/web-push).
