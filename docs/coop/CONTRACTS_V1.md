# Contrats transverses V1 — JP-299 / JP-143 / JP-173

> Texte de travail d'origine. Les contrats réellement figés sont dans [docs/contrats](../contrats/README.md). Les passages sur PostgreSQL, l'outbox et BullMQ concernent la V2 ([ADR 0009](../adr/0009-perimetre-gele-v1.md)).

**Proposition ChatGPT à relire avec DEV-01/DEV-02.** Pas un schéma déployé. Ce document fixe les limites de coexistence pour les nouvelles interfaces avant leur implémentation, en tenant compte de PostgreSQL seul en cible. Ne pas modifier les schémas/routeurs réservés sur la base de cette proposition sans accord.

## 1. Identité, autorisation et API

- Le serveur résout le profil authentifié ; aucun profileId transmis par le client n'autorise à lui seul un accès. Scope lié à l'utilisateur/appareil/agent, capacité, ressources et version de politique ; vérification à chaque lecture/écriture.
- Requête d'action : action typée, resourceRef, idempotencyKey, expectedVersion (si mutation versionnée), correlationId généré/validé côté serveur, approbation si externe. Aucun secret brut dans les messages, journaux ou jobs.
- Verdict distinct : allow / deny / needsApproval. Résultat : confirmed / failed / uncertain ; pour un envoi, préciser la preuve (acceptation fournisseur, déclaration candidat, livraison confirmée seulement si preuve réelle). Un HTTP 2xx ne prouve pas la livraison.
- Routes existantes restent compatibles ou versionnées avec adaptateur ; validation stricte, erreurs structurées avec code stable, message expurgé, correlationId. Aucun stack trace, token ou contenu de mail dans la réponse technique. Pagination récente à curseur opaque, plafonnée et isolée par profil.
- Actions externes désactivées par défaut ; pas de réessai si résultat incertain avant réconciliation et décision conforme.

## 2. Événement canonique proposé

| Champ | Garantie |
|---|---|
| schemaVersion, eventId | entier versionné ; ID unique, immutable |
| sequence / cursor | ordre durable par flux ; ne pas confondre avec timestamp |
| profileId | obligatoire pour événement métier ; événements système globaux séparés |
| taskId, correlationId, causationId | références opaques ; propagation contrôlée des corrélations |
| actorRole, eventType | listes autorisées, pas de texte arbitraire |
| resourceRef | type + ID opaque, référence de version lorsque pertinente |
| occurredAt, recordedAt | UTC ISO 8601 ; dates injectées validées, horloge serveur |
| outcome, proofType | catégorie fermée (accepted_by_provider, declared, uncertain, etc.) ; preuve privée référencée |
| policyVersion | version appliquée, sans secret ni prompt |

Écriture métier et outbox dans une transaction PostgreSQL ; consumer idempotent sur eventId, accusé après commit du résultat ; retry plafonné et dead-letter, réconciliation des orphelins. Redis/BullMQ non autoritaire. Pas de perte silencieuse ni de dédoublement logique après redémarrage. Événement inconnu : pas de comptage comme succès ; traiter selon compatibilité/version et tracer l'anomalie expurgée.

Contrat de lecture Reporting : profil obligatoire, période bornée + zone IANA, filtres agent/métier facultatifs, fraîcheur et état de couverture, compteurs distincts par type/ressource, échantillon de références d'événements accessible après autorisation. Pas de données personnelles dans une preuve expurgée. Un type inconnu ou une absence de preuve ne devient pas un résultat confirmé. Le journal V1 SQLite actuel manque du verdict de compatibilité, de la décision CV et des références dossier/révision ; adapter l'instrumentation pour les rendre disponibles. La projection actuelle est un adaptateur transitoire, à porter vers un repository asynchrone sous contrôle DEV-01.

## 3. Migrations et ownership

- DEV-01 réserve les identifiants de migration, assure transactions, sauvegarde/restore et registre des versions/checksums. Revue DEV-02 des permissions, isolation et données.
- PostgreSQL cible unique : préparer le mapping des 64 tables signalées par l'IA locale, contraintes, identifiants et ordre de migration ; comparer les résultats sur copie synthétique. Aucun SQL du frontend, pas de migration destructrice sans stratégie de restauration vérifiée.
- Décomposition : interfaces async -> adaptateur transitoire -> PostgreSQL -> migration progressive et bascule autorisée -> retrait SQLite. Ne pas changer une migration déjà publiée ; en ajouter une corrective.
- Horodatage et corrélation communs entre audit, journal métier, API et worker. Journal technique n'est pas l'archive des offres/CV/mails. Rétention et suppression contrôlées par profil et politique, sans exposer de contenu brut en observabilité.

## 4. Cas négatifs à remettre à l'IA locale (JP-173 qualification / JP-143 implémentation)

| ID | Fixture / action | Attendu observable |
|---|---|---|
| LOG-01 | mail/CV fictif, token leurre, URL signée, secret imbriqué | aucun contenu privé ni token dans logs normaux, erreurs, export et trace |
| LOG-02 | erreur contenant retours ligne, caractères de contrôle et texte hostile | champ d'erreur borné et expurgé, pas de manipulation du format ni fausse entrée |
| LOG-03 | deux profils, même resourceId et même événement | lecture/export du profil A ne contient rien de B, profil global exclu du métier |
| LOG-04 | appel refusé, approbation expirée, action acceptée fournisseur | audit distingue refus, expiration, tentative, acceptation et absence de preuve de livraison |
| LOG-05 | crash après commit métier avant publication | outbox durable, événement republié sans doublon logique, corrélation stable |
| LOG-06 | crash après traitement avant acquittement | replay idempotent ; aucune deuxième action externe |
| LOG-07 | timeout fournisseur avec état incertain | événement uncertain ; aucune répétition automatique ; intervention explicite |
| LOG-08 | queue saturée, Redis indisponible | erreur technique bornée, état durable visible, aucune perte ni succès fictif |
| LOG-09 | corruption/version événement inconnue | pas d'inclusion dans indicateurs de succès ; alerte expurgée et politique de blocage |
| LOG-10 | export diagnostic par profil normal, appareil révoqué ou sans permission | refus non autorisé, export autorisé minimal, audit du téléchargement |
| LOG-11 | rétention expirée, suppression du profil, sauvegarde/restore | politique vérifiable, pas de réapparition de données supprimées, traitement des preuves conforme |
| LOG-12 | flux succès/échec et panne/reprise horodatés | corrélation de bout en bout, source et fraîcheur, compteurs réconciliables |

JP-173 est une campagne de qualification (et non seulement le développement d'un logger) : conserver séparément les résultats des cas réellement exécutés, par SHA, environnement, commande, résultats expurgés et limitations. Les cas de panne et de rétention dépendent de l'outbox et du stockage final. Aucun test exécuté par cette proposition.

## 5. Gate d'intégration

DEV-01 valide les contrats API et migrations, DEV-02 signe les invariants de sécurité, ChatGPT vérifie les consommateurs Reporting/UI, IA locale implémente et fournit preuves synthétiques, Ahmed arbitre. Les routes et migrations partagées restent sous intégration séquentielle. Statut JP-299 : proposition, revue attendue ; aucune réception.
