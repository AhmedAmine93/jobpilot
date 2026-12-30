# Documentation de JobPilot

Un document à jour par sujet. Les archives, en bas, décrivent ce qui était vrai à leur date.

## Utiliser

- [Installer, mettre à jour, désinstaller](../INSTALLATION.md)
- [Manuel de l'utilisateur](MANUEL_UTILISATEUR.md)
- [Relier une messagerie, un agenda, des sources](CONNEXIONS.md)
- [IA locale](IA_LOCALE.md)
- [Android et iOS](ANDROID_IOS.md)
- [Sauvegarder et restaurer](SAUVEGARDE_REPRISE.md)
- [Protéger tes données](GUIDE_SECURITE.md), [confidentialité](../PRIVACY.md)
- En détail : [candidatures](../APPLICATIONS.md), [entretiens](../INTERVIEW.md), [négociation](../NEGOCIATION.md), [formations](../FORMATION.md), [guetteur](GUETTEUR.md), [sources d'offres](../SOURCES_EMPLOI.md)

## Comprendre et modifier

- [Schémas](SCHEMAS.md), [architecture du serveur](../ARCHITECTURE.md), [interface Angular](../desktop-ui/README.md)
- [Décisions d'architecture](adr/README.md)
- [API locale](API.md), [contrats figés : schéma, API, événements](contrats/README.md)
- [Moteur local et composants](MOTEUR_LOCAL.md), [salle des agents](SALLE_AGENTS.md), [planificateur prédictif](../PREDICTIVE_PIPELINE.md)
- [Compagnon mobile, protocole](../MOBILE.md), [notifications du navigateur](../PUSH.md)
- [Règles pour les agents de développement](../AGENTS.md)

## Exploiter

- [Superviser les agents, les arrêter, reprendre](SUPERVISION_AGENTS.md)
- [Runbooks](RUNBOOKS.md)
- [Mettre à jour et revenir en arrière](MISES_A_JOUR.md)
- [Journaux](JOURNAUX.md), [journal d'audit](AUDIT.md)
- [Supervision, PM2, Docker, Kubernetes](EXPLOITATION_CLOUD.md)

## Sécurité

- [Signaler un défaut](../SECURITY.md)
- [Modèle de menace](MODELE_MENACES.md), [contrôles et leurs tests](MATRICE_CONTROLES.csv)
- [Protection des données](PROTECTION_DES_DONNEES.md), [messagerie et agents](SECURITE_AGENTS_MAIL.md), [permissions par rôle et par système](MATRICE_PERMISSIONS_AGENTS.md)
- [Analyse statique et alertes](ANALYSE_STATIQUE.md), [dépendances et licences](DEPENDANCES.md)
- [Auto-évaluation ASVS](ASVS_NIVEAU_2.csv), [risques résiduels et validation indépendante](VALIDATION_INDEPENDANTE.md)
- [Revue périodique](REVUE_PERIODIQUE.md)

## Livrer et prouver

- **[Lot final avant réception](coop/RAPPORT_LOT15_RECEPTION.md)**, [ses tickets](coop/TICKETS_LOT15.csv)
- [Durcissement des agents](coop/RAPPORT_DURCISSEMENT_V1.md), [grille de livraison V1](coop/GRILLE_LIVRAISON_V1.md)
- [Rapport de livraison V1](coop/RAPPORT_LIVRAISON_V1.md), [rapport de stabilisation](coop/RAPPORT_STABILISATION_V1.md), [ce qu'Ahmed doit faire](CHECKLIST_AHMED.md)
- [Notes de version, brouillon](NOTES_VERSION_V1.md), [signer et publier](MISES_A_JOUR.md)
- [Intégration continue](../CI_CD.md), [protection des branches](PROTECTION_BRANCHES.md)
- [Recette de l'interface](RECETTE_INTERFACE.md), [écrans et leur couverture](MATRICE_ECRANS.csv)
- [Dernière recette complète sur un poste](RECETTE_COMPLETE.md) : écrite par `npm run recette`
- [Résultats par version et par système](RECETTES.csv) : relevé des exécutions GitHub, écrit par `node scripts/recette-ci.mjs <commit>`
- [Registre des tickets](coop/ASSIGNMENTS.csv), [référentiel de coopération](coop/CLAIMS.md), [cahier des charges](../CAHIER_DES_CHARGES_V5.md), [plan de travail](../PLAN_AGENTS_LOCAUX_V5.md)
- [Qualification des 113 tickets](coop/QUALIFICATION_V1.md), [rapport des lots A à E](coop/RAPPORT_LOTS_A_E.md)

## Archives

Journaux de développement et anciennes spécifications : [docs/archives](archives/). Ils ne sont plus tenus à jour.
