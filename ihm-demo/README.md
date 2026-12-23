# JobPilot V5.1 — Aurora Glass · démonstration IHM

Deux fichiers HTML autonomes (sans réseau, CDN, installation, API, données réelles ni appels IA) :
- [index.html](index.html) : bureau, navigation latérale et recherche d'écran.
- [mobile.html](mobile.html) : compagnon smartphone, barre flottante Accueil / Offres / Agents / Chat / Plus ; menu donnant accès aux mêmes 28 écrans.

Télécharger les deux HTML dans le même dossier puis ouvrir celui de son choix. Ils se consultent également indépendamment. Depuis le dossier, `python -m http.server 8000` permet de les ouvrir sur http://localhost:8000/index.html et http://localhost:8000/mobile.html.

Direction visuelle originale Aurora Glass : surfaces translucides, flou et reflets subtils, arrière-plan chromatique, cartes arrondies, avatars abstraits animés, thème clair/sombre et responsive. Ce n'est pas une reproduction d'une interface Apple ou un build natif iOS/Android.

Écrans : tableau de bord, offres, candidatures, CV, mail, agenda, profil, certifications, entretien et carrière, Reporting, équipe, notifications, studio, workflows, simulation, plugins, sécurité, configuration, compagnon, Guetteur, carnet recruteurs, pipeline prédictif, salle agents, messagerie agents, support et cloud. Les chiffres, sociétés, contacts, scores et interactions sont exclusivement fictifs. L'état est temporaire ; aucun message/appel/candidature/connexion n'est émis. Le comportement des agents, les appels et la télémétrie sont simulés, pas des capacités validées du produit.

Vérifications : syntaxe JavaScript des deux fichiers, rendu des 28 fonctions d'écran et transitions principales dans un DOM simulé. Le navigateur Chromium local était indisponible : la validation visuelle et sur appareils physiques reste à faire. La branche ihm-demo reste indépendante de dev et main.
