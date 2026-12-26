# JobPilot 2.0.0 — Dossier versionné et candidature assistée

21 décembre 2026 · Branche dev · Exécution locale individuelle

## Périmètre livré

- **Application Planner local** : suggestions à partir du profil et de l'indice CV, critères mesurables, inconnues, exclusion des offres déjà déposées ou avec une tentative/dossier connu ; capacité bornée à planifier/préparer. Déclenchement manuel, sans jeton OpenAI ni simulation d'un dépôt.
- **Dossier unique et versionné** : CV généré depuis les faits du CV source ou version sélectionnée du même profil/offre, lettre, questions courantes et questions du formulaire saisies par le candidat. Réponses non connues laissées vides, certifications déclarées obtenues filtrées sur la validité, écarts visibles. Révisions SQLite immuables, contrôle optimiste du digest et de la version, refus des données obsolètes, conservation du CV source. Validation locale produit une version CV et une empreinte PDF exacte.
- **Compagnon** : nouvelle permission distincte, profil associé, lecture du dossier exact, confirmation locale, rejet des replays et modifications concurrentes ; aucun envoi ou dépôt sur le mobile. Journal typé et routage des nouvelles alertes via les mécanismes existants ; aucune donnée de dossier dans le push.
- **Déclaration de dépôt / envoi Outlook** : dépôt manuel documenté par le candidat (pas une preuve vérifiée), liaison date et CV ; envoi Outlook sur PC seulement, après validation puis deuxième autorisation à durée courte, liée au compte, contenu et empreinte. Refus des nouvelles tentatives initiales sur dossier ou envoi identifié ; un état incertain reste bloqué sans rejeu et nécessite vérification humaine. Reprise au redémarrage sans réémission.
- **Écrans** : Candidatures (planificateur et liste des dossiers), écran du dossier, réponses modifiables, historique, export JSON privé, téléchargement PDF et instructions d'ouverture du portail. Mobile, nouvelle section Dossiers et administration des permissions. Guide [APPLICATIONS.md](../../APPLICATIONS.md).

## Backlog (112 tickets)

Les 4 tickets reçus local/prototype restent JP-076, JP-089, JP-091, JP-093. Les 36 tickets partiels de v1.9 restent partiels. JP-033 (dossier), JP-034 (planificateur), JP-035 (lettre), JP-037 (garde-fous), JP-038 (preuves/incertitude) et JP-040 (pipeline et historique) passent à **partiel**, car la couverture des pièces, tests réels externes, automatisation ATS autorisée, quotas et export/filtrage complet restent à construire. JP-086 reste partiel (validation mobile locale seulement).

**4 reçus, 108 ouverts dont 42 partiels (66 autres ouverts).**

## Recette et limites

Node.js 24 : **72 tests réussis** (65 précédents + 7 nouveaux). Tests du planificateur, des inconnues, de l'unicité entre profils, des versions et historiques, de l'obsolescence, de la validation et du PDF exact, de la déclaration, de l'autorisation Outlook simulée (compte, expiration, révision, rejeu, erreur et redémarrage). Recette API HTTPS existante étendue : vraie validation locale mobile sur SQLite, permission séparée de la validation CV, séparation des profils, CSRF, falsification et rejeu refusés, routes d'envoi et dépôt mobiles interdites, version CV enregistrée, PDF exporté puis dépôt déclaré sur PC. Rendus PC/mobile DOM simulés étendus.

Aucun envoi Outlook réel ni dépôt portail n'a été exécuté. Pas de test physique Android/iOS ; les certificats temporaires de test ne sont pas versionnés. Aucune clé personnelle, CV réel, offre réelle, base ou preuve privée dans Git. Les nouvelles révisions du dossier restent sur l'installation privée. L'unicité repose sur l'identité de l'offre locale ; les offres en double non réconciliées ou des tentatives anciennes sans référence peuvent subsister.

## Priorités suivantes

1. Module certifications et formations : comparaison des écarts, coûts, durée, parcours et suivi par cible.
2. Connecteurs réels autorisés et extension de saisie assistée dans les formulaires après accord du candidat ; pièces complémentaires et preuves externes.
3. Recette réelle des envois et du compagnon ; build Android/iOS, QR, notifications et gestion des sessions.
4. Restauration chiffrée, durcissement, benchmarks et budget par agent.
