# Compagnon mobile : protocole, permissions et limites

Pour installer et associer ton téléphone, commence par [ANDROID_IOS.md](docs/ANDROID_IOS.md). Cette page donne le détail.

Le PC reste le moteur autonome : aucun compte JobPilot, serveur tiers ou GPU n'est nécessaire au moteur PC. Le push web facultatif contacte les services des navigateurs, sans clé OpenAI. Le compagnon web adapte son interface aux téléphones et possède un manifeste d'installation. Il ne s'agit pas encore d'une application native distribuée dans l'App Store ou Google Play. Ne l'utilise pas pour des données réelles tant que tu n'as pas vérifié le canal TLS, les permissions et la révocation dans ton environnement.

## 1. Créer le certificat

Le canal mobile est **désactivé par défaut**. L'interface du PC reste en HTTP sur localhost (4375). Le compagnon utilise un second serveur HTTPS (4376), lié à **une seule adresse IPv4 privée** du PC : réseau local ou VPN privé. Il ne relaie aucune route de l'interface du PC.

1. Connecte le PC et le téléphone au même réseau privé. Évite les réseaux publics et invités.
2. Dans JobPilot, ouvre **Compagnon mobile → Certificat et confiance du téléphone**, choisis l'adresse du PC et clique sur **Créer le certificat**. Réserve cette adresse au PC dans les réglages de ta box : si elle change, le certificat ne correspond plus et l'écran le signale.
3. Démarre JobPilot avec `JOBPILOT_MOBILE=1` (PowerShell : `$env:JOBPILOT_MOBILE = "1"; npm start`).

Ce que JobPilot crée : une autorité qui **ne peut signer que pour cette adresse** (contrainte de nom critique) et un certificat serveur de 397 jours. Les deux clés privées restent chiffrées dans la base et ne sont jamais affichées. Le certificat serveur se renouvelle seul trente jours avant la fin, sans rien refaire sur le téléphone. L'autorité dure cinq ans.

**Avec tes propres fichiers.** Un certificat émis par une autorité que tes appareils approuvent déjà (VPN, DNS privé) reste possible : `JOBPILOT_MOBILE_HOST`, `JOBPILOT_MOBILE_PORT`, `JOBPILOT_MOBILE_ORIGIN`, `JOBPILOT_MOBILE_CERT` et `JOBPILOT_MOBILE_KEY`. Ils priment sur le certificat créé par JobPilot, et leur renouvellement est à ta charge. `npm run doctor` contrôle le nom, la clé et le port.

## 2. Faire approuver le certificat par le téléphone

Télécharge `jobpilot-autorite.crt` depuis l'écran du PC et transmets-le au téléphone par un moyen à toi : câble, AirDrop, clé USB. Ce fichier est public. Compare l'empreinte affichée par le téléphone avec celle de l'écran avant d'accepter.

| Téléphone | Installation |
|---|---|
| iPhone, iPad | Ouvrir le fichier, installer le profil dans Réglages, puis activer la confiance dans Général → Informations → Réglages des certificats |
| Android | Paramètres → Sécurité → Chiffrement et identifiants → Installer un certificat → Certificat CA |

Si le navigateur affiche encore un avertissement, arrête-toi : ne passe jamais outre. **Ces manipulations n'ont pas encore été essayées sur un vrai téléphone.** Elles ont été vérifiées dans Chromium et avec OpenSSL.

**Aucune ouverture de port Internet, redirection de box, UPnP ou tunnel public.** Si le pare-feu bloque, n'autorise que ce port, sur le réseau privé. Hors de chez toi, passe par un VPN privé et crée le certificat pour l'adresse du VPN.

Pour revenir au PC seul : **Compagnon mobile → Fermer le canal**. Téléphone perdu : le révoquer aussitôt dans Compagnon mobile, et retirer l'autorité des autres appareils si elle ne sert plus.

## 2 bis. Utiliser le compagnon depuis le travail (VPN privé)

Le même accès HTTPS peut fonctionner en Wi-Fi et en 4G/5G si le VPN est actif sur les deux appareils. Exemple Tailscale, facultatif : [Windows](https://tailscale.com/docs/install/windows), [iOS](https://tailscale.com/docs/install/ios), [adresses du VPN](https://tailscale.com/docs/concepts/tailscale-ip-addresses). Le VPN est un prérequis extérieur, pas un service fourni par JobPilot.

1. Installe Tailscale sur le PC et le téléphone, associe uniquement tes appareils à ton réseau privé et limite les règles d'accès du réseau au PC et au port HTTPS JobPilot. Ne configure ni Funnel, ni redirection de ports publique.
2. Sur Windows, ouvre PowerShell dans le dossier JobPilot. Pour identifier l'adresse IPv4, utilise `tailscale ip -4` (si la CLI est dans le PATH) ou l'adresse du PC dans l'interface Tailscale. Compare avec les adresses du compagnon dans JobPilot ; une adresse 100.64.0.0/10 seule ne prouve pas qu'il s'agit de Tailscale.
3. Depuis le PC, dans **Compagnon mobile**, sélectionne cette adresse, sans nom DNS pour le premier essai, puis crée le certificat et ouvre le canal. Installe exclusivement l'autorité publique et compare son empreinte sur le téléphone. Si un certificat d'une autre adresse était installé, l'association doit être revue.
4. Si nécessaire, configure le pare-feu Windows pour autoriser uniquement TCP 4376 (ou le port explicitement choisi), l'adresse locale VPN du PC et l'adresse distante VPN de ton téléphone. Ne désactive pas le pare-feu ; un administrateur doit valider cette règle. L'adresse locale et distante ne sont jamais des plages Internet générales.
5. Connecte le VPN du téléphone, ouvre l'origine HTTPS affichée, associe l'appareil en suivant la section suivante. Garde le VPN actif également à domicile : JobPilot écoute une seule interface. Il n'y a pas de bascule automatique LAN/VPN.
6. Recette réelle : sur Wi-Fi, voir l'activité fictive, couper le Wi-Fi et garder la 4G/5G + VPN, vérifier le retour de connexion et la dernière synchronisation, arrêter puis relancer JobPilot, vérifier la révocation depuis le PC. Sans VPN hors domicile, la connexion doit échouer. Ne teste aucune transmission réelle de candidature. Ne contourne jamais un avertissement TLS.

Le PC doit rester allumé et JobPilot actif. Le démarrage automatique, le réveil distant et l'accès réel via VPN ne sont pas validés par cette procédure. Avec WireGuard, le même principe s'applique si le tunnel permet de joindre l'adresse privée configurée.

## 3. Associer le téléphone

1. Sur le PC, ouvrir `http://localhost:4375` (adapter si le port PC a changé), puis **Compagnon mobile**.
2. Choisir le profil professionnel à associer et les permissions à accorder. L'activité est obligatoire ; le suivi global, la modification du profil choisi, la validation locale des brouillons CV, la validation locale des dossiers de candidature et le contrôle de certains agents sont des permissions distinctes, facultatives.
3. Créer une invitation. Son code aléatoire n'est valide que cinq minutes et n'est pas réutilisable. Le QR généré par JobPilot, quand disponible, place le code dans un fragment d'URL local (jamais dans la requête HTTP). Ne le partage pas, ne le mets jamais dans une chaîne de requête, un message public ou un journal.
4. Sur le téléphone, scanner le QR depuis JobPilot natif ou l'appareil photo (ou ouvrir l'origine HTTPS et saisir le code manuellement). Le compagnon web efface immédiatement le fragment de l'adresse et préremplit le code en mémoire sans envoyer automatiquement la demande. Saisir le nom de l'appareil et demander l'association. Vérifier le code à six chiffres affiché sur le téléphone. Dans le centre mobile du PC, cliquer sur Actualiser, saisir ce code et confirmer après avoir vérifié le nom et les droits. Le téléphone termine l'association automatiquement.
5. Le navigateur reçoit une session révocable de sept jours, sans accès aux secrets de messagerie. Utiliser, si le navigateur le propose, l'action d'ajout à l'écran d'accueil ou d'installation. Voir [MDN — PWA installables](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable). Sur les vrais appareils Android/iOS, le parcours d'installation reste à tester.

## 4. Utiliser le compagnon

- **Activité** : journal paginé, rattrapage depuis un curseur, alertes disponibles selon les préférences et heures silencieuses du PC, compteurs de lecture par appareil. L'application ouverte interroge le PC toutes les cinq secondes ; elle affiche un message générique à l'arrivée de nouvelles alertes. Le push web en arrière-plan devient facultatif en 1.8, voir [PUSH.md](PUSH.md). Sans activation, aucune alerte système lorsque le compagnon est fermé.
- **Suivi** (permission) : jusqu'à 100 offres, 40 messages classés (objet, catégorie, date), 50 versions CV du profil associé et 100 créneaux locaux. Aucun contenu complet des mails, pièce jointe ni texte complet du CV dans cet écran. La permission distincte de validation CV donne accès aux brouillons du profil sélectionné. Les offres, mails et agenda sont globaux pour l'espace individuel, et ne constituent pas une séparation entre plusieurs personnes.
- **Entretiens** (permission facultative v2.2) : consulter les séances de préparation du profil associé, répondre aux quiz et scénarios, afficher les corrections, gérer la progression. Créer les séances sur PC. Réassocier les appareils existants pour accorder cette permission. Voir [INTERVIEW.md](INTERVIEW.md).
- **Formation** (permission facultative v2.1) : lire le plan du profil associé et mettre à jour la progression des étapes, avec révisions. Réassocier les appareils existants pour accorder cette permission. Pas de création de plan ni déclaration d’obtention via ce module mobile. Voir [FORMATION.md](FORMATION.md).
- **Profil** (permission) : compétences et niveaux, expériences, diplômes, certifications, associations et critères. Les modifications sont versionnées sur le PC. Si le profil est modifié entre-temps, la sauvegarde est refusée ; le brouillon reste en mémoire et l'utilisateur doit recharger/reporter ses modifications. Aucun changement de profil actif à distance.
- **CV à valider** (permission) : consulter, modifier puis préparer une décision sur un brouillon ; confirmer le texte exact présenté par le serveur. Autorisation à usage unique de cinq minutes, liée à l'appareil, au profil et au digest du brouillon et du texte. Un brouillon obsolète doit être régénéré sur le PC. Enregistre uniquement une version locale ou écarte le brouillon ; aucun envoi ni changement de statut de candidature.
- **Dossiers** (nouvelle permission, facultative) : relire le CV, la lettre et les réponses de la révision préparée sur PC pour le profil associé ; cocher leur exactitude puis confirmer la révision. La validation crée un CV enregistré localement, sans aucun dépôt ni envoi. Un dossier d’un autre profil, obsolète ou déjà validé est refusé ; pour modifier le contenu, revenir sur le PC. Les anciens appareils n’obtiennent pas cette permission automatiquement : révoquer puis associer à nouveau.
- **L'équipe** (permission `team`) : démarrer, régler et suspendre les 22 agents, suivre et arrêter leur navigateur, lire les exécutions. Les conditions du PC s'appliquent ; aucun envoi.
- **Reporting** (permission `assistant`) : écrire, appeler et faire lancer des agents. L'accord pour la voix se donne sur le PC seulement. Il voit les faits du profil associé : offres, dossiers, échéances.
- Ces deux permissions sont nouvelles : un appareil déjà associé ne les reçoit pas. Elles demandent que le profil actif du PC soit celui du téléphone.
- **Agents** (permission) : pause/reprise de la file globale, déclenchement de l'analyse d'offres, mails déjà synchronisés, compétences et performances. Recherche externe, CV générés via IA, cycle complet, configuration des clés ou envois sont interdits sur le mobile.
- **Compte** : droits, expiration, option push si configurée, et déconnexion avec révocation. Depuis le PC, révocation immédiate de tout appareil ; modifier les droits nécessite une nouvelle association.

Le PC doit être allumé, accessible et le serveur actif. Les agents continuent leurs tâches localement indépendamment du téléphone. Le compagnon ne conserve aucun enregistrement métier dans le cache applicatif ni dans le stockage web ; seuls les fichiers statiques de l'interface sont mis en cache et le navigateur protège le cookie de session. Les données affichées existent en mémoire jusqu'à fermeture/déconnexion. 

**Hors ligne.** Un bandeau signale que les informations affichées sont peut-être obsolètes. Aucune action n'est gardée pour plus tard : elle est refusée tout de suite. Quinze minutes après le dernier contact réussi, tout quitte l'écran et la mémoire, **y compris un texte non enregistré** ; le bandeau annonce l'heure à l'avance. L'échéance s'applique même si une réponse est attendue, si le PC limite ou refuse les demandes, ou si l'application est en arrière-plan : au plus tard à son retour à l'écran, avant toute demande. Rien n'est gardé ailleurs, donc un texte effacé est perdu : enregistre avant de poser le téléphone. Avant l'échéance, le retour du PC relit l'écran ouvert, conserve le texte en cours et n'écrit rien ; le PC refuse un enregistrement sur une version dépassée. Une session révoquée ou expirée efface tout au premier contact. Une session se ferme après sept jours, ou trois jours sans contact.

### Vérification de la reconnexion (web et application native)

Les lectures de synchronisation refusées par le PC (par exemple HTTP 503) rendent la vue obsolète, comme une coupure réseau. À l'ouverture comme ensuite, chaque réponse a son état :

| Réponse du PC | Affichage | Suite |
|---|---|---|
| 401 | Non associé | La session est finie : tout est effacé, nouvelle association |
| 403 | Accès refusé par le PC | Session gardée ; nouvel essai après une minute ou par le bouton |
| 429 | Synchronisation limitée | Session gardée ; nouvel essai après une minute ou par le bouton |
| 503, 500, aucune réponse | Hors ligne | Reprise seule dès que le PC répond |

La session native n'est effacée que si le refus d'authentification concerne encore l'association gardée dans le coffre ; une réponse tardive d'un ancien appareil ou une ancienne synchronisation ne peut pas écraser le curseur de la nouvelle session. Un curseur invalide est ignoré.

Les requêtes du compagnon web utilisent un délai d'abandon de 15 secondes, lecture de la réponse comprise, comme le client natif. Une interruption d'écriture ne permet pas de savoir si le PC l'a reçue : vérifier son état avant de réessayer. Aucune action métier n'est rejouée automatiquement ; le web refuse les écritures quand une session est signalée hors ligne. Les redirections sont refusées. La reconnexion manuelle et automatique du web partagent une seule tentative ; une réponse d'une ancienne session ne modifie pas la nouvelle.

Recettes ciblées, sans données réelles : `node --test tests/recette-mobile-natif.test.mjs tests/recette-mobile-qr-web.test.mjs tests/recette-mobile-vpn.test.mjs tests/recette-contre-revue-mobile.test.mjs`. Le test TLS utilise loopback pour vérifier une identité VPN fictive et le refus d'une mauvaise identité ou d'une autorité inconnue ; il ne valide ni le routage VPN ni le pare-feu d'un vrai PC. Le DOM web et le coffre natif sont simulés pour les tests de régression.

## 5. Limites et contrôle de sécurité

- HTTPS TLS 1.2+, origine/hôte vérifiés, routes dédiées, cookie `__Host-` Secure/HttpOnly/SameSite Strict, requêtes d'écriture avec origine exacte et en-tête spécifique, invitation et session hachées, limite de requêtes et confirmation PC. Les modèles et le compagnon ne peuvent pas augmenter leurs permissions. Références de conception : [OWASP Node.js Security](https://cheatsheetseries.owasp.org/cheatsheets/Nodejs_Security_Cheat_Sheet.html) et [OWASP CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).
- Pas d'authentification biométrique, ni de push FCM/APNs natif : il demande un projet Expo et des identifiants du propriétaire. Le Web Push facultatif est implémenté mais les services réels ne sont pas testés. Le mode privé du navigateur peut empêcher la persistance du cookie. Une machine ou un téléphone compromis reste un risque.
- La validation de CV est possible depuis le compagnon, tandis que les autorisations de dépôt de candidature, de réponse au recruteur et d'écriture calendrier restent PC seulement ; aucune route mobile ne dépose de candidature. Seule la permission « Guetteur » permet d'envoyer un message de prospection déjà relu, un par un, avec la même garde que sur le PC.
- Seuls des tests TLS avec certificat temporaire de confiance, des scénarios API et un DOM simulé ont été réalisés sur Linux. Ni accès distant, ni application native, ni test réel sur iPhone/Android ou service push. Pour lancer la recette TLS automatisée : `npm test` avec OpenSSL disponible (le test TLS est sinon ignoré).

## Propositions et négociation (2.3)

Pour consulter les propositions reçues et leurs brouillons non envoyés, associer le téléphone avec la permission **Propositions en lecture seule** (scope `negotiation`). Un appareil déjà associé doit être révoqué puis associé à nouveau pour recevoir cette permission. Affichage limité au profil associé, avec critères, fourchette de compatibilité, échéances et questions préparées. La saisie, les modifications et la préparation restent sur le PC. Aucune acceptation ni transmission depuis le compagnon. Les alertes Web Push, si activées, restent génériques ; elles nécessitent les conditions décrites ci-dessus. Voir [NEGOCIATION.md](NEGOCIATION.md).

## Disponibilité des offres (2.4)

Le suivi mobile (permission `career`) affiche aussi l’état de disponibilité enregistré sur le PC et la date du dernier contrôle. Les alertes de retrait présumé et d’annonce retrouvée alimentent le journal ; le push générique nécessite la configuration décrite plus haut. La vérification des API doit être déclenchée sur le PC, pas sur le compagnon. État de disponibilité et statut de candidature restent distincts.

**Surveillance (2.5)** : la file PC/mobile affiche les tâches planifiées de surveillance. Elle est activée et configurée uniquement sur le PC ; le compagnon peut suspendre la file avec la permission de contrôle existante. Il ne peut pas lancer de vérification distante.
