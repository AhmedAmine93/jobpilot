# JobPilot V1 · Portes de livraison

État observé le 27 décembre 2026. Aucune case ne vaut ordre de fusion. L’avis motivé se trouve dans [la contre-revue](REVUE_INDEPENDANTE_V1.md). Le [détail par job](JOBS_V1.csv) indique SHA, base, run, résultat, étape défaillante quand fournie et lien vers le job. Instantané des runs retournés pour les têtes étudiées, sans les tentatives antérieures ni les anciens jobs des PR closes.

## Branches et contrôles

| PR ou branche | Tête | Base observée | Résultat des jobs retournés |
|---|---|---|---|
| main | 89b8723 | publication | Aucun run push retourné, statut inconnu |
| dev | 19932d1 | intégration | 5 verts, Angular et Quality gate en échec, Node macOS annulé |
| #27 | a548d3b | dev | 9/9 |
| #28 | 13c0cba | #27 | 11/11 |
| #29 | 8781445 | #28 | 13/13 |
| #30 | aa5971d | #29 | 13/13 |
| #31 | 5ca4236 | #30 | 15/15 |
| #32 | 79dd0f7 | #31 | 13/13 |
| #34 | c74b58f | #32 | 18/18 |
| #33 | 83c0d0a | #34, ancienne base observée cbd06b9 | 18/18, brouillon lors de la lecture |
| #37 code | 6bb2cc8 | #34 avec #33 intégrée | **20/20** |
| #37 documentation | 4f7944d | #34 | **19 réussis, 1 annulé**, brouillon |

**R01 · Majeur.** [Construction iOS simulateur #37](https://github.com/AhmedAmine93/jobpilot/actions/runs/52093344808/job/161077059616) annulée sans étape retournée. Ne pas attribuer une cause à l’annulation. Le code identique avait réussi. Exiger une exécution complète sur la tête à intégrer, puis sur la bonne base. Le job ne valide ni APNs ni téléphone. Aucune relance effectuée.

**R02 · Majeur.** [CI de dev](https://github.com/AhmedAmine93/jobpilot/actions/runs/51957261886), échec de npm run test:desktop, conséquence sur la porte qualité. Les lots cumulés ont une interface verte. Photographier la nouvelle base après chaque fusion autorisée et interrompre la chaîne à la première régression.

**R03 · Bloquant avant fusion.** .github/protection/dev-main.json décrit enforcement active, alors que le rapport de stabilisation §12 indique que les règles ne sont pas activées. Le fichier ne prouve pas l’état distant. Le propriétaire doit vérifier le ruleset 30309459, ses cibles et ses contrôles effectifs. Lecture seule depuis un compte habilité :

```sh
gh api repos/AhmedAmine93/jobpilot/rulesets/30309459 --jq '{etat: .enforcement, cibles: .conditions, regles: [.rules[].type]}'
gh pr view 37 --repo AhmedAmine93/jobpilot --json headRefOid,baseRefName,isDraft,mergeable
gh pr checks 37 --repo AhmedAmine93/jobpilot
```

16 PR ouvertes, dont neuf lots V1 et sept mises à niveau. Les 19 PR #7 à #25 sont closes. Les lots antérieurs incluent les journaux #14, registre #15, audit #16, profils #20 et Angular #25. Une PR close n’est pas à elle seule une preuve d’intégration. Les issues ouvertes sont #35 (correctif examiné dans #37, retest sur dev attendu) et #36 (migration Expo coordonnée).

## Avant fusion sur dev

- [ ] Reprendre les SHA, comparer les têtes aux bases et figer les preuves. Écarter toute correction non relue depuis 6bb2cc8. Référencer aussi la tête si seuls des documents changent.
- [ ] Corriger A01–A04 et A08. Sur une copie isolée, relancer les 20 contrôles du témoin et les suites officielles. Tester le service sur Linux avec et sans isolation complète. Aucune suppression d’assertion.
- [ ] Ahmed rejoue pages 2 à 4 du guide v3 sous PowerShell 7 dans une même fenêtre, avec données fictives, sauvegarde puis exercice de restauration. Consigner KO, non testé et réussite séparément. Actualiser le guide pour une nouvelle tête de code.
- [ ] Résoudre R01–R03. Faire vérifier la configuration par le propriétaire conformément à docs/PROTECTION_BRANCHES.md. Obtenir l’autorisation écrite d’Ahmed et le passage explicite des brouillons en prêts pour revue.
- [ ] Conserver l’ordre proposé **#27 → #28 → #29 → #30 → #31 → #32 → #34 → #33 → #37**, sous réserve des vérifications suivantes. Après chaque étape autorisée, vérifier que les PR restantes existent toujours et ciblent bien dev au moment de la fusion. Comparer les diffs restants. #37 contient déjà #33. Si GitHub considère une PR comme intégrée, prouver son ascendance et ne pas réappliquer ses changements.
- [ ] Préserver l’ascendance, éviter squash et réécriture automatique. L’essai des neuf fusions appartient à Claude. Vérifier indépendamment l’arbre candidat et ses contrats après intégration. Rejouer les trois OS et les jobs déclenchés par chemins, même lorsqu’un workflow est absent d’une tête.
- [ ] Attendre les discussions résolues, Quality gate, Gitleaks et CodeQL requis. Le dépôt rapporte une analyse #27 vers dev. Aucune exécution CodeQL GitHub prouvée sur #37. L’analyse locale déclarée ne s’y substitue pas. Stopper au premier échec de dev.
- [ ] Conserver l’ancienne interface et la démo. Ne pas déclarer la réception globale des tickets par simple fusion.

## Dépendances et reproductibilité

- Cinq workflows versionnés couvrent CI, sécurité des secrets, infrastructure, livraison et mobile. Sur le code, jobs Node, installation et isolation sur trois OS, Angular, navigateur, Android, simulateur iOS, image, staging, PM2, alertes et Gitleaks réussis. Pas de preuve de signature officielle des binaires utilisateur.
- SBOM local CycloneDX 1.5, 1 147 composants inventoriés via `node scripts/inventory.mjs --cyclonedx`. La présence d’un inventaire ne garantit ni l’absence d’alerte ni l’identité du binaire distribué. Conserver celui de l’artefact final et lier son empreinte au commit.
- npm ci s’appuie sur les lockfiles Angular et natif. Playwright 1.57.0 et PM2 7.1.4 sont installés séparément. Les images Redis 7.4-alpine, Prometheus v3.4.0, Alertmanager v0.28.1 et Grafana 12.0.6 de compose.yaml sont désignées par tags. Pour reproduire la livraison, enregistrer les digests et versions transitives puis comparer deux builds propres. Aucune égalité binaire attestée.
- #1 et #5 vertes, #2 en échec sur son ancienne base. Actualiser après stabilisation puis contrôler les workflows. Requalifier Playwright et Chromium avant d’ouvrir des pages publiques. Tester les connecteurs après tout changement de dépendance mail. #3/#4/#6 en échec à traiter ensemble sous #36, hors gel. Ne pas intégrer #26 TypeScript 7 en l’état, échecs et compatibilité à résoudre avec Angular. Les chiffres d’alertes du rapport §9 n’ont pas été revérifiés sur un registre public.

## Avant action réelle et publication

- [ ] **Avant le premier acte réel**, confier le dossier P0 et les cas contraires à un examinateur indépendant. Exiger un compte rendu daté et signé sur le SHA final. Solder JPC-013, JP-147 et JP-179 selon leurs critères. Décider du traitement des 12 écarts ASVS. Les démonstrations restent fictives jusque-là.
- [ ] Faire valider les notices et retraits par un juriste, consigner le choix de licence et les permissions par source. Utiliser uniquement des comptes de test autorisés et un destinataire consentant. Aucun appel payant implicite.
- [ ] Vérifier Windows propre, Linux et macOS selon INSTALLATION.md. Sur Windows et Linux contrôler le démarrage de session, son retrait, la conservation de la base et la désinstallation. Sur macOS vérifier le démarrage manuel. Tester aussi le refus de version incompatible. Ne jamais utiliser des données personnelles pour la répétition.
- [ ] Sur Android et iOS réels tester le Wi-Fi et le VPN privé, changement d’adresse, perte, reconnexion, révocation, confidentialité, push et absence de doublons. Vérifier l’interface PC, les anciennes fonctions et un lecteur d’écran.
- [ ] Relever CPU, RAM, latence, saturation, pause et reprise avec Ollama local. Statuer sur A06. Documenter les tailles conseillées.
- [ ] Vérifier la préproduction privée, l’image réellement retenue, l’arrêt, le redémarrage, la restauration à côté puis le retour arrière, sans écrasement. Mesurer le temps et la perte admissible, tester le refus d’une archive modifiée.
- [ ] Ahmed garde la clé propriétaire hors dépôt. Signer et vérifier depuis un outil indépendant, conserver les empreintes des installateurs, les journaux expurgés et le SBOM. La clé jetable de répétition ne peut servir à publier.
- [ ] Rejouer les 31 lignes E/F avec leur preuve, revue des B/C, bêta et décision finale écrite d’Ahmed sur le candidat intégré. Ne pas publier automatiquement après fusion.
