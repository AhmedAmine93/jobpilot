# Recette de l'interface (JPC-014)

Interface Angular sous `/app/`, comparée à la maquette de référence « Aurora Glass » (branche `ihm-demo`, commit `346bb8e`). Relevé du 26 décembre 2026.

## Ce qui a été fait

- 28 écrans de la maquette et 38 écrans Angular capturés en clair et en sombre, en 1 280 px et en 390 px, soit 264 images regardées côte à côte.
- Plus de 95 étapes automatiques dans un vrai navigateur : `npm run test:desktop`. Chaque action est vérifiée sur le serveur.
- Règles WCAG A et AA vérifiables par un outil : 38 écrans, deux thèmes, aucun défaut grave (`axe-core`).
- Largeurs de 390, 820 et 1 100 px : aucun débordement.

Cela ne remplace **ni un vrai téléphone, ni un lecteur d'écran, ni ton avis**. Ces trois points restent ouverts plus bas.

## Défauts trouvés et corrigés

| Défaut | Où | Correction gardée par |
|---|---|---|
| Salle des agents en clair au milieu du thème sombre | PC et compagnon | « thème sombre : la salle des agents et les pastilles suivent » |
| Pastilles d'icône blanches en sombre | Tous les écrans à compteurs | même essai |
| Bouton de recherche sur deux lignes quand le titre est long | Six écrans à 1 280 px | « barre du haut et menu » |
| Entrée du menu cachée après un lien direct ou un rechargement | 20 écrans du bas du menu | « barre du haut et menu » |
| Titre coupé sans « … » | Téléphone | capture |
| État de connexion étiré sur toute la carte | Extensions | capture |

## Maquette et application

| Écran de la maquette | Écran de l'application | Écart |
|---|---|---|
| Tableau de bord | Tableau de bord, Centre de pilotage | — |
| Reporting IA | Reporting IA | — |
| Équipe d'agents | Agents IA, Commandement, File des agents | Créer un agent : V3 |
| Activité et alertes | Activité, Notifications | — |
| Offres | Offres, Veille | — |
| Candidatures | Candidatures, Parcours de candidature, Incidents | — |
| Atelier CV | CV et documents, Atelier carrière | — |
| Messagerie | Messagerie, Réponses, Comptes mail | — |
| Agenda | Disponibilités, Relances et entretiens | — |
| Profil et compétences | Profil professionnel | — |
| Interview Lab | Interview Coach, Préparer un entretien | Entretien à la voix : V2 |
| Formations et certifications | Certifications | — |
| Marché et stratégie | Reporting et Centre de pilotage pour les taux réels | Agents Marché et Stratégie : V2 (JP-213, JP-214) |
| Réseau et négociation | Propositions, Carnet recruteurs | — |
| Agent Studio | Configuration | Création d'agents : V3 |
| Workflows | Parcours de candidature | Éditeur de workflows : V3 (JP-271) |
| Simulation Lab | Incidents, simulation avant reprise | Laboratoire complet : V3 (JP-274) |
| Extensions | Extensions | Magasin d'extensions : V3 |
| Sécurité et audit | Sécurité, Assistance | — |
| Configuration | Configuration, Paramètres, Moteur local | — |
| Compagnon mobile | Compagnon mobile, Workers privés | — |
| Guetteur, carnet, salle, messagerie des agents, support | Mêmes noms | — |
| Pipeline prédictif | Panneau de priorité dans Candidatures | Pas d'écran séparé |
| Infrastructure cloud | [Documentation d'exploitation](EXPLOITATION_CLOUD.md) | Pas d'écran : cible V3 (JP-338) |

La maquette affiche des chiffres inventés. L'application n'affiche que des chiffres calculés ; un écran vide dit pourquoi il est vide.

## Contrôles par famille

| Famille | Vérifié |
|---|---|
| Navigation | 38 écrans, ancien lien `#settings`, retour arrière, recherche d'écran, Ctrl+K, clavier seul |
| Fenêtres | Focus gardé dedans, Échap, retour du focus, fermeture en changeant d'écran |
| Formulaires | Saisie gardée en cas de refus, message du serveur affiché, sortie avec une saisie en cours confirmée |
| Conflits | Deux onglets, deux profils : rien n'est écrasé |
| Pannes | Serveur coupé : lecture réessayée, écriture jamais rejouée |
| Confidentialité | Aucune donnée du candidat dans le stockage du navigateur |
| Refus | Mot de passe demandé, mode support, quota atteint |

Détail par écran, avec les routes appelées et les confirmations : [MATRICE_ECRANS.csv](MATRICE_ECRANS.csv).

## Recette à faire par Ahmed

### Sur le PC, dix minutes

1. `npm run demo`, puis ouvre http://localhost:4380/app/.
2. Parcours les cinq groupes du menu. Bascule le thème sur trois écrans.
3. Ouvre une offre, prépare un dossier, valide-le.
4. Dis ce qui ne ressemble pas à ce que tu voulais. C'est ton accord qui permet de retirer l'ancienne interface.

### Sur un vrai téléphone

Installation et association : [ANDROID_IOS.md](ANDROID_IOS.md). Remplis une colonne par appareil.

| Contrôle | Attendu | Android | iPhone |
|---|---|---|---|
| Modèle et version du système | noter | | |
| Association par code à 6 chiffres | acceptée une seule fois | | |
| Accueil, offres, candidatures, messages, agenda | lisibles sans zoom, rien ne dépasse | | |
| Texte du système à 200 % | tout reste atteignable | | |
| Rotation de l'écran | la saisie reste | | |
| Thème sombre | tout est lisible | | |
| Mode avion | dernières données datées, aucune action envoyée | | |
| Retour du réseau | reprise sans doublon | | |
| TalkBack ou VoiceOver | chaque bouton a un nom, l'ordre est logique | | |
| Révocation depuis le PC | le téléphone est déconnecté | | |

### Avec un lecteur d'écran sur le PC

NVDA (Windows, gratuit) ou VoiceOver (macOS) : ouvrir une offre, préparer un dossier, corriger une erreur de formulaire. Attendu : le titre de l'écran est annoncé, chaque champ a un nom, l'erreur est lue.
