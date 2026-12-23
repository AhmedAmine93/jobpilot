# Mission DEV-07 — Interview Lab et formation

**18 tickets · lots G AG AH · 23 décembre 2026**

Lire [plan agents](../PLAN_AGENTS_LOCAUX_V5.md), [cahier des charges](../CAHIER_DES_CHARGES_V5.md) et [AGENTS.md](../AGENTS.md). 

Zone proposée : lib/interview-bank.mjs, lib/interview.mjs, lib/learning.mjs, lib/certifications.mjs, lib/cert-catalog.mjs, public/interview-pages.mjs, public/learning-pages.mjs.

Livrables : packs RH/technique, exercices, progression, certifs ; négociation historique coordonnée DEV-09.

Commencer par les prérequis et les P0 de la première vague disponible. Les statuts sont ceux du référentiel ; vérifier les preuves historiques et ne pas modifier main. Aucun test applicatif exécuté par cette spécification.

| ID | Vague | Prérequis | Priorité | Travail / campagne | Critère de réception | Qualification liée | État |
|---|---|---|---|---|---|---|---|
| JP-049 | 2 | G1; D/F/L contrats | P1 | Catalogue multi-domaines, organismes et URL officielles vérifiées | Fiches actualisées, critères d'accès, statut certification vs attestation clair | — | Code 3.1-dev à recetter |
| JP-050 | 2 | G1; D/F/L contrats | P1 | Import des certifications obtenues et preuve facultative | Certification déclarée/obtenue distincte de certification recommandée | — | Code livré — à recetter |
| JP-051 | 2 | G1; D/F/L contrats | P1 | Analyse des écarts sur plusieurs annonces similaires, fréquence et importance | Correspondances explicables, éviter de recommander une formation inutile à partir d'une seule annonce | — | Reçu local |
| JP-052 | 2 | G1; D/F/L contrats | P1 | Comparateur des certifications : coût, modalités, prérequis, temps estimé | Prix datés, variable ou inconnu si non vérifiable, filtres gratuits et payants | — | Reçu local |
| JP-053 | 2 | G1; D/F/L contrats | P1 | Agent Learning Planner : plan de progression et ressources | Parcours organisé par compétence, disponibilité, budget et échéances | — | Reçu local |
| JP-054 | 2 | G1; D/F/L contrats | P1 | Exercices, quiz originaux, corrections et révisions | Progression mesurable, pas de reproduction d'examens propriétaires | — | Reçu local |
| JP-055 | 2 | G1; D/F/L contrats | P1 | Agent Interview Coach : questions RH/techniques, simulation, feedback | Questions ciblées, critères d'évaluation et plan d'amélioration | — | Reçu local |
| JP-056 | 2 | G1; D/F/L contrats | P1 | Préparation de négociation et comparaison d'offres reçues (partiel v2.3) | Conditions de travail, rémunération, avantages et incertitudes distingués, choix laissé à l'utilisateur | — | Reçu local |
| JP-203 | 2 | G1; D/G/L | P1 | Dossier de préparation lié à l'entretien | Compiler offre, CV réellement envoyé, entreprise et exigences sourcées, questions probables, écarts et échéance ; informations absentes signalées, aucune affirmation inventée. | — | Ouvert — à implémenter |
| JP-204 | 2 | G1; D/G/L | P1 | Générateur de scénarios RH, métier et technique | Modes RH, motivation, comportemental STAR, métier, technique et mixte ; niveau junior/intermédiaire/senior, temps, difficulté, langue sélectionnables ; questions issues des exigences et faits réels. | — | Ouvert — à implémenter |
| JP-205 | 2 | G1; D/G/L | P1 | Simulation adaptative et relances | Questions successives, relancer selon réponse, demander exemple concret, changer de difficulté dans les limites choisies ; mode entraînement avec indices et mode examen sans aide. | — | Ouvert — à implémenter |
| JP-206 | 2 | G1; D/G/L | P1 | Banques d'exercices métier et technique | Support N2/N3, SQL/DBA, QA/test, DevOps, développement, data, réseau, cyber défensive et autres métiers via packs ; jeux synthétiques, solutions et barèmes versionnés ; pas d'action sur systèmes tiers. | — | Ouvert — à implémenter |
| JP-207 | 2 | G1; D/G/L | P1 | Exercices pratiques en environnement isolé | SQL sur base de démo, code et tests sur fixtures dans sandbox sans réseau ni secrets, quotas CPU/mémoire/temps, reset ; alternatif manuel si sandbox indisponible. | — | Ouvert — à implémenter |
| JP-208 | 3 | G2; AG/AD | P1 | Entretien blanc immersif texte et audio | Interlocuteur RH/technique simulé, tour de parole, interruption, relances et minuterie facultative, PC/Android/iOS ; réutiliser voix privée JP-188/190, repli texte local. | — | Ouvert — à implémenter |
| JP-209 | 3 | G2; AG/AD | P1 | Feedback et grille d'évaluation explicables | Exactitude technique, structure, clarté, pertinence, exemples et couverture ; correction avec sources/exemples, incertitude et distinction entre faits et appréciation ; aucune inférence émotion/personnalité, accent ou jugement discriminatoire. | — | Ouvert — à implémenter |
| JP-210 | 3 | G2; AG/AD | P1 | Analyse de réponse et amélioration des formulations | Transcription corrigeable, réponses alternatives fidèles aux acquis, exercices de reformulation, détection des zones non démontrées ; jamais d'invention d'expérience. | — | Ouvert — à implémenter |
| JP-211 | 3 | G2; AG/AD | P1 | Plan d'entraînement et répétition espacée | Lacunes → exercices ciblés, révisions et simulations ultérieures ; objectifs mesurables, historique privé, progression comparable à difficulté égale ; planning via autorisation Agenda. | — | Ouvert — à implémenter |
| JP-212 | 3 | G2; AG/AD | P1 | Préparation avant et bilan après entretien réel | Brief et questions à poser, rappel, notes saisies volontairement, retour recruteur et plan d'amélioration ; pas d'écoute/coach caché pendant un entretien réel, pas d'enregistrement tiers sans accord. | — | Ouvert — à implémenter |

Remettre une fiche de preuve par JP et une PR ciblée vers dev après revue. Si module ou environnement indisponible : documenter le blocage, sans fausse réception.
