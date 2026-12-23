# Mission DEV-09 — Réseau et carrière après recrutement

**10 tickets · lots AK AL · 23 décembre 2026**

Lire [plan agents](../PLAN_AGENTS_LOCAUX_V5.md), [cahier des charges](../CAHIER_DES_CHARGES_V5.md) et [AGENTS.md](../AGENTS.md). 

Zone proposée : lib/negotiation.mjs, public/negotiation-pages.mjs, public/career-pages.mjs ; nouveaux modules networking/onboarding-carrière.

Livrables : contacts licites, prospection, réputation, négociation et suivi.

Commencer par les prérequis et les P0 de la première vague disponible. Les statuts sont ceux du référentiel ; vérifier les preuves historiques et ne pas modifier main. Aucun test applicatif exécuté par cette spécification.

| ID | Vague | Prérequis | Priorité | Travail / campagne | Critère de réception | Qualification liée | État |
|---|---|---|---|---|---|---|---|
| JP-223 | 4 | G3; C/E | P1 | Agent Networking — contacts pertinents | Identifier contacts professionnels depuis sources licites et autorisées, contexte, relation et provenance ; pas de collecte de données privées ni d'envoi automatique ; suppression et refus de contact. | — | Ouvert — à implémenter |
| JP-224 | 4 | G3; C/E | P1 | Agent Prospection — candidature spontanée | Identifier entreprises et pages carrières pertinentes, préparer message et CV adapté, limitation de fréquence, contrôle de doublon et validation individuelle avant tout envoi. | — | Ouvert — à implémenter |
| JP-225 | 4 | G3; C/E | P1 | Agent Réputation — LinkedIn et portfolio | Audit du profil et des preuves publiques/consenties, recommandations de titres, résumé, projets et GitHub ; brouillons uniquement, publication/modification après consentement explicite. | — | Ouvert — à implémenter |
| JP-226 | 4 | G3; C/E | P1 | Veille employeurs et dossiers de recherche | Entreprises cibles, actualités et sources datées, notes privées et suivi ; différencier information confirmée et inconnue ; liens vers sources licites. | — | Ouvert — à implémenter |
| JP-227 | 4 | G3; C/E | P1 | Suivi relationnel et relances | Historique de contacts, rappels, réponses et refus, statuts exacts, pas de harcèlement ni relance après opposition ; consentement pour acte externe. | — | Ouvert — à implémenter |
| JP-228 | 4 | G3; F/G/AH | P1 | Agent Négociation — comparaison documentée | Comparer propositions reçues et critères : salaire, contrat, avantages, trajet, télétravail, horaires, incertitudes ; montant brut/net distinct ; aucune acceptation automatique. | — | Ouvert — à implémenter |
| JP-229 | 4 | G3; F/G/AH | P1 | Simulateur de négociation écrite et orale | Mises en situation, objections et contre-propositions, justification par faits, préférence et plancher choisis ; brouillon de réponse à approuver séparément. | — | Ouvert — à implémenter |
| JP-230 | 4 | G3; F/G/AH | P1 | Agent Onboarding — démarrage du poste | Plan 30/60/90 jours ajustable, compétences à acquérir, questions à poser, objectifs et bilans ; aucune collecte/partage de documents internes sans autorisation. | — | Ouvert — à implémenter |
| JP-231 | 4 | G3; F/G/AH | P1 | Mode évolution professionnelle | Objectifs long terme, compétences acquises et bibliothèque de réalisations validées, formations et mobilité choisies ; séparer recherche active et évolution en emploi. | — | Ouvert — à implémenter |
| JP-232 | 4 | G3; F/G/AH | P1 | Bilan de carrière périodique optionnel | Rapport de progrès, compétences, entretiens, actions en cours et recommandations ; périodicité choisie, possibilité d'arrêt, aucun envoi à un employeur. | — | Ouvert — à implémenter |

Remettre une fiche de preuve par JP et une PR ciblée vers dev après revue. Si module ou environnement indisponible : documenter le blocage, sans fausse réception.


## Extension V5.1

- JP-319 (P1) — Carnet professionnel par profil : Source vérifiable, entreprise, poste, canal, date, confiance, dédoublonnage; édition/export/purge. État : Ouvert — à recetter.
- JP-320 (P0) — Opposition et limitation de contact : Vérification, blocage durable, révocation, plafonds par profil et canal, pas de réessai incertain. État : Ouvert — à recetter.
- JP-323 (P1) — Messagerie sociale et téléphone : Brouillons et canal manuel par défaut; intégration officielle seulement si permise, approbation par contact, aucune automatisation de masse. État : Ouvert — à implémenter.
