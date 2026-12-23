# Pipeline prédictif JobPilot — première version locale

## Objectif et limites

Prioriser les candidatures d'un utilisateur et estimer si les données suffisent pour préparer un dossier. Le score initial (0–100) n'est pas une probabilité d'embauche : aucun modèle n'a encore été validé sur des résultats réels. La disponibilité d'une annonce est distincte de la stabilité économique de l'entreprise ou du projet. Aucune notation de la santé financière n'est inférée à partir du nom de la société.

```mermaid
flowchart LR
  H[Hunter : offre, critères, date] --> F[Feature pipeline]
  A[Analyst : CV source] --> F
  S[Skills : preuves déclarées liées] --> F
  V[Availability : source vérifiée] --> F
  C[Performance : résultats locaux entreprise] --> F
  F --> M[Score règles ou logistique validée]
  M --> D[Agent candidature : préparer / vérifier / écarter]
  D --> R[Dossier révisable, validation humaine]
  R --> O[Résultat explicite après dépôt]
  O --> L[Entraînement local et validation temporelle]
  L --> M
```

## Extraction et scoring

Version 1 : sept variables normalisées, chacune accompagnée d'un indicateur connu/inconnu. CV source 35 %, compétences liées à des expériences / qualifications obtenues 15 %, critères candidat 20 %, fraîcheur 10 %, contrôle de disponibilité 10 %, description 5 %, historique d'entretiens de cette entreprise 5 %. Les inconnus prennent une valeur technique neutre et réduisent la confiance de données (couverture pondérée ; ce n'est pas un intervalle statistique). L'historique entreprise nécessite cinq résultats explicites antérieurs du même profil, avec lissage ; aucune donnée d'autres candidats n'est exploitée. Les critères non satisfaits, annonces fermées ou déjà déposées ont priorité sur le score.

Décision : préparer si score ≥ 75 et confiance ≥ 65 sans critère inconnu ; vérifier si données insuffisantes ou score intermédiaire ; écarter si score < 45 avec données suffisantes, critères exclus ou annonce indisponible. Le planificateur ordonne les recommandations, masque le bouton de préparation des offres écartées et laisse les utilisateurs gérer manuellement les offres ailleurs dans l'app. Il ne valide ni n'envoie automatiquement le dossier.

## Boucle d'apprentissage (CPU uniquement)

Le score est figé dans la révision du dossier avant dépôt. Le candidat confirme une invitation réelle à un entretien ou un refus explicite avant entretien ; un silence n'est pas une étiquette négative. Une ligne par dossier, retrait possible. Les anciennes candidatures sans snapshot ne sont pas rétro-étiquetées. Les résultats restent déclaratifs.

Le moteur calcule une régression logistique régularisée sur au plus 160 exemples locaux, à partir de 40 exemples dont au moins 10 de chaque classe. Partition temporelle 80/20, deux classes exigées dans chaque partition, score Brier comparé au taux de base ; retour automatique aux règles si le modèle n'améliore pas le taux de base. La validation sur un petit échantillon ne constitue pas une garantie de calibration ou de généralisation. Aucun modèle génératif n'est requis ; pas de GPU ni d'API.

Les caractéristiques sont strictement bornées : pas de nom, âge, sexe, nationalité, adresse ou texte brut dans le vecteur. Le hash de nom de l'entreprise sert uniquement à retrouver le petit historique local et n'est pas une caractéristique d'identité ; le nom n'est pas une preuve d'identité juridique. Les données sont associées au profil, incluses dans l'export privé et la sauvegarde, supprimées avec le profil. Ne jamais les versionner. Un retrait supprime l'exemple d'apprentissage et le modèle est recalculé ; les anciens scores d'audit ne changent pas rétroactivement.

## Interfaces

- Planificateur local : score, décision, couverture des données, explications.
- Révision du dossier : score d'origine, déclaration/retrait du résultat après dépôt.
- GET /api/predictive?jobId=...&profileId=... : prédiction et statut modèle.
- POST /api/applications/:id/outcome : profil, révision, digest, confirmation et outcome (interview, rejected_before_interview, withdraw). La décision est locale, les règles existantes d'approbation et d'envoi demeurent obligatoires.
- Agent prédictif limité à score/modelStatus ; pas de capacité d'envoi, de navigation ou de modification du CV.

## Prochaines étapes

1. Collecteur entreprise sur sources publiques autorisées : identité légale (SIREN), site officiel, secteur, taille, signaux publics datés de recrutement/restructuration. Vérifier la correspondance, provenance, fraîcheur et données absentes ; ne pas inventer ni utiliser de données sensibles. La stabilité économique/projet devra avoir son propre modèle, cible et validation.
2. Versionner le contrat d'événements des autres agents et mesurer désaccords, fraîcheur et provenance. Cette version les réutilise via leurs fonctions métier déterministes, pas via de nouveaux services autonomes.
3. Qualification UI mobile, benchmarks plus réalistes, tests de dérive, courbes de calibration sur données consenties, analyse de biais, validation indépendante et stratégie de conservation. Aucune collecte de données réelles ni entraînement réel n'a été exécuté ici.

## Extension V5.1 — guetteur et signaux entreprise (incrément dev)

Le vecteur V2 (18 valeurs) ajoute disponibilité d'un canal professionnel vérifié et historique agrégé de réponses, avec masques de données manquantes. Fenêtre de 90 jours, minimum cinq résultats observés pour l'historique et lissage. Les données d'identification du recruteur ne deviennent jamais des features. La décision et les approbations restent indépendantes du modèle ; V1 et V2 ne sont pas mélangés à l'entraînement. Les coefficients heuristiques ne sont pas une probabilité validée. Voir [Guetteur](docs/GUETTEUR.md) et lots BE/BG du [cahier des charges](CAHIER_DES_CHARGES_V5.md).
