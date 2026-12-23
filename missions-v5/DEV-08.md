# Mission DEV-08 — Marché, mémoire, stratégie, reconversion

**10 tickets · lots AI AJ · 23 décembre 2026**

Lire [plan agents](../PLAN_AGENTS_LOCAUX_V5.md), [cahier des charges](../CAHIER_DES_CHARGES_V5.md) et [AGENTS.md](../AGENTS.md). 

Zone proposée : lib/pilotage.mjs, lib/watch.mjs, lib/watch-presets.mjs ; nouveaux modules career-memory/market/strategy proposés.

Livrables : journal sourcé, qualité indépendante et graphe local.

Commencer par les prérequis et les P0 de la première vague disponible. Les statuts sont ceux du référentiel ; vérifier les preuves historiques et ne pas modifier main. Aucun test applicatif exécuté par cette spécification.

| ID | Vague | Prérequis | Priorité | Travail / campagne | Critère de réception | Qualification liée | État |
|---|---|---|---|---|---|---|---|
| JP-213 | 3 | G2; C/E/J | P1 | Agent Marché — observations du recrutement | Agrégats d'annonces autorisées par métier, zone, expérience, compétence, date et salaire connu ; couverture, fraîcheur et biais visibles ; aucune promesse de pénurie fondée sur échantillon incomplet. | — | Ouvert — à implémenter |
| JP-214 | 3 | G2; C/E/J | P1 | Agent Stratégie — diagnostic de l'entonnoir | Mesurer découverte → qualification → candidature confirmée → réponse → entretien → offre ; délais et faibles échantillons visibles, hypothèses séparées des faits. | — | Ouvert — à implémenter |
| JP-215 | 3 | G2; C/E/J | P1 | Expérimentation contrôlée de stratégie | Proposer variantes de cible, mots-clés, CV et canaux ; consentement, version, comparaison à périmètre équivalent, arrêt/rollback et aucun spam ni objectif de volume au détriment des critères. | — | Ouvert — à implémenter |
| JP-216 | 3 | G2; C/E/J | P0 | Agent Qualité — contrôle indépendant des dossiers | Vérifier adéquation, faits, CV, destination, duplication et preuves avant acte externe ; anomalie critique bloque le workflow via contrôle déterministe ; pas d'auto-approbation. | — | Ouvert — à implémenter |
| JP-217 | 3 | G2; C/E/J | P0 | Collaboration et arbitrage multi-agents | Échanges structurés de preuves et propositions, rôles séparés, désaccord et incertitude remontés à Reporting, quotas anti-boucle, candidat arbitre ; pas de transfert de privilèges. | — | Ouvert — à implémenter |
| JP-218 | 3 | G2; L/Q/G | P0 | Mémoire de carrière privée et contrôlable | Données versionnées et sourcées : compétences, expériences, diplômes, CV, candidatures, entretiens, retours, décisions et préférences ; lecture/effacement/export par profil et rétention. | — | Ouvert — à implémenter |
| JP-219 | 3 | G2; L/Q/G | P1 | Recherche RAG locale et index de preuves | Indexer uniquement sources autorisées, filtrer profil avant récupération, liens et dates, réindexation/suppression cohérentes ; moteur de recherche déterministe sans modèle. | — | Ouvert — à implémenter |
| JP-220 | 3 | G2; L/Q/G | P1 | Graphe de compétences et métiers | Relations compétence/niveau/preuve/expérience/métier/formation ; distinguer liens attestés, inférés et manquants ; corrections possibles sans écraser historique. | — | Ouvert — à implémenter |
| JP-221 | 3 | G2; L/Q/G | P1 | Moteur de passerelles et reconversion | Métier actuel → métiers voisins, compétences transférables, écarts indispensables, formation estimée, budget/temps et préférences ; s'appuyer sur observations datées, aucune garantie d'emploi. | — | Ouvert — à implémenter |
| JP-222 | 3 | G2; L/Q/G | P1 | Agent Formateur — parcours personnalisés | Leçons, TP, quiz, révision, projets et suivi des certifications ; sources et prérequis, gratuit/payant distingués, pas d'achat ni inscription sans accord ; pédagogie adaptée au niveau. | — | Ouvert — à implémenter |

Remettre une fiche de preuve par JP et une PR ciblée vers dev après revue. Si module ou environnement indisponible : documenter le blocage, sans fausse réception.


## Extension V5.1

- JP-327 (P1) — Signaux professionnels agrégés : Disponibilité canal, résultats observés entreprise, minimum échantillon, récence et inconnues; pas de scoring de personne. État : Ouvert — à recetter.
- JP-328 (P0) — Training et validation temporelle : Split par temps et entreprise, pas de fuite des résultats, baseline, calibration, métriques et échantillon minimum. État : Ouvert — à implémenter.
- JP-329 (P1) — Monitoring dérive et registre des modèles : Versions, distributions, qualité/calibration, métriques par famille de poste, rollback et aucun apprentissage croisé implicite. État : Ouvert — à implémenter.
