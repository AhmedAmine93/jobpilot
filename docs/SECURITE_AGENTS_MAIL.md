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

## Limites et prochaine phase

Le filtre de motifs n'est pas une garantie de détection de toute injection. La protection principale est la séparation données/commandes, l'absence d'outils pilotés par le mail et le refus par défaut. Les contrats JavaScript sont des contrôles applicatifs, pas une sandbox OS. Les processus partagent encore des ressources et le serveur dispose de connecteurs. Ne pas considérer l'application invulnérable.

À mettre en place avant de donner des outils autonomes à un agent : processus séparés par rôle, identité de service minimale, stockage de secrets uniquement dans un broker, système de fichiers en lecture seule et répertoire temporaire dédié, réseau refusé par défaut avec liste de destinations, quotas CPU/RAM/temps, permissions d'outils contrôlées côté serveur, autorisation humaine des actions externes, tests d'évasion sur Windows/Linux/macOS. Le canal téléphonique et mobile devra impérativement passer par le même filtre avant le modèle (la transcription vocale elle-même peut consommer des ressources).

Référence : [OWASP — LLM Prompt Injection Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html).
