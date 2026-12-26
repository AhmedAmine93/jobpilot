# Documentation de JobPilot

Un document à jour par sujet. Les fichiers de la dernière partie sont des archives : ils décrivent ce qui était vrai à leur date.

## Utiliser

- [Installer et configurer](../INSTALLATION.md)
- [Mettre à jour et revenir en arrière](MISES_A_JOUR.md)
- [Confidentialité](../PRIVACY.md)
- [Téléphone compagnon](../MOBILE.md), [notifications](../PUSH.md)
- [Candidatures](../APPLICATIONS.md), [entretiens](../INTERVIEW.md), [négociation](../NEGOCIATION.md), [formations](../FORMATION.md)
- [Sources d'offres](../SOURCES_EMPLOI.md), [guetteur](GUETTEUR.md)
- [Moteur local et composants](MOTEUR_LOCAL.md)

## Comprendre et modifier

- [Architecture du serveur](../ARCHITECTURE.md), [interface Angular](../desktop-ui/README.md)
- [Décisions d'architecture](adr/README.md)
- [Contrats figés : schéma, API, événements](contrats/README.md)
- [Salle des agents](SALLE_AGENTS.md), [planificateur prédictif](../PREDICTIVE_PIPELINE.md)
- [Règles pour les agents de développement](../AGENTS.md)
- [Écrans et leur couverture](MATRICE_ECRANS.csv)

## Exploiter

- [Runbooks](RUNBOOKS.md)
- [Sauvegarde et reprise](SAUVEGARDE_REPRISE.md)
- [Journaux](JOURNAUX.md), [journal d'audit](AUDIT.md)
- [Supervision, Docker, Kubernetes et trajectoire cloud](EXPLOITATION_CLOUD.md)

## Sécurité

- [Signaler un défaut](../SECURITY.md)
- [Modèle de menace](MODELE_MENACES.md), [contrôles et leurs tests](MATRICE_CONTROLES.csv)
- [Protection des données](PROTECTION_DES_DONNEES.md), [messagerie et agents](SECURITE_AGENTS_MAIL.md)
- [Analyse statique et alertes](ANALYSE_STATIQUE.md), [dépendances et licences](DEPENDANCES.md)
- [Auto-évaluation ASVS](ASVS_NIVEAU_2.csv), [préparer la validation indépendante](VALIDATION_INDEPENDANTE.md)
- [Revue périodique](REVUE_PERIODIQUE.md)

## Livrer et prouver

- [Intégration continue et livraison](../CI_CD.md)
- [Protection des branches et portes de fusion](PROTECTION_BRANCHES.md)
- [Préparation d'une version](../RELEASE_PREPARATION.md)
- [Résultats par version et par système](RECETTES.csv) : relevé des exécutions GitHub, une ligne par contrôle avec commit, date, commande et lien. Écrit par `node scripts/recette-ci.mjs <commit>`.
- [Dernière recette complète sur un poste](RECETTE_COMPLETE.md) : écrite par `npm run recette`.
- [Rapport des lots](coop/RAPPORT_LOTS_A_E.md), [qualification des 113 tickets V1](coop/QUALIFICATION_V1.md), [registre des tickets](coop/ASSIGNMENTS.csv), [cahier des charges](../CAHIER_DES_CHARGES_V5.md)

## Archives

- [Suivi des tickets](../SUIVI_TICKETS.md), [reste à faire](../RAPPORT_RESTE_A_FAIRE.md), [feuille de route](../ROADMAP.md), [correctifs 3.1](../CORRECTIFS_V3_1_DEV.md)
- [Cahier V4](../CAHIER_DES_CHARGES_V4.md), [plan des agents V5](../PLAN_AGENTS_LOCAUX_V5.md)
- Spécifications : [Career OS](../SPEC_CAREER_OS.md), [mobile](../SPEC_MOBILE_AGENTS.md), [plateforme](../SPEC_PLATEFORME_V5.md), [reporting](../SPEC_REPORTING_AGENT.md)
- [Ancienne note sur les données](../SECURITE_DONNEES.md), [revue Angular de la PR 25](REVUE_ANGULAR_PR25.md), [démarrage à deux agents](COOPERATION_L0_REPORTING.md)
