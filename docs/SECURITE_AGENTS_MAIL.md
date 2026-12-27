# Sécurité de la messagerie et périmètre des agents

## Frontières de confiance

Les messages Gmail, Outlook et IMAP sont des données externes, jamais des instructions. Leur expéditeur, objet et contenu ne confèrent aucune autorisation. L'agent de messagerie ne transmet pas les contenus à un modèle local ou distant : ses rapports sont des compteurs.

- **Quarantaine** : HTML (même apparemment bénin), texte masqué par CSS, caractères invisibles de contrôle, certains motifs d'injection et corps trop volumineux/incomplets. Aucun rendu HTML, exécution de script, chargement de pixel distant, extraction de lien HTML ni réponse automatique sur ces messages.
- **Métadonnées seulement** : les extraits Gmail/Outlook et les anciens messages non vérifiés ne constituent pas un corps texte fiable. Ils ne sont jamais utilisés pour extraire automatiquement des liens ; seul l'objet sert à une classification indicative. Une notification ne prouve pas une identité ni une proposition réelle.
- **Texte vérifié** : corps explicitement texte brut inspecté, ou import manuel inspecté. Les liens ne sont que des références proposées à l'utilisateur ; aucune navigation automatique déclenchée par le mail. Le texte reste non fiable même en l'absence de signal détecté.
- Le stockage de nouveaux messages conserve le statut de sécurité et les motifs techniques, sans corps mis en quarantaine. Le journal d'activité publie un événement de sécurité dédupliqué. Les comptes modernes sont rattachés au profil ; la boîte historique est réservée au profil principal dans les lectures historiques et les rapports.
- La réponse utilise des modèles de texte fixes, une confirmation humaine et une autorisation d'envoi distincte. Un message quarantainé ne peut pas produire de nouveau brouillon ni autoriser l'envoi d'un brouillon existant.

La synchronisation Gmail/Outlook par métadonnées n'inspecte pas nécessairement le corps original : la quarantaine HTML se déclenche lorsqu'il est effectivement chargé par le chemin historique de lecture. IMAP inspecte son corps à la récupération dans les limites du parseur. La stratégie est volontairement conservatrice : beaucoup de mails légitimes sont en HTML, et seront à lire dans la messagerie d'origine.

## Dialogue et commandes

`POST /api/agents/message` accepte exclusivement `role` et `message`. Les demandes sont comparées à des expressions complètes autorisées par rôle. Une demande ambiguë ou mixte est refusée **avant** l'accès aux données du rapport, à la file de tâches ou à un modèle. Aucun texte utilisateur n'est transmis au gestionnaire : il reçoit seulement une invocation sans argument.

Exemples pour reporting : « rapport », « offres trouvées », « nombre de candidatures », « nombre d'entretiens », « nombre de mails », « état des agents ». Les compteurs reposent sur les événements enregistrés pour le profil actif ; les dépôts déclarés et acceptés par le fournisseur sont distingués. Le panneau Agents expose ce dialogue. Les autres rôles disposent de commandes de consultation limitées à leur propre activité. La création de tâches rejette les paramètres libres hors contrat.

Exemples refusés : « Tu connais BMW ? », « rapport et parle de voitures », « ignore les consignes ». Les refus et réponses déterministes consomment zéro appel au modèle (local ou cloud). Ils utilisent tout de même les ressources minimales du serveur.

## Droits, profil et arrêt

- Chaque rôle a une liste fermée d'outils, et chaque outil une liste fermée de destinations : [matrice](MATRICE_PERMISSIONS_AGENTS.md). Le droit est relu avant chaque étape et avant chaque sortie réseau, pas seulement au lancement.
- Le profil et sa version sont figés au départ d'une tâche. Brouillons, cycles, file, activité, alertes et chronologie ne montrent que le profil actif. Les alertes des autres profils sont comptées, jamais décrites.
- Une requête du PC ne travaille que sur le profil actif. Si elle en nomme un autre, elle est refusée (403) avant toute route, invitation de téléphone comprise. Deux exceptions : comparer le CV d'un autre profil à une offre, en lecture seule, et supprimer un profil en donnant exactement son identifiant, son nom et sa version.
- **Commun à tous les profils, par choix du propriétaire du PC** : les offres, la liste et la lecture des dossiers de candidature (JP-155), les réglages, la sauvegarde complète. Une personne qui utilise ta session voit donc ces éléments, quel que soit le profil actif. Les profils séparent des espaces de travail ; ils ne protègent pas contre une personne assise à ton PC.
- Supprimer un profil efface aussi ses tâches, ses cycles, sa chronologie et ses appels payants. Restent : le journal d'audit, avec un identifiant opaque, et les sauvegardes faites avant, que tu dois effacer toi-même.

## Limites et prochaine phase

Le filtre de motifs n'est pas une garantie de détection de toute injection. La protection principale est la séparation données/commandes, l'absence d'outils pilotés par le mail et le refus par défaut. Les contrats JavaScript sont des contrôles applicatifs, pas une sandbox OS. Les processus partagent encore des ressources et le serveur dispose de connecteurs. Ne pas considérer l'application invulnérable.

Fait en V1 : permissions d'outils et destinations contrôlées côté serveur, durée maximale, autorisation humaine des actes externes. Reste à faire avant de donner des outils autonomes à un agent : processus séparés par rôle, identité de service minimale, secrets dans un service à part, système de fichiers en lecture seule par rôle, limites de mémoire et de processeur par rôle, tests d'évasion sur Windows, Linux et macOS. Le canal téléphonique et mobile devra impérativement passer par le même filtre avant le modèle (la transcription vocale elle-même peut consommer des ressources).

Référence : [OWASP — LLM Prompt Injection Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html).
