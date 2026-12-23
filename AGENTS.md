# Guide des agents de développement

- La branche de développement est `dev` ; après vérification, intégrer les versions validées dans `main` par avance rapide sans écrasement si possible. Ne pas modifier la branche par défaut, publier le dépôt ou pousser de force sans autorisation.
- Si Graphify est disponible, commencer par `graph_stats`, vérifier le SHA indexé contre le HEAD de la branche travaillée, puis utiliser les recherches de symboles, dépendances, impact et tests pour limiter le contexte. Consulter les décisions mémorisées avec une requête ciblée. Ne pas traiter une absence de résultat ou un index obsolète comme une preuve d'absence de code. Lire seulement les fichiers actuels nécessaires. Si Graphify n'est pas installé, le développement classique reste possible.
- Graphify est un outil facultatif de développement ; ce n'est pas une dépendance d'exécution de JobPilot. Ne pas lui envoyer les CV, mails, offres réelles, clés, secrets ou données utilisateur.
- Préférer les règles locales déterministes pour les agents métier, les moteurs IA facultatifs et les permissions minimales. Ne jamais inventer une expérience, un diplôme, une certification ou un dépôt de candidature.
- Travailler avec exemples fictifs, aucune donnée privée versionnée. Respecter les permissions et versions de profils, la validation humaine des actions externes et la distinction entre preuve et déclaration.
- Exécuter les tests ciblés puis `npm test` et `npm run doctor` avant livraison. Documenter les limites et vérifier les changements et secrets avant commit.

## Répartition V5

- Lire [PLAN_AGENTS_LOCAUX_V5.md](PLAN_AGENTS_LOCAUX_V5.md) et le dossier `missions-v5/` correspondant au rôle confié. Les 312 tickets de [CAHIER_DES_CHARGES_V5.md](CAHIER_DES_CHARGES_V5.md) gardent leur historique ; ne pas fermer sans preuve.
- Un worktree/branche et un périmètre de fichiers par agent. DEV-01 intègre serveur, schémas, UI partagée et migrations ; DEV-14 gère dépendances et CI. Aucun changement de fichiers partagés sans coordination ; revue indépendante avant fusion vers dev.
- ECC facultatif pour agents développeurs après audit, version épinglée et validation des hooks/MCP. Ne pas installer au niveau global ni activer automatiquement de permissions. Freefall optionnel dans le runtime via adaptateur isolé et désactivé tant que non recetté. Aucune dépendance upstream installée par le cahier des charges. Aucun appel IA payant implicite.
