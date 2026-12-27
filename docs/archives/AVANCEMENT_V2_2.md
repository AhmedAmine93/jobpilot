# JobPilot 2.2.0 — Interview Coach local

21 décembre 2026 · Branche dev, livraison validée vers main · Installation locale individuelle

## Périmètre livré

- Banque de 34 questions originales : quiz, mises en situation métier et questions RH. Deux types d'exercices pour chacune des 13 familles de métiers, questions techniques complémentaires et questions RH générales.
- Agent Interview Coach interactif, limité aux capacités locales de préparation d'une séance et de correction/retour. Choix déterministe des questions selon l'offre, le métier, les mots-clés et compétences déclarées ; choix des quiz mélangés ; aucune transmission aux IA externes.
- Correction objective des quiz, grille et pistes de relecture pour réponses libres. Pas de score de compétence sur le texte, pas d'invention d'expériences ou de diplômes.
- Séances SQLite versionnées, révisions et reprise, historique par profil, périmètre d'offre et signalement d'obsolescence, retours immédiats, bilan de quiz et révisions prioritaires ; rappels dédupliqués. Backup privé enrichi.
- Écran PC, accès depuis l'annonce, journal et alertes ; compagnon PWA avec permission distincte et progression de la séance associée. Pas d'envoi ni de modification de profil à partir de ces routes.
- Nouveau guide [INTERVIEW.md](../../INTERVIEW.md). Graphify facultatif pour le développement ; utiliser ses résultats seulement si le commit est à jour.

## Backlog consolidé

Les 4 tickets reçus local/prototype (JP-076, JP-089, JP-091, JP-093) et les 46 partiels précédents restent. JP-054 et JP-055 passent à **partiel** (exercices textuels originaux, correction, préparation RH/technique, révision et suivi ; restent la profondeur pédagogique et les scénarios de simulation avancés, la voix facultative, la validation réelle et l'intégration plus complète aux formations).

**112 tickets : 4 reçus, 108 ouverts dont 48 partiels (60 autres ouverts).**

## Recette et limites

89 tests automatisés (81 existants + 8 nouveaux), scénarios PC et compagnon étendus et tests API HTTPS. Les questions et corrections sont des exercices et repères, pas des certifications ni des prédictions de recrutement. Aucun appel IA, aucun appareil physique testé, aucune donnée privée réelle incluse dans le code. Catalogue initial borné ; les réponses libres ne sont ni diagnostiquées sémantiquement ni notées. Le backlog reste un plan de livraison, pas un pourcentage d'avancement de fonctionnalités.

## Priorités suivantes

1. JP-056 : comparaison des offres reçues et préparation de négociation selon les critères du candidat, sans accepter ni envoyer automatiquement.
2. Connecteurs externes autorisés et automatisation assistée des candidatures, pièces complémentaires et preuve.
3. Recette réelle, builds Android/iOS, isolation plus forte, installation et benchmarks matériels.
