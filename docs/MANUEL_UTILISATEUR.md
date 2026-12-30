# Manuel de l'utilisateur

Le menu de gauche a cinq groupes. Chaque écran a une aide en haut. `Ctrl+K` cherche une offre.

## Première semaine

| Jour | À faire | Écran |
|---|---|---|
| 1 | Créer ton profil, importer ton CV, choisir un mot de passe | Centre de pilotage, CV et documents, Sécurité |
| 1 | Renseigner tes compétences et tes critères | Profil professionnel |
| 2 | Ajouter deux ou trois offres à la main, lire l'analyse | Offres d'emploi |
| 3 | Configurer une source permise, lancer une recherche | Veille et recherche |
| 4 | Préparer un premier dossier | Candidatures |
| 7 | Sauvegarder, puis regarder tes chiffres | [Sauvegarde](SAUVEGARDE_REPRISE.md), Reporting |

## Candidater

1. **Trouver.** Dans **Veille**, choisis métier, lieu, contrat, salaire et expérience. Chaque offre écartée dit pourquoi. Une information absente reste « inconnue » : elle n'est ni bonne, ni mauvaise.
2. **Comparer.** Ouvre une offre. Tu vois ce que ton CV prouve, ce qui manque et ce qui est à vérifier. L'indice sert à trier. Ce n'est pas une chance d'être recruté.
3. **Préparer.** Le dossier contient un CV ciblé, une lettre et des réponses. « Différences avec le CV source » montre chaque changement.
4. **Valider.** Tu relis, tu corriges, tu confirmes que tout est vrai. La version est alors figée. La modifier demande une nouvelle validation.
5. **Transmettre.** Deux chemins :
   - **Par mail** : « Vérifier et autoriser l'envoi » montre le destinataire, l'objet et la pièce. Tu confirmes. L'accord dure cinq minutes et ne sert qu'une fois.
   - **Sur un portail** : tu déposes toi-même. JobPilot peut préremplir certains formulaires Greenhouse et Lever, dans une fenêtre visible. Tu cliques sur « Envoyer », puis tu déclares le dépôt.
6. **Suivre.** Les réponses sont classées. Tu relies le message à l'offre et tu choisis le nouveau statut.

### Les états d'un envoi

| État | Ce que cela veut dire |
|---|---|
| Accepté par le fournisseur | Ta messagerie a pris le message. La livraison n'est pas prouvée |
| Déclaré par toi | Tu as dit l'avoir déposé |
| **Incertain** | La réponse s'est perdue. Regarde tes messages envoyés, puis déclare. JobPilot ne réessaie pas |

## Relances et entretiens

- **Relances** : donne une date de prochaine action. Le jour venu, un brouillon est prêt. Il ne part pas seul.
- **Disponibilités** : ajoute tes créneaux ou lis ton agenda. « Inconnu » ne veut pas dire « libre ».
- **Préparer un entretien** : une fiche par offre, avec ton CV envoyé, tes preuves et tes écarts.
- **Interview Coach** : questions RH et techniques, correction, révision.
- **Propositions** : compare plusieurs offres reçues, sans mélanger salaire brut et tarif freelance.

## Les agents

**L'équipe** : démarre les 22 agents ensemble ou un par un, et règle leur rythme. **Navigateur** : regarde ce qu'ils lisent, mets en pause ou ferme. **Exécutions** : ce que chaque passage a vraiment produit. **Commandement** : l'arrêt d'urgence. Détail : [superviser](SUPERVISION_AGENTS.md).

Aucun agent n'envoie quoi que ce soit sans ton accord.

## Reporting

C'est ton interlocuteur. Écris ou appelle, sans formule imposée :

- « Qu'est-ce que mes agents ont fait cette nuit ? »
- « Pourquoi le Hunter est bloqué ? »
- « Cherche des offres DBA autour de Paris »
- « Mets le Guetteur toutes les six heures »
- « Réunis l'équipe », « Prépare-moi pour mon entretien »
- « Souviens-toi que je préfère le télétravail »

Un ordre clair est exécuté tout de suite et marqué « Fait » ou « Pas fait », avec la raison. Reporting demande d'abord ton « oui » quand :

- l'ordre touche tout : lancer ou arrêter l'équipe, arrêt d'urgence ;
- tu dis une envie (« il faudrait… ») ou un ordre pour plus tard ;
- tu parles au téléphone : il répète ce qu'il a compris, puis attend.

Une question ne fait jamais rien. Une idée venue du modèle reste une proposition, avec un bouton.

Chaque réponse a deux parts. Les **faits** (offres, candidatures, agents) sont écrits par JobPilot à partir de tes données. L'**avis du modèle**, en italique, donne des conseils : s'il affirme quelque chose sur ton dossier, la phrase est retirée, et c'est dit. Il ne peut ni envoyer un message, ni déposer une candidature, ni supprimer une donnée, même si tu le lui demandes : il t'ouvre le bon écran.

Sans modèle local, il répond avec des règles, plus simplement. Pour une vraie conversation : [IA locale](IA_LOCALE.md).

**Appeler** demande un module : `npm run setup -- voice`. L'écoute et la voix sont calculées sur ton PC. Le voyant rouge dit quand le micro est ouvert. Aucun son n'est gardé, seulement le texte.

## Le Guetteur

Il lit les pages carrières que tu lui donnes et repère les cabinets dans l'annuaire public. Une piste devient une offre après ton accord. Les coordonnées de personnes sont masquées. Une opposition dans le **Carnet recruteurs** bloque tout contact, même après effacement.

## Quand quelque chose cloche

| Situation | Que faire |
|---|---|
| Candidature inadaptée ou suspecte | **Incidents** → Signaler. Les envois liés s'arrêtent. La reprise demande une simulation |
| Tout arrêter, tout de suite | **Commandement** → Tout arrêter |
| Un message en quarantaine | Lis-le dans ta messagerie, pas dans JobPilot |
| Un écran en erreur | « Réessayer », puis **Assistance → Diagnostic** |
| Tu veux annuler un réglage | **Configuration → Historique** |

## Tes données

- **Exporter** : Atelier → Confidentialité.
- **Effacer** : même endroit, avec aperçu avant confirmation.
- **Profils** : un profil par métier. Ils ne partagent ni CV, ni dossiers.
- **Téléphone** : [ANDROID_IOS.md](ANDROID_IOS.md).

Guides détaillés : [candidatures](../APPLICATIONS.md), [entretiens](../INTERVIEW.md), [formations](../FORMATION.md), [négociation](../NEGOCIATION.md), [guetteur](GUETTEUR.md).
