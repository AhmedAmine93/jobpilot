# Mission DEV-12 — Plugins, communauté et documentation

**10 tickets · lots AN AV · 23 décembre 2026**

Lire [plan agents](../PLAN_AGENTS_LOCAUX_V5.md), [cahier des charges](../CAHIER_DES_CHARGES_V5.md) et [AGENTS.md](../AGENTS.md). 

Zone proposée : nouveaux modules plugins proposés, documentation développeur et exemples ; UI dédiée.

Livrables : SDK et provenance, licences, contrib, catalogue ; contrôle DEV-02.

Commencer par les prérequis et les P0 de la première vague disponible. Les statuts sont ceux du référentiel ; vérifier les preuves historiques et ne pas modifier main. Aucun test applicatif exécuté par cette spécification.

| ID | Vague | Prérequis | Priorité | Travail / campagne | Critère de réception | Qualification liée | État |
|---|---|---|---|---|---|---|---|
| JP-238 | 4 | G3; P/R/M | P0 | SDK de plugins et contrats versionnés | Types recherche, IA, mail, CV, formation, stockage, notification et agent ; manifest de capacités, schémas, compatibilité, fixtures, documentation de migration ; droits refus par défaut. | — | Ouvert — à implémenter |
| JP-239 | 4 | G3; P/R/M | P0 | Isolation, intégrité et consentement plugins | Paquets signés ou provenance vérifiée, versions épinglées, processus isolé, quotas/egress, affichage permissions et révocation/rollback ; aucun code non fiable dans processus privilégié. | — | Ouvert — à implémenter |
| JP-240 | 4 | G3; P/R/M | P1 | Catalogue et exemples de référence | Plugins d'exemple hors ligne, procédure installation/validation/suppression et contribution ; aucun accès fournisseur réel sans configuration explicite, licence propriétaire du projet à décider. | — | Ouvert — à implémenter |
| JP-241 | 4 | G3; P/R/M | P1 | Langues, accessibilité et localisation | FR initial, EN et autres langues extensibles ; fuseaux/dates/devises, navigation clavier, lecteur d'écran, contrastes, sous-titres/transcriptions et tests Android/iOS. | — | Ouvert — à implémenter |
| JP-242 | 4 | G3; P/R/M | P1 | Packaging local et modes avancés | Installation standard sans PostgreSQL/Redis/Docker, guide choix moteur et plugin, import/export/migration ; services distribués facultatifs ; aucun changement de visibilité/licence sans décision. | — | Ouvert — à implémenter |
| JP-278 | 4 | G3; AN/AS/AT | P1 | Catalogue communautaire de modèles | Agents, workflows, CV vierges, packs d'entretien, exercices, formations et profils PC ; import local de manifestes assainis, contenu sous licence compatible. | — | Ouvert — à implémenter |
| JP-279 | 4 | G3; AN/AS/AT | P0 | Contrôle des partages et téléchargements | Inspecter secrets/PII, signatures/provenance, permissions, artefacts et licences, revue avant publication/import ; interdiction des données réelles et code non approuvé. | — | Ouvert — à implémenter |
| JP-280 | 4 | G3; AN/AS/AT | P2 | Marketplace facultative | Catalogue distant éventuel, métadonnées et notation modérée, retrait des contenus ; pas d'achat ni service cloud obligatoire ; gouvernance à valider avant ouverture. | — | Ouvert — à implémenter |
| JP-281 | 4 | G3; AN/AS/AT | P1 | Contribution et support communautaire | Guide contribution, templates issue/PR, code de conduite, signalement vulnérabilités privé, modèle de contribution sans données sensibles ; validation de licence propriétaire. | — | Ouvert — à implémenter |
| JP-282 | 4 | G3; AN/AS/AT | P1 | Documentation de bout en bout | Guide débutant et avancé, développeur, API/contrats, guide plugins, démo et limitations, FAQ/diagnostic et procédure mises à jour/rollback. | — | Ouvert — à implémenter |

Remettre une fiche de preuve par JP et une PR ciblée vers dev après revue. Si module ou environnement indisponible : documenter le blocage, sans fausse réception.
