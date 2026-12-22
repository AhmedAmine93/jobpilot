# JobPilot 2.7.0 — Agent navigateur : lecture HTML et suivi par site

Date : 22 décembre 2026. Lot expérimental sans appel direct aux API de recrutement et sans LLM.

## Changements

- Extraction locale par trois voies : JSON-LD JobPosting, microdonnées HTML JobPosting, ou une fiche visible et explicitement libellée (un titre, une entreprise/employeur, une section description/missions, champs facultatifs de lieu, contrat, salaire, expérience et date ISO). Les fiches ambiguës, les contenus insuffisants et les offres expirées restent écartés. Aucun champ manquant n'est inventé.
- Recherche géographique textuelle améliorée : Île-de-France/IDF, départements et codes postaux franciliens ; reconnaissance indicative de régions et grandes villes françaises pour la recherche France. Les pays explicitement étrangers sont exclus. Pas de géocodage exhaustif ni de rayon de déplacement.
- Pagination via rel=next ou libellé explicite de page suivante ; conserve les critères initiaux, accepte seulement un paramètre numérique de progression connu sur le même chemin et domaine. Une pagination opaque ou ambiguë n'est pas suivie.
- Exploration des fiches de chaque page avant de passer à la suivante ; si une page ultérieure échoue, les résultats compatibles déjà obtenus sont conservés sans nouvelle tentative de contournement. Plafonds existants (deux pages, dix liens/fiches, environ 60 secondes par site) inchangés.
- Compteurs locaux par source : pages lues, liens retenus, fiches ouvertes, offres récupérées, fiches écartées. Indication de pagination, résultat partiel et erreurs ; dernier bilan conservé même si toutes les sources échouent. Un résultat récupéré reste soumis aux filtres, déduplication et sélection d'import existants.
- Journal de navigation par portail : démarrage, fin, résultats partiels, blocage/quotas ou échec. Identifiants de passage communs pour rapprocher les événements d'une recherche. Notifications PC et compagnon mobile HTTPS via le mécanisme existant, respect des préférences ; le push externe reste générique. Aucun texte de page, CV, identifiant de connexion ou mail dans les messages d'activité.

## Vérification

Les nouveaux tests couvrent la lecture via un DOM simulé, l'extraction stricte, la sélection géographique, la pagination sécurisée, les résultats partiels, les événements par portail et les préférences de notification. Le script `npm run test:browser` a été élargi à des pages HTML fictives avec les deux types d'extraction.

Le binaire Chromium n'est toujours pas disponible dans l'environnement de développement. Les sites réels, leurs conditions d'accès, leurs variantes HTML et l'exécution effective du script sur Chromium restent à vérifier. Les trois adaptateurs existants sont toujours expérimentaux et nécessitent une autorisation ; aucun portail supplémentaire n'est annoncé comme fonctionnel.

## Prochain lot proposé

Essais autorisés sur les portails réels, adaptateurs propres à chaque site pour les mises en page non structurées, mode navigateur visible avec intervention manuelle en cas d'accès bloqué, puis préparation de formulaires de candidature. JP-018, JP-019, JP-021, JP-023, JP-024, JP-073 et JP-074 restent ouverts ; aucun ticket complet supplémentaire n'est déclaré reçu.
