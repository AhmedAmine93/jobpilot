# Relier une messagerie, un agenda et des sources

Tout est facultatif. JobPilot fonctionne sans aucun compte relié.

Chaque connexion utilise **tes** identifiants d'application : rien ne passe par un serveur à nous. Les clés restent chiffrées sur ton PC. La lecture et l'envoi sont deux accords séparés.

> Ces connexions ont été essayées avec des fournisseurs simulés, jamais avec de vrais comptes. Commence avec un **compte de test** et suis la [checklist](CHECKLIST_AHMED.md).

## Outlook, Hotmail, Microsoft 365

1. Ouvre [Microsoft Entra](https://entra.microsoft.com/) → Inscriptions d'applications → Nouvelle inscription.
2. Choisis le type de compte : personnel, ou professionnel et personnel.
3. Ajoute une plateforme « Applications mobiles et de bureau » avec ces deux adresses :
   - `http://localhost:4375/oauth/callback`
   - `http://localhost:4375/oauth/accounts/callback`
4. Autorisations déléguées de Microsoft Graph : `User.Read`, `Mail.Read`. Ajoute `Mail.Send` seulement si tu veux envoyer, et `Calendars.ReadBasic` seulement pour l'agenda.
5. Copie l'**ID d'application** dans **Paramètres → Microsoft Outlook**, enregistre, puis « Se connecter ».

Aucun secret client n'est nécessaire.

## Gmail

1. Dans [Google Cloud](https://console.cloud.google.com/), crée un projet et active Gmail API. Active aussi Google Calendar API pour l'agenda.
2. Écran de consentement : mode test, avec ton adresse comme utilisateur de test.
3. Crée un client OAuth « Application Web » avec ces deux adresses :
   - `http://localhost:4375/oauth/gmail/callback`
   - `http://localhost:4375/oauth/accounts/callback`
4. Copie l'ID et le secret dans **Paramètres → Gmail**, puis « Connecter Gmail ».

| Autorisation demandée | Quand |
|---|---|
| `gmail.readonly` | toujours |
| `gmail.send` | seulement pour un compte ajouté dans **Comptes mail** avec l'envoi activé |
| `calendar.freebusy` | seulement si tu actives l'agenda |

En mode test, Google peut demander de se reconnecter régulièrement.

## Yahoo, iCloud, Orange, Free, La Poste, GMX, Fastmail, Zoho

1. `npm run setup:mail`, puis redémarre JobPilot.
2. Crée un **mot de passe d'application** chez ton fournisseur. N'utilise pas ton mot de passe principal.
3. **Comptes mail → Ajouter un compte → IMAP**.

Connexion chiffrée seulement, certificat vérifié, boîte de réception en lecture. L'envoi passe par SMTP, après ta validation.

## Où voir quoi

| Écran | Usage |
|---|---|
| **Paramètres** | Le compte principal, et la lecture de l'agenda |
| **Comptes mail** | Plusieurs comptes, chacun lié à un profil |
| **Messagerie** | Les messages et leur classement |
| **Disponibilités** | « Consulter 7 jours » : seules les plages occupées sont gardées |

Une demande de rendez-vous n'est jamais écrite dans ton agenda. Sans lecture récente et complète, JobPilot dit « inconnu », jamais « libre ».

## Sources d'offres

| Source | Ce qu'il faut |
|---|---|
| France Travail | Un accès à l'API « Offres d'emploi », demandé sur [francetravail.io](https://francetravail.io/). La demande est examinée. Puis **Veille → France Travail** |
| Adzuna | Une clé personnelle créée sur [developer.adzuna.com](https://developer.adzuna.com/) |
| Greenhouse, Lever | Le nom du tableau d'une entreprise, une ligne par tableau : `greenhouse:identifiant:Nom`, `lever:identifiant:Nom` ou `lever-eu:identifiant:Nom` |
| Page carrières | Une adresse HTTPS, dans **Guetteur**, après avoir vérifié que le site l'autorise |
| Alertes mail | Active-les sur les sites voulus. JobPilot repère les liens |

HelloWork, Welcome to the Jungle, Indeed, LinkedIn et APEC ne sont pas lus automatiquement. Pourquoi, et comment les utiliser quand même : [SOURCES_EMPLOI.md](../SOURCES_EMPLOI.md).

## Déconnecter

1. Dans JobPilot : « Déconnecter » efface le jeton et les messages lus.
2. Chez le fournisseur : retire JobPilot de la liste des applications autorisées.

Retirer l'accord « messagerie » dans **Atelier → Confidentialité** bloque tout, tout de suite.

## Problèmes fréquents

| Message | Cause probable |
|---|---|
| Adresse de redirection refusée | Le port a changé, ou l'adresse saisie chez le fournisseur n'est pas identique |
| « Session de connexion expirée » | Plus de dix minutes entre le clic et le retour, ou page de retour rechargée |
| Reconnexion demandée | Jeton expiré ou révoqué. Reconnecte le compte |
| 429 | Quota du fournisseur. JobPilot attend, n'insiste pas |
