# Ce qu'Ahmed doit faire

Une seule liste, dans l'ordre. Chaque étape dit la commande, ce que tu dois voir, et les tickets qu'elle débloque. 31 tickets V1 attendent quelque chose que je ne peux pas faire : une décision, un compte, un appareil ou une autre personne.

**Règles pendant ces essais**

- Comptes de test et données fictives. Jamais ton vrai CV au début.
- Aucune vraie candidature, aucun vrai recruteur. Les seuls envois permis vont vers **ta propre** boîte de test.
- Note le résultat dans le tableau de la fin : réussi, échoué ou non fait. Un échec est utile, écris le message affiché.
- Un secret ne se colle jamais dans une conversation avec une IA, ni dans GitHub.

## Étape 0 — Décider

| # | Décision | Comment | Tickets |
|---|---|---|---|
| 0.1 | Activer la protection de `dev` et `main` | Depuis ton PC : la commande juste en dessous | JP-300 |
| 0.2 | Autoriser les fusions, PR #27 à la dernière | Après l'étape 1 et une sauvegarde d'essai. Écris-le moi en toutes lettres. Je fusionne une à une et je m'arrête au premier échec | — |
| 0.3 | Choisir la licence | MIT : tout le monde réutilise. AGPL-3.0 : réutilisation à condition de partager les modifications. Sans licence : tous droits réservés | JP-071 |
| 0.4 | Accepter ou refuser les risques restants | Lis le tableau « Risques résiduels » de [VALIDATION_INDEPENDANTE.md](VALIDATION_INDEPENDANTE.md) | JP-147 |
| 0.5 | Accepter le retrait futur de l'ancienne interface | Après l'étape 1 | JPC-014 |

```sh
gh api -X PUT repos/AhmedAmine93/jobpilot/rulesets/30309459 --input .github/protection/dev-main.json
gh api repos/AhmedAmine93/jobpilot/rulesets/30309459 --jq '.rules[].type'
```

Attendu : la liste contient `pull_request`, `required_status_checks` et `code_scanning`. Lance-la **avant** la première fusion.

## Étape 1 — Voir l'application sur ton PC

```sh
git clone --branch dev https://github.com/AhmedAmine93/jobpilot.git
cd jobpilot
npm run desktop:build
npm run demo
```

Ouvre http://localhost:4380/app/ et suis « Sur le PC » dans [RECETTE_INTERFACE.md](RECETTE_INTERFACE.md). Avant les fusions, utilise plutôt les commandes Windows du [rapport de stabilisation](coop/RAPPORT_STABILISATION_V1.md), § 16.

Avec NVDA (Windows) ou VoiceOver (macOS), fais aussi la partie « lecteur d'écran » de cette page.

Tickets : JPC-014, JP-241.

## Étape 2 — Machines neuves

Sur un PC ou un compte Windows **jamais utilisé** pour développer, puis sur macOS et Linux si tu en as.

1. Suis [INSTALLATION.md](../INSTALLATION.md) sans rien savoir d'autre. Note chaque phrase qui bloque.
2. Vérifie : diagnostic sans erreur, premier profil, offre ajoutée, arrêt, redémarrage, offre toujours là.
3. Sauvegarde et exercice :

   ```sh
   # Windows : $env:JOBPILOT_BACKUP_PASSWORD = "une phrase de test"
   export JOBPILOT_BACKUP_PASSWORD="une phrase de test"
   npm run maintenance -- backup /autre/dossier/essai.jpbak
   npm run maintenance -- drill /autre/dossier/essai.jpbak
   ```

4. Désinstalle en suivant la section 7.

Ticket : JPC-016.

## Étape 3 — Connexions et portails

Prépare avant : une adresse Gmail de test, une adresse Outlook de test, une troisième boîte IMAP de test (Yahoo ou GMX). Suis [CONNEXIONS.md](CONNEXIONS.md).

| # | Essai | Attendu | Tickets |
|---|---|---|---|
| 3.1 | Relier Gmail en lecture, puis refuser à l'écran de Google, puis accepter | Refus expliqué, puis 50 derniers messages classés | JP-041 |
| 3.2 | Pareil avec Outlook, puis IMAP | Idem | JP-041 |
| 3.3 | Révoquer JobPilot depuis ton compte Google, puis synchroniser | Demande de reconnexion, aucun message perdu | JP-041 |
| 3.4 | Activer l'envoi, écrire à **ta** boîte de test avec une pièce jointe | Un seul message reçu, pièce identique | JP-172 |
| 3.5 | Couper le Wi-Fi juste après « Confirmer » | État « incertain », aucun deuxième message | JP-172 |
| 3.6 | Lire 7 jours d'agenda, créer un conflit dans l'agenda de test | Conflit vu | JP-172 |
| 3.7 | Clé Adzuna personnelle, recherche de 2 pages | Offres, doublons fusionnés, quota respecté | JP-017 |
| 3.8 | Un tableau Greenhouse et un tableau Lever d'une entreprise | Offres lues, aucune erreur | JP-017 |
| 3.9 | Demander l'accès à l'API France Travail, puis chercher | Accès accordé ou refusé : note la réponse | JP-017, JP-170 |
| 3.10 | Relire les conditions des sites dans [SOURCES_EMPLOI.md](../SOURCES_EMPLOI.md) | Dates mises à jour | JP-170 |
| 3.11 | `npm run setup -- browser qr voice`, une page carrières qui l'autorise dans Veille, puis « Lancer » le Job Hunter | Chrome ou Edge s'ouvre, l'écran **Navigateur** suit la lecture ; offre lue, ou refus propre si le site bloque | JP-148, JP-313 |
| 3.12 | Extension : `chrome://extensions` → mode développeur → charger `extension/` | Lit une page Lever, refuse LinkedIn | JP-170 |
| 3.13 | Guetteur : piste, message de prospection vers **ta** boîte de test, puis opposition | Un message, puis contact bloqué | JP-344 |

Ne dépose rien sur un vrai portail. Pour une vraie candidature, il faudra l'étape 7 et ton accord.

## Étape 4 — Matériel et IA locale

Suis [IA_LOCALE.md](IA_LOCALE.md), sur au moins deux PC, dont un modeste.

```sh
ollama pull qwen2.5:1.5b
npm run benchmark:matrix
npm run benchmark:desktop
```

| # | Essai | À noter | Tickets |
|---|---|---|---|
| 4.1 | Moteur local → approuver le modèle → « Mesurer sur ce PC » | Temps de réponse, mémoire au plus haut | JP-060, JP-235 |
| 4.2 | Même chose pendant une visioconférence ou un jeu | Le calcul se coupe, les règles répondent | JP-235, JP-251 |
| 4.3 | Lancer un cycle d'agents pendant que tu utilises l'interface | L'interface reste fluide | JP-177, JP-251 |
| 4.4 | Un PC avec carte graphique | Mémoire de la carte avant et pendant | JP-251 |
| 4.6 | `node scripts/endurance.mjs --heures 24 --modele gpt-oss:20b`, PC réservé, puis `--heures 72` | Rapport « réussi » partout. Fichier `endurance-….md` à m'envoyer | JP-137, JP-177 |
| 4.7 | Reporting : dix questions à toi, libres, avec GPT-OSS | Réponses utiles et justes. Note celles qui sonnent faux | JP-185, JP-198 |
| 4.8 | **Appeler** depuis le PC, couper la parole, couper le micro, raccrocher | Il t'entend, se tait quand tu parles, le voyant suit le micro | JP-188, JP-190 |
| 4.5 | Deux PC : un worker associé, puis débranché | La tâche revient, rien n'est écrit deux fois | JP-177, JP-251 |

Pour chaque PC, note : modèle, processeur, mémoire, carte graphique, système, modèle d'IA.

## Étape 5 — Téléphones

Un Android et un iPhone. Suis [ANDROID_IOS.md](ANDROID_IOS.md) et remplis le tableau « Sur un vrai téléphone » de [RECETTE_INTERFACE.md](RECETTE_INTERFACE.md).

| # | Essai | Attendu | Tickets |
|---|---|---|---|
| 5.1 | Créer le certificat, l'installer, comparer l'empreinte | Page ouverte sans avertissement | JP-132 |
| 5.2 | Associer, puis réutiliser la même invitation | Deuxième essai refusé | JP-132, JP-171 |
| 5.3 | Construire et installer l'application native | Elle s'ouvre et s'associe | JP-150, JP-171 |
| 5.4 | Mode avion, quinze minutes, retour | Données retirées, puis reprise sans doublon | JP-171 |
| 5.5 | Révoquer depuis le PC | Déconnexion et effacement | JP-150, JP-171 |
| 5.6 | `npm run setup:push`, autoriser puis refuser les notifications | Message générique, application fermée comprise | JP-087, JP-174 |
| 5.7 | Guetteur sur le téléphone : relire, valider, s'opposer | Même résultat que sur le PC | JP-325 |
| 5.11 | iPhone, permissions « L'équipe » et « Reporting » : démarrer l'équipe, écrire, puis **appeler** ; passer en 4G avec le VPN pendant l'appel | Appel entendu des deux côtés, reprise après coupure | JP-188, JP-199, JP-233 |
| 5.12 | iPhone : chaque écran, de haut en bas | Rien ne dépasse sur le côté | JP-068, JP-241 |
| 5.8 | TalkBack ou VoiceOver, texte à 200 % | Tout est lisible et nommé | JP-241 |
| 5.9 | Par un VPN privé, hors de chez toi | Accès, sans port ouvert sur la box | JP-132 |
| 5.10 | Créer les comptes et clés de distribution mobile | Paquets signés installables | JP-088 |

## Étape 6 — Clé et version signée

La clé privée se crée sur **ton** PC et n'en sort jamais.

```sh
npm run release -- keygen /dossier/hors/du/depot
```

1. Mets une copie de la clé sur une clé USB rangée ailleurs.
2. Donne-moi seulement la clé **publique** affichée. Je l'ajoute dans une PR.
3. Après fusion, sur ton PC à jour :

   ```sh
   npm run desktop:build
   npm run release -- build jobpilot-3.1.0.zip /dossier/hors/du/depot/jobpilot-publication.pem
   npm run release -- verify jobpilot-3.1.0.zip
   ```

4. Installe cette version sur une copie de tes données de test, puis reviens en arrière : [MISES_A_JOUR.md](MISES_A_JOUR.md).

Tickets : JP-141, JP-301, JPC-016.

## Étape 7 — Personnes extérieures

| # | Qui | Ce que tu lui donnes | Tickets |
|---|---|---|---|
| 7.1 | ChatGPT, relecture finale et preuves | Le [rapport de livraison](coop/RAPPORT_LIVRAISON_V1.md) et les liens des PR | JPC-013 |
| 7.2 | Un testeur de sécurité indépendant | [VALIDATION_INDEPENDANTE.md](VALIDATION_INDEPENDANTE.md) et une démonstration | JP-147, JP-179, JPC-013 |
| 7.3 | Un juriste | [PRIVACY.md](../PRIVACY.md), [SOURCES_EMPLOI.md](../SOURCES_EMPLOI.md), la licence choisie | JP-016, JP-145 |
| 7.4 | Trois à cinq bêta-testeurs volontaires | L'archive signée, le [manuel](MANUEL_UTILISATEUR.md), des données fictives | JP-072, JP-182 |

Un constat critique ou élevé bloque la publication. Ouvre un ticket GitHub par vrai défaut, sauf une faille : [signalement privé](../SECURITY.md).

## Étape 8 — Publier

Seulement quand les étapes 0 à 7 sont faites et que tu l'as décidé.

1. `dev` vers `main`, après la relecture finale.
2. Version GitHub : le brouillon est prêt dans [NOTES_VERSION_V1.md](NOTES_VERSION_V1.md). Joins l'archive signée, son empreinte et l'inventaire :

   ```sh
   npm run --silent sbom > jobpilot-3.1.0.cdx.json
   ```

3. Le dossier LinkedIn vient après, avec les limites écrites (JP-072).

## Suivi des tickets

| Ticket | Étape | Résultat | Date et appareil |
|---|---|---|---|
| JP-016 | 7.3 | | |
| JP-017 | 3.7 à 3.9 | | |
| JP-041 | 3.1 à 3.3 | | |
| JP-060 | 4.1 | | |
| JP-071 | 0.3 | | |
| JP-072 | 7.4, 8 | | |
| JP-087 | 5.6 | | |
| JP-088 | 5.10 | | |
| JP-132 | 5.1, 5.2, 5.9 | | |
| JP-141 | 6 | | |
| JP-145 | 7.3 | | |
| JP-147 | 0.4, 7.2 | | |
| JP-150 | 5.3, 5.5 | | |
| JP-170 | 3.9, 3.10, 3.12 | | |
| JP-171 | 5.2 à 5.5 | | |
| JP-172 | 3.4 à 3.6 | | |
| JP-174 | 5.6 | | |
| JP-177 | 4.3, 4.5 | | |
| JP-179 | 7.2 | | |
| JP-182 | 7.4 | | |
| JP-235 | 4.1, 4.2 | | |
| JP-241 | 1, 5.8 | | |
| JP-251 | 4.2 à 4.5 | | |
| JP-300 | 0.1 | | |
| JP-301 | 6 | | |
| JP-313 | 3.11 | | |
| JP-325 | 5.7 | | |
| JP-344 | 3.13 | | |
| JPC-013 | 7.1, 7.2 | | |
| JPC-014 | 0.5, 1, 5 | | |
| JPC-016 | 2, 6 | | |
