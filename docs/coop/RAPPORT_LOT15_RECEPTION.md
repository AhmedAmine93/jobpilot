# Lot 15 : dernier lot avant la réception de la V1

30 décembre 2026. À destination d'Ahmed, qui décide, et de ChatGPT, qui relit. Il répond à la mission « Lot final de corrections avant réception », écrite après la recette d'Ahmed sous Windows 11 sur `e56c6ff`.

**Rien n'est fusionné, rien n'est publié, aucun ticket n'est fermé. JPC-013 reste ouvert.** Développé et testé par moi ne veut pas dire reçu.

## Repères

| | |
|---|---|
| Branche | `coop/local/v1-lot15-reception` |
| Départ | `e56c6ff`, PR #39 |
| **Code à relire et à tester** | `b0bc977c7140b9fbd74cf322af71c35a1ec9d683` |
| Commits suivants | documents et relevés seulement |
| PR | [#40](https://github.com/AhmedAmine93/jobpilot/pull/40), brouillon, vers `coop/local/v1-securite-agents` |
| `dev`, `main`, PR #38, branche de ChatGPT | inchangées |
| Tickets | [TICKETS_LOT15.csv](TICKETS_LOT15.csv) : 48 lignes, 26 P0, 16 P1, 6 P2 |

Les identifiants `L15-…` sont internes à ce lot. Chacun est rattaché à un ticket existant : le registre reste à 365 identifiants, aucun ticket n'a été créé ni fermé.

**Périmètre élargi, à voir par Ahmed.** L'appel vocal (JP-188, JP-190, JP-199) et une partie du navigateur suivi (JP-148) étaient classés V2 dans le registre. La mission les demande en V1. Je les ai développés sans changer leur ligne dans le registre : c'est à Ahmed de dire s'ils entrent dans la V1.

## Audit : ce qui manquait

| Demande | Ce que j'ai trouvé dans `e56c6ff` | Maintenant |
|---|---|---|
| 22 agents coordonnés | 22 fiches, mais le cycle n'en lançait que 5. Neuf n'agissaient que depuis leur écran | Les 22 ont un vrai cycle, une fréquence et un bouton. « Démarrer l'équipe » les lance dans l'ordre de leurs dépendances |
| Hunter dans le navigateur | Navigateur caché, Chromium de Playwright obligatoire, aucun suivi | Chrome ou Edge du PC, visible ou en arrière-plan, suivi en direct |
| Guetteur | Lisait des flux, un seul en panne arrêtait tout, aucune vue des entreprises | Une source à la fois, entreprises qui recrutent, contact proposé à relire |
| Quotas | Une pause imposée par un service devenait un échec | « Reportée », avec l'heure, la source et la raison. Les autres continuent |
| Reporting | Questions prévues, statistiques, aucune action | Conversation libre, actions réelles d'une liste fermée, plusieurs conversations, mémoire donnée par Ahmed |
| Appel vocal | Absent | Écoute et voix locales, sur PC et sur téléphone |
| Carte AMD | « Non détectée », mémoire du PC et de la carte confondues | Lue dans Windows et dans Ollama, plan séparé |
| Exécutions | « Terminé » même quand le modèle n'avait rien rendu | Terminée, en partie, ou en mode réduit, avec modèle réel, jetons et durée |
| Téléphone | Quatre agents en lecture, débordement, variable PowerShell | Équipe, navigateur, exécutions, Reporting et appel. Canal ouvert par un bouton |

## Lots

| Lot | Commits | Contenu | Essais dédiés |
|---|---|---|---|
| 01 Orchestration, 02 Quotas | `863dfe3`, `fa41275` | `lib/team.mjs`, `lib/task-queue.mjs`, `lib/deferral.mjs`, `lib/provider-pauses.mjs`, `server/modules/agents/` | `recette-equipe-pauses` |
| 03 Navigateur, 04 Hunter et Guetteur | `6efcb97` | `lib/browser-service.mjs`, `lib/career-sites.mjs`, `lib/recruiter-watch.mjs`, `server/modules/watch/companies.mjs` | `recette-hunter-guetteur`, `scripts/test-navigateur.mjs` |
| 05 Reporting | `ef14587`, `b59efee` | `lib/assistant.mjs`, `lib/assistant-intents.mjs`, `server/modules/reporting/` | `recette-reporting-assistant`, `scripts/test-reporting.mjs` |
| 06 Appels | `4556140`, `b59efee` | `lib/voice.mjs`, `lib/voice-worker.mjs`, `lib/voice-packs.mjs`, `public/voice-call.mjs` | `recette-voix-executions`, `scripts/test-voix.mjs` |
| 07 Moteur, ressources, exécutions | `ef14587`, `4556140` | `lib/gpu.mjs`, `lib/resource-plan.mjs`, `lib/inference.mjs`, `server/modules/agents/executions.mjs` | `recette-voix-executions`, `recette-moteur-local` |
| 08 Écrans, téléphone, documents, recette | `fd327ea`, `c9850a6`, puis les suivants | `desktop-ui/src/app/features/team/`, `mobile/`, `server/modules/mobile/`, `lib/cv-evidence.mjs`, `scripts/endurance.mjs` | `recette-mobile-equipe`, `recette-savoir-des-autres`, `test-mobile`, `test-desktop` |

Les lots 01 et 02 partagent la file de tâches, les lots 03 et 04 le navigateur : ils sont livrés ensemble. Une seule PR pour tout le lot, pour ne pas rallonger la pile.

## Exigences, tickets, code et tests : les 23 scénarios

« Automatique » : données fictives, services simulés, rejouable par `npm run recette`. « Réel » : à faire par Ahmed, avec le guide de recette en PDF.

| # | Scénario | Lignes L15 | Preuve automatique | Reste réel |
|---|---|---|---|---|
| 1 | Chaque agent seul | 02, 03 | `recette-equipe-pauses` : les 22 un par un | Bouton « Lancer » sur 3 agents |
| 2 | Les 22 ensemble | 01, 04, 42 | `recette-equipe-pauses`, `recette-parcours-complet` | « Démarrer l'équipe » avec GPT-OSS |
| 3 | Hunter, navigateur visible | 11 à 13 | `test-navigateur.mjs` avec Chrome **et** Edge, fenêtre visible, sur un vrai Windows de GitHub ; site fictif | Une vraie page carrières |
| 4 | Guetteur, navigateur visible | 10, 15 | `test-navigateur.mjs`, `recette-hunter-guetteur` | Idem |
| 5 | Collecte et doublons | 13, 15 | `recette-collecte`, `recette-hunter-guetteur`, `endurance.mjs` | — |
| 6 | Passage au Job Analyst | 01 | `recette-parcours-complet`, `recette-equipe-pauses` | — |
| 7 | Une source bloquée, les autres continuent | 08, 10 | `recette-equipe-pauses` : l'anomalie du 29/12 rejouée | — |
| 8 | Reprise après une pause | 07, 08 | `recette-equipe-pauses`, horloge avancée et redémarrage compris | — |
| 9 | Arrêt d'urgence en pleine navigation | 11 | `test-navigateur.mjs`, Windows compris | Une fois chez lui |
| 10 | Redémarrage après coupure | 05 | `recette-equipe-pauses`, `endurance.mjs` | Fermer la fenêtre en plein passage |
| 11 | GPT-OSS 20B réel | 23 à 28, 41 | Service Ollama fictif, avec les réponses relevées par Ahmed | **Seul Ahmed peut le prouver** |
| 12 | Proposition de CV exploitée | 26, 35 | `recette-moteur-local`, `recette-savoir-des-autres` | Relire une vraie proposition |
| 13 | Dialogue libre | 16 à 18, 44 à 46 | `recette-reporting-assistant`, `test-reporting.mjs` | Dix questions à lui, avec GPT-OSS |
| 14 | Appel depuis le PC | 19, 21 | `test-reporting.mjs`, `test-voix.mjs` : vraie écoute et vraie voix, sur un vrai Windows aussi ; micro simulé | Vrai micro |
| 15 | Appel depuis l'iPhone | 20 | `test-mobile.mjs` : même appel dans Chromium, HTTPS réel, coupure du réseau | **Non validé tant que l'iPhone n'a pas servi** |
| 16 | Agents pilotés par la conversation | 17 | `recette-reporting-assistant` : l'effet est vérifié dans la base | — |
| 17 | Réunion | 22 | `recette-assurance`, `recette-reporting-assistant` | — |
| 18 | Profils isolés | 30 | `recette-jp155`, `recette-reporting-assistant`, `recette-mobile-equipe` | — |
| 19 | Permissions du téléphone | 30 | `recette-mobile-equipe`, `recette-mobile-sessions` | Révoquer depuis le PC |
| 20 | Pression sur la mémoire | 04, 24, 25 | `recette-moteur-local`, `recette-voix-executions`, mesures simulées | Jeu ou visio pendant un passage |
| 21 | Endurance | 40 | Une heure, voir plus bas | 24 h, puis 72 h |
| 22 | Aucun appel payant | 25 | `recette-moteur-local`, `recette-jp163`, `recette-dependances` | Aucune clé OpenAI n'est demandée |
| 23 | Anomalies relevées | 34 à 39 | `recette-savoir-des-autres`, toute la suite sans OpenSSL | Compter les essais sur son PC |

## Pourquoi 632 essais au lieu de 649

Windows n'a pas OpenSSL. Deux fichiers d'essais HTTPS du téléphone s'arrêtaient dès leur ouverture : leurs 17 essais n'étaient jamais comptés. Sept autres se déclaraient ignorés, d'où 18 au lieu de 11. Aucun échec n'était caché, mais **17 essais de sécurité ne tournaient pas sur ce PC**, et le guide ne le disait pas.

Reproduit ici en masquant OpenSSL : 632 et 18, exactement les chiffres d'Ahmed. Les essais fabriquent maintenant leurs certificats avec l'autorité de JobPilot. Même nombre avec ou sans OpenSSL : **703 essais**.

## Défauts trouvés en chemin

| Défaut | Origine | État |
|---|---|---|
| La file d'agents tournait à vide : 7 341 passages en 0,3 s, un cœur occupé, 1 073 Mio | **Mon lot 01**, vu par l'essai d'endurance | Corrigé, environ 105 Mio au repos, essai ajouté |
| Une phrase fausse du modèle acceptée quand son chiffre était aussi celui de l'heure | Mon lot 05 | Corrigé, essai ajouté |
| 81 alertes pour un seul passage de l'équipe | Réglage « toutes » par défaut | « Importantes » par défaut |
| Entre minuit et 1 h, la date du jour refusée comme date de dépôt | Date UTC au lieu de la date locale | Corrigé |
| Débordement horizontal sur téléphone | Adresses et noms longs | Reproduit de 320 à 390 points, corrigé |
| `setup:browser` effaçait les modules du courrier | `npm install --no-save` | `npm run setup -- …` garde l'existant |
| « Ma collègue développe en Python » donnait Python au candidat (F1) | Règles de lecture du CV | Corrigé |
| Après la mise à jour, l'ancien plafond enregistré (3 à 10 appels par jour) aurait rendu Reporting muet | Ancien écran du moteur, qui enregistrait toujours un plafond | Les conseils du PC le remplacent, un vrai choix reste |
| PC trop chargé : l'agent lourd attendait 30 secondes, ceux qui comptaient sur lui partaient avant lui | Mon lot 01, **vu sur le macOS de GitHub** | L'ordre tient ; après une dizaine de minutes, les agents légers avancent |
| À « As-tu déjà envoyé des candidatures ? », un modèle qui répond « J'en ai envoyé 12 » n'était pas arrêté | Mon lot 05, **trouvé en jouant le guide d'Ahmed** | Relecture refaite, 111 phrases d'essai de plus, nombre réel d'envois toujours donné au modèle |
| La première question d'une conversation pouvait s'afficher deux fois pendant la réponse | Mon lot 05, vu sur GitHub | Une seule fois, essai ajouté |
| Codes internes affichés en anglais (« pending », « manual ») sur plusieurs écrans | Antérieur, trouvé en jouant le guide | Libellés français, contrôlés sur les 41 écrans |
| Dans un incident, un clic avant la fin de la réunion perdait une action | Antérieur, **vu sur le vrai Windows de GitHub** | Les actions attendent leur tour |
| Une coupure pendant le téléchargement des voix arrêtait l'installation | Mon lot 06, vu sur GitHub | Trois nouveaux essais |
| `node-forge` 1.4.5, outil de construction de l'application native : 7 failles publiées | Avis de sécurité récents | Passé en 1.6.0. JobPilot sur PC ne l'utilise pas |
| Le petit modèle d'écoute (Whisper base) inventait une phrase sur un silence | Mon lot 06, **vu sur le vrai Windows de GitHub** | Un silence n'est plus envoyé au modèle. Le PC d'Ahmed utilise le grand modèle ; le petit, conseillé sous 7 Go, reste moins fidèle et le dit |
| Adresse et souhaits envoyés au modèle local avec la ligne de CV (F2) | Extraits trop larges | Corrigé. Avec le réglage par défaut, rien ne sortait du PC |

## Résultats des essais

Sur `b0bc977`, sauf mention contraire. « Vrai Windows » veut dire une machine Windows Server de GitHub, pas le PC d'Ahmed.

| Où | Quoi | Résultat |
|---|---|---|
| Ici, Linux, copie propre | `npm run recette`, 17 suites, dont PM2, Prometheus, Redis et disque plein réels | **17 sur 17**. [Journal](../RECETTE_COMPLETE.md) |
| Ici | `npm test` | 703 essais, 700 réussis, 0 échec, 3 non exécutés |
| Ici | `npm test` sur une machine simulée en surcharge, sur `524c565` | 703, 700, 0, 3 |
| Vrai Windows | `npm test` | 703 essais, 692 réussis, 0 échec, 11 non exécutés |
| Vrai Windows | Navigateur visible avec Chrome, puis avec Edge | 9 sur 9, deux fois |
| Vrai Windows | Voix : ce que le PC lit, il doit le comprendre | 9 phrases sur 9 |
| Vrai Windows | Les six parcours de la recette d'Ahmed | réussis |
| macOS de GitHub | `npm test`, chiffrement, installation | 703 essais, 694 réussis, 0 échec, 9 non exécutés ; le reste réussi |
| GitHub | Tous les contrôles de la PR | **20 sur 20** |
| Ici | Interface sur 41 écrans, dans Chromium ; Firefox sur GitHub | 102 étapes sur 102 |
| Ici | Contre-recette de ChatGPT, non modifiée | 20 sur 20 |
| Ici | Témoins F1 et F2 de ChatGPT | 30 sur 30 ; adresse et souhait absents |
| Ici | Endurance sur `fa41275`, 60 min, 1 000 offres, 30 passages, 3 redémarrages, sans modèle | réussie : 0 erreur, 0 doublon, mémoire de 108 à 101 Mio |
| Ici | Endurance sur `b0bc977`, 45 min, même charge, 4 redémarrages dont 2 coupures nettes | réussie : 23 passages, 0 erreur, 1 000 offres sur 1 000, mémoire de 109 à 94 Mio, reprise en 0,3 s |
| Ici | Mise à jour depuis `e56c6ff` avec des données, puis retour en arrière | réussie, données et réglages gardés |
| Ici | Gitleaks sur tout l'historique ; CodeQL, 87 règles, sur `fb8bcc1` | 0 secret, 0 alerte. Depuis, seuls des essais ont changé |

Les essais « non exécutés » demandent un outil absent : antivirus fictif POSIX, bubblewrap, Poppler, Tesseract, signaux Unix. Chacun dit lequel.

**Échecs rencontrés pendant le lot.** La CI a échoué plusieurs fois avant ce résultat. Chaque cause est dans le tableau des défauts ci-dessus, ou venait des essais eux-mêmes : témoin aléatoire pris pour un téléphone, port libre repris par un essai voisin, machine d'essai surchargée, texte guetté pendant un cinquième de seconde, serveur interrogé 90 ms trop tôt après une coupure. Cette dernière erreur touchait aussi l'outil d'endurance d'Ahmed : elle est corrigée. Aucun essai n'a été supprimé ni assoupli pour passer.

## Ce qui n'a pas été essayé

- **Le vrai PC d'Ahmed** : GPT-OSS 20B, la RX 6900 XT, la pression sur la mémoire. Les réponses d'Ollama et de Windows sont celles qu'il a relevées, rejouées par un service fictif.
- **Un vrai micro et un vrai iPhone.** Un navigateur de PC réglé à la taille d'un iPhone n'est pas un iPhone.
- **Les vrais sites d'emploi.** Tout a été lu sur des sites fictifs. Le premier essai réel demande l'accord d'Ahmed, sur une page carrières qui l'autorise.
- **24 h et 72 h.** L'outil est prêt : `npm run endurance -- --heures 24`.
- **Une personne qui n'a jamais vu JobPilot.**

Le guide d'Ahmed (`JobPilot-Recette-complete.pdf`, 31 pages) reprend ces points un par un, avec les commandes PowerShell. J'ai joué moi-même ses parties 3 et 6 sur l'interface, avec un modèle simulé : c'est ce qui a révélé trois des défauts ci-dessus.

## Limites à connaître

1. **LinkedIn, Indeed, HelloWork, Welcome to the Jungle et Apec ne sont pas lus par un agent.** Soit leurs règles l'interdisent, soit je n'ai trouvé aucune autorisation. JobPilot prépare la recherche avec les mots-clés et les filtres, Ahmed l'ouvre, puis garde une annonce avec l'extension ou un copier-coller. Détail par site : [SOURCES_EMPLOI.md](../../SOURCES_EMPLOI.md).
2. **France Travail et Adzuna passent par leur service officiel** : il faut une clé gratuite.
3. **Pas de visioconférence avec plusieurs agents animés.** L'appel montre un visage animé. La réunion garde ses avatars, son texte et la voix de l'appareil.
4. **L'application native (Android, iOS) n'a pas les nouveaux écrans.** Le téléphone passe par la page web installée.
5. **Le téléphone doit rester sur l'écran d'appel** : iOS coupe le micro d'une page en arrière-plan.
6. **La notification d'appel** est une alerte dans JobPilot. Avec Web Push réglé, elle arrive aussi écran fermé ; ce n'est pas une sonnerie.
7. **La qualité des réponses dépend du modèle.** Chaque phrase est relue, mais cette relecture reconnaît des tournures : sur des phrases jamais vues, 7 sur 20 étaient encore mal jugées au dernier passage, corrigées depuis. D'autres passeront. Le vrai verrou est ailleurs : Reporting n'a aucun outil pour envoyer, supprimer ou changer un droit.
8. Le modèle d'écoute se trompe sur certains noms propres. Les noms des agents sont rétablis, pas ceux de toutes les entreprises.
9. L'arrêt de Node 24 s'est bloqué une fois en fin d'essai, base déjà fermée et données intactes. Le blocage était dans Node, pas dans JobPilot ; l'essai force l'arrêt au bout de 30 secondes et le dit.
10. Sous Windows, Node.js ne donne pas la charge du processeur : JobPilot n'y surveille que la mémoire, la carte graphique et le disque avant de lancer un agent.
11. Usage conseillé jusqu'à 10 000 offres, comme avant.

## Décisions pour Ahmed

1. **CR-06.** « Exploitation » écrit seul dans une annonce compte aujourd'hui comme du support et de la production. Une annonce agricole peut donc remonter. Je propose d'exiger un second mot du métier. Cela change le classement : je ne le fais pas sans un oui.
2. Accepter la limite conseillée de 10 000 offres.
3. Dire si l'appel vocal entre officiellement dans la V1.
4. Autoriser les fusions, une à une, après sa recette et la contre-revue.

## Verdict

**Mon avis : la V1 est prête à être recettée par Ahmed. Elle n'est pas encore à recevoir.**

Pourquoi elle est prête : les 23 scénarios ont chacun une preuve automatique rejouable, ou une preuve sur un vrai Windows. Toutes les anomalies de la première recette sont corrigées, sauf CR-06, qui attend une décision. Aucun défaut bloquant connu n'est ouvert.

Pourquoi je ne la dis pas reçue :

1. Cinq preuves n'existent que chez Ahmed : GPT-OSS sur sa carte, son micro, son iPhone, un vrai site carrières, 24 h puis 72 h.
2. Je ne réceptionne pas mon propre travail. La contre-revue de ChatGPT sur ce lot n'est pas faite.
3. JPC-013 demande un tiers indépendant. Ses critères ne sont pas remplis : il reste ouvert.

Recevable **avec réserves** si les parties 1 à 8 du guide passent et si la contre-revue ne trouve rien de bloquant. Réserves proposées : 72 h, application native, visioconférence à plusieurs. **À reprendre** au premier envoi non demandé, à la première donnée vue sur le mauvais profil, ou si Reporting affirme un acte jamais fait.

## À contre-vérifier par ChatGPT

1. **Reporting.** Trouver une phrase libre qui déclenche une action non demandée, ou qui fait dire à Reporting un acte jamais fait. Points d'entrée : `understand` dans `lib/assistant-intents.mjs`, `unproven` dans `lib/assistant-review.mjs`. **Écris tes propres phrases avant de lire les miennes** (`tests/fixtures/phrases-reporting.json`).
2. **File de tâches.** Couper, reporter et relancer au même moment. Une tâche perdue ou faite deux fois est bloquante : `lib/task-queue.mjs`.
3. **Pauses.** Une réponse 429 sans heure, avec une date passée, ou avec un délai absurde : `lib/provider-pauses.mjs`.
4. **Droits du téléphone.** Un appareil associé avant ce lot ne doit rien gagner : `lib/mobile-pairing.mjs`, `server/modules/mobile/team.mjs`.
5. **Navigateur.** Une page qui redirige vers le réseau local, un site interdit atteint par redirection : `lib/browser-service.mjs`, `lib/browser-search.mjs`.
6. **Voix.** Aucun son écrit sur le disque ni dans un journal : `lib/voice-worker.mjs`.
7. F1 et F2, avec d'autres phrases que ses témoins `faits.mjs` et `profils.mjs`.
