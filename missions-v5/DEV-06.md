# Mission DEV-06 — Mobile, notifications, Reporting et voix

**31 tickets · lots J K AC AD AE · 23 décembre 2026**

Lire [plan agents](../PLAN_AGENTS_LOCAUX_V5.md), [cahier des charges](../CAHIER_DES_CHARGES_V5.md) et [AGENTS.md](../AGENTS.md). 

Zone proposée : lib/activity.mjs, lib/notifications.mjs, lib/mobile-*.mjs, lib/native-push.mjs, mobile/, native-app/, public/mobile-admin.mjs ; nouveaux modules reporting.

Livrables : journal, mobile, chat, voix et incident ; contrat de périmètre commun avec DEV-01/02.

Commencer par les prérequis et les P0 de la première vague disponible. Les statuts sont ceux du référentiel ; vérifier les preuves historiques et ne pas modifier main. Aucun test applicatif exécuté par cette spécification.

| ID | Vague | Prérequis | Priorité | Travail / campagne | Critère de réception | Qualification liée | État |
|---|---|---|---|---|---|---|---|
| JP-073 | 2 | G1 | P0 | Schéma versionné des événements, séquences et outbox transactionnelle | Un changement d'état et son événement sont persistés ; aucun événement métier perdu après crash | — | Code 3.1-dev à recetter |
| JP-074 | 2 | G1 | P0 | Instrumenter découverte, analyse offre/CV, adaptation, approbation et dépôt | Une offre fictive produit toutes les étapes avec agent, entité, heure, résultat et preuve ou incertitude | — | Code livré — à recetter |
| JP-075 | 2 | G1 | P0 | Instrumenter mail, réponse recruteur, lecture planning, entretien, proposition, refus | Chaque classification ou action autorisée produit un événement lié au mail ou calendrier source | — | Code livré — à recetter |
| JP-076 | 2 | G1 | P1 | Centre d'activité PC et API paginée par profil | Flux filtrable par agent, type et candidature ; erreurs et pauses visibles | — | Reçu local |
| JP-077 | 2 | G1 | P1 | Préférences par type, mode chaque étape/important/résumé, horaires silencieux | Un événement désactivé pour le push reste visible dans le journal ; horaires respectés | — | Reçu local |
| JP-078 | 2 | G1 | P0 | Synchronisation par curseur, dédoublonnage, reprise et lecture | Réseau intermittent, replay et réinstallation ne perdent ni ne dupliquent les événements accessibles | — | Code 3.1-dev à recetter |
| JP-079 | 2 | G1 | P0 | Confidentialité des alertes, rétention, révocation des tokens | Aucune donnée sensible en push verrouillé par défaut ; appareil révoqué ne reçoit plus de nouveautés | — | Code 3.1-dev à recetter |
| JP-080 | 2 | G1 | P0 | Recette de la chaîne complète et pannes de livraison | Journal et statut exacts même si push refusé, délai fournisseur ou tentative externe non confirmée | — | Préparé 3.1-dev ; validation requise |
| JP-081 | 3 | G2; J | P1 | Socle React Native/TypeScript proposé et navigation accessible | Prototype PC relié à un build Android et iOS en développement ; choix technique validé | — | Code 3.1-dev à recetter |
| JP-082 | 3 | G2; J | P0 | Association QR temporaire et révocation d'appareil | Challenge à usage unique, confirmation PC, sessions révocables ; rejeu refusé | — | Code 3.1-dev à recetter |
| JP-083 | 3 | G2; J | P0 | Canal sécurisé local/distant avec relais optionnel ou VPN | Échanges authentifiés et chiffrés sans exposer l'API locale sur Internet | — | Code 3.1-dev à recetter |
| JP-084 | 3 | G2; J | P0 | Cache mobile protégé, état hors ligne, synchronisation versionnée | App affiche dernière sync, cache privé ; aucune action ancienne exécutée silencieusement | — | Code 3.1-dev à recetter |
| JP-085 | 3 | G2; J | P1 | Tableau de bord, activité, offres, versions CV, candidatures, mails et agenda | Candidat navigue depuis chaque notification vers l'entité accessible et consulte son état | — | Code 3.1-dev à recetter |
| JP-086 | 3 | G2; J | P0 | Centre d'approbations mobile avec contenu exact et contrôle serveur | Candidat peut modifier, refuser ou autoriser ; payload changé ou expiré rejeté | — | Code 3.1-dev à recetter |
| JP-087 | 3 | G2; J | P1 | Push Android FCM et iOS APNs avec permissions et enregistrement des appareils | Tests sur appareils réels : autorisé/refusé, arrière-plan, rotation token et rattrapage du journal | — | Code 3.1-dev à recetter |
| JP-088 | 3 | G2; J | P1 | Builds signés Android/iOS, bêta, publication et guide d'association | Builds installables/testables, confidentialité et parcours de révocation vérifiés ; stores non promis avant validation | — | Préparé 3.1-dev ; validation requise |
| JP-183 | 2 | G1; J | P0 | Reporting — registre normalisé des agents | Projection par profil, identifiant offre/dossier/agent/événement, date, statut, preuve et fraîcheur ; aucune statistique inventée. | — | Ouvert — à implémenter |
| JP-184 | 2 | G1; J | P0 | Indicateurs vérifiables et filtres | Compter offres uniques, analysées, compatibles, écartées, CV préparés, candidatures confirmées vs tentées, entretiens, refus, propositions, erreurs et tâches ; filtres période/métier/agent, rapprochement source. | — | Ouvert — à implémenter |
| JP-185 | 2 | G1; J | P0 | Dialogue écrit multi-tours PC et mobile | Conversation par profil, questions de suivi, clarification d'ambiguïtés, sources et horodatage, historique réglable, récupération après reconnexion. | — | Ouvert — à implémenter |
| JP-186 | 2 | G1; J | P0 | Explications des décisions et anomalies | Restituer critères, score/version, faits manquants, approbation et événement ; distinguer constat, hypothèse, inconnu ; aucune prétention à lire les pensées internes d'un modèle. | — | Ouvert — à implémenter |
| JP-187 | 2 | G1; J | P1 | Rapports à la demande et synthèses périodiques facultatives | Rapport filtrable, export explicite et alertes de blocage/écart, aucune notification non consentie ; accès sans modèle distant. | — | Ouvert — à implémenter |
| JP-188 | 3 | G2; AC/F/K | P0 | Dialogue vocal dans les applications | Appel audio bidirectionnel depuis PC/Android/iOS ; interruption, questions successives, bouton raccrocher et mode texte ; reconnaissance et synthèse locales quand matériel compatible ; aucune écoute permanente. | — | Ouvert — à implémenter |
| JP-189 | 3 | G2; AC/F/K | P1 | Appel téléphonique via numéro optionnel | Adaptateur téléphonie désactivé par défaut ; fournisseur et budget choisis, authentification forte via app appairée, aucun contenu privé avant validation ; refus si identité incertaine ; test de coût et de révocation. | — | Ouvert — à implémenter |
| JP-190 | 3 | G2; AC/F/K | P0 | Confidentialité et budget conversationnels | Audio éphémère par défaut, micro sur consentement, historique configurable, aucun CV/mail brut vers services vocaux ou superviseur ; plafond explicite et repli texte local sans facturation. | — | Ouvert — à implémenter |
| JP-191 | 3 | G2; AC/F/K | P0 | Signalement d'une candidature inadaptée | Repérer l'offre, enregistrer motif et preuves, comparer profil/critères versionnés ; alerter l'utilisateur, marquer l'incident sans modifier un envoi déjà confirmé. | — | Ouvert — à implémenter |
| JP-192 | 3 | G2; AC/F/K | P0 | Confinement et pause de sécurité | Suspendre via orchestrateur les nouvelles actions du workflow concerné si règle de sécurité déclenchée ; conserver tâches et preuves ; réconciliation des opérations incertaines, déblocage explicite selon droits. | — | Ouvert — à implémenter |
| JP-193 | 2 | G1; AC/M/F | P0 | Organisation de réunion d'urgence | Créer incident et ordre du jour ; demander seulement disponibilités à Agenda, proposer créneaux, réserver après accord, éviter doublons et conflits ; réunion interne sans invitation à un recruteur. | — | Ouvert — à implémenter |
| JP-194 | 2 | G1; AC/M/F | P0 | Réunion interactive candidat et agents concernés | Salon texte/vocal PC/mobile, tour de parole par rôle, rapports factuels et propositions ; utilisateur peut questionner, contredire et demander précisions ; agents indisponibles signalés. | — | Ouvert — à implémenter |
| JP-195 | 2 | G1; AC/M/F | P0 | Compte rendu et plan correctif | Décisions, responsable, échéance, statut, preuves et critères de réessai ; approbation de modification de profil/règle/permission, version et rollback ; pas d'auto-attribution de privilège. | — | Ouvert — à implémenter |
| JP-196 | 2 | G1; AC/M/F | P0 | Suivi et reprise après incident | Simuler les règles modifiées sur fixtures et dossiers en attente, invalider anciennes approbations concernées ; reprendre seulement après validation et suivre récidives, notifier bilan. | — | Ouvert — à implémenter |
| JP-197 | 2 | G1; AC/M/F | P0 | Contrat de périmètre obligatoire pour chaque agent | Rôle, intentions permises, sources, outils, lecture/écriture, contexte, quota, refus hors sujet et routage proposé ; validation déterministe avant et après LLM, refus ambigu par défaut, aucun contournement par appel inter-agent. | — | Ouvert — à implémenter |

Remettre une fiche de preuve par JP et une PR ciblée vers dev après revue. Si module ou environnement indisponible : documenter le blocage, sans fausse réception.


## Extension V5.1

- JP-325 (P1) — Guetteur dans app mobile et messagerie : Prévisualisation, validation, opposition, notification et suivi depuis Android/iOS et bureau. État : Ouvert — à implémenter.
