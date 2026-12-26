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

Pour revenir au PC seul : redémarrer sans `JOBPILOT_MOBILE`. Téléphone perdu : le révoquer aussitôt dans Compagnon mobile, et retirer l'autorité des autres appareils si elle ne sert plus.

## 3. Associer le téléphone

1. Sur le PC, ouvrir `http://localhost:4375` (adapter si le port PC a changé), puis **Compagnon mobile**.
2. Choisir le profil professionnel à associer et les permissions à accorder. L'activité est obligatoire ; le suivi global, la modification du profil choisi, la validation locale des brouillons CV, la validation locale des dossiers de candidature et le contrôle de certains agents sont des permissions distinctes, facultatives.
3. Créer une invitation. Son code aléatoire n'est valide que cinq minutes et n'est pas réutilisable. Ne le mets pas dans une URL, un message public ou un journal.
4. Sur le téléphone, ouvrir l'origine HTTPS affichée sur le PC. Saisir le nom de l'appareil et le code d'invitation. Vérifier le code à six chiffres affiché sur le téléphone. Dans le centre mobile du PC, cliquer sur Actualiser, saisir ce code et confirmer après avoir vérifié le nom et les droits. Le téléphone termine l'association automatiquement.
5. Le navigateur reçoit une session révocable de sept jours, sans accès aux secrets de messagerie. Utiliser, si le navigateur le propose, l'action d'ajout à l'écran d'accueil ou d'installation. Voir [MDN — PWA installables](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable). Sur les vrais appareils Android/iOS, le parcours d'installation reste à tester.

## 4. Utiliser le compagnon

- **Activité** : journal paginé, rattrapage depuis un curseur, alertes disponibles selon les préférences et heures silencieuses du PC, compteurs de lecture par appareil. L'application ouverte interroge le PC toutes les cinq secondes ; elle affiche un message générique à l'arrivée de nouvelles alertes. Le push web en arrière-plan devient facultatif en 1.8, voir [PUSH.md](PUSH.md). Sans activation, aucune alerte système lorsque le compagnon est fermé.
- **Suivi** (permission) : jusqu'à 100 offres, 40 messages classés (objet, catégorie, date), 50 versions CV du profil associé et 100 créneaux locaux. Aucun contenu complet des mails, pièce jointe ni texte complet du CV dans cet écran. La permission distincte de validation CV donne accès aux brouillons du profil sélectionné. Les offres, mails et agenda sont globaux pour l'espace individuel, et ne constituent pas une séparation entre plusieurs personnes.
- **Entretiens** (permission facultative v2.2) : consulter les séances de préparation du profil associé, répondre aux quiz et scénarios, afficher les corrections, gérer la progression. Créer les séances sur PC. Réassocier les appareils existants pour accorder cette permission. Voir [INTERVIEW.md](INTERVIEW.md).
- **Formation** (permission facultative v2.1) : lire le plan du profil associé et mettre à jour la progression des étapes, avec révisions. Réassocier les appareils existants pour accorder cette permission. Pas de création de plan ni déclaration d’obtention via ce module mobile. Voir [FORMATION.md](FORMATION.md).
- **Profil** (permission) : compétences et niveaux, expériences, diplômes, certifications, associations et critères. Les modifications sont versionnées sur le PC. Si le profil est modifié entre-temps, la sauvegarde est refusée ; le brouillon reste en mémoire et l'utilisateur doit recharger/reporter ses modifications. Aucun changement de profil actif à distance.
- **CV à valider** (permission) : consulter, modifier puis préparer une décision sur un brouillon ; confirmer le texte exact présenté par le serveur. Autorisation à usage unique de cinq minutes, liée à l'appareil, au profil et au digest du brouillon et du texte. Un brouillon obsolète doit être régénéré sur le PC. Enregistre uniquement une version locale ou écarte le brouillon ; aucun envoi ni changement de statut de candidature.
- **Dossiers** (nouvelle permission, facultative) : relire le CV, la lettre et les réponses de la révision préparée sur PC pour le profil associé ; cocher leur exactitude puis confirmer la révision. La validation crée un CV enregistré localement, sans aucun dépôt ni envoi. Un dossier d’un autre profil, obsolète ou déjà validé est refusé ; pour modifier le contenu, revenir sur le PC. Les anciens appareils n’obtiennent pas cette permission automatiquement : révoquer puis associer à nouveau.
- **Agents** (permission) : pause/reprise de la file globale, déclenchement de l'analyse d'offres, mails déjà synchronisés, compétences et performances. Recherche externe, CV générés via IA, cycle complet, configuration des clés ou envois sont interdits sur le mobile.
- **Compte** : droits, expiration, option push si configurée, et déconnexion avec révocation. Depuis le PC, révocation immédiate de tout appareil ; modifier les droits nécessite une nouvelle association.

Le PC doit être allumé, accessible et le serveur actif. Les agents continuent leurs tâches localement indépendamment du téléphone. Le compagnon ne conserve aucun enregistrement métier dans le cache applicatif ni dans le stockage web ; seuls les fichiers statiques de l'interface sont mis en cache et le navigateur protège le cookie de session. Les données affichées existent en mémoire jusqu'à fermeture/déconnexion. 

**Hors ligne.** Un bandeau signale que les informations affichées sont peut-être obsolètes. Aucune action n'est gardée pour plus tard : elle est refusée tout de suite. Après quinze minutes sans contact, les données quittent l'écran et la mémoire. Au retour du PC, l'écran ouvert est relu ; un texte non enregistré est conservé et le PC refuse un enregistrement sur une version dépassée. Une session révoquée ou expirée efface tout au premier contact. Une session se ferme après sept jours, ou trois jours sans contact.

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
