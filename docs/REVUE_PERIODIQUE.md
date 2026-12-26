# Revue de sécurité

## Quand la refaire

- À chaque nouveau connecteur, portail, permission ou agent.
- À chaque nouvelle route qui lit ou modifie des données.
- Au moins une fois par trimestre, et avant toute diffusion.

## Ce qu'il faut vérifier

1. Le [modèle de menace](MODELE_MENACES.md) décrit-il la nouvelle frontière ?
2. La [matrice](MATRICE_CONTROLES.csv) contient-elle un contrôle et son test ?
3. Existe-t-il un test négatif : sans permission, autre profil, contenu hostile, rejeu, panne ?
4. Une donnée privée peut-elle apparaître dans un journal, une notification ou un export ?
5. La fonction reste-t-elle désactivée ou utilisable sans service payant ?
6. Les alertes CodeQL, Dependabot et Gitleaks sont-elles lues et traitées ?

Garde-fous automatiques : une route mobile sans permission déclarée, une route sans gabarit, un appel réseau qui suit les redirections ou un test cité mais absent font échouer la suite.

## Retirer un connecteur compromis

1. Déclenche l'arrêt d'urgence (écran Commandement).
2. Révoque l'accès chez le fournisseur, puis déconnecte le compte dans JobPilot.
3. Retire le connecteur du code, ajoute un test qui prouve son absence et publie la correction.
4. Lis le journal d'audit depuis la date de compromission.
5. Préviens les utilisateurs selon `SECURITY.md`, puis lève l'arrêt.

## Journal des revues

| Date | Périmètre | Relecteur | Résultat |
|---|---|---|---|
| 26/12/2026 | Lots 2 à 5, tests automatisés | IA locale, sans relecture indépendante | Risques acceptés listés dans le modèle de menace |
