# 0005 — Interface PC en Angular

**Contexte.** L'interface PC était écrite à la main : un fichier de 147 Ko assemblait du HTML sous forme de texte, avec un état global et un `switch` d'environ 240 actions. Chaque ajout devenait plus risqué, et une saisie en cours pouvait être effacée par une actualisation.

**Décision.** L'interface PC passe à Angular (`desktop-ui/`), en TypeScript strict et composants autonomes chargés à la demande. Le serveur, l'API et le compagnon mobile ne changent pas.

- Angular n'est nécessaire que pour construire l'interface. À l'exécution, JobPilot reste un seul processus Node sans dépendance.
- Le design (`public/styles.css`), le calcul de compatibilité (`public/core.mjs`) et la Salle des agents (`public/room-ui.mjs`) restent partagés : ils ne sont pas recopiés.
- Le serveur sert l'interface construite sous `/app/` avec la même politique de sécurité : aucun script en ligne, aucune ressource distante.

**Transition.** L'interface historique reste à la racine. Elle ne sera retirée, et `/app/` mise à la racine, qu'après l'accord d'Ahmed. D'ici là, une connexion Outlook ou Gmail lancée depuis `/app/` revient sur l'interface historique.

**Conséquences.** Il faut construire l'interface après une mise à jour (`npm run desktop:build`). La CI le fait à chaque PR, avec les tests unitaires et les parcours dans un vrai navigateur.
