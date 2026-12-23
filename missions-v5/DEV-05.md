# Mission DEV-05 — Mail, réponses et calendrier

**8 tickets · lots F · 23 décembre 2026**

Lire [plan agents](../PLAN_AGENTS_LOCAUX_V5.md), [cahier des charges](../CAHIER_DES_CHARGES_V5.md) et [AGENTS.md](../AGENTS.md). 

Zone proposée : lib/mail-accounts.mjs, lib/mail-providers.mjs, lib/outlook.mjs, lib/replies.mjs, lib/calendar.mjs, lib/availability-schedule.mjs.

Livrables : connecteurs OAuth/IMAP/SMTP autorisés, états et consentement.

Commencer par les prérequis et les P0 de la première vague disponible. Les statuts sont ceux du référentiel ; vérifier les preuves historiques et ne pas modifier main. Aucun test applicatif exécuté par cette spécification.

| ID | Vague | Prérequis | Priorité | Travail / campagne | Critère de réception | Qualification liée | État |
|---|---|---|---|---|---|---|---|
| JP-041 | 2 | G1 | P0 | Recette Gmail OAuth, Microsoft Graph et IMAP sur comptes de test | Autorisation, refus, expiration, réautorisation, révocation et erreurs testés | — | Préparé 3.1-dev ; validation requise |
| JP-042 | 2 | G1 | P1 | Synchronisation incrémentale, pagination, identifiants stables, pièces sélectionnées | Absence de doublons et reprise depuis un curseur lors d'interruption | — | Code 3.1-dev à recetter |
| JP-043 | 2 | G1 | P1 | Multi-comptes par fournisseur et configuration IMAP/SMTP adaptée | Isolation par compte, sélection de l'identité d'envoi et compatibilité documentée | — | Code 3.1-dev à recetter |
| JP-044 | 2 | G1 | P1 | Envoi Gmail API et SMTP TLS quand autorisés | Consentement séparé, destinataire contrôlé, pièce choisie, résultat traçable | — | Code 3.1-dev à recetter |
| JP-045 | 2 | G1 | P1 | Rapprochement des threads, accusés, demandes, refus et offres | Détection des associations ambiguës, confirmation, correction réversible | — | Code livré — à recetter |
| JP-046 | 2 | G1 | P1 | Agent de relance et réponse : délais, ton, messages, historique | Brouillon au bon moment ; aucune relance automatique non autorisée | — | Code livré — à recetter |
| JP-047 | 2 | G1 | P1 | Calendrier et rappels locaux : entretiens, exercices, deadlines, créneaux | Échéances synchronisées si autorisées, fuseau horaire et notifications fiables | — | Code livré — à recetter |
| JP-048 | 2 | G1 | P1 | Dashboard de conversion, délais, motifs déclarés et tendances | Mesures par canal/profil, effectifs et limites statistiques visibles | — | Reçu local |

Remettre une fiche de preuve par JP et une PR ciblée vers dev après revue. Si module ou environnement indisponible : documenter le blocage, sans fausse réception.


## Extension V5.1

- JP-322 (P0) — Envoi mail approuvé : Gmail/Outlook/SMTP, intention expirable, preuve d'acceptation, idempotence, refus hors profil. État : Ouvert — à recetter.
- JP-324 (P1) — Rapprochement des réponses : Correspondance vérifiée avec contact et dossier, réponse/refus/absence distincts, correction humaine. État : Ouvert — à implémenter.
