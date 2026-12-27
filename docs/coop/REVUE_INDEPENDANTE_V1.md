# JobPilot V1 · Contre-revue du lot 13

27 décembre 2026 • Pour Ahmed et les relecteurs • Avis technique contradictoire. J’ai contribué à la #33. Aucun visa indépendant, aucune clôture, aucune habilitation à effectuer un envoi.

| Décision proposée | Avis | Conditions de sortie |
|---|---|---|
| Recette locale | **GO conditionnel** | Sur le code 6bb2cc8, guide v3 pages 2 à 4, données synthétiques, texte collé, aucun compte ni connecteur. Consigner le résultat même si KO. |
| Fusion vers dev | **NO-GO aujourd’hui** | Traiter A01–A04 et A08, recevoir la recette PC, activer et vérifier les règles par le propriétaire, résoudre les brouillons, obtenir l’accord écrit et des contrôles verts sur les bonnes bases. |
| Actions réelles | **NO-GO** | JPC-013 ouvert, contrôle des affirmations incomplet, isolation et purge incomplètes. Exiger avis extérieur écrit et consentement par opération. |
| Publication | **NO-GO** | En plus, sécurité, droit, licence, téléphones, fournisseurs autorisés, clé propriétaire, reprise, bêta et décision d’Ahmed sur le même candidat. |

## Quelle version ?

- GitHub #37, code **6bb2cc8fd63fdf0fcdacc0efb224b4813ccfdf6a**, tête **4f7944d4a4e070dc000cfcf76311d741c9a0c665**. La différence est un commit sur six documents. Code identique. Pour le guide, employer le premier SHA.
- GitHub compare donne 10 commits d’avance et 0 de retard sur #33 (83c0d0a), 23/0 sur #34 (c74b58f), 97/0 sur dev (19932d1) et 197/0 sur main (89b8723). Les quatre sont ancêtres. Ce constat ne garantit pas la CI du prochain commit de fusion.
- Copie de travail isolée reconstituée depuis les fichiers GitHub, avec les 113 fichiers tests de premier niveau et le delta de 51 chemins depuis #33. Pas de clone exhaustif certifié octet par octet. Graphify renvoyait 33a34f6, écarté. Sources de référence dans le dépôt, en particulier le registre, les rapports de livraison §13–14 et de stabilisation §3–12, les matrices et l’ADR 0009. Les propositions PostgreSQL de CONTRACTS_V1 ne supplantent pas le gel.
- Inventaire automatisé et lecture ciblée. Le contrôle exhaustif de chaque clause sur matériel et le rejeu indépendant des 14 suites ne sont pas acquis. La répétition des neuf fusions, le cycle 14/14 et la signature jetable sont les observations de Claude.

## Ce que les preuves permettent de dire

[Matrice des 237 tickets](MATRICE_PREUVES_V1.csv) • [69 contrôles](PREUVES_JPC_013.csv) • [Jobs GitHub](JOBS_V1.csv) • [Angular](AUDIT_ANGULAR_V1.md) • [Agents](AUDIT_AGENTS_V1.md) • [Livraison](CHECKLIST_RELEASE_V1.md).

Les 365 lignes comprennent 348 JP et 17 JPC. Une ligne par identifiant V1, 147 P0 et 90 P1. Une qualification et sa fonctionnalité conservent leurs identifiants distincts. Aucune ligne de contrôle ou de test n’est ajoutée au compteur. JP-013/143 et JP-014/173 partagent leurs preuves. Les sept transferts V2 ne sont pas déduits une seconde fois.

| Classe | Nombre | Interprétation |
|---|---:|---|
| A | 6 | Assertions examinées et reproduites sur le périmètre automatisable de ces tickets. Réception distincte. |
| B | 191 | Traces d’implémentation ou de préparation, totalité des clauses non certifiée par cette revue. Ne signifie pas 191 défauts. |
| C | 9 | JP-027, 028, 033, 035, 068, 084, 118, 151, 216. Écart concret de portée, fonction ou mesure. |
| D | 0 | Aucune absence intégrale démontrée. |
| E | 24 | Intervention principale d’Ahmed, matériel, choix ou accès. |
| F | 7 | Intervention principale d’un tiers. |
| G | hors total | Sept transferts du périmètre initial, JPC-002 à 006, 008 et 009. |

Sur les 206 annoncés testés, 6 + 191 + 9. **Les 31 blocages du registre ne représentent donc pas seuls le travail restant.** Voir les colonnes préparation IA et preuve à obtenir pour chaque E/F. Ces classes sont des avis, sans effet sur ASSIGNMENTS. Les chemins sont des points de départ existants, parfois documentaires. Le rapprochement de titres, préfixes de contrôle et fichiers déclarés est mécanique. Un titre commun ou une ligne « fichier seulement » ne prouve pas l’exigence. Les exemples sont plafonnés. Le champ déclaratif reprend le registre tel quel, y compris les limites antérieures. Un test paramétré ou sans identifiant peut ne pas être reconnu.

## Exécutions distinctes

| Preuve | Résultat et limites |
|---|---|
| Linux Node 24.24.0, ciblé | 37/37, recette-affirmations-cv, ecriture-courte, v1-correctifs, verrou, mobile-natif, mots-du-cv. Doctor et contrôle du registre réussis. |
| Suite locale normale | 564, dont 549 réussis, 12 échecs et 3 ignorés. Node ne peut énumérer les interfaces dans cet environnement. Échecs en cascade sur diagnostics, démo, HTTPS mobile, contrats et support. |
| Même suite avec interface locale simulée | 560 réussis, 1 échec JP-118, 3 ignorés. Les 11 autres échecs disparaissent. Aucune conclusion sur un LAN réel. |
| CI Ubuntu du code, job 161072663948 | 557 réussis sur 564, 7 ignorés, 0 échec. Isolation bubblewrap. Les jobs spécialisés sont séparés. |
| Claude, poste Linux | 561 réussis, 3 ignorés. Ce chiffre n’est pas reproduit ici. |
| Contre-recette volontaire hors suite | 20 vérifications, 12 conformes, 8 écarts regroupés en A01, A02, A04, A08. Code de sortie 1 attendu tant que les écarts persistent. |

Ordre des signes dans les CSV : Linux direct, Linux avec inventaire réseau simulé, Ubuntu CI du code. ✔ réussite, ✖ échec, ﹣ ignoré, · sans correspondance exacte. Les trois ignorés locaux concernent antivirus réel, coffre système et outillage imposé. Jamais de somme entre les exécutions. Aucune donnée ni action métier réelle.

Depuis la racine de cette branche d’audit, sous Linux, données de test uniquement :

```sh
export JOBPILOT_MOBILE=0 JOBPILOT_PUSH=0
export NODE_OPTIONS=--import=./scripts/ci-network-guard.mjs
node docs/coop/check-assignments.mjs
node --test tests/recette-{affirmations-cv,ecriture-courte,v1-correctifs,verrou,mobile-natif,mots-du-cv}.test.mjs
npm test
npm run doctor
node docs/coop/contre-recette-v1.mjs
```

Pour reproduire la seconde mesure uniquement, utiliser le préchargement local décrit dans [le témoin](simulation-reseau-v1.mjs) avec `NODE_OPTIONS="--import=./scripts/ci-network-guard.mjs --import=./docs/coop/simulation-reseau-v1.mjs" npm test`. La simulation remplace uniquement l’inventaire par la boucle locale. Ne jamais en faire la configuration de la CI.

## Écarts et critères de levée

### A01 · Bloquant métier · JP-027/028/033/035/216

`public/core.mjs:72–108`, `lib/applications.mjs:35–49`, `lib/quality-gate.mjs:61–74`. « SQL et traitement des incidents » conserve SQL sans fabriquer ITSM / RUN. Les négations Docker, Kubernetes et Java du témoin sont corrigées. Mais « Formation Python souhaitée », « Je ne connais rien à Python » et « Objectif : apprendre Python » ressortent déclarés. La synthèse ciblée ajoute Python, la lettre le rapproche du poste et la réponse skills le liste sans réserve. Un thème interne n’est pas le problème. C’est la perte du contexte dans les sorties. Le contrôle réutilise le même classement. Préserver la phrase source, traiter le souhait et la négation comme des réserves et demander confirmation si ambigu. Accepter lorsque les trois cas ne produisent plus d’acquis, que la phrase source reste intacte et que SQL positif reste reconnu. Rejouer PDF, DOCX et réponses.

### A02 · Bloquant confidentialité · JP-084/151

`MOBILE.md:69` promet une purge après quinze minutes. `mobile/app.mjs:288,310–311` conditionne la purge à l’absence de modifications. Dans le DOM simulé, après seize minutes et une réponse 503, un événement fictif reste en mémoire avec dirty=true, zéro avec false. Ne prouve pas une capture d’écran physique. Séparer le traitement du brouillon de l’effacement des autres données et masquer l’écran privé à échéance. Tester brouillon, formulaire, arrière-plan et reconnexion. Aucun élément privé accessible après délai, aucune écriture à la reconnexion sans accord, politique de brouillon expliquée.

### A03 · Bloquant isolation · JP-118

`lib/sandbox.mjs:70,175–176`, `server/modules/protection/service.mjs:33`. Le repli Linux unshare annonce files=false. La valeur stricte par défaut vise Windows. Le test existant `tests/recette-isolation.test.mjs:63–84` échoue deux fois sur la postcondition de confinement du témoin synthétique. Le même contrôle passe avec bubblewrap sur Ubuntu. L’isolation réseau seule ne justifie pas le statut complet. Refuser par défaut tout outil externe si le confinement requis manque et garder le lecteur intégré. Tester le refus au niveau du service et les deux environnements Linux. Ne pas supprimer l’assertion pour verdir la suite.

### A04 · Majeur · JP-084

`mobile/app.mjs:31,48,289,310,315`. La première lecture de session avec 429 déclenche limited puis le catch initial affiche « Hors ligne ». 403 prend aussi ce chemin. Le poll périodique distingue le 429. Au démarrage, garder le statut limité et permettre une reprise temporisée, distinguer le refus de permission, l’indisponibilité 503 et la révocation 401. Accepter quand les deux cas du témoin n’affichent plus « Hors ligne » et que l’utilisateur peut reprendre sans nouvelle mutation.

### A05 · Documentation · JP-143

`docs/AUDIT.md:42–43` décrit une dette de reprise, tandis que `lib/mail-accounts.mjs:49–50` et `lib/recruiter-watch.mjs:47` émettent une activité lors du passage en état incertain. Le test de reprise mail est vert. Un opérateur risque de mal interpréter la trace. Aligner la notice avec les chemins réellement couverts et vérifier séparément une seule trace par contact et aucun second envoi après deux redémarrages.

### A06 · Performance · JP-068

`RAPPORT_STABILISATION_V1.md §10` et `desktop-ui/src/app/features/jobs/jobs.ts:163`. Claude mesure 104 Mo à 20 000 offres pour 100 Mo, avec blocage pendant un cycle. Le découpage d’affichage conserve la collection entière. Refaire le benchmark sur le poste, documenter 10 000 comme domaine conseillé, paginer la lecture si nécessaire. Accepter à 20 000 si mémoire ≤100 Mo et cycle sans gel, ou demander une décision explicite sur le périmètre.

### A07 · Faible · Couplage HTTP

`server/http/respond.mjs:1` importe validate et `server/http/validate.mjs:2` importe fail depuis respond. Pas de panne observée. Le cycle rend l’initialisation fragile. Après le gel, isoler fail dans une feuille sans import HTTP. Accepter quand le cycle disparaît et que les contrats de refus et codes HTTP restent identiques.

### A08 · Bloquant contrôle des faits · JP-216

`lib/quality-gate.mjs:65–96`. Sur un profil SQL, ajouter à tour de rôle « Je maîtrise Kubernetes » au CV, au corps de lettre puis à la réponse skills. Seul le CV déclenche unsupported-skill. Les deux autres conservent seulement fraud-review, qui concerne un autre contrôle. Le test s’arrête à l’inspection du dossier, sans démontrer un envoi. Contrôler les affirmations personnelles de chaque champ, en séparant les exigences de l’offre et les citations. Accepter lorsque les trois divergences génèrent une alerte factuelle bloquante et qu’une offre mentionnant Kubernetes seule ne provoque pas de faux positif.

## Architecture, données et reprise

Le relevé statique des chemins relatifs dans lib, server et server.mjs retrouve 152 modules étudiés et 408 références locales résolues, dont 39 dans server/composition.mjs. Le point d’assemblage concentre le câblage, les routes délèguent aux services. A07 est le cycle trouvé. Analyse textuelle, pas une preuve d’absence d’autres cycles dynamiques. Parmi les fichiers sans entrée interne, release et release-keys ont des consommateurs dans scripts, server est l’entrée. Vérifier les consommateurs de documents avant tout retrait. Aucun fichier supprimé. La même fonction same est répétée dans applications, replies, learning et mobile-approvals. Mutualiser seulement après tests de contrats. Les plus gros modules incluent mail-accounts, reporting, pdf-reader et incidents. Limiter les futurs changements à des fonctions testables, sans refonte pendant le gel.

SQLite et stockage scellé restent le socle. Redis facultatif ne doit pas faire autorité. `server/storage/database.mjs:18,66,88` configure WAL, retour sur point de sauvegarde et index des envois. `schema.mjs:116–122` encadre les étapes et user_version par transaction. JP-299 passe en environnement réseau simulé et CI. Les traitements de reporting par profil et période (lib/reporting.mjs:128) et le classement de allJobs (lib/agents.mjs:69) méritent des plans de requêtes et mesures avant d’ajouter des index. Pas de preuve d’un index manquant.

| Vérification du lot | Observation | Limite |
|---|---|---|
| #35, JP-137 | runtime-lock:21–62 utilise une garde SQLite exclusive et reconnaît la garde abandonnée. Tests PID réattribué, instance active et huit démarrages concurrents réussis. lifecycle:39 gère les signaux et la fin bornée. | Partage incapable de verrouiller et anciens verrous à tester séparément. #35 reste une issue ouverte. |
| JP-123/125/166 | sealed-file:60–67 boucle sur les écritures courtes puis synchronise. Tests de disque plein, préservation de l’original, copie interrompue, migrations et retour arrière réussis. | Ajouter un cas de non-progression si le système renvoie zéro octet. Pas de coupure électrique physique. |
| JP-136 | recette-quotas:15–149 couvre cadence, attente, profil, agent, destination, libération après erreur. | Mesurer sur le PC réel avant calibrage. |
| JP-018 | source-policy:25–40 et recette-v1-correctifs:9 réussissent. Les cinq domaines du témoin sont refusés par la fonction pure. | La liste ne démontre ni les autorisations juridiques ni la couverture de toutes les instances. |
| JPC-016 | scripts/prepare-install.mjs:48–58 ouvre une fois, mesure puis lit le même descripteur, limite 200 Mio. Signature et empreintes testées avant extraction. | Signature officielle et poste propre à fournir. |

## JPC-013 reste ouvert

La matrice de 69 contrôles complète les 147 exigences P0 identifiables par filtre. Elle n’est pas une correspondance un pour un. Les résultats automatisés ne constituent ni un pentest ni une approbation par l’auteur. Un examinateur extérieur aux implémentations doit qualifier chaque preuve, environnement, réserve, date et SHA, puis signer son verdict avant la page 6. Ahmed décide ensuite des actions et des risques acceptables.

- Authentification, réauthentification, sessions et profils : tests JP-117, 154, 155, 156. Le PC prévoit certaines listes communes, l’écriture est liée au profil. Vérifier le périmètre affiché et la révocation sur les appareils.
- Confidentialité, coffre, données scellées, sauvegarde et quarantaine : JP-123 à 126, 130, 164–166 et tests/audit.test.mjs. Ne pas assimiler restauration d’une fixture et récupération sur disque propriétaire. Coffre et antivirus réels non vérifiés ici. A02 et A03 restent prioritaires.
- Permissions et contenus : contrats fixes, JP-157, 159, 161, 162, arrêt d’urgence, confirmation et contrôle de version. Les tests de connecteurs utilisent des substituts. A01 et A08 contestent le contrôle qualité.
- Doubles envois et journaux : JP-038/044/322, 143, 163 et 173. Préserver uncertain après interruption, rapprocher la preuve distante avant décision humaine. Aucun renvoi automatique. A05 à solder.
- ASVS du dépôt : 180 conformes selon l’auteur, 10 partiels, 2 non conformes, 61 sans objet sur 253. Les écarts V6.3.3 et V16.4.3 concernent le second facteur et l’export hors poste. Niveau 2 non atteint. L’absence d’export est un choix de confidentialité à arbitrer. Une acceptation de risque ne vaut pas conformité.
