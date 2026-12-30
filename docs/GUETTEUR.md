# Guetteur : veille publique et prospection

Le guetteur est un agent métier borné, distinct du Hunter et du candidatant. Il ne dispose ni du CV complet ni de jetons d'envoi ni de shell. Il reçoit des sources publiques autorisées et des critères renseignés dans le profil actif.

## Parcours disponible sur dev

1. Dans **Guetteur**, définir les mots-clés et la zone ; ouvrir les liens de recherche de publications (LinkedIn et autres sources proposées). Capturer une publication publique après vérification. La navigation native des réseaux sociaux reste manuelle. Pour les sites offrant un flux RSS/Atom autorisé, ajouter le flux et activer sa collecte facultative (5 flux, 20 éléments maximum par collecte et source, fréquence limitée à six heures).
2. Lancer le guetteur. L'analyse locale distingue les pistes, les contenus à vérifier et les contenus isolés. Une piste déclenche un événement transmis à la salle des agents. L'analyste peut exploiter l'offre après qualification explicite du titre, de l'entreprise et du contenu. Aucun post n'est automatiquement considéré comme offre confirmée.
3. Enregistrer un canal professionnel vérifié (email unique, téléphone public professionnel, lien de profil professionnel), son entreprise, sa source et sa fonction. L'utilisateur atteste la provenance ; le produit ne vérifie pas indépendamment l'identité. Le carnet est cloisonné par profil, les contenus sensibles sont scellés dans le coffre local. Ne pas importer de numéros personnels.
4. Préparer une candidature spontanée, relire et valider individuellement l'envoi depuis un compte mail autorisé. Le fournisseur confirme l'acceptation, non la livraison. Un envoi incertain n'est jamais relancé automatiquement. Pour les réseaux et appels, copier le brouillon et effectuer le contact soi-même ; déclarer le contact et son résultat. Aucun envoi automatique de SMS, appel ou message social n'est livré.
5. Les limites actuelles sont trois contacts sur 24 h par profil, sept jours entre contacts du même canal, revérification après 90 jours, opposition bloquante. Les limites ne constituent pas une autorisation de prospecter. Respecter les règles d’accès et le refus du contact ; limiter les données au nécessaire.

6. **Pages publiques lues par le navigateur** (interface `/app/`) : hashtags de deux serveurs Mastodon et pages carrières que tu ajoutes. Une seule origine par source, robots.txt respecté, huit offres et six heures entre deux lectures. Une demande de connexion ou un CAPTCHA met la source en pause une semaine. Adresses, numéros et comptes de personnes sont masqués avant l'enregistrement. LinkedIn, Facebook, Bluesky et X demandent un compte : la publication se colle à la main. Une page bloquée n'arrête qu'elle : les autres sont lues, et le bilan donne une ligne par source.
7. **Entreprises qui recrutent** : repérées dans tes offres, tes publications et les cabinets suivis, avec leurs provenances. Le Guetteur propose une prise de contact ; il ne trouve ni n'invente d'adresse. Il travaille même si le Job Hunter est bloqué.
7. **Carnet** : un contact se corrige, s'exporte en CSV et s'efface. Le canal ne se modifie pas : une autre adresse est un autre contact. Une publication de plus de soixante jours passe « à revoir ».
8. **Cabinets et chasseurs** : recherche par département dans l'annuaire public des entreprises (API Recherche d'entreprises de l'État, sans clé). Les dirigeants renvoyés par l'API, les entreprises individuelles et celles qui refusent la diffusion sont écartés. S'opposer à un cabinet bloque tous ses contacts, présents et futurs.
9. **Téléphone** : la permission « Guetteur : relire et envoyer » se donne à part lors de l'association. Le téléphone affiche les pistes, prépare un message, montre le texte exact, puis demande un second accord. Le PC garde les comptes et fait l'envoi, avec les mêmes plafonds et le même arrêt d'urgence.

## Pipeline prédictif

Publication importée → contrôle provenance / contenu → piste à qualifier → offre normalisée → analyse CV et compatibilité → dossier de candidature → score explicable → décision du candidatant dans sa politique → autorisation humaine → résultat observé.

Le vecteur de caractéristiques V2 passe de 14 à 18 champs. Il ajoute la disponibilité d'un canal professionnel vérifié (6 % du score heuristique) et un historique agrégé de réponses pour l’entreprise (5 %, au moins cinq observations sur 90 jours), ainsi que les indicateurs de présence associés. Aucun nom, email, téléphone ni caractéristique personnelle du recruteur dans le modèle. Valeurs manquantes distinctes d'un refus ; pas de déduction sur la personnalité, l'origine ou la vie privée. Les anciens vecteurs V1 sont conservés sans mélanger leur apprentissage au V2 : démarrage à froid et recalibration nécessaires. Un score n'est pas une probabilité validée d'embauche.

## Restant à réaliser et recetter

Essai des adaptateurs sur les vrais sites, routage automatique des dossiers qualifiés vers analyste et candidatant, essai sur un vrai téléphone, suivi des retours mail relié aux contacts, intégrations de messagerie officielle et consentement, rétention/purge configurable, simulation de campagne et évaluation ML temporelle. Voir les tickets JP-313 à JP-348 dans le cahier consolidé. Recette sur fixtures uniquement avant tout test avec comptes dédiés autorisés.
