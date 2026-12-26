# Candidatures assistées

## Démarrer

1. Installer et lancer JobPilot selon [INSTALLATION.md](INSTALLATION.md).
2. Compléter **Profil professionnel** (compétences, qualifications déclarées, critères) et renseigner le **CV source**. Ajouter ou importer une offre réelle accessible légalement.
3. Depuis **Candidatures → Planifier des candidatures**, choisir une offre. Le planificateur règle par règle examine les critères disponibles du profil (expérience, contrat, salaire, télétravail, ancienneté), applique la politique des informations inconnues et trie jusqu'à 30 suggestions par indice CV, puis couverture profil. Les déclarations du profil sont distinguées du CV ; une correspondance est une indication, pas un score ATS externe. La recherche par zone/métier reste dans Veille. Le planificateur exclut les offres déjà envoyées, avec dossier ou tentative connue.
4. Choisir le profil voulu puis générer un CV adapté localement ou partir d'une version existante du même profil et de la même offre. On peut aussi ouvrir l'onglet Candidater d'une offre et cliquer « Préparer un dossier ».
5. Le dossier contient le CV, une lettre et les réponses à des questions courantes. Les faits non connus (contact, salaire souhaité, disponibilité, autorisation de travail…) restent vides : aucune supposition sur ces éléments. Les certifications déclarées obtenues et encore valides peuvent être proposées. Ajouter les questions spécifiques du formulaire (une par ligne, `Question | Réponse` ; réponses sur une ligne). Relire, corriger, enregistrer une révision.
6. Cocher la vérification des faits et valider : une version CV séparée est enregistrée, et le PDF généré est lié par SHA-256 à cette révision. L'application n'envoie rien à cette étape. Un dossier modifié doit être validé à nouveau ; si profil ou offre a changé, régénérer et relire (les anciennes révisions restent consultables). Le modèle PDF actuel accepte les caractères de l'encodage WinAnsi, pas toutes les écritures ; un texte incompatible est refusé, pas silencieusement tronqué.
7. Télécharger le CV PDF exact, copier la lettre ou exporter les réponses et le dossier (JSON privé). Le dossier ne doit jamais être ajouté au dépôt Git. Ouvrir l'annonce et remplir les champs manuellement.

## Validation depuis le compagnon Android/iOS

Le compagnon est une application web installable, non un build natif. Suivre [MOBILE.md](MOBILE.md). Sur PC, associer un appareil avec la nouvelle permission facultative **Relire et valider les dossiers de candidature de ce profil**. Les sessions existantes n'obtiennent pas ce droit automatiquement ; révoquer et associer de nouveau si nécessaire.

Sur le téléphone, ouvrir **Dossiers**, choisir un dossier du profil associé et relire le texte complet, lettre et réponses. Confirmer l'exactitude et la révision. Le serveur compare le digest et le numéro de révision, le profil autorisé et l'état ; une modification, révocation, révision obsolète ou un rejeu est refusé. Cette permission n'autorise ni envoi, ni dépôt, ni modification du texte, ni déclaration de dépôt. Pour corriger ou transmettre, revenir sur le PC.

## Enregistrer le résultat du dépôt

- **Portail, courriel externe ou autre canal** : seulement après un dépôt réel constaté, sélectionner le canal, la date et une référence ou description de la confirmation. Le statut du dossier devient **Dépôt déclaré**, preuve personnelle non vérifiée. Le suivi de l'offre reçoit la version CV et la date, sans remettre en arrière une candidature déjà avancée.
- **Outlook** : configurer au préalable le connecteur Microsoft avec autorisation Mail.Send (voir [CONNEXIONS.md](docs/CONNEXIONS.md)). Renseigner un destinataire valide, relire et valider la révision, puis cliquer « Vérifier et autoriser l'envoi ». Approbation temporaire de cinq minutes, liée à la révision, contenu, empreinte du PDF, compte Outlook et identifiant d'autorisation. Le PC présente le compte, destinataire et objet ; confirmer une seconde fois. Seuls le texte et le PDF exacts du dossier sont utilisés. L'envoi n'est pas automatique et l'autorisation est à usage unique.
- **Accepté par Outlook** signifie que la demande d'envoi a été acceptée par le fournisseur, pas que le recruteur a reçu le mail ou qu'un portail l'a enregistré. Aucun reçu de livraison externe n'est inventé.
- **Incertain** signifie qu'une tentative a été interrompue ou n'a pas reçu de confirmation fiable. Aucun rejeu automatique ou nouvelle tentative via le dossier. Vérifier les éléments envoyés et déclarer un envoi effectivement constaté ; sinon conserver l'état incertain et contrôler manuellement avant toute autre action.

Un dossier unique est lié à une offre, même entre profils. Les routes initiales d'envoi direct Outlook refusent une candidature initiale si un dossier, un dépôt enregistré ou une tentative identifiée existe ; les nouveaux envois directs enregistrent leur relation à l'offre. Les très anciennes tentatives réalisées avant v2.0 n'ont pas toujours d'identifiant d'offre : les états doivent être vérifiés. Les doublons d'annonces non rapprochés (références d'agrégateurs différentes) peuvent encore subsister. Les relances ne sont pas un nouvel envoi initial ; vérifier le destinataire et le suivi.

## Confidentialité et limites

L'agent Application Planner est déterministe, déclenché sur demande, avec capacités limitées à la planification et à la préparation. Aucun appel à OpenAI, même en mode hybride, pour ce parcours ; le moteur existant des CV et le superviseur optionnel restent distincts. Aucune soumission web automatique, traitement de CAPTCHA ou connexion à un compte recruteur. Les réponses et le PDF sont stockés sur le PC ; le journal transmet des messages fixes, sans texte du CV, réponse, adresse ni document. Le compagnon affiche les éléments du profil associé sous permission distincte ; le push reste générique. Les exports et sauvegardes sont privés, pas intégralement chiffrés. L'autorisation d'envoi n'est pas exportée.

Les tests utilisent des comptes, offres et profils fictifs et un transport Outlook simulé. Le fonctionnement réel de Microsoft Graph et de l'application mobile sur smartphone doit être recetté sur le compte de l'utilisateur avec ses consentements. Les pièces complémentaires (portfolio, diplômes, preuves PDF), les questionnaires ATS dynamiques et les intégrations de dépôt autorisées restent à développer.
