# Collaboration ChatGPT / IA locale — démarrage L0

Date : 26 décembre 2026. **Travail préparatoire, pas une recette.** Références : JPC-001 (proposé), JP-183 et JP-184 (en cours, partiels).

## Baseline
- Branche dev : `4cf9bd2c85761072c06f89115bc55f8c856d74f2` (fusion PR #9).
- BACKLOG_V5.csv : blob `ae433a72f37d888ebf856bfbd78b5353257d5243`, 348 JP. Répartition conjointe proposée : ChatGPT 132, IA locale 216, plus 17 sous-lots non officiels. Aucun état historique modifié.
- Graphify : même commit, 1 326 nœuds, 3 598 arêtes ; analyse statique uniquement.
- GitHub Actions : runs de push 51908267226 (CI) et 51908267228 (secrets) réussis pour le SHA de départ, pas pour ce nouveau code.
- PR #12 ouverte sur les parcours navigateur ; fichiers CI/package/scripts, aucun chevauchement avec ce lot. Travaux locaux non poussés : inconnus.

## Coordination
Branche `chatgpt/l0-reporting-jp183-184`. Fichiers réservés pour ce lot : lib/reporting-projection.mjs, lib/control-room.mjs, tests/reporting-projection.test.mjs, tests/control-room.test.mjs et ce document. L'IA locale poursuit les migrations et le stockage sans modifier ces fichiers simultanément. Pas de changement serveur partagé, de schéma, de dépendance, de lockfile ni de CI. Demander à l'intégrateur local (DEV-01) la revue avant fusion. Les règles de AGENTS.md restent applicables.

## État observé
La salle et le dialogue Reporting existent déjà ; ne pas les reconstruire. Le journal permet des compteurs fondés sur des entités et des références d'événements. L'ancienne agrégation de la salle comptait les événements futurs du même jour et ne distinguait pas les sortes d'entité dans la clé. Le point d'entrée historique /api/agents/message utilise encore un COUNT(*) distinct du calcul salle ; son alignement requiert une coordination de contrat avec DEV-01. Pas de fusion de ce dernier endpoint dans ce lot.

## Code de ce lot
- Projection quotidienne strictement par profil, fuseau explicite, borne de fraîcheur, filtre agent facultatif ; compteur d'entités distinctes. Preuves échantillonnées (10 max par indicateur), sans CV, mail, prompt ni secrets.
- Les acceptations fournisseur et déclarations candidat restent séparées ; leur union compte les références de candidature distinctes. Tentatives et incertitudes n'y sont pas ajoutées. Les événements de dossiers actuels portent des références d'offres, pas les identifiants de dossier/révision.
- La salle réutilise la projection, sans changement du format de progression, ni accès aux preuves depuis les clients existants.
- La compatibilité de l'offre, l'approbation CV, la livraison et les résultats confirmés ne sont pas déductibles de ce journal : liste explicite des indisponibilités. Les signaux mail restent potentiels.

## Recette et suite
Fixtures synthétiques préparées : dédoublonnage, profils, dates et changement d'heure, preuves bornées, événements inconnus, absence de confirmation. Horloge des fixtures de salle ajustée : temps réel par défaut, temps fixe seulement quand le test le demande, pour ne pas générer d’événements futurs artificiels. Vérification statique Node 24 (node --check) réussie. Recette ciblée Linux Node 24 : 9/9 réussis après correction de la prise en charge des anciens horodatages UTC sans millisecondes. Aucune campagne réelle, appel de modèle, donnée personnelle ni envoi externe. La CI historique n'est pas une preuve du nouveau code. Avant fusion : exécuter `node --test tests/reporting-projection.test.mjs tests/control-room.test.mjs tests/control-room-api.test.mjs`, puis `npm test` et `npm run doctor` dans le checkout Node 24 autorisé. L'IA locale peut intégrer les avis sur les types d'événements et la portée des preuves.

Reste JP-183/184 : contrat normalisé commun entre API et mobile, projection de période/métier, références dossier/révision, source et preuve consultable, migrations de l'instrumentation et réconciliation historique. L0 reste ouvert : confirmer les travaux non poussés de l'IA locale, signer les scopes et les ADR, établir le plan de test commun. Aucun JP Reporting clôturé. JP-298 a une recette locale distincte.

## Synchronisation avec l'IA locale
La baseline publiée ensuite dans [docs/coop/L0_BASELINE.md](coop/L0_BASELINE.md) confirme PostgreSQL seul et le périmètre V1, selon les décisions du propriétaire rapportées dans ce fichier. Le delta dev jusqu'à 26f07aceb2a73984a3832582196c87bf6229096b ne touche pas les fichiers de ce lot. La projection SQLite reste transitoire ; la cible est un repository PostgreSQL asynchrone. Suivre [revendications](coop/CLAIMS.md) et [contrats](coop/CONTRACTS_V1.md) pour la coordination. Les tests de parcours navigateur ne sont plus une PR concurrente au SHA synchronisé ; ils ont été intégrés à dev.
## Suite Reporting — périodes et filtres (JP-183/184)

Branche de suivi `chatgpt/reporting-filtres` basée sur 06573d567dbbce5f18398dd57bc5b81def2768ce (PR #15, à intégrer d'abord). Aucun changement concurrent de la PR #15. La revendication C-003 est déplacée sur cette branche de suivi ; le périmètre historique de #15 reste gelé pour revue.

- Projection sur une période civile inclusive de 1 à 31 jours, fuseau IANA, borne de fraîcheur et filtre agent. Les doublons sont éliminés sur toute la période, non additionnés par jour.
- Filtre métier utilisant exclusivement les références d'événements du profil autorisé et, pour les brouillons, une résolution à ce même profil. Le métier provient du catalogue actuel, pas d'un snapshot historique. Les événements non rattachables sont comptés comme couverture manquante, pas comme résultats négatifs.
- Le PC et le compagnon web partagent un formulaire de rapport filtré ; appel via la route existante `room/ask` avec `role=reporting`, `message=rapport` et objet `filters` borné. Aucun changement de routeur ni de schéma partagé. Après permission, preuve par identifiants d'événements et fraîcheur, échantillon de 10 maximum par compteur. Les preuves restent hors du snapshot et des messages persistés. Aucun coût IA.
- Les signaux de recrutement restent potentiels, la livraison et les verdicts de compatibilité restent inconnus. La projection transitoire SQLite sera adaptée au repository asynchrone PostgreSQL. L'interface native et le point d'entrée historique /api/agents/message ne sont pas modifiés. Le rendu navigateur physique reste à examiner.
- Le registre machine et son test de contrôle des branches sont transférés séquentiellement à C-003 pour enregistrer cette nouvelle revendication ; le test vérifie les branches du registre au lieu de noms figés. C-001 conserve ses autres fichiers ; aucun travail concurrent sur ces deux fichiers entre les branches.
- Recette Linux Node 24.24.0 : **182/182 tests réussis**, aucun ignoré, doctor prêt ; le test d'intégration PC et compagnon HTTPS couvre le rapport, la permission et le rejet d'un changement de profil. Aucune IA ni connexion réelle. JP-183/184 restent ouverts : verdicts de compatibilité historisés, rapprochements de dossiers, intégration native et revue indépendante.

## Suite Reporting — compagnon natif iOS/Android

Même branche C-003, sans nouvelle PR avant revue de #15. Extension de la revendication aux trois fichiers natifs et au test de contrat, sans changement de dépendances, de schéma partagé ni de serveur.
- Dans la salle native, rapport sur période civile, agent et métier, 20 compteurs, fraîcheur et échantillons de preuves. Aucun modèle lancé. Les limites de couverture, les résultats potentiels et l'absence de verdicts confirmés restent explicites.
- Contrat client : validation stricte des dates et du périmètre, données supplémentaires ignorées, compteurs et preuves validés ; rendu en mémoire uniquement, effacement à la perte de connexion, révocation ou mise en arrière-plan, réponses asynchrones obsolètes ignorées.
- Recette : 185/185 tests Node 24, aucun échec ni ignoré, doctor prêt ; le parcours HTTPS exerce à la fois la session web et la session native Bearer, l'absence de permission, la révocation et la validation de la réponse par le contrat TypeScript. TypeScript strict : `tsc --noEmit` réussi dans une copie isolée de l'application avec ses dépendances existantes installées sans scripts ni lockfile. Aucun build ni essai sur appareil iOS/Android, aucun envoi réel.
- JP-183/184 restent ouverts : revue indépendante, recette sur appareils, historique des verdicts de compatibilité et résultats confirmés, adaptation PostgreSQL et alignement de l'entrée historique.

## Suite Reporting — port de lecture asynchrone (préparation PostgreSQL)

- La fonction `periodReportingProjectionAsync(repository, options)` partage le calcul et la validation avec l'adaptateur SQLite actuel. Aucun changement de route, de dépendance ni de migration ; le serveur continue d'utiliser SQLite jusqu'à intégration DEV-01.
- Le repository expose `withReportingSnapshot(request, consume)` : dans une seule transaction de lecture cohérente, appeler et attendre exactement une fois `consume(asyncIterable)` puis terminer la transaction. Requête immuable : `profileId`, `actor`, `category`, `earliest` et `latest` (bornes UTC de lecture larges), `asOf` (borne réelle de calcul). Le serveur fournit le profil authentifié. La requête SQL future filtre par profil/agent/bornes et ordonne par date UTC puis séquence décroissante.
- Chaque ligne minimale : `profile_id, actor, event_id, event_type, schema_version, entity_kind, entity_id, occurred_at` (UTC ISO, pas de Date JS), `current_category` (facultatif, jointure du catalogue avec référence job/draft du profil, jamais payload brut). L'adaptateur doit normaliser les types PostgreSQL et assurer le snapshot ; la projection refuse les fuites profil/agent et les dates reconnues hors ordre, sans rapport partiel ni erreur SQL divulguée. Les identifiants de preuve sont désormais alignés sur le format accepté par le compagnon natif.
- Recette : 188/188 tests, doctor prêt ; nouvelles fixtures de parité SQLite/port asynchrone, erreur pendant ou après consommation, callback réutilisé, profil/acteur étranger, désordre et référence de preuve non opaque. Aucune connexion PostgreSQL véritable ni migration exécutée ; la transaction et les jointures doivent encore être qualifiées sur PostgreSQL réel. Aucun verdict de compatibilité historisé ou résultat recruteur confirmé n'est déduit.
- Revue séparée PR #17 de l'IA locale : correction UTF-8 des quatre fixtures Chromium, CI, secrets et Qualification réussies au SHA 848db6f510c39ce61568f1b488fe12d3a8c3d147. Fusion dev confirmée au SHA eca1c337fb78dda92d54f799575348079659653c. Le changement est limité aux tests ; cette branche Reporting conserve sa base jusqu'à intégration séquentielle. PR #15 attend toujours une revue indépendante ; aucune nouvelle PR ouverte.

## Harmonisation de la confidentialité PC / compagnon web / natif

Validation stricte des 20 indicateurs, du périmètre demandé, des dates et des références de preuves côté web, alignée sur le contrat natif. Les données supplémentaires ne sont pas rendues. Le rapport affiche explicitement l'agent et le métier effectivement calculés. Effacement du résultat sur perte de connexion constatée, disparition du rapport autorisé, masquage de l'onglet ou démontage de la salle ; une ancienne réponse réseau ne réaffiche pas les preuves après masquage. Le contrôle de session et du profil reste serveur.
Recette : 188/188 tests, doctor prêt ; le test HTTPS compare les projections web et native et rejette un mauvais périmètre, un identifiant non opaque ou un compteur manquant. Le cycle de visibilité n'a pas été essayé dans un navigateur physique ; aucune nouvelle dépendance ni appel IA. JP-183/184 restent ouverts.

## Couverture opérationnelle — 26 indicateurs

Six compteurs supplémentaires issus d'événements déjà réellement produits : décisions CV enregistrées (sans distinguer approbation/refus), cycles interrompus, tâches prises en charge, interrompues, annulées et reportées. Déduplication par type et référence, même profil/période/agent et mêmes preuves. Un événement de report ou d'interruption n'est pas assimilé à un échec ni une réussite ; les catégories peuvent se recouper et ne constituent pas une ventilation de l'état courant. Les termes dossiers préparés/transmis sont précisés comme références, puisque le journal actuel n'identifie pas chaque révision de dossier.
PC, compagnon web et natif alignés ; ajout de six clés au contrat V1 non encore intégré, à déployer ensemble (nouveau client refuse une ancienne réponse incomplète). 189/189 tests, doctor prêt et TypeScript strict OK. Aucune migration, aucune IA ; verdicts historiques et résultats confirmés restent à instrumenter. Aucun test sur appareils ni navigateur physique dans ce lot.

## Rapprochement candidatures et propositions déclarées — 27 indicateurs

Les événements historiques `application.submission.accepted/recorded` sont rapprochés des événements `application.dossier.accepted/recorded` par référence typée, uniquement quand ils portent le profil authentifié. Le writer historique observé n'enregistre pas de profileId : ces lignes globales restent exclues, sans attribution rétrospective. Aucun comptage supplémentaire de tentative ou de livraison. Les propositions déclarées dans la négociation sont désormais comptées séparément des signaux mail, sans prétendre qu'elles sont confirmées. Filtre métier via l'association de création (révision 1) de la proposition, jointure strictement profilée, catégorie du catalogue actuel. Le port async accepte les propositions avec catégorie résolue par ce même contrat.
191/191 tests, doctor prêt ; TypeScript strict OK. Nouveau client et serveur à déployer ensemble, aucune migration, aucun appel IA. Recette réelle PostgreSQL et appareils encore requise. JP-183/184 restent ouverts (verdicts historiques, résultats confirmés, revue).

## Fiabilité des transmissions et dernières activités

La salle et le Reporting partagent la validation d'horodatage UTC canonique (ancien format seconde entière également accepté) et des références opaques. Les transmissions dérivées ignorent les événements invalides, futurs au moment du traitement, de version non prise en charge, d'acteur ou de type inconnu ; ces lignes ne bloquent pas le curseur. La dernière activité d'un agent retient la dernière ligne admissible dans l'ordre du journal, sans exposer de référence ni contenu brut. Le Reporting exclut aussi les acteurs non reconnus. Aucun événement corrompu n'est corrigé ou effacé du journal source : la réconciliation des lignes invalides reste une responsabilité du stockage/audit.
192/192 tests, doctor prêt ; nouveau scénario de corruption, futur, version et type inconnus, référence non opaque et absence de doublon. Aucun changement de schéma partagé ni appel IA payant. Recette sur appareil/stockage PostgreSQL et revue indépendante toujours nécessaires.

## JP-187 partiel — export explicite du rapport

Téléchargement CSV local PC/compagnon web, et partage du CSV sous forme de texte par la feuille de partage native iOS/Android (pas de fichier attaché natif). Action explicite uniquement ; aucune requête supplémentaire, envoi automatique ni stockage serveur. CSV UTF-8 BOM, séparateur point-virgule, 27 lignes d'indicateurs et métadonnées de période, périmètre, fraîcheur, limites et preuves échantillonnées ; cellules échappées et préfixage des formules potentielles. Aucun profil brut, CV, mail, secret ou jeton exporté. Les fichiers téléchargés sont sous contrôle de l'utilisateur et ne sont pas effaçables à distance.
La revendication C-003 inclut désormais JP-187 : transfert séquentiel du CSV d'affectation de C-001 à C-003 sur cette branche descendante, champs historiques et propriétaires conservés ; la PR #15 reste gelée pour revue. 192/192 tests, doctor prêt, TypeScript strict OK ; test HTTPS vérifie les CSV web/natif identiques, 27 lignes et neutralisation d'une cellule hostile. Pas d'essai de téléchargement ni de feuille de partage sur appareil physique. JP-187 reste ouvert : synthèses périodiques et alertes de blocage/écart avec consentement à développer, et recette indépendante.

## JP-187 partiel — points à vérifier, sans notifications externes

La salle expose dans son snapshot des observations déterministes du jour : tâches observées dans la file suspendue (échantillon plafonné et non total), références d'envoi incertain, cycles et tâches en échec/interrompus, tâches reportées, événements invalides exclus et objectifs quotidiens encore ouverts sans tâche active observée. Les compteurs du journal sont historiques sur le jour, pas des états de résolution ; l'écart d'objectif n'est pas présenté comme retard confirmé. Les observations partagent la projection existante, restent strictement profilées, sans identifiant de preuve ou contenu brut, et sont visibles uniquement dans la salle PC/web/natif. Pas de nouvelle route, migration, tâche, notification push ou action externe ; aucune ligne de messagerie supplémentaire n'est créée par les observations.
193/193 tests, doctor prêt, TypeScript strict OK. Le test vérifie une pause avec tâches observées, les envois incertains dédupliqués, l'isolation du profil, l'absence de faux succès et de persistance supplémentaire à la relecture. Recette sur appareil et PostgreSQL réel non exécutée. Le ticket reste ouvert pour les synthèses périodiques facultatives et la qualification des notifications consenties.

## Synchronisation après revue IA locale de #15

Le commit f54d66cac5db70d279c30395c83e0907f85c2d80 corrige la revendication de #15 : dépendances acycliques déclarées, recouvrement uniquement pour un pilote identique entre ancêtre et descendant, C-004 complétée et C-005 pour #16. Les revendications et affectations de la suite Reporting (dont JP-187) sont conservées lors de la fusion de cette correction. Les diffs exacts de #14 (11 chemins) et #16 (18 chemins par rapport à #14) passent le contrôle des revendications. Leur réception sécurité reste refusée tant que les défauts de revue résiduels ne sont pas corrigés. Pas de modification de dev ni de fermeture de ticket.

Recette de la branche Reporting synchronisée : 194/194 tests, doctor prêt.
