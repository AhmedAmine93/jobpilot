# Sources d'emploi

## Ce que chaque site permet

Conditions lues le 26/12/2026, relues le 30/12/2026 pour HelloWork et France Travail. Ce relevé guide le produit ; ce n'est pas un avis juridique. Le même registre est affiché
dans Atelier → Sources emploi, et un essai vérifie qu'il correspond au code (`tests/recette-collecte.test.mjs`, JP-018).

Une source interdite l'est partout : page carrières, flux, autres pays (`indeed.fr`, `indeed.co.uk`), liens courts et
anciens réglages. Une seule règle décide, `lib/source-policy.mjs`, avant tout accès réseau. Sa limite : un serveur Mastodon
inconnu, ouvert ailleurs que sur le fil d'un compte, dépend de ta confirmation.

| Source | Lecture par JobPilot | Référence | Ce que dit le texte |
|---|---|---|---|
| France Travail | Oui : API sur autorisation ; site public sur ton accord | [Conditions, § 3.2](https://www.francetravail.fr/informations/informations-legales-et-conditio/conditions-generales-dutilisatio.html) | La licence du § 3.2 porte sur l'API. Elle **n'autorise pas** la lecture du site par un programme : cette voie demande ta confirmation, et l'accord reste à obtenir avant un vrai usage. Préférer l'API. |
| Adzuna | Oui : API avec ta clé | [Conditions de l'API](https://developer.adzuna.com/docs/terms_of_service) | Recherche d'emploi personnelle permise ; autre usage : accord écrit. |
| Greenhouse, Lever | Oui : API publique du tableau d'une entreprise | Documentation des deux API | Lecture sans clé prévue pour les pages carrières. Cela ne vaut pas autorisation de republier les annonces. |
| Annuaire des entreprises | Oui : API publique de l'État | — | Cabinets de recrutement seulement. |
| Page carrières d'une entreprise | Oui : une adresse que tu donnes, sur ton accord | Conditions du site concerné | Accord réel à noter site par site. `robots.txt` est toujours respecté, mais il ne suffit pas. |
| HelloWork | **Non : lecteur retiré** | Conditions de la société HELLOWORK, art. 1 et 8.2, publiées [sur BDM](https://www.blogdumoderateur.com/cgu/) et [sur MaFormation](https://www.maformation.fr/cgu.html) | Le même texte vaut pour tous ses sites : l'article 1 nomme `hellowork.com`. Extraction par logiciel interdite sans licence écrite. La page du portail lui-même n'a pas pu être ouverte d'ici. |
| Welcome to the Jungle | **Non : lecteur retiré** | [Conditions, § 10](https://www.welcometothejungle.com/en/pages/terms) | Robots, scripts et extensions interdits. |
| Indeed | **Non : lecteur retiré** | [Conditions, A § 3.5 et D § 21](https://fr.indeed.com/legal?hl=fr_FR) | Robots et outils d'IA interdits sans accord écrit ; candidatures automatisées aussi. |
| LinkedIn | **Non** | [Aide, logiciels interdits](https://www.linkedin.com/help/linkedin/answer/a1341387) | Ni robot, ni extension. |
| APEC | **Non** | Clause non trouvée | Non activée tant que les conditions ne sont pas lues. |
| Mastodon | **Non : suspendue** | [Annonce des nouvelles conditions](https://blog.joinmastodon.org/2026/07/announcing-new-terms-of-service-for-our-servers/) | L'annonce concerne deux serveurs, pas tout Mastodon. Chaque serveur a ses règles, à lire une par une. |

Pour les sites fermés à la lecture automatique, il reste trois chemins : les alertes que tu reçois par mail, le lien que tu
ouvres toi-même, et le texte de l'annonce que tu colles dans JobPilot. L'extension refuse aussi ces sites.

**Veille → Sites à ouvrir toi-même** prépare ta recherche pour LinkedIn, Indeed, HelloWork, Welcome to the Jungle et Apec. Elle s'ouvre dans ton navigateur ; JobPilot n'y lit rien.

**Veille → Pages carrières d'entreprises** : jusqu'à dix adresses, lues par le Job Hunter dans une fenêtre visible ou non. Une ligne par site : `Entreprise | https://…`. Huit annonces par site et par passage. Le Guetteur lit les siennes à part.

Les réglages qui citaient un site retiré ne l'ouvrent plus. JobPilot ne contourne ni CAPTCHA, ni connexion, ni limite.

### Quota ou refus : deux attentes différentes

| Réponse du service | Ce que fait JobPilot |
|---|---|
| Quota (429) | Attend le délai demandé, en entier, même long. Sans délai lisible : une heure, un quart d'heure pour un tableau d'entreprise, un jour pour un flux |
| Délai impossible (plus d'un an) | S'arrête une semaine et te le dit : vérifie le service |
| Accès refusé (401, 403, CAPTCHA) | **S'arrête sans date de fin**, même après un redémarrage. Rien ne repart avant ton « J'ai vérifié, réactiver » dans **Veille**, ou « Réactiver » dans **Guetteur** |
| Panne | Nouvel essai plus tard, seul |

Un quota vaut pour tout le service. Un refus vaut pour le tableau, le site ou la boîte mail concernés : les autres continuent. La même règle arrête la lecture automatique d'une messagerie dont le mot de passe est refusé.

### Rouvrir une source

1. Lire les conditions du site, ou obtenir son accord écrit.
2. Mettre à jour la ligne du registre (`lib/recruitment-tools.mjs`) : adresse du texte, clause, date.
3. Remettre le lecteur (`lib/browser-search.mjs` ou `server/modules/watch/publications.mjs`) avec ses essais.
4. Faire un essai réel limité, avec ton accord, puis le noter dans la checklist.

## Configuration France Travail

1. Consulter [France Travail IO](https://francetravail.io/) et la [fiche officielle de l'API sur data.gouv.fr](https://www.data.gouv.fr/dataservices/api-recherce-doffres-demploi). L'accès est restreint ; la demande d'accès et l'usage envisagé sont examinés. Ne pas s'attendre à un accès automatique pour un particulier.
2. Après accord, suivre le portail pour créer/configurer son application et obtenir ses propres identifiants client, avec les droits de recherche Offres d'emploi v2. Respecter les quotas, conditions de réutilisation, durée de conservation et règles d'attribution qui s'appliquent à l'autorisation.
3. Démarrer JobPilot, ouvrir **Veille → France Travail · API Offres d'emploi**, saisir les deux identifiants, confirmer disposer de l'autorisation, enregistrer. L'état « configuré » n'est pas une preuve de connexion : seule une recherche acceptée confirme l'accès.
4. Dans la recherche enregistrée, saisir les mots-clés, le lieu, l'ancienneté (1–30 jours) et les critères. France Travail accepte la région Île-de-France (aussi IDF), une liste de codes départementaux (ex. 75,92,93,94,95) ou une ville recherchée textuellement dans les résultats renvoyés. Pour la région, JobPilot utilise le code 11 ; pour la liste de départements, le paramètre département ; pour une ville, la couverture est partielle (collecte nationale bornée, filtrage local). Les autres connecteurs interprètent leur propre champ lieu ; les codes départementaux ne sont pas un filtre intersource garanti.
5. Le nombre de pages est commun aux sources paginées (1 à 2) : France Travail plafonne à 50 offres par page, Adzuna à 20. Aperçu et import sélectif, ou collecte planifiée avec l'ordinateur allumé. Le compte et les quotas peuvent limiter davantage les résultats.
6. Retirer les identifiants dans Veille à tout moment. La planification continue si une autre source est configurée. La révocation de l'accès chez le fournisseur se fait aussi auprès de France Travail. Supprimer les annonces selon les obligations de réutilisation : la déconnexion ne supprime pas automatiquement les données précédemment importées.

Le connecteur utilise un POST OAuth2 client_credentials vers le point d'accès France Travail, puis une requête GET vers son API de recherche v2. Les identifiants sont chiffrés par le coffre local et ne sont ni dans l'export ni renvoyés par le bootstrap ; le jeton OAuth reste en mémoire avec péremption. Un 401 de recherche permet un renouvellement unique, un 429 interrompt la collecte de cette source seule (pause enregistrée en base, `Retry-After` respecté) ; les autres continuent. Aucune URL personnalisée n'est interrogée par le connecteur, aucune annonce, donnée de CV ou de messagerie ne sert de prompt OpenAI à la recherche. Les mots-clés et zone sont transmis au fournisseur concerné. Les erreurs ne reproduisent pas les corps de réponse ou secrets.

## Couverture actuelle

| Source | Accès implémenté | Limite / état de recette |
|---|---|---|
| France Travail | API officielle sur autorisation | OAuth, pagination et erreurs simulés ; recette réelle indispensable |
| Adzuna France | API et compte personnel | Tests simulés, quota et autorisation à vérifier |
| Greenhouse | API publique par tableau d'entreprise | Identifiant du tableau requis ; tests simulés |
| Lever global / UE | API de postes par tableau d'entreprise | Identifiant du tableau requis ; tests simulés |
| APEC, LinkedIn, HelloWork, Indeed, Welcome to the Jungle, autres portails | Alertes reçues (liens connus), import manuel ou ouverture externe | Aucune lecture automatisée ; voir le tableau du haut |
| Pages carrières d'entreprises | Navigateur local, sur ton accord | Annonces structurées (`JobPosting`) ou champs lisibles ; essayé sur un site fictif |
| Autres agrégateurs et portails sectoriels | Import manuel de données obtenues légitimement | Adaptateurs à construire selon accès autorisé |

Pas de scraping derrière connexion ni contournement de CAPTCHA, pas de comptage garanti de candidats, pas de promesse de couverture exhaustive. Les sources sont isolées : une erreur sur l'une ne supprime pas les résultats valides des autres.

## Lire les résultats

Chaque critère actif expose son seuil, la valeur détectée et son état (compatible, non compatible, inconnu). Le filtre strict exclut aussi les informations inconnues. L'expérience structurée ou textuelle est indicative (mois convertis en années). Le salaire annuel annoncé ou le mensuel explicitement annoncé est comparé au minimum demandé ; conversion mensuelle sur 12 mois, sauf mention explicite de 13 ou 14 mois, sans convertir TJM ou taux horaire. Une date d'actualisation n'est pas une date de publication. Les informations inconnues restent à vérifier, pas à inventer.

La déduplication privilégie l'identifiant propre à la source ou le lien direct canonique sans paramètres publicitaires. Deux références distinctes ne sont pas fusionnées sur le seul titre, entreprise et lieu ; une ancienne importation sans identifiant ni URL exploitable n’est rapprochée que sur des données descriptives suffisamment précises et identiques. Une URL de recherche ou une page générique ne constitue pas un identifiant de poste. Les fragments potentiellement identifiants sont conservés. En cas de plusieurs correspondances compatibles, la ligne est mise de côté dans le rapport de conflit, sans fusion ni création automatique. Les références supplémentaires sont associées à la fiche existante, sans écraser notes, dates, statut, CV ni historique. Les doublons non identifiables (par exemple deux liens d'agrégateurs sans référence commune) peuvent subsister ; vérifier avant de candidater. Le score de compatibilité CV reste un indice local, différent d'un score ATS externe garanti.


## Disponibilité des annonces (2.4)

Le bouton **Vérifier la disponibilité** dans une fiche et **Vérifier des annonces** dans la liste permettent de contrôler une à cinq annonces, après confirmation. Le contrôle utilise exclusivement une référence structurée et un fournisseur configuré :

- France Travail : détail par identifiant via le même client OAuth autorisé ; aucun accès sans clé configurée.
- Greenhouse : détail du poste via le tableau configuré, et date limite si une échéance explicite valide est fournie.
- Lever : détail par identifiant sur l'instance globale ou européenne correctement associée. La recherche parcourt jusqu'à trois pages de 100 entrées selon le paramètre de pages et expose les échecs partiels ou pages répétées.
- Adzuna et les liens externes : pas de contrôle de détail automatique dans cet incrément. Les observations positives d'une recherche serveur, notamment planifiée, sont mémorisées pour les annonces existantes ou importées automatiquement ; elles ne prouvent pas la disponibilité finale et une absence dans la recherche ne signifie jamais un retrait.

Le contrôle par détail utilise GET, domaines et paramètres bornés, sans redirection ; aucun lien importé n'est interrogé. Les références ATS anciennes sont utilisables uniquement si un seul tableau configuré correspond à leur identifiant et libellé. Une même référence est contrôlée une seule fois par lot, avec au plus huit contrôles logiques distants et dix secondes entre lots. Quotas et refus sont partagés avec la recherche et gardés en base.

| État | Signification |
|---|---|
| Consultable | Au moins une API a renvoyé la référence attendue. Ne garantit pas la possibilité de candidater. |
| Retirée présumée | Toutes les références connues contrôlées sont indisponibles (404/410 ou échéance explicite dépassée), aucune référence inconnue. Ce n'est pas une preuve de clôture par l'employeur. |
| Date limite dépassée | Toutes les références fournissent une échéance explicite dépassée. |
| Non confirmée | Vérification incomplète ou impossible (source non couverte, quota, erreur réseau/autorisation, format inattendu, etc.). |
| À revérifier | Pas de vérification récente/exploitable, références ajoutées ou annonce revue après un retrait présumé. |

Une nouvelle observation ne change pas un statut de candidature ; les agents de classement et de préparation de CV excluent les annonces présumées retirées ou à échéance dépassée jusqu'à un nouveau contrôle. Le candidat choisit les actions explicites. Le journal et l'historique des vingt dernières vérifications gardent les dates et états ; la PWA affiche l'état et la dernière date de vérification en lecture seule. Pas de scraping ni de dépôt externe. Les données fournisseur ont été testées en simulation, pas avec les vrais comptes.

Documentation des points d'accès :
- [Greenhouse Job Board API](https://docs.greenhouse.io/job-board.html)
- [Lever Postings API](https://github.com/Lever/postings-api)
- [Portail développeurs France Travail](https://francetravail.io/data/api)


## Surveillance périodique facultative (2.5)

Dans **Veille**, activer la surveillance périodique et confirmer l’autorisation. Désactivée par défaut, elle utilise uniquement les API précédemment configurées, dans la file SQLite des agents. Choisir 6, 12, 24, 48 ou 168 heures et 1 à 5 offres par cycle (24 heures et 3 offres par défaut). Le moteur sélectionne les annonces à étudier, préparer ou reprendre, jamais les dossiers déjà envoyés, refusés ou archivés. Les contrôles les plus anciens sont prioritaires, y compris les annonces présumées retirées qui pourraient réapparaître. Au plus huit vérifications logiques de références par lot.

Les tâches attendent leur tour et respectent la pause de la file ; elles ne démarrent pas sans consentement. Désactivation, changement de configuration ou pause arrête le lot entre références ; une requête déjà engagée, y compris un échange OAuth, peut finir. Une tentative interrompue au redémarrage est signalée et ne repart pas automatiquement avant l’intervalle choisi. Aucun rattrapage des cycles passés lorsque le PC est éteint. La vérification manuelle reste disponible dans Offres, indépendante de cette option. Le compagnon peut consulter la file et le suivi mais ne peut pas lancer ni activer la surveillance. Aucun modèle IA n'est appelé ; les quotas des fournisseurs restent applicables.
