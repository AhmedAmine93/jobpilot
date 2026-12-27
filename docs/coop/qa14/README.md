# JobPilot V1 • Avis de contre-revue du lot 14

27 décembre 2026 • Pour Ahmed et Claude. Revue technique sur données fictives, contribution antérieure à #33, aucune auto-approbation. **JPC-013 ouvert.** Aucune fusion, modification des protections, clôture, publication ni action métier réelle.

| Décision | Avis et condition de levée |
|---|---|
| Démo locale | **GO conditionnel** sur 16ab374, guide v4 pages 2 à 4, texte synthétique, mode Règles, aucun compte ni dépôt. Ajouter le contrôle F1 ci-dessous. |
| Fusion vers dev | **NO-GO aujourd’hui.** Préférer #38 seule après corrections F1 et F2, préparation du suivi F3 demandé pour la V1, réception PC, cible dev, règles actives vérifiées, discussions traitées, CI sur la bonne cible et accord écrit d’Ahmed. Distinguer une intégration de travail et la réception finale. |
| Actions réelles | **NO-GO.** Évaluation indépendante des P0 sur le candidat, preuves de confinement et de confidentialité, validation des risques, puis autorisation explicite par essai. |
| Publication | **NO-GO.** Outre les conditions précédentes, mesure de supervision, arbitrage A06, appareils et OS réels, contrats externes, bêta, juridique, signature et restauration. |

## Quelle version a été examinée ?

Code **16ab374ede95d57316aae53add8f7e4edfbc5d19**. Tête #38 **f3faeef0265ecce5b1098bb8539dc128c8b1a7d1**, brouillon visant le lot 13. Deux commits supplémentaires, uniquement cinq documents. Depuis 6bc76ab, deux commits de code et tests sur public/core.mjs, recette-contre-revue-faits et search-v24. Depuis #37, 41 chemins au total sur la tête. L’index Graphify 33a34f6 est périmé. Copie isolée reconstituée via GitHub à partir du lot 13 et du delta de #38, avec 117 fichiers de tests de premier niveau. Pas d’attestation d’identité binaire d’un clone complet.

## Proposition d’intégrer uniquement la #38

**Oui pour le chemin d’intégration.** GitHub compare, base de chaque ligne contre f3faeef, retourne zéro commit de retard dans tous les cas.

| Base | SHA | Avance de #38 |
|---|---|---:|
| main | 89b8723 | 211 |
| dev | 19932d1 | 111 |
| #27 | a548d3b | 108 |
| #28 | 13c0cba | 99 |
| #29 | 8781445 | 91 |
| #30 | aa5971d | 81 |
| #31 | 5ca4236 | 63 |
| #32 | 79dd0f7 | 54 |
| #34 | c74b58f | 37 |
| #33 | 83c0d0a | 24 |
| #37 | 4f7944d | 14 |

À ces SHA, dev est ancêtre. Une fusion Git ordinaire sans changement concurrent aurait le même arbre que la tête. Aucune fusion effectuée. Recontrôler l’ascendance en cas de nouveau commit. Le diff visible vers #37 ne suffit pas pour autoriser la mise à jour de dev.

1. Faire relire les correctifs sur #38. Conserver les références des neuf PR. Vérifier leurs discussions et les modifications non intégrées éventuelles. Éviter les fusions intermédiaires et la réécriture de l’historique.
2. Après décision du propriétaire, faire viser dev à #38, revoir le diff cumulé par lots et le commit de test GitHub. Vérifier que les PR historiques ne portent aucun travail plus récent. Si dev a avancé, refaire comparaison et essais.
3. Vérifier les protections réellement actives, les approbations requises, Quality gate, Gitleaks, CodeQL et les jobs déclenchés par chemins, en particulier image et préproduction. Un changement de cible seul peut laisser certains contrôles absents. Aucune preuve de CodeQL GitHub sur #38 ici. Ne pas substituer au contrôle attendu le résultat CodeQL local déclaré.
4. Après réception et autorisation d’Ahmed uniquement, préserver l’ascendance lors de l’intégration. Comparer les arbres, confirmer la présence des neuf têtes sur dev, attendre sa CI puis traiter les PR devenues redondantes. Ne pas fermer en masse les tickets ou les PR à l’avance.

### Trois tests déjà présents

- **search-v24.test.mjs:9,46**. La date de départ fixe moins un jour place l’offre au 20 décembre 2026 12 h UTC. Sept jours plus tard, soit le 27 à 13 h à Paris, elle sort de la fenêtre. La même fixture est présente dans dev et les neuf têtes. J’ai reproduit 10/11 sur le lot 13 puis 11/11 sur le lot 14 dans la sélection ciblée. Seule la date de cette annonce simulée devient relative. Les assertions de pagination restent. Acceptable. Ajouter ensuite une horloge injectée pour les bornes exactes de sept jours.
- **recette-mobile-qr-web.test.mjs:164**. L’ancien instant tombait au-delà du délai de purge. Cinq minutes avant le test permettent de contrôler le 429 sans expiration. L’assertion que lastSync ne change pas reste active. Tests de purge dédiés à partir de recette-contre-revue-mobile:133. Acceptable.
- **recette-isolation.test.mjs:63–97**. Le test exige désormais le refus NOT_ISOLATED/409 si le disque n’est pas confiné. Le témoin doit rester intact en mode par défaut. Le cas explicitement non strict contrôle encore le réseau. Les essais du service vérifient aussi que l’outil ne démarre pas, que le PDF passe au lecteur interne et que l’image est refusée. Acceptable pour le comportement par défaut, pas de garantie pour une dérogation.

## Résultats reproductibles

| Source | Résultat et limites |
|---|---|
| Témoin initial | Fichier de #38 identique octet par octet à la copie d’audit ea6ff59. 20/20. |
| Tests lot 14 et trois anciens fichiers | 59 tests, 57 réussis, 0 échec, 2 ignorés localement. Unshare seul et Node seul testés. Bubblewrap positif observé en CI Ubuntu. |
| Suite locale Node 24.24.0, Linux | 591 tests, 576 réussis, 11 échecs et 4 ignorés. Énumération des interfaces refusée par le banc. Échecs démo, mobile, certificat, trois contrats, JP-167, JP-154, support, pilotage et diagnostic. Doctor et inventaire des affectations réussis. |
| Même suite avec inventaire des interfaces simulé | 587 réussis, 0 échec, 4 ignorés. Les 11 échecs disparaissent en remplaçant seulement os.networkInterfaces par une boucle locale. Antivirus réel, coffre système, bubblewrap et outillage imposé non testés sur ce banc. Aucune mesure LAN. |
| CI officielle du code | 18 jobs sur 18. [Node Ubuntu](https://github.com/AhmedAmine93/jobpilot/actions/runs/52107712836/job/161123251193) donne 583 réussis, 8 ignorés. [Angular](https://github.com/AhmedAmine93/jobpilot/actions/runs/52107712836/job/161123251256) donne 29 tests unitaires, parcours Chromium et Firefox réussis, 444,42 kB initiaux et 114,39 kB estimés au transfert. Aucun test de téléphone physique. |
| Claude | 14/14, 588 réussis et 3 ignorés dans les deux modes, 219 formulations et quatre résidus déclarés. Ces chiffres n’ont pas été intégralement reproduits ici. |
| Nouvelle contre-recette | 29/30 sur le corpus ajouté, 27 intentions conformes, 54 refus de demandes mixtes ou hors contexte, 21 contrats contrôlés sur doubles. Voir F1 et F2. |

Les exécutions ne s’additionnent pas. L’image, la préproduction, les portails, les mails, le VPN, Ollama réel, Windows vierge et les clés officielles restent hors de ce rejeu. Les issues #35 et #36 restent ouvertes. Les contrôles anciens ne valent pas une nouvelle CI. Ne pas introduire les migrations de dépendances #3, #4, #6 ou #26 durant la qualification.

## Constats à traiter

### F1 • Bloquant métier • JP-027/028/033/035/216

**Preuve.** public/core.mjs:137–167, lib/applications.mjs:35–49, lib/quality-gate.mjs:74–96. Dans [faits.mjs](faits.mjs), un profil fictif dit « Ma collègue développe en Python, je travaille en SQL. » Pour une offre SQL et Python, Python devient declared, puis apparaît dans la synthèse, la lettre et skills. Le contrôle qualité signale seulement recipient, aucun défaut factuel. L’outil attribue au candidat le travail d’une autre personne. Aucun envoi effectué.

**Correction demandée.** Relier chaque fait à son auteur avant de le compter. À défaut d’attribution personnelle, conserver la phrase originale et demander confirmation hors du document final. Vérifier aussi l’équipe, l’employeur, le client et les pronoms en anglais. Le contrôle doit détecter une affirmation qui repose uniquement sur une mention attribuée à un tiers. Conserver SQL, garder le contrôle positif sur Python déclaré et vérifier les exports. Les 18 nouveaux scénarios A08 sur lettre, skills et question libre passent pour des faits absents ou des citations d’offre. Ils ne résolvent pas le défaut en amont.

### F2 • Priorité confidentialité avant utilisation d’un modèle • JP-099/121/161

**Preuve.** lib/inference.mjs:37–51,106–111, [profils.mjs](profils.mjs). Une ligne associe une expérience SQL, une formation Python souhaitée et une adresse fictive. Pour une offre SQL seule, evidenceInput sélectionne toute la ligne. Le champ coffre factice reste absent, mais l’adresse et le souhait sont inclus. Un retour local simulé sélectionnant l’extrait 1 les reprend dans la synthèse. C’est une collecte trop large dans la préparation du contexte local. Aucun transfert vers un service externe n’est démontré. Le souhait est recopié comme souhait.

**Correction demandée.** Extraire les propositions pertinentes, masquer les coordonnées avant l’inférence, séparer les références de texte de leur rendu et contrôler les extraits choisis. Valider que seul le fait SQL pertinent subsiste pour le modèle, sans changer l’original, y compris si plusieurs informations partagent une ligne. Ajouter cas téléphone et adresse, vérifier cache, traces et réutilisation après changement de profil. Garder la rédaction assistée désactivée sur données privées jusque-là.

### F3 • Fonction demandée incomplète • JP-233/237, JPC-011

lib/command-center.mjs:7–48 fournit des mesures et des preuves. desktop-ui/src/app/features/pilotage/command.ts:69,95,107–126 charge à l’ouverture, sur Actualiser et après commande. core/live.ts recharge explicitement. core/poller.ts:19–27 lit activité et notifications toutes les quatre secondes, pas cette vue de commande. Un état affiché peut donc vieillir pendant le travail. Ne pas déduire une latence de rendu du test SQLite. Actualiser automatiquement par profil avec curseur, reprise sans doublon et indication d’obsolescence. Critère dans [SUPERVISION.md](SUPERVISION.md), 100 changements rendus, p95 proposé ≤2 s et état périmé après deux battements manqués.

### F4 • Faible, libellé et diagnostic • JP-084/151

mobile/app.mjs:302–310, native-app/src/contact.ts et tests/recette-contre-revue-mobile.test.mjs:225–242. Le 429 est corrigé et le 403 distinct. Le 503 et la coupure de transport donnent tous deux « Hors ligne / PC inaccessible ». Le test réclame la même chose pour les deux malgré son titre. Distinguer service temporairement indisponible et réseau coupé si cette distinction est attendue. À minima corriger le titre et décrire le repli. Aucun effet de bord ni double envoi observé.

## Bilan des autres écarts

A02 conforme dans les simulations, y compris brouillon perdu après quinze minutes. Vérifier en veille réelle puis au retour au premier plan sur les deux OS mobiles. A03 conforme par défaut sur les configurations exercées. A05 notice alignée et essai de reprise après deux redémarrages réussi. A07 cycle HTTP retiré et test de cycle vert. L’écriture de zéro octet est arrêtée dans le scénario de recette-contre-revue-socle:106. A06 reste ouvert. Je recommande 10 000 offres comme domaine conseillé à confirmer par Ahmed, sans promesse à 20 000 où Claude rapporte 98 à 104 Mo pour 100 visés.

## Pièces pour la réception

- [237 tickets](TICKETS.csv). Avis A, 6 preuves automatisées ciblées reprises sur le code. B, 193 qualifications incomplètes. C, 7 réserves fonctionnelles ou de mesure incluant la supervision renforcée. E, 24 dépendances principales d’Ahmed. F, 7 dépendances extérieures. Aucun changement de statut. Sur les 147 P0, respectivement 3, 120, 2, 15 et 7. Aucune certification de l’ensemble du code.
- [71 contrôles](CONTROLES.csv) rapprochés par titre ou préfixe et fichier de test. [34 contrôles éditeur](REL.csv). [Rôles](ROLES.csv). [Supervision et protocole](SUPERVISION.md). [Jobs par SHA](JOBS_V1.csv).
- Pour les deux matrices, ordre des signes Linux direct, simulation d’interface, CI Ubuntu code. ✔ réussi, ✖ échec, ﹣ ignoré, · non rapproché. Les chemins sont des pistes existantes, pas une preuve par clause. 80 lignes de tickets ont seulement un rapprochement par fichier et 16 n’ont pas de titre Node identifié. Les autres liens sont aussi à vérifier au niveau des assertions. Ne pas compter les contrôles comme des tickets.
- Auto-évaluation ASVS du dépôt, 180 conformes selon l’auteur, 10 partiels, 2 non conformes et 61 sans objet. Niveau 2 non atteint. L’examinateur doit être extérieur aux réalisations qu’il valide.

## Rejeu sur copie isolée de cette branche

Utiliser Node 24 et le garde réseau du dépôt. Les deux scripts faits et profils sortent volontairement avec le code 1 tant que les écarts persistent. Ne pas modifier le produit ni désactiver les garde-fous pour obtenir une réussite.

~~~bash
export JOBPILOT_MOBILE=0 JOBPILOT_PUSH=0
export NODE_OPTIONS=--import=./scripts/ci-network-guard.mjs
node docs/coop/contre-recette-v1.mjs
node --test tests/recette-contre-revue-*.test.mjs tests/recette-isolation.test.mjs tests/recette-mobile-qr-web.test.mjs tests/search-v24.test.mjs
node docs/coop/qa14/faits.mjs
node docs/coop/qa14/profils.mjs
node docs/coop/qa14/activite.mjs
npm test
npm run doctor
~~~

Conserver séparément les résultats directs et simulés. Le guide de démo v4 reste sur le bon code. Pendant la recette, ajouter le cas F1 au scénario de la page 3 et signaler toute commande manquante page 6. Ne pas saisir de données personnelles pour F2.
### Instantané de la tête documentaire

Au relevé de f3faeef, 15 des 17 jobs créés sont réussis. Les deux jobs macOS de chiffrement/coffre/isolation et d’installation neuve restent en file. La porte qualité globale n’est pas attestée. Voir la [CI de la tête documentaire](https://github.com/AhmedAmine93/jobpilot/actions/runs/52110648993). Aucun workflow n’a été relancé ici. Neuf tests de documentation et livraison réussissent localement après ajout du dossier de revue.

Simulation locale facultative pour distinguer l’erreur d’inventaire réseau du résultat réel, dans une copie jetable. Ce préchargement ne constitue ni une isolation réseau ni une preuve LAN.

~~~bash
NODE_OPTIONS="--import=./scripts/ci-network-guard.mjs --import=./docs/coop/qa14/boucle-locale.mjs" npm test
~~~
