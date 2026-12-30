# Grille de livraison V1 : REL-001 à REL-034

Proposition du 27 décembre 2026, à relire par ChatGPT et à décider par Ahmed. Les contrôles REL ne sont pas des tickets : chacun est rattaché à un ticket existant. **Aucun ticket n'est créé, aucun statut n'est changé par cette grille.**

État : **prouvé** = essai automatique rejouable, écrit par moi, donc encore à relire ; **partiel** = la lacune est écrite ; **extérieur** = demande une personne, un appareil ou un compte ; **décision** = attend Ahmed.

| REL | Tickets | État | Preuve | Lacune, et sous-critère V1 proposé |
|---|---|---|---|---|
| 001 Périmètre | JP-298, JPC-001 | prouvé | `check-assignments.mjs` : 365 identifiants, 237 en V1, 63 en V2, 65 en V3 ; [ADR 0009](../adr/0009-perimetre-gele-v1.md) | — |
| 002 Prêt, terminé | JP-298 | partiel | Un pilote et un relecteur par ticket dans le registre | 206 réceptions attendent. Proposé : réception par lot de 20, sur le guide de recette |
| 003 Quatre verdicts | JP-147, JPC-013 | partiel | [Rapport de durcissement](RAPPORT_DURCISSEMENT_V1.md#décisions-provisoires) | Verdicts provisoires. JPC-013 reste à un tiers |
| 004 Versions | JP-301, JPC-016 | prouvé | Tableau « Correspondance » plus bas | Le SHA final manque tant que rien n'est fusionné |
| 005 Notes et capacité | JP-302, JP-068 | décision | [Notes](../NOTES_VERSION_V1.md) ; mesures plus bas | Ahmed accepte ou refuse par écrit la limite de 10 000 offres |
| 006 Support | JP-146, JP-342 | partiel | [SECURITY.md](../../SECURITY.md) : signalement privé, délais visés, versions suivies | Proposé : un maintenu à la fois, la dernière version ; correctif urgent = version de correction signée par Ahmed ; pas d'engagement de disponibilité |
| 007 Traçabilité | JP-298, JP-299 | partiel | Colonne « preuve » du registre ; [matrice des contrôles](../MATRICE_CONTROLES.csv), noms d'essais vérifiés à chaque exécution | Les preuves citent un essai, pas toujours l'exécution. Proposé : joindre le SHA et l'exécution CI pour les P0 seulement |
| 008 Parcours complet | JP-170, JP-180 | prouvé | `recette-parcours-complet`, `recette-cycle-de-vie`, `test-desktop.mjs` | Pas de vrai portail |
| 009 Installation | JP-141, JPC-016 | partiel | `test-installation.mjs` sous Windows, macOS et Linux en CI | Machines neuves : checklist, étape 2 |
| 010 Charge | JP-068, JP-177 | prouvé | `benchmark-charge.mjs`, mesures plus bas | Disque et saturation déjà couverts par `test-disk-full` et `recette-quotas` |
| 011 Endurance | JP-137, JP-177 | extérieur | `npm run endurance`, une heure faite ici : [rapport du lot 15](RAPPORT_LOT15_RECEPTION.md) | **24 h et 72 h non lancées.** Demande un PC réservé et l'accord d'Ahmed |
| 012 Restauration | JP-125, JP-166, JP-341 | prouvé | `recette-mises-a-jour`, `backup-restore`, `test-disk-full` ; [objectifs de reprise](../SAUVEGARDE_REPRISE.md) | Exercice sur un autre PC : checklist |
| 013 Accessibilité | JP-241, JPC-014 | partiel | axe sur 41 écrans et deux thèmes, clavier, petit écran | Lecteur d'écran, zoom à 400 % et téléphone : jugement humain |
| 014 Non-régression | JP-180, JP-300 | prouvé | 17 suites de `npm run recette`, contrats figés | — |
| 015 Corpus | JP-027, JP-035, JP-216 | prouvé | `corpus-v1.mjs` : 7 CV et 22 offres, français et anglais, annotés avant la mesure | Petit, et écrit par moi. Proposé : ChatGPT ajoute 10 cas sans me les montrer |
| 016 Aucune invention | JP-028, JP-033, JP-216 | prouvé | 308 textes préparés, 0 compétence ajoutée, dates et diplômes inchangés ; `recette-contre-revue-faits` pour PDF et DOCX | Sur ce corpus seulement |
| 017 Précision | JP-023, JP-027, JP-330 | partiel | Voir « Précision » plus bas | **Cas défavorable : une annonce republiée sur un autre site reste en double.** Voulu en V1 : fusionner à tort serait pire |
| 018 Règles ou modèle | JP-059, JP-235, JPC-010 | extérieur | Banc prêt, moteur fictif | Aucun vrai modèle mesuré. PC d'Ahmed |
| 019 Quotas | JP-061, JP-111, JP-136 | prouvé | `recette-quotas`, `recette-jp111`, `recette-agents-arret` | — |
| 020 Modèle en panne | JP-160, JP-163 | prouvé | `recette-moteur-local`, `recette-agents-arret` : arrêté, lent, muet, réponse invalide, jamais de bascule payante | Avec un service fictif |
| 021 Journal et direct | JP-143, JP-173, JP-233 | prouvé | `audit.test`, `recette-agents-droits`, `test-commandement.mjs` | — |
| 022 Accord | JP-101, JP-122, JP-162 | prouvé | `recette-jp162`, `recette-jp163`, `recette-agents-arret`, `recette-preremplissage` | Le coût d'un appel payant n'est pas dans l'accord : seul un nombre d'appels par jour l'est |
| 023 Candidat immuable | JP-300, JP-301 | partiel | SHA et arbres dans les rapports de lot | Dix PR empilées. Il faut l'accord de fusion |
| 024 Signature | JP-141, JPC-016 | extérieur | Clé d'essai en CI | La vraie clé appartient à Ahmed |
| 025 Chaîne logicielle | JP-015, JP-138 à 142, JP-178 | partiel | SBOM, licences, actions épinglées, workflows en lecture seule et sans secret, Gitleaks | CodeQL lancé sur mon poste et sur les PR vers `dev` : pas encore sur `main` |
| 026 Retour en arrière | JP-301, JP-341 | prouvé | `recette-mises-a-jour`, schéma plus récent refusé | Chronométré en CI, pas sur un vrai PC |
| 027 Changements | JP-302 | prouvé | [Notes](../NOTES_VERSION_V1.md), [mises à jour](../MISES_A_JOUR.md) | Schéma 3 ajouté par ce lot |
| 028 Premier lancement | JP-001, JP-005, JP-302 | extérieur | [Installation](../../INSTALLATION.md) essayée par machine | Un compte Windows standard et une personne qui n'a jamais vu JobPilot |
| 029 Diagnostic | JP-254 à 256, JP-342 | prouvé | `recette-support`, [runbooks](../RUNBOOKS.md) | — |
| 030 Incident | JP-191 à 196, JP-201 | prouvé | `recette-assurance` | — |
| 031 Juridique | JP-016, JP-071, JP-145 | extérieur | [PRIVACY.md](../../PRIVACY.md), registre des sources | Avis d'un juriste |
| 032 P0 et ASVS | JP-147, JP-179, JPC-013 | extérieur | [Auto-évaluation](../VALIDATION_INDEPENDANTE.md) | **Je ne vise pas mon propre travail** |
| 033 Bêta | JP-072, JP-182 | extérieur | Plan plus bas | Trois à cinq volontaires |
| 034 Réception | JP-182, JP-300 | décision | Modèle plus bas | Signature d'Ahmed |

**Compte** : 16 prouvés, 9 partiels, 7 extérieurs, 2 décisions.

## Correspondance des versions (REL-004)

| Ce que dit | Valeur |
|---|---|
| Produit | V1, 237 tickets |
| Programme | `3.1.0-dev` dans `package.json` ; `3.1.0` à la publication |
| Schéma de la base | 3 (2 avant ce lot) |
| Branche et commit | voir le [rapport de durcissement](RAPPORT_DURCISSEMENT_V1.md) |
| Nom de l'archive | `jobpilot-3.1.0.zip`, fabriquée et signée par Ahmed |

« V1 » nomme le produit, « 3.1.0 » le programme. Les deux restent écrits côte à côte dans les notes ; aucun n'est renommé.

## Charge (REL-010)

`node scripts/benchmark-charge.mjs 1000 10000 20000`. Banc : Linux, 2 cœurs à 2,1 GHz, 8 Gio, Node 24.24.0, offres fictives. Millisecondes, p50 / p95. « Avant » est le commit `f3faeef`, « après » le commit `9b16a0e`.

| Offres | | Ouvrir l'espace | Modifier une offre | Classement complet | Commandement | Attente max d'un arrêt pendant un classement | Mémoire max du serveur |
|---|---|---|---|---|---|---|---|
| 1 000 | avant | 27 / 41 | 8 / 17 | 165 / 222 | 113 / 159 | 175 | 416 Mio |
| | après | 25 / 41 | 8 / 18 | 212 / 251 | **4 / 5** | 181 | 309 Mio |
| 10 000 | avant | 195 / 222 | 23 / 32 | 2 974 / 3 207 | 1 286 / 1 723 | 3 618 | 919 Mio |
| | après | 210 / 257 | 24 / 36 | 3 495 / 3 980 | **4 / 6** | **1 136** | 1 124 Mio |
| 20 000 | avant | 447 / 567 | 44 / 75 | 6 438 / 7 084 | 2 788 / 3 582 | 8 187 | 1 481 Mio |
| | après | 476 / 598 | 41 / 61 | 8 706 / 10 599 | **4 / 6** | **2 533** | 1 717 Mio |

Lecture : à 10 000 offres, l'écran Commandement est environ 300 fois plus rapide et un arrêt est entendu trois fois plus vite. Un classement durait alors 18 % de plus à 10 000 offres et 35 % à 20 000. **Ce coût a disparu avec les corrections de la contre-revue.** La mémoire varie de 200 Mio d'une mesure à l'autre ; l'écart de ce tableau n'est pas concluant.

Mesure refaite après ces corrections, trois versions à la suite, deux tours, 10 000 offres, sur la même machine, plus rapide ce jour-là. Les deux tours sont séparés par « puis » :

| Version | Classement complet | Commandement | Attente max d'un arrêt pendant un classement | Mémoire max |
|---|---|---|---|---|
| `f3faeef`, départ | 2 644 / 2 860 puis 2 558 / 3 041 | 1 024 / 1 433 puis 899 / 1 083 | 2 722 puis 2 664 | non relevée |
| `9b16a0e`, contre-revu | 2 973 / 3 490 puis 3 049 / 3 334 | 4 / 7 puis 3 / 5 | 830 puis 1 140 | 1 079 puis 1 067 Mio |
| Corrections | **2 554 / 2 754 puis 2 401 / 2 907** | 4 / 6 puis 4 / 7 | 1 097 puis 1 145 | 1 006 puis 1 139 Mio |

À 20 000 offres, après corrections : classement 5 457 / 6 589, attente max 3 141, mémoire max 1 732 Mio.

Budgets proposés pour la V1, à 10 000 offres sur ce banc : lecture courante ≤ 300 ms en p95, arrêt entendu en moins de 2 s, serveur ≤ 1,5 Gio. **À 20 000 offres, les deux derniers sont dépassés** : c'est la raison de la limite conseillée. La mémoire de la page des offres reste celle du lot 14 : 98 à 104 Mo à 20 000 pour 100 visés.

Limites du banc : une seule machine, sans vrai modèle ni vraie messagerie, trois à quarante mesures par ligne. Le PC d'Ahmed donnera d'autres chiffres.

## Précision (REL-017)

Corpus fictif, version 1 : `node scripts/benchmark-precision.mjs`.

| Mesure | Résultat |
|---|---|
| Compétences demandées par une offre : justes parmi celles trouvées | 100 % |
| Compétences demandées par une offre : trouvées parmi celles attendues | 97,9 % |
| Compétences affirmées par un CV : justes, trouvées | 98 %, 98 % |
| Première offre proposée pertinente ; trois premières | 100 %, 100 % |
| Offres différentes fondues à tort ; republication reconnue | 0 ; 0 sur 1 |

Manqués, tous en anglais : « second line support », « data quality », « REST APIs » au pluriel. « SLA reporting » est compté comme une compétence de reporting. Le corpus emploie surtout le vocabulaire que JobPilot connaît : sur de vraies annonces, attends-toi à moins bien.

## Endurance (REL-011), proposition

Rien n'est lancé sans un PC réservé et ton accord. L'outil fait la charge, les redémarrages, les relevés et le rapport, sur des données fictives et un autre port : `npm run endurance -- --heures 24 --passage 10 --redemarrage 60`. La mise en veille reste à faire à la main.

| Durée | Charge fictive | Relevés | Arrêt automatique si |
|---|---|---|---|
| 8 h | 1 000 offres, un cycle toutes les 10 min, Commandement ouvert | Mémoire, processeur, taille de la base, délai d'affichage, toutes les 5 min | Mémoire > 1,5 Gio, disque < 2 Gio libres, erreur 5xx répétée |
| 24 h | Pareil, avec un redémarrage par heure | Pareil, plus le temps de reprise | Pareil |
| 72 h | 10 000 offres, un cycle par heure, mise en veille du PC deux fois | Pareil | Pareil |

Critère proposé : mémoire stable à 10 % près après la première heure, zéro tâche rejouée, zéro doublon.

## Bêta fermée (REL-033), proposition

Trois à cinq volontaires, données fictives fournies, PC prêté ou compte séparé. Chacun suit cinq consignes sans aide : installer, créer un profil, trouver une offre, préparer un dossier, tout arrêter. L'observateur note le temps, les hésitations et les mots mal compris, sans guider. Tri : bloquant, gênant, souhait. Un bloquant est corrigé puis revu par une autre personne que la première. Fin : cinq consignes réussies par au moins quatre personnes sur cinq, zéro bloquant ouvert.

## Procès-verbal de réception (REL-034), modèle

> Version et commit reçus : … · Archive et empreinte : … · Date : …
> Reçu par : Ahmed Amine Bouthaleb · Relu par : …
> Essais faits à la main, avec leur résultat : …
> Limites acceptées : 10 000 offres ☐ · pas de second facteur ☐ · agents dans un seul processus ☐ · autres : …
> Points refusés ou reportés : …
> Décision : ☐ reçu ☐ reçu avec réserves ☐ refusé · Signature : …
>
> Cette réception vaut pour ce commit seulement.
