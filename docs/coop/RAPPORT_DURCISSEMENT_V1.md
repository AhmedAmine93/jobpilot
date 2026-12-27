# Durcissement des agents, V1

27 décembre 2026. Écrit par Claude, qui a écrit le code. À relire par ChatGPT, à décider par Ahmed.

**Rien n'est fusionné, publié, ni reçu. Aucun ticket n'est fermé. JPC-013 reste ouvert : je ne valide pas mon propre travail.**

## Repères

| | |
|---|---|
| Branche | `coop/local/v1-securite-agents`, sur la PR [#38](https://github.com/AhmedAmine93/jobpilot/pull/38) |
| PR | [#39](https://github.com/AhmedAmine93/jobpilot/pull/39), brouillon |
| Départ | `f3faeef0265ecce5b1098bb8539dc128c8b1a7d1` (code du lot 14 : `16ab374`) |
| Contre-revus par ChatGPT | `9b16a0e8ba13be4bf33826ea9a696922c217833b`, puis `a3128810e4ea566657c06e2990465dded1d95523` |
| **Code corrigé, à relire et à tester** | `cc16cc3d6620ed7347adc508159045c4ca5f8933` |
| Schéma de la base | 3. Copie automatique avant transformation, retour possible |
| `dev`, `main`, branche de ChatGPT | inchangées |

Une PR de plus dans la pile : ce lot change les mêmes fichiers que #38, une branche partie de `dev` serait en conflit partout.

## Pour Ahmed

1. **Tout arrêter arrête vraiment.** Avant, une tâche déjà lancée continuait, et un appel payant restait possible.
2. **Commandement montre les agents en direct** : étape, moteur, destination, coût déclaré, raison d'un refus. Tu peux arrêter une tâche, mettre un profil en pause, tout arrêter.
3. **Un profil ne voit plus le travail des agents d'un autre** : brouillons, file, alertes, activité.
4. Rien n'a été enlevé. L'ancienne interface est intacte ; la chronologie n'y est pas.

Mode d'emploi : [superviser, arrêter, reprendre](../SUPERVISION_AGENTS.md).

## Écarts trouvés et corrigés

Prérequis communs : installation neuve, deux profils fictifs, services simulés. Départ `f3faeef`. Correction : Claude. Relecture : ChatGPT.

| # | Gravité, tickets | Où, au départ | Étapes, attendu, obtenu | Correction | Test de levée |
|---|---|---|---|---|---|
| D1 | Haute · JP-122, JP-136 | `lib/task-queue.mjs` `execute`, `lib/emergency-stop.mjs` `engage` | Cycle CV en cours, « Tout arrêter ». Attendu : l'appel est coupé. Obtenu : la tâche continue, l'appel aussi | Arrêt transmis à la tâche et à chaque sortie réseau ouverte ; état relu en base à chaque départ | `recette-agents-arret`, 1 |
| D2 | Haute · JP-122, JP-111 | `lib/limits.mjs` `egressGuard` | Arrêt d'urgence actif, puis reformulation d'un brouillon. Attendu : refus. Obtenu : la demande part vers OpenAI | Toute sortie sauf Ollama refusée (423) | `recette-agents-arret`, 1 ; `recette-agents-droits` |
| D3 | Haute · JP-122, JP-163 | `task-queue.mjs` `cancel` | Service muet, arrêter la tâche. Obtenu : 409, seule une tâche en attente s'annule ; aucune durée maximale, la file reste bloquée | Arrêt demandé puis confirmé, durée maximale par rôle, clôture après 5 s | `recette-agents-arret`, 2 ; `recette-agents-droits` |
| D4 | Haute · JP-155, JP-157 | `lib/agents.mjs` `status`, `draftById` ; `agents/routes.mjs` | Profil A actif, lire `/api/agents/status`, `/api/queue`, un brouillon de B. Attendu : rien de B. Obtenu : classement, journal et **texte du CV de B** ; le brouillon pouvait être écarté | Profil imposé par la session dans chaque lecture et chaque écriture | `recette-agents-temoins` ; `recette-agents-arret`, 4 |
| D5 | Moyenne · JP-155 | `planning/routes.mjs` | Profil B actif, `/api/activity?profileId=A`. Attendu : refus. Obtenu : 200 | Profil de la session, 403 sinon ; alertes d'un autre profil seulement comptées | `recette-agents-temoins` |
| D6 | Moyenne · JP-012, JP-191 | `lib/privacy.mjs` `deleteProfile` | Supprimer B. Obtenu : ses cycles, ses tâches et son classement restent | Tâches, cycles, chronologie, appels payants et cache effacés | `recette-agents-temoins`, JP-012 |
| D7 | Moyenne · JP-122, JP-149 | `applications/prefill.mjs` | Fenêtre de portail débloquée, puis arrêt d'urgence. Obtenu : l'envoi du formulaire passe encore | Réseau recoupé, saisie gardée, nouvel accord exigé | `recette-preremplissage`, dernier |
| D8 | Moyenne · JP-122, JP-134 | `lib/distributed-workers.mjs` `claim` | Arrêt d'urgence, un autre PC demande du travail. Obtenu : il en reçoit | Plus rien pendant un arrêt ou une pause | `recette-jp176`, JP-122 |
| D9 | Moyenne · JP-080, JP-147 | `lib/limits.mjs` `DESTINATIONS` | Alerte vers Firefox ou Safari. Attendu : elle part. Obtenu : **toujours refusée**, adresse absente de la liste fermée | Famille à part, trois services nommés | `recette-agents-droits` |
| D10 | Moyenne · JP-068, JP-122 | `lib/command-center.mjs`, `lib/control-room.mjs` `progress` | 10 000 offres. Obtenu : Commandement en 1,3 s ; un arrêt attend 3,6 s pendant un classement | 4 ms ; classement et journal par lots, 1,1 s | `recette-agents-arret`, 6 ; `benchmark-charge.mjs` |
| D11 | Moyenne · JP-157 | `lib/agent-contracts.mjs` | Un agent sans besoin de réseau appelle une adresse connue. Attendu : refus. Obtenu : la liste était commune à tous | Destinations par outil, refus noté | `recette-agents-droits` |
| D12 | Faible · JP-118 | `lib/sandbox.mjs` | Couper le PC pendant la lecture d'un document. Obtenu : la copie reste dans le dossier temporaire | Effacée au démarrage suivant | `recette-agents-droits`, dernier |

**Une régression à moi, corrigée avant livraison** : ma première version de D5 faisait passer `/api/activity` de 13 à 314 ms avec 160 000 événements. Vue en mesurant, ramenée à 10 ms.

### Preuve avant et après

Mêmes essais, même machine. Sur `f3faeef`, sans la route de chronologie, qui n'existait pas :

| Essai | Avant | Après |
|---|---|---|
| `recette-agents-temoins`, 7 scénarios | 3 en échec | 7 réussis |
| Même fichier, suppression d'un profil | en échec : `agent_runs`, `career_tasks` | réussi |
| `recette-agents-arret`, 5 scénarios communs | 3 en échec | 5 réussis |
| `recette-agents-droits`, `recette-corpus`, `test-commandement.mjs` | n'existaient pas | 16, 2 et 11 réussis |

Aucune assertion existante n'a été modifiée. Ajouts seulement dans `recette-jp176`, `recette-preremplissage` et `recette-mobile-sessions`.

## Exigences S1 à S10

« Développé » et « testé » : par moi, en automatique, avec des services fictifs. « Revu » : **aucune ligne**. « Reçu » : **aucune ligne**.

| | Développé et testé | Absent ou partiel, travail restant estimé |
|---|---|---|
| S1 Périmètre | [Matrice](../MATRICE_PERMISSIONS_AGENTS.md) écrite depuis le code, refus par défaut, délégation aux droits communs, un seul niveau, durée et taille bornées | Pas de numéro de version sur un contrat ; une tâche en file est revérifiée à l'exécution. 0,5 jour |
| S2 Vie privée | Profil et version figés, filtre avant lecture, cache par profil, effacement complet | Offres et dossiers restent communs au PC, par ta décision JP-155. Séparer vraiment les personnes : V2 |
| S3 Confinement | Documents en processus séparé ; état réel affiché par système ; reste d'un arrêt brutal effacé | **Partiel.** Les agents tournent dans le serveur, sans limite de mémoire ni de processeur par rôle : 8 à 12 jours, V2. Sous Windows, le réseau de l'analyseur de documents n'est pas coupé par le système : 3 à 5 jours. Ollama n'est pas confiné et ne le sera pas |
| S4 Sorties | Liste fermée par agent, relue à chaque départ ; collecteur factice | — |
| S5 Témoins | 6 témoins, 50 lectures relues 4 fois, journaux, fichiers, services simulés, avec arrêt, concurrence et redémarrage : **0 fuite observée sur cette grille**. Ce n'est pas une garantie | Écrans qui acceptaient un autre profil nommé : [corrigé, CR-04](#deuxième-contre-revue-de-la-pr-39). Vrai téléphone : essai physique |
| S6 Accord | Accord lié au contenu, usage unique, résultat inconnu gelé (déjà là) ; arrêt et pause retiennent tout départ | L'accord payant porte sur un nombre d'appels par jour, pas sur un prix : 1 à 2 jours, et une décision |
| S7 Supervision | Commandement : états distincts, étape, moteur, destination, refus, actes, connexions | L'ancienne interface n'a pas la chronologie |
| S8 Transport | Une lecture par seconde, curseur propre au profil, sans doublon, perte annoncée, arrêt « demandé » puis « confirmé » | Le téléphone se met à jour à l'actualisation, pas en continu : 1 jour |
| S9 Objectifs | Voir plus bas | Veille d'un vrai téléphone : essai physique |
| S10 Preuves | Par famille et par système dans la matrice ; essais joués sous Linux, macOS et Windows en CI | Machines réelles : checklist |

### S9, mesures

`npm run test:commandement`, vrai Chromium, serveur et navigateur sur la même machine à 2 cœurs.

| Objectif | Base légère | 10 000 offres, classements en continu |
|---|---|---|
| Événement affiché, p95 ≤ 2 s, 100 événements au moins | **889 ms** (112 événements, max 972 ms) | **1 645 ms** (116 événements, max 3 827 ms) |
| Vue périmée après deux lectures manquées | Annoncée en 3,3 s | 2,9 s |
| Doublons, trous après coupure | 0, 0 | 0, 0 |
| Nouvelle sortie après confirmation de l'arrêt | 0 | 0 |
| Accès entre profils par les agents, appel payant non voulu | 0, 0 | 0, 0 |
| Coût de l'écran ouvert | 1 % d'un cœur | 7 % d'un cœur |

L'objectif tient, mais **le maximum dépasse 2 s à 10 000 offres** : le serveur est muet jusqu'à 1,1 s pendant qu'il écrit le résultat d'un classement.

## Ce que je n'ai pas pu prouver

- Vrais téléphones, vraie veille, vraies notifications.
- Vrai modèle local, vraies messageries, vrais portails.
- Endurance de 8, 24 et 72 h : [plan proposé](GRILLE_LIVRAISON_V1.md#endurance-rel-011-proposition), rien lancé.
- Un attaquant réel. Les essais cherchent les fuites que j'ai imaginées.

## Restes

- Alertes : avec 160 000 alertes non lues, l'écran Notifications prend 0,7 s (0,6 avant). Cas extrême, laissé.
- Le classement n'est plus ralenti : il dure autant qu'au départ de ce lot. [Mesures](GRILLE_LIVRAISON_V1.md#charge-rel-010).

## Contre-revue de la PR 39

ChatGPT, 27 décembre, sur `9b16a0e` : 69 essais réussis, aucun échec, un non disponible, corpus privé 9 sur 10. Trois écarts, tous reproduits. Je n'ai pas eu de rapport détaillé : j'ai retrouvé les cas à partir de leur intitulé.

| # | Gravité, tickets | Où | Étapes, attendu, obtenu | Correction | Test de levée, avant → après |
|---|---|---|---|---|---|
| CR-01 | Moyenne · JP-027, JP-068 | `lib/agents.mjs` `rank`, `recordAnalysis`, `analysisResult` | 800 offres, en archiver trois entre deux lots. Attendu : 797 classées. Obtenu : 800 classées pour 797 considérées, l'offre archivée dans la liste. Arrêt entre deux lots de 2 500 : 2 500 offres comptées comme analysées, sans classement | À la fin, les offres sont relues ; celles qui ont changé sont analysées de nouveau. Ordre, compteurs et journal sortent du même ensemble. Le lot de 2 500 n'existe plus : le journal d'un cycle tient dans une seule transaction | `recette-agents-classement`, 5 essais, à chaque pause possible : en échec → réussis |
| CR-02 | Haute · JP-101, JP-027 | `lib/agents.mjs` `prepare`, `stale` | Archiver une offre pendant le classement ou l'avis stratégique. Attendu : pas de brouillon. Obtenu : brouillon créé, « à jour » | Offre relue au moment d'écrire. Offre archivée, retirée ou déjà suivie : pas de brouillon, et un brouillon en attente n'est plus à jour, ni validé d'un clic, ni reformulé, ni validable du téléphone | `recette-agents-classement`, 2 essais : en échec → réussis ; `recette-agents-arret`, depuis l'interface |
| CR-03 | Faible · JP-157 | `lib/agent-permissions.mjs` | Bilan de compétences : lit les certifications, absentes de la matrice | Déclarées. **L'essai observe maintenant le serveur** pendant que chaque outil tourne et compare avec la matrice, dans les deux sens | `recette-agents-ressources` : en échec sans la déclaration → réussi |

En cherchant CR-03 de cette façon, **neuf autres outils mal décrits** sont sortis : par exemple, préparer un dossier regarde les contacts recruteurs et les réponses reçues. Aucun n'était un accès nouveau ; la matrice était incomplète. Elle est corrigée, avec la liste des tables et ce qui est transmis à chaque destination.

### CR-05, trouvé par moi, corrigé

**Moyenne · JP-137, JP-166.** « JP-166 : coupée à n'importe quel moment » avait échoué une fois sous Windows. Je l'avais attribué, sans preuve, à Windows. L'échec est revenu sous Linux : **ma cause était fausse.** Coupée net pendant qu'elle posait son verrou, l'application laissait un fichier vide, et le redémarrage était refusé pendant vingt minutes. 362 coupures visées, 62 refus. Code d'un lot précédent, présent aussi dans #38. Correction complétée à la deuxième contre-revue, ci-dessous.

## Deuxième contre-revue de la PR 39

ChatGPT, 27 décembre, sur `a312881`. CR-01 et CR-02 validés. Les trois autres points sont traités ici.

| # | Gravité, tickets | Cause | Correction | Test de levée, avant → après |
|---|---|---|---|---|
| CR-03 | Moyenne · JP-254, JP-157 | Le système de ChatGPT refuse de lister les cartes réseau. La maintenance, le diagnostic, son export, l'atelier et l'écran mobile rendaient 500 : la panne d'une mesure les emportait tous. **C'était un défaut du serveur, pas de l'essai** | Adresses illisibles : liste vide, et le certificat n'est pas déclaré périmé pour autant. Contrôle du poste en panne : une ligne « Inconnu », les autres restent | `recette-diagnostic-restreint`, 3 essais. `recette-agents-ressources` dans le même environnement : même échec ligne 148, mêmes trois accès manquants → réussi |
| CR-04 | Moyenne · JP-155 | Les écrans carrière, profil, atelier et offres acceptaient tout profil nommé dans la requête | **Refus à l'entrée du serveur**, avant toute route, présente ou à venir | `recette-profil-nomme`, 4 essais : 327 routes × 4 méthodes, 42 demandes précises, données de B comparées avant et après |
| CR-05 | Moyenne · JP-137, JP-166 | Disque sans liens : le verrou y est encore créé puis écrit | La préparation, complète, reste à côté jusqu'au bout. Elle prouve à qui était le verrou vide : il est repris seulement si ce processus est mort | `recette-verrou` : chaque instant de coupure, sur quatre types de disque, avec ou sans première coupure |

**CR-03, la cause.** L'échec exact se reproduit en simulant ce refus, et le rapport de ChatGPT sur le lot 14 note déjà « énumération des interfaces refusée par le banc ».

**CR-04, les deux exceptions.**

- *Comparer deux CV* : lecture seule. Avant, la comparaison écrivait « analyse terminée » dans la chronologie de l'autre profil. Plus maintenant. Enregistrer une version ou appeler l'IA avec ce CV demande d'activer le profil ; les deux interfaces le proposent.
- *Supprimer un profil* : identifiant, nom et version exacts, tous du même profil. Avant, une demande sans identifiant visait **le profil actif**. Elle est refusée.

**CR-04, ce qui change aussi.**

- Lire le texte d'une version de CV par son identifiant demande le bon profil.
- Copier un profil part du profil actif.
- Associer un téléphone se fait depuis le profil concerné. Sinon, il suffisait d'inviter un téléphone pour B depuis A pour contourner la règle.

**CR-04, ce qui reste commun, par choix écrit du propriétaire (JP-155)** : les offres, la liste et la lecture des dossiers, les noms des versions de CV, les réglages, la sauvegarde. « Propriété » veut dire ici : le profil nommé existe et chaque donnée touchée est la sienne. JobPilot n'a qu'un propriétaire par PC, pas de comptes séparés.

**Essais existants modifiés.** Deux attendus : `api.test` (404 → 403 pour le PDF d'un profil non actif, le 404 est vérifié après activation) et `recette-jp200-profil` (400 → 403 quand la demande nomme un autre profil). La préparation de quatre autres active le bon profil avant d'agir : `mobile.test`, `recette-carnet`, `recette-pilotage-local`, et l'aide commune des essais mobiles.

### CR-06, dixième cas du corpus privé, non corrigé, à décider

**Faible · JP-027.** ChatGPT l'intitule : surdétection ITSM / RUN par le mot « exploitation ». Confirmé, le défaut est dans `public/core.mjs` : ce mot seul suffit. « Responsable d'exploitation agricole » et « exploitation des résultats d'enquête » donnent ITSM / RUN.

Correctif proposé : ne le reconnaître qu'à côté d'un mot informatique (exploitation informatique, applicative, de production, ingénieur ou astreinte d'exploitation). Il change des indices de compatibilité, donc l'ordre des offres : je ne l'ai pas fait sans accord.

### F1 et F2, constats du lot 14, toujours ouverts

Ils sont dans le rapport de ChatGPT sur le lot 14 (sa branche, commit `e633b5b`). **Je ne les avais ni traités ni signalés.** Ses deux témoins échouent toujours.

- **F1, bloquant pour ChatGPT, JP-027 et suivants.** « Ma collègue développe en Python, je travaille en SQL » : Python passe pour une compétence du candidat, dans le CV, la lettre et les compétences. Le contrôle qualité ne le voit pas.
- **F2, confidentialité, JP-099, JP-121, JP-161.** Une ligne de CV qui mêle une expérience, un souhait et une adresse part entière dans la demande au modèle. À corriger avant d'utiliser un modèle sur un vrai CV.
- F3, écran Commandement qui vieillit : traité dans ce lot. F4, libellé d'une panne 503 sur le téléphone : faible, ouvert.

## Résultats

Copie propre du commit `cc16cc3`, Linux, 2 cœurs, Node 24.24.0. Journal : [RECETTE_COMPLETE.md](../RECETTE_COMPLETE.md). Relevé GitHub : [RECETTES.csv](../RECETTES.csv).

| Contrôle | Résultat |
|---|---|
| `npm run recette` | 15 suites sur 15 |
| `npm test`, base en clair puis chiffrée | 649 essais : 646 réussis, 0 en échec, 3 non exécutés, deux fois |
| Non exécutés | Antivirus réel et coffre du système, absents de ce poste ; présence d'outils, exigée seulement en CI |
| Interface Angular | 35 essais unitaires, 97 parcours, 11 étapes du commandement |
| Contre-recette de ChatGPT, inchangée | 20 sur 20 |
| `recette-contre-revue-*`, inchangés | 27 sur 27 |
| Parcours du soir, 19 étapes sur ce code | 19 sur 19, aucune erreur de page |
| Schéma 2 vers 3, puis retour : fait sur `9b16a0e`, non rejoué, code de la base inchangé | Données retrouvées dans les deux sens ; l'ancienne version refuse la base récente |
| `npm test` sur un système qui refuse de lister ses cartes réseau, comme le banc de ChatGPT | 649 essais : 645 réussis, 1 en échec, 3 non exécutés. ChatGPT y comptait 11 échecs au lot 14. Celui qui reste, JP-154, essaie les vraies adresses du PC : il ne peut pas être prouvé là |
| Témoins de ChatGPT (`qa14`) | `activite` et `boucle-locale` réussis ; `faits` et `profils` en échec, comme avant : F1 et F2 ci-dessus |
| CodeQL étendu, sur mon poste ; Gitleaks depuis `dev` | 0 alerte ; 0 secret |
| GitHub, Linux, macOS et Windows | 16 contrôles sur 16, sans relance |

**L'échec Windows que j'avais laissé est expliqué et corrigé** : voir [CR-05](#cr-05-trouvé-par-moi-corrigé).

## Décisions provisoires

Verdicts proposés. Le responsable est toujours Ahmed.

| | Verdict | Pour | Limites | Prochain test |
|---|---|---|---|---|
| 1. Démonstration locale, données fictives, sans action externe | **GO** | Guide figé sur `16ab374`, essais au vert, `npm run demo` ne contacte personne | Vaut pour `16ab374`. Pour ce lot, rejouer l'encart ci-dessous | Étape 1 de la checklist, par Ahmed |
| 2. Intégration dans `dev` | **GO conditionnel** | Contrôles au vert ; les dix PR forment un seul arbre avec #38 | Corrections de la deuxième contre-revue non relues, **F1 ouvert**, CR-06 à décider, pages 2 à 4 du guide non reçues, protection des branches **inactive** | Relecture des corrections par ChatGPT, puis ton accord écrit |
| 3. Actions réelles | **NO-GO** | Accords, arrêt et témoins prouvés avec des services fictifs | **F1 et F2 ouverts**, JPC-013 non fait, aucun vrai compte essayé | Audit indépendant, puis un essai limité que tu autorises et peux retirer |
| 4. Publication | **NO-GO** | Archive, SBOM et retour arrière prêts | Clé, juriste, bêta, machines neuves, téléphones | Checklist, étapes 2 à 7 |

## Encart de remplacement du guide de démonstration

Le guide d'Ahmed reste valable sur `16ab374`. Si la démonstration passe à ce lot :

| Page du guide | Ce qui change | À rejouer |
|---|---|---|
| Commandement | Nouvelle disposition : arrêt, tâche en cours, file, chronologie, agents, actes, protection | Lancer un agent, l'arrêter, tout arrêter, lever, reprendre |
| File des agents | Bouton **Arrêter** sur une tâche en cours | Une fois |
| Offre, onglet CV | Comparer avec un autre profil est en lecture seule ; bouton **Activer ce profil** | Comparer, activer, enregistrer une version |
| Compagnon mobile | L'invitation vaut pour le profil actif | Une association |
| Changement de profil | Brouillons, file et alertes de l'autre profil ont disparu, c'est voulu | Créer un second profil, comparer |
| Premier démarrage | Une copie de la base est faite, schéma 2 vers 3 | Lancer, vérifier que tout est là, revenir en arrière une fois |

**Aucune preuve ne passe d'un commit à l'autre** : les cases cochées sur `16ab374` sont à refaire.

## Ordre d'intégration

1. #38 vers `dev`, seule, après ton accord : elle contient les têtes des neuf autres.
2. Les neuf autres PR se ferment comme déjà contenues.
3. Ce lot, après contre-revue.
4. `dev` vers `main` : après JPC-013, pas avant.
