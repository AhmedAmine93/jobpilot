# Préparation de la bêta — pas de publication
La dernière version reçue localement reste 2.9.0. 3.1.0-dev est du code non recetté.
## Conditions de passage
| Domaine | Évidence à recueillir ultérieurement |
|---|---|
| OS | Windows/macOS/Linux propres, installation/désinstallation et redémarrage, runtime local préservé |
| Navigateur | Parcours onboarding, recherche autorisée, CV, candidatures, agents, responsive et accessibilité ; aucune tentative de contournement |
| Fournisseurs | Comptes dédiés, consentement, expiration, réautorisation, pagination, erreurs, SMTP/Gmail/Graph, réception vraie distincte de l'acceptation |
| Mobile | Android/iOS physiques, refus permissions, TLS, réinstallation, jeton révoqué, journal de reprise, push physique |
| Données | Restauration sur runtime isolé ; migrations, crash, changement de compte, rétention, refus d'accès interprofil |
| Agents | Entrées hostiles, isolation, secrets, quotas, mode règles sans cloud, worker perdu et bail expiré |
| Ressources | Matrice `npm run benchmark:matrix` (CPU règles synthétiques), compléter avec mesures contrôlées GPU/modèle/concurrence ; ne pas inventer de chiffres |
| Dépendances | `npm run inventory`, `npm run sbom`, audit des versions installées, revue CVE et licences |
| Artefacts | `npm run package:dev` et scripts d'installation utilisateur ; vérifier archive, installation et signature avant distribution |
| Gouvernance | Licence choisie par le propriétaire, conditions et notice juridique revues ; ne pas modifier la visibilité du dépôt sans décision |
## Plan pilote
Inviter un petit groupe d'utilisateurs volontaires, uniquement après validation des critères bloquants. Leur fournir INSTALLATION.md, PRIVACY.md, limitations et instructions de signalement. Leur demander OS/version, module, étape, résultat attendu et réel, impact, fréquence, capture expurgée facultative. Jamais de CV, mail, clé ou donnée personnelle dans une issue publique. Reproduire sur des données de démonstration ; classer les bugs bloquants avant diffusion. Aucun utilisateur, aucun store, aucune publication LinkedIn engagés.
