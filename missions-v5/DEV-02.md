# Mission DEV-02 — Sécurité, données et permissions

**38 tickets · lots B O P Q R U V · 23 décembre 2026**

Lire [plan agents](../PLAN_AGENTS_LOCAUX_V5.md), [cahier des charges](../CAHIER_DES_CHARGES_V5.md) et [AGENTS.md](../AGENTS.md). 

Zone proposée : lib/vault.mjs, lib/privacy.mjs, lib/profiles.mjs, lib/account-routes.mjs ; nouveaux modules security proposés.

Livrables : modèle de menace, sessions, coffres, passerelle, audit ; modifications serveur via DEV-01.

Commencer par les prérequis et les P0 de la première vague disponible. Les statuts sont ceux du référentiel ; vérifier les preuves historiques et ne pas modifier main. Aucun test applicatif exécuté par cette spécification.

| ID | Vague | Prérequis | Priorité | Travail / campagne | Critère de réception | Qualification liée | État |
|---|---|---|---|---|---|---|---|
| JP-009 | 1 | G0 | P0 | Inventaire des données, menaces, flux et modèles d'autorisation | Documentation des données lues, transmises, chiffrées et de leur durée de conservation | — | Reçu local |
| JP-010 | 1 | G0 | P0 | Coffre de secrets lié au compte OS / option de mot de passe maître | Clés et jetons non déchiffrables par une simple copie de la base seule ; tests de rotation | — | Code livré — à recetter |
| JP-011 | 1 | G0 | P0 | Sauvegarde chiffrée et restauration guidée validée | Restauration sur une installation vierge, contrôle d'intégrité et prévisualisation | — | Code livré — à recetter |
| JP-012 | 1 | G0 | P0 | Suppression et export des données par compte et par profil, rétention configurable | Suppression contrôlée qui ne touche pas les autres profils/connecteurs | — | Code livré — à recetter |
| JP-013 | 1 | G0 | P0 | Revue des endpoints, authentification locale, CSRF, XSS, fichiers, limites et injection | Aucun accès non autorisé dans les scénarios définis ; correctifs et tests reproductibles | — | Code 3.1-dev à recetter |
| JP-014 | 1 | G0 | P0 | Redaction des logs et traitement des entrées non fiables (offres, mails, PDF, prompts) | Aucun secret ou instruction externe exécutée ; erreurs bornées et journal nettoyé | — | Code livré — à recetter |
| JP-015 | 1 | G0 | P0 | Audit de dépendances, nomenclature des composants (SBOM), scan de secrets et licences | Rapport de scan, décisions documentées, aucune vulnérabilité critique non traitée | — | Code 3.1-dev à recetter |
| JP-016 | 1 | G0 | P0 | Politique de confidentialité, consentements versionnés et procédures de révocation | Utilisateur informé, données et permissions révocables, revue juridique avant publication | — | Préparé 3.1-dev ; validation requise |
| JP-113 | 1 | G0 | P0 | Modèle de menace et frontière de confiance | Cartographier PC, navigateur, mobile, workers, fournisseurs, processus IA et stockage ; distinguer accès local, LAN et Internet ; matrice des menaces et responsables. | JP-153, JP-154 | Ouvert — à implémenter |
| JP-114 | 1 | G0 | P0 | Contrôle central des autorisations, refus par défaut | Matrice rôle × action × ressource × profil ; vérification serveur sur chaque lecture/mutation et chaque appel d'outil ; absence de permission implicite. | JP-154, JP-155 | Ouvert — à implémenter |
| JP-115 | 1 | G0 | P0 | Clôture des accès entre profils et comptes | Filtrer avant pagination/agrégation ; vérifier ownership des CV, mails, agenda, dossiers, tâches, exports, fichiers et événements ; aucun ID deviné ne donne accès. | JP-155, JP-170 | Ouvert — à implémenter |
| JP-116 | 1 | G0 | P0 | Sessions web, mobile et workers | Secrets aléatoires, scopes bornés, stockage protégé, expiration, rotation, révocation immédiate côté serveur ; invalidation au changement de compte ; association PC confirmée. | JP-156, JP-171 | Ouvert — à implémenter |
| JP-117 | 1 | G0 | P0 | Authentification et actions privilégiées | Mode local limité au compte OS et port loopback ; réauthentification locale pour export intégral, suppression, nouvel appareil, nouvelle permission et modifications sensibles ; pas de serveur public par défaut. | JP-154, JP-156 | Ouvert — à implémenter |
| JP-118 | 1 | G0 | P0 | Sandbox OS par famille de tâches | Séparer navigateur, documents et inférence dans des processus à droits réduits ; filesystem temporaire, accès réseau et ressources explicites ; aucun accès runtime brut ; mode incompatible désactivé. | JP-157, JP-158 | Ouvert — à implémenter |
| JP-119 | 1 | G0 | P0 | Passerelle d'outils obligatoire | Contrat typé par rôle, capacités figées côté serveur, autorisation par tâche/version/profil et contrôles après sortie ; aucun shell ou URL arbitraire au modèle. | JP-157, JP-159 | Ouvert — à implémenter |
| JP-120 | 1 | G0 | P0 | Injection directe et indirecte de prompt | Séparer instructions et données externes ; traiter annonces, pages, mails, pièces et résultats d'agents comme non fiables ; aucun contenu externe ne peut élever une permission. | JP-159, JP-160 | Ouvert — à implémenter |
| JP-121 | 1 | G0 | P0 | Exfiltration et contexte minimal | Filtrer les données par finalité ; aucun secret ou CV/mail intégral dans un prompt de supervision ; vérifier sorties, journaux et destinations ; bloquer cloud par défaut. | JP-159, JP-161 | Ouvert — à implémenter |
| JP-122 | 1 | G0 | P0 | Garde des actes externes et arrêt d'urgence | Préparer puis approuver destinataire, compte, action, contenu exact, pièce/version et expiration ; état durable et idempotence ; arrêt annule les tâches non expédiées sans promettre de rappeler un envoi déjà parti. | JP-162, JP-163 | Ouvert — à implémenter |
| JP-123 | 1 | G0 | P0 | Chiffrement des données sensibles au repos | Choisir une solution SQLite chiffrée ou chiffrement applicatif des données et documents ; couvrir WAL, temporaires, exports, sauvegardes ; stratégie de migration et récupération. | JP-164, JP-165 | Ouvert — à implémenter |
| JP-124 | 1 | G0 | P0 | Gestion des clés et coffre OS | Envelopper les clés avec coffre OS ou mot de passe maître ; rotation, séparation par usage, révocation, accès minimal et procédure de récupération sans secret en clair. | JP-164, JP-165 | Ouvert — à implémenter |
| JP-125 | 1 | G0 | P0 | Sauvegardes, migrations et restauration sûres | Vérifier intégrité/authenticité, version, destination distincte ; restauration atomique ou retour arrière ; procédure perte de clé et sauvegarde hors Git. | JP-165, JP-166 | Ouvert — à implémenter |
| JP-126 | 1 | G0 | P0 | Rétention et suppression contrôlée | Politique explicite par type, prévisualisation, suppression du périmètre, invalidation des artefacts et distinction entre données locales et copies externes ; exceptions de preuve documentées. | JP-166, JP-170 | Ouvert — à implémenter |
| JP-127 | 1 | G0 | P1 | Confidentialité et minimisation de la télémétrie | Journaliser événements et métadonnées nécessaires, masquer adresses et identifiants si export diagnostic, aucun contenu de CV/mail dans les logs ; consentement et traitement local par défaut. | JP-161, JP-173 | Ouvert — à implémenter |
| JP-128 | 1 | G0 | P0 | Durcissement API et Web | Validation de schémas, méthodes, limites et encodage contextuel ; requêtes paramétrées, protections CSRF/XSS, CSP, contrôle Host/Origin et anti accès intersite ; erreurs expurgées. | JP-154, JP-167 | Ouvert — à implémenter |
| JP-129 | 1 | G0 | P0 | Contrôle des sorties réseau et SSRF | Liste de destinations exactes par connecteur, résolution/résolution après redirection et refus des destinations privées non autorisées ; quotas, TLS vérifié, aucun téléchargement arbitraire. | JP-158, JP-168 | Ouvert — à implémenter |
| JP-130 | 1 | G0 | P0 | Fichiers et archives non fiables | Validation extension et signature de format, limites de décompression, chemins, métadonnées, parser isolé, aperçu sûr et téléchargement sans exécution automatique. | JP-158, JP-169 | Ouvert — à implémenter |
| JP-131 | 1 | G0 | P0 | Sécurité des connecteurs OAuth et messagerie | PKCE/état, redirection exacte, séparation scopes lecture/envoi, authentification SMTP TLS, révocation et non-journalisation des tokens ; erreur fournisseur sans réessai d'envoi aveugle. | JP-162, JP-172 | Ouvert — à implémenter |
| JP-132 | 1 | G0 | P0 | Compagnon et réseau privé | Confiance TLS réelle, association à usage unique, protection contre rejeu et usurpation, accès VPN facultatif sans ouverture de port Internet ; notifications sans donnée sensible. | JP-156, JP-171, JP-174 | Ouvert — à implémenter |
| JP-143 | 1 | G0 | P0 | Journal d'audit des opérations sensibles | Auteur, appareil/agent, profil, action, version, état, date, corrélation ; pas de contenu privé ; intégrité et export diagnostic réservé ; historique d'acceptation distinct de livraison. | JP-162, JP-173, JP-180 | Ouvert — à implémenter |
| JP-144 | 1 | G0 | P0 | Détection des anomalies et incident | Signaler erreurs d'autorisation répétées, détournement de quotas, actions incohérentes et déconnexions ; mise en pause et révocation ; procédure locale sans collecte automatique. | JP-160, JP-173, JP-180 | Ouvert — à implémenter |
| JP-145 | 1 | G0 | P0 | Notice sécurité, confidentialité et consentements | Décrire flux, fournisseur, stockage, limites, révocation et suppression ; accord explicite pour cloud/send/push ; validation juridique avant diffusion (pas de garantie de conformité). | JP-161, JP-182 | Ouvert — à implémenter |
| JP-146 | 1 | G0 | P0 | Politique de divulgation et maintenance | SECURITY.md, canal privé, versions supportées, tri et délais internes, rotation des secrets compromis, procédure de correctif et avis utilisateur. | JP-179, JP-182 | Ouvert — à implémenter |
| JP-147 | 1 | G0 | P0 | Critères de sortie sécurité | Matrice OWASP ASVS niveau 2 des contrôles applicables, risques IA et mobile, pentest autorisé et réessai des corrections ; aucun P0 sécurité ouvert avant diffusion. | JP-179, JP-182 | Ouvert — à implémenter |
| JP-148 | 1 | G0 | P0 | Navigation en contexte éphémère cloisonné | Contexte par recherche, aucun cookie personnel ni CV accessible au Hunter, domaines et méthodes permis, arrêt sur CAPTCHA/login et restrictions du portail. | JP-158, JP-168, JP-170 | Ouvert — à implémenter |
| JP-149 | 1 | G0 | P0 | Protection du préremplissage des candidatures | Aperçu des champs exacts, destination et identité approuvées, validation au dernier instant ; pas de soumission cachée ni de contournement de protection. | JP-162, JP-170 | Ouvert — à implémenter |
| JP-150 | 1 | G0 | P0 | Stockage et permissions mobiles natifs | Jeton SecureStore, pas de mail/CV durable non chiffré, révocation efface l'état privé, permissions caméra/push minimales, notification écran verrouillé générique. | JP-171, JP-174 | Ouvert — à implémenter |
| JP-151 | 1 | G0 | P1 | Sécurité des données hors ligne | Cache minimal, statut obsolète, relecture après reconnexion, aucune mutation silencieuse mise en attente ; historique non autorisé supprimé à la déconnexion. | JP-171, JP-174 | Ouvert — à implémenter |
| JP-152 | 1 | G0 | P1 | Revues et réévaluation périodiques | Revoir frontières, modules, nouveaux portails et permissions à chaque évolution ; tests négatifs sur les régressions et procédure de retrait d'un connecteur compromis. | JP-179, JP-182 | Ouvert — à implémenter |

Remettre une fiche de preuve par JP et une PR ciblée vers dev après revue. Si module ou environnement indisponible : documenter le blocage, sans fausse réception.


## Extension V5.1

- JP-318 (P0) — Confinement du guetteur : Entrées non fiables, injection visible/cachée, SSRF, capability limitée à la veille; pas de CV, coffre, shell ni outils d'envoi. État : Ouvert — à recetter.
- JP-331 (P0) — Gouvernance des données du pipeline : Rétention, cloisonnement, purge, provenance, minimisation et audit; invalidation des agrégats dérivés à suppression. État : Ouvert — à recetter.
- JP-341 (P0) — Sauvegarde et reprise sinistre : RPO/RTO, backup chiffré, restauration testée, contrôle des droits et réversibilité. État : Ouvert — à implémenter.
