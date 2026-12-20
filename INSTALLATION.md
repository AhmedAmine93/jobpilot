# Installer JobPilot 1.4

## 1. Démarrage en mode léger (aucun service IA requis)

1. Installer [Node.js](https://nodejs.org/) 24 ou supérieur.
2. Cloner le dépôt sur la branche `dev` ou télécharger le code de cette branche si tu as accès au dépôt.
3. Dans le dossier du projet, exécuter `npm start` (Windows : double-cliquer sur `Lancer-JobPilot.bat`).
4. Ouvrir http://localhost:4375. Ajouter le CV dans **CV & documents**, puis créer les recherches dans **Veille**.

Le dossier `runtime/` est créé automatiquement. Il contient les données personnelles et n'est jamais destiné à Git. Chaque ordinateur possède sa propre base. Ne pas exposer ce serveur à Internet ni l'utiliser comme service multi-utilisateur : c'est une application individuelle locale. Arrêter JobPilot avant de copier son dossier runtime vers un stockage privé protégé. Les clés et jetons sont chiffrés avec une clé locale ; le CV, les messages et la base ne sont pas chiffrés intégralement. Utiliser un compte OS protégé et le chiffrement du disque.

Le moteur léger ne nécessite aucun GPU et aucun téléchargement de modèle. Il utilise Node.js, SQLite, des règles de tri et un générateur de CV textuel ; aucun appel OpenAI automatique par défaut. Les services de veille et messagerie nécessitent Internet. Les tâches planifiées s'arrêtent si le serveur ou l'ordinateur est arrêté.

## 2. Option Ollama

Installer [Ollama](https://ollama.com/download) sur le même ordinateur. Pour une configuration réellement locale, désactiver son cloud à l'aide de [la configuration officielle](https://docs.ollama.com/faq) : variable de l'environnement du **serveur Ollama** `OLLAMA_NO_CLOUD=1` ou `disable_ollama_cloud: true` dans son fichier `server.json`. Redémarrer Ollama et vérifier son journal. Ne pas exposer Ollama sur le réseau.

Télécharger un modèle local (Internet requis une fois) :

```sh
ollama pull qwen2.5:1.5b
ollama list
```

Le modèle [Qwen2.5 1.5B](https://ollama.com/library/qwen2.5:1.5b) est un point de départ pour les machines modestes. Un modèle 3B ou 7B est une option pour une machine avec davantage de mémoire. La vitesse et la mémoire dépendent des quantifications, du système et des pilotes ; aucun benchmark matériel n'a encore été réalisé. Le mode léger reste préférable sur une machine insuffisante.

Dans **Agents IA → Moteur des agents & budget IA**, choisir Local, détecter les modèles, sélectionner le modèle et enregistrer. Démarrer avec un contexte de 2048 et 3 propositions/jour ; augmenter seulement si la machine le permet. Le moteur local ne charge qu'un modèle à la fois, et limite les réponses à des identifiants d'extraits du CV. Il ne soumet aucun formulaire. En cas d'échec, les brouillons par règles restent disponibles.

## 3. Option superviseur OpenAI

Dans Paramètres, saisir sa propre clé API OpenAI. Dans Agents IA choisir **Hybride** et autoriser la synthèse stratégique. Une seule tentative/jour, avec une sortie de 200 tokens maximum. Le superviseur reçoit exclusivement des nombres agrégés par famille, et renvoie un identifiant de famille et une limite de brouillons que JobPilot borne. Aucune lettre, annonce, identité, entreprise, CV ou boîte mail n'est transmise pour cette tâche.

L'API est facturée séparément de ChatGPT. Pour éviter tout coût OpenAI, laisser le mode Léger ou Local et ne pas activer les anciennes reformulations cloud, ne pas configurer de clé. Le plafond de 1 appel/jour du superviseur n'est pas une garantie de prix en euros. Les statistiques d'usage affichent les compteurs retournés par les fournisseurs ; un appel échoué peut être facturé même si aucun compteur n'est remonté.

## 4. Sources d'offres

- **Adzuna France** : créer des identifiants personnels sur [le portail développeur](https://developer.adzuna.com/) selon les conditions et quotas du compte, puis les saisir dans Veille.
- **Sites carrières Greenhouse et Lever** : repérer l'identifiant public sur le site carrière d'une entreprise, puis configurer un tableau par ligne dans Veille. Par exemple, pour une entreprise fictive, `greenhouse:identifiant:Nom affiché`, `lever:identifiant:Nom affiché` ou `lever-eu:identifiant:Nom affiché`. Chaque tableau interroge uniquement son API documentée ([Greenhouse](https://developers.greenhouse.io/job-board.html), [Lever](https://github.com/lever/postings-api)). Il n'existe pas de recherche globale de tous leurs clients. Les résultats sont bornés et filtrés ; la localisation des tableaux d'entreprise est filtrée textuellement.
- **Alertes mail et autres sites** : configurer des alertes auprès des portails souhaités, ouvrir leurs liens depuis Messagerie ou utiliser le raccourci Portails d'emploi. Importer les annonces obtenues via JSON ou CSV. Aucun scraping de comptes connectés, aucun contournement de restrictions et aucune couverture exhaustive de tous les sites.

Créer et enregistrer les filtres par métier : mots-clés, zone, âge des annonces, contrat, maximum d'expérience requise, salaire brut annuel minimum et télétravail. Le maximum d'expérience compare une estimation textuelle du minimum exigé ; pour une fourchette de 3 à 5 ans, le minimum détecté est 3. Ne pas confondre avec l'expérience réelle du candidat. Une date ou un salaire non mentionné reste inconnu. Cocher « exclure aussi les offres dont les critères demandés ne sont pas vérifiables » pour appliquer une politique stricte. Les descriptifs incomplets, termes ambiguës et champs déduits doivent être vérifiés.

## 5. Connexions mail

Toutes les autorisations sont propres à l'utilisateur. Les messages sont classés et des associations suggérées, sans changement de statut à l'insu du candidat.

### Outlook / Microsoft 365 / Hotmail

Dans Microsoft Entra, créer une inscription d'application compatible, avec redirection mobile/bureau `http://localhost:4375/oauth/callback` et permissions déléguées User.Read, Mail.Read. Mail.Send est facultatif et nécessite une autorisation séparée. Enregistrer l'ID dans Paramètres, puis connecter le compte. L'envoi n'est réalisé qu'après validation explicite du contenu, du destinataire et de la pièce jointe.

### Gmail

1. Dans [Google Cloud Console](https://console.cloud.google.com/), créer un projet individuel et activer Gmail API.
2. Configurer l'écran de consentement. En mode test, ajouter son adresse en tant qu'utilisateur test et tenir compte des limitations de session du fournisseur.
3. Créer un client OAuth 2.0 de type **Application Web**, URI autorisée : `http://localhost:4375/oauth/gmail/callback` (adapter si le port est modifié).
4. Saisir l'ID client et le secret dans Paramètres > Gmail, puis cliquer sur Connecter Gmail. Consentir à la scope de lecture `gmail.readonly`.
5. Dans Messagerie, synchroniser Gmail ou activer la synchronisation automatique toutes les 15 minutes.

Les connexions sont locales ; le client OAuth et les jetons ne figurent pas dans un export JSON. Consulter [la documentation Google](https://developers.google.com/workspace/gmail/api/auth/web-server). Pour révoquer complètement l'autorisation, retirer l'application du compte Google en plus de la déconnexion locale. Une distribution grand public avec identifiants OAuth communs nécessiterait de satisfaire les obligations de consentement et de vérification Google. Cette première version permet uniquement la configuration individuelle.

### Autres boîtes par IMAP

Le cœur du projet ne dépend d'aucun module externe ; installer seulement si nécessaire :

```sh
npm install --no-save imapflow mailparser
```

Relancer JobPilot, choisir un fournisseur (Yahoo, iCloud, Orange, Free, Laposte, GMX, Fastmail, Zoho), renseigner un identifiant et un mot de passe d'application quand le service le permet. Le connecteur utilise IMAP TLS sur port 993, vérification de certificat activée et boîte de réception en lecture seule. La compatibilité réelle varie selon le pays, le compte, le fournisseur et ses politiques d'authentification ; pour Gmail et Outlook préférer OAuth. Aucun envoi SMTP n'est encore intégré. L'aperçu IMAP est limité à une lecture partielle du message et ne constitue pas un archivage complet. Le code est testé avec un client simulé ; les dépendances facultatives n'ont pas été installées dans l'environnement de développement actuel.

## 6. Agents et CV

Lancer manuellement un cycle, puis activer l'exécution périodique dans **Agents IA** et les recherches planifiées dans Veille. Le cycle prépare des brouillons séparés, classe les offres, rapporte les mails et rapproche les écarts de compétences du catalogue de certifications. L'objectif de 90 % concerne les mots-clés identifiés, pas une mesure d'un ATS tiers, une promesse d'entretien ni la preuve d'une compétence. Ajouter les compétences réellement détenues au CV source. Réviser chaque proposition, vérifier les dates et diplômes, puis enregistrer le CV adapté et exporter le PDF pour déposer la candidature.

## 7. Avant de partager publiquement

Lancer `npm test`. La version de développement inclut des scénarios simulés pour les services, mais les essais réels doivent être effectués avec des comptes de test autorisés. Faire une revue de sécurité, de protection des données, de licences et de conformité des fournisseurs avant d'ouvrir le dépôt ou d'annoncer une distribution grand public. Ne jamais publier les données runtime, clés API, identifiants OAuth privés ou sauvegardes. Une licence de distribution reste à choisir avec le propriétaire.
