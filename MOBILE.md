# JobPilot 2.5 — Compagnon mobile (prototype web)

Le PC reste le moteur autonome : aucun compte JobPilot, serveur tiers ou GPU n'est nécessaire au moteur PC. Le push web facultatif contacte les services des navigateurs, sans clé OpenAI. Le compagnon web adapte son interface aux téléphones et possède un manifeste d'installation. Il ne s'agit pas encore d'une application native distribuée dans l'App Store ou Google Play. Ne l'utilise pas pour des données réelles tant que tu n'as pas vérifié le canal TLS, les permissions et la révocation dans ton environnement.

## 1. Préparer le réseau et le certificat

Le mode mobile est **désactivé par défaut**. Le serveur historique HTTP reste sur localhost (4375). Le compagnon utilise un second serveur HTTPS (4376 par défaut), lié à **une seule adresse IPv4 privée** du PC (réseau local ou interface VPN privée). Il ne relaie aucune route de l'API historique.

1. Connecter le PC et le téléphone au même réseau privé de confiance. Sur Windows, `ipconfig` ou `Get-NetIPAddress -AddressFamily IPv4` affiche les adresses. Repère celle de l'interface Wi-Fi/Ethernet utilisée. Évite les réseaux publics, les portails captifs et les réseaux invités.
2. Préparer un certificat TLS valide et sa clé, avec un nom SAN correspondant **exactement** au nom DNS ou à l'adresse IP utilisée dans l'URL. Le navigateur du téléphone doit reconnaître comme fiable l'autorité qui signe ce certificat. Pour une adresse DNS, la résolution privée doit pointer vers le PC.
3. Conserver les fichiers TLS dans un répertoire privé hors dépôt, par exemple `private/`, ignoré par Git. Ne transmets jamais un certificat de clé privée, ni une clé d'autorité racine. Ne désactive jamais la vérification TLS.

Pour un **laboratoire de développement uniquement**, [mkcert](https://github.com/FiloSottile/mkcert) peut générer un certificat signé par une CA locale que tu contrôles. Sur les appareils personnels de test, suis le [guide mkcert](https://github.com/FiloSottile/mkcert#mobile-devices) pour importer et retirer uniquement le **certificat public** racine de ta propre CA. Installer une CA racine modifie la confiance du téléphone : vérifie sa provenance et retire-la à la fin du test ; ne fais pas confiance à une CA fournie par un inconnu. Ne copie jamais la clé `rootCA-key.pem` ni la clé TLS du PC vers le téléphone. Si le navigateur présente un avertissement, arrête-toi. Pour un déploiement durable, préfère un certificat émis par une autorité de confiance adaptée à ton DNS privé ou à ton VPN. Aucune configuration de CA n'est réalisée automatiquement par JobPilot.

## 2. Activer le compagnon depuis PowerShell

Exemple fictif avec IP privée `192.168.1.50`. Remplace-la par l'adresse de ton PC, et fournis les chemins de ton certificat valide et de sa clé. Ne versionne pas ces paramètres ni les fichiers TLS.

```powershell
cd C:\chemin\vers\jobpilot
$env:JOBPILOT_MOBILE = "1"
$env:JOBPILOT_MOBILE_HOST = "192.168.1.50"
$env:JOBPILOT_MOBILE_PORT = "4376"
$env:JOBPILOT_MOBILE_ORIGIN = "https://192.168.1.50:4376"
$env:JOBPILOT_MOBILE_CERT = "$PWD\private\mobile-cert.pem"
$env:JOBPILOT_MOBILE_KEY = "$PWD\private\mobile-key.pem"
npm run doctor
npm start
```

Le diagnostic contrôle le fichier, le nom SAN, la clé et la disponibilité du port, sans afficher de clé. Il ne peut pas vérifier la confiance effective du navigateur du téléphone. Les variables sont propres à ce terminal. Sur macOS/Linux, utiliser les mêmes variables `export JOBPILOT_MOBILE=1`, etc. Si le pare-feu bloque la communication, n'autorise que le port HTTPS choisi, sur le profil réseau privé et à partir du sous-réseau de confiance. **Aucune ouverture de port Internet, NAT/UPnP, tunnel public, désactivation du pare-feu ou redirection du port 4375.** L'accès hors LAN via VPN privé reste une configuration à recetter, pas un relais fourni par JobPilot.

Pour revenir au mode PC uniquement, arrêter le serveur, faire `Remove-Item Env:JOBPILOT_MOBILE -ErrorAction SilentlyContinue`, puis `npm start`. Les associations précédentes restent révoquables dans le PC. En cas de perte du téléphone, révoque immédiatement la session.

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

Le PC doit être allumé, accessible et le serveur actif. Les agents continuent leurs tâches localement indépendamment du téléphone. Le compagnon ne conserve aucun enregistrement métier dans le cache applicatif ni dans le stockage web ; seuls les fichiers statiques de l'interface sont mis en cache et le navigateur protège le cookie de session. Les données affichées existent en mémoire jusqu'à fermeture/déconnexion. Si le téléphone perd le réseau, l'heure de dernière synchronisation reste visible, aucune nouvelle action n'est mise en file hors ligne. Une reconnexion du PC permet de relire le journal.

## 5. Limites et contrôle de sécurité

- HTTPS TLS 1.2+, origine/hôte vérifiés, routes dédiées, cookie `__Host-` Secure/HttpOnly/SameSite Strict, requêtes d'écriture avec origine exacte et en-tête spécifique, invitation et session hachées, limite de requêtes et confirmation PC. Les modèles et le compagnon ne peuvent pas augmenter leurs permissions. Références de conception : [OWASP Node.js Security](https://cheatsheetseries.owasp.org/cheatsheets/Nodejs_Security_Cheat_Sheet.html) et [OWASP CSRF](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).
- Pas de certificat fourni, pas de QR, pas d'authentification biométrique, pas de rotation automatique des sessions, pas de cache métier hors ligne protégé, ni de build push FCM/APNs natif. Le Web Push facultatif est implémenté mais les services réels ne sont pas testés. Le mode privé du navigateur peut empêcher la persistance du cookie. Une machine ou un téléphone compromis reste un risque.
- La validation de CV est possible depuis le compagnon, tandis que les autorisations de dépôt de candidature, de réponse au recruteur et d'écriture calendrier restent PC seulement ; les routes mobiles ne peuvent ni envoyer un mail ni déposer une candidature.
- Seuls des tests TLS avec certificat temporaire de confiance, des scénarios API et un DOM simulé ont été réalisés sur Linux. Ni accès distant, ni application native, ni test réel sur iPhone/Android ou service push. Pour lancer la recette TLS automatisée : `npm test` avec OpenSSL disponible (le test TLS est sinon ignoré).

## Propositions et négociation (2.3)

Pour consulter les propositions reçues et leurs brouillons non envoyés, associer le téléphone avec la permission **Propositions en lecture seule** (scope `negotiation`). Un appareil déjà associé doit être révoqué puis associé à nouveau pour recevoir cette permission. Affichage limité au profil associé, avec critères, fourchette de compatibilité, échéances et questions préparées. La saisie, les modifications et la préparation restent sur le PC. Aucune acceptation ni transmission depuis le compagnon. Les alertes Web Push, si activées, restent génériques ; elles nécessitent les conditions décrites ci-dessus. Voir [NEGOCIATION.md](NEGOCIATION.md).

## Disponibilité des offres (2.4)

Le suivi mobile (permission `career`) affiche aussi l’état de disponibilité enregistré sur le PC et la date du dernier contrôle. Les alertes de retrait présumé et d’annonce retrouvée alimentent le journal ; le push générique nécessite la configuration décrite plus haut. La vérification des API doit être déclenchée sur le PC, pas sur le compagnon. État de disponibilité et statut de candidature restent distincts.

**Surveillance (2.5)** : la file PC/mobile affiche les tâches planifiées de surveillance. Elle est activée et configurée uniquement sur le PC ; le compagnon peut suspendre la file avec la permission de contrôle existante. Il ne peut pas lancer de vérification distante.
