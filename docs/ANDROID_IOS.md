# Android et iOS

Le PC reste le cerveau. Le téléphone consulte, relit, valide, pilote l'équipe et parle à Reporting. Il n'envoie jamais de candidature. Avec la permission « Guetteur », et elle seule, il peut envoyer un message de prospection que tu viens de relire, un par un.

| | Application web installable | Application native |
|---|---|---|
| À installer | Rien : une page, ajoutée à l'écran d'accueil | Un paquet que tu construis |
| Système | Navigateur récent | Android et iOS |
| Notifications | Web Push, en option | Expo, en option |
| État | Essayée dans Chromium | Construite en CI, jamais installée sur un vrai téléphone. Sans l'écran Équipe, Reporting libre ni appel |

Commence par l'application web. **Aucune des deux n'a encore été essayée sur un vrai appareil.**

## 1. Préparer le PC

1. Mets le PC et le téléphone sur le même réseau privé. Pas de Wi-Fi public ni invité.
2. Dans ta box, réserve l'adresse du PC pour qu'elle ne change pas.
3. **Compagnon mobile → Certificat** : garde le réseau « conseillé », puis « Créer le certificat ». C'est celui que ton PC utilise vraiment. Les cartes virtuelles (WSL, VirtualBox, Hyper-V) sont en bas de liste.
4. **Ouvrir le canal**. Pas de redémarrage. Le choix est gardé.
5. Si le pare-feu demande, autorise uniquement le port 4376, uniquement sur le réseau privé.

N'ouvre jamais ce port sur Internet. Pour l'extérieur, passe par un VPN privé et crée le certificat pour l'adresse du VPN.

## 2. Faire confiance au certificat

Télécharge `jobpilot-autorite.crt` sur le PC et transmets-le au téléphone par câble, AirDrop ou clé USB. **Compare l'empreinte** affichée des deux côtés avant d'accepter.

| Android | iPhone, iPad |
|---|---|
| Paramètres → Sécurité → Chiffrement et identifiants → Installer un certificat → Certificat CA | Ouvre le fichier, installe le profil dans Réglages, puis Général → Informations → Réglages des certificats → active la confiance |

Un avertissement persiste dans le navigateur ? Arrête-toi. Ne passe jamais outre.

Cette autorité ne peut signer que pour l'adresse de ton PC.

## 3. Associer

1. PC, **Compagnon mobile** : choisis le profil et les permissions, puis « Créer une invitation ». Elle dure cinq minutes et ne sert qu'une fois.
2. Téléphone : ouvre l'adresse HTTPS affichée, donne un nom, saisis le code ou lis le QR.
3. Le téléphone affiche six chiffres. Recopie-les **sur le PC** : ils prouvent que l'appareil est le tien, et pas un autre qui aurait vu le QR. Les deux écrans annoncent ensuite la connexion.
4. Ajoute la page à l'écran d'accueil. Sur iPhone, c'est nécessaire pour les notifications.

La session dure sept jours, ou trois jours sans contact.

## Parler à Reporting

Permission « Reporting ». L'écran Reporting écrit comme sur le PC. **Appeler** ouvre le micro ; le voyant rouge reste visible tant qu'il est ouvert.

- La première fois, autorise la voix **sur le PC** : Reporting → Voix, mémoire et synthèses. Puis accepte le micro sur l'iPhone.
- Ta voix va au PC par ton réseau, y est transcrite, puis oubliée. Aucun son n'est gardé.
- Parle pendant qu'il répond : il se tait et t'écoute.
- Garde JobPilot au premier plan. iOS coupe le micro d'une page en arrière-plan : l'appel le dit et reprend à ton retour.
- Réseau coupé : l'appel attend et reprend seul.

## 4. Construire l'application native

Outils : Node 24, et Android Studio (JDK 17) pour Android, ou un Mac avec Xcode pour iOS.

```sh
cd native-app
npm ci
npm run prebuild -- --platform android
npm run android        # téléphone branché, débogage USB activé
```

```sh
npm run prebuild -- --platform ios
npm run ios            # iPhone branché, ton équipe Apple choisie dans Xcode
```

La CI construit le paquet Android et l'application iOS pour simulateur, et contrôle les permissions réelles du manifeste. Ces paquets portent une clé de débogage : ils ne se distribuent pas.

### Signer pour distribuer — à faire par Ahmed

| | Android | iOS |
|---|---|---|
| Compte | Google Play Console, si tu passes par le Play Store | Apple Developer |
| Clé | `keytool -genkeypair -v -keystore jobpilot.jks -alias jobpilot -keyalg RSA -keysize 4096 -validity 10000` | Créée et gardée par Xcode ou App Store Connect |
| Où la garder | Hors du dépôt, hors de la CI, avec une copie hors ligne | Trousseau de ton Mac |
| Paquet | `./gradlew :app:bundleRelease` avec ta clé | Xcode → Product → Archive |

Change d'abord l'identifiant `local.jobpilot.companion` dans `native-app/app.json` : il est provisoire, et définitif une fois publié.

## 5. Notifications

- **Application web** : `npm run setup:push`, puis [PUSH.md](../PUSH.md).
- **Application native** : un projet Expo avec tes identifiants Firebase et Apple, puis `JOBPILOT_NATIVE_PUSH=1`.

Le message affiché est toujours générique : ni offre, ni entreprise, ni expéditeur.

## 6. Téléphone perdu

**Compagnon mobile → Révoquer**. L'effet est immédiat. Au premier contact, le téléphone efface ce qu'il affichait. Procédure complète : [runbook](RUNBOOKS.md).

## Problèmes fréquents

| Symptôme | Cause probable |
|---|---|
| Page introuvable | Réseaux différents, pare-feu, ou canal fermé dans Compagnon mobile |
| Micro refusé | iPhone : Réglages → Safari → Microphone, puis rappelle |
| Pas d'écran Équipe, ou Reporting limité | Téléphone associé avant ce lot : révoque-le, puis associe-le avec ces permissions |
| Certificat refusé | Adresse du PC changée : recrée-le |
| Invitation refusée | Plus de cinq minutes, ou déjà utilisée |
| Écran vide après quinze minutes hors ligne | Voulu : tout quitte la mémoire, y compris un texte non enregistré. L'heure est annoncée avant |
| « Synchronisation limitée » | Trop de demandes : nouvel essai seul après une minute |
| « Accès refusé par le PC » | Adresse différente de celle affichée sur le PC, ou autorisation absente. La session n'est pas révoquée |
| Permission absente | Révoque puis associe de nouveau, avec la permission |

Détail du protocole, des permissions et des limites : [MOBILE.md](../MOBILE.md).
