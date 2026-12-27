# Référentiel de coopération

Qui fait quoi, dans quel ordre, et ce qui compte comme une preuve. Tickets JPC-001 et JP-298.

## Sources de vérité

| Question | Document |
|---|---|
| Que demande chaque ticket ? | [BACKLOG_V5.csv](../../BACKLOG_V5.csv) : 348 tickets, texte officiel, jamais modifié |
| Où en est-il, avec quelle preuve ? | [ASSIGNMENTS.csv](ASSIGNMENTS.csv) : les mêmes 348 tickets et 17 lots conjoints (JPC), avec version, statut et preuve |
| Pourquoi ce choix ? | [Décisions d'architecture](../adr/README.md) |
| Qu'est-ce qui est dans la V1 ? | [ADR 0009](../adr/0009-perimetre-gele-v1.md) |
| Quelles interfaces ne bougent plus ? | [Contrats](../contrats/README.md) |

En cas de contradiction, l'ordre est : décision d'Ahmed, ADR, registre, cahier des charges, archives.

## Rôles depuis le 26 décembre 2026

| Rôle | Tenu par | Peut | Ne peut pas |
|---|---|---|---|
| Propriétaire | Ahmed | décider, réceptionner, fusionner, publier, garder la clé | — |
| Exécutant | Claude (« IA locale » dans le registre) | développer, tester, documenter, ouvrir une PR | recevoir son travail, fusionner sans accord, publier |
| Relecteur | ChatGPT | relire, contester, demander une preuve | fusionner, déclarer reçu à la place d'Ahmed |

Au départ, les tickets étaient partagés entre deux IA : 132 pour ChatGPT, 216 pour Claude. Ahmed a ensuite confié toute l'exécution à Claude. Les colonnes `pilote` et `relecteur` du registre gardent la répartition d'origine ; elles ne disent plus qui a écrit le code.

## Statuts

| Statut | Sens |
|---|---|
| réalisé et testé — réception attendue | Code écrit, essai automatique exécuté avec succès. Ahmed n'a pas encore reçu. |
| clos — … réception Ahmed attendue | Même sens, pour des lots plus anciens déjà fusionnés dans `dev`. |
| partiel — critères manquants explicités | Une partie du critère manque et peut être faite sans aide extérieure. |
| bloqué — intervention extérieure nécessaire | Ce qui reste demande un appareil, un compte, une clé, un juriste ou un relecteur. |
| reporté en V2 — …, non réalisé | Sorti du périmètre par une décision écrite. |
| a qualifier, historique | V2 ou V3, pas encore examiné. |

« Code écrit », « essai écrit » et « essai exécuté avec succès » sont trois choses différentes. Une simulation n'est jamais présentée comme un essai réel.

## Portes

Définies dans le [plan de travail](../../PLAN_AGENTS_LOCAUX_V5.md). La colonne `prerequis` du registre cite la porte à passer avant d'ouvrir un ticket.

| Porte | Condition | Où elle en est |
|---|---|---|
| G0 | Référentiel, périmètre et interfaces convenus | Passée |
| G1 | Contrats, migrations, isolation des profils et des secrets | Essais verts, revue attendue |
| G2 | Parcours complet fictif, envois gardés, reprise durable | Essais verts, revue attendue |
| G3 | PC et mobile réels, quotas, IA locale mesurée | Ouverte : appareils et PC d'Ahmed |
| G4 | Extensions et simulation | Hors V1 |
| G5 | Tous les P0 applicables, audit, licence, accord de publication | Ouverte : audit, clé, licence, décision d'Ahmed |

## Dépendances entre lots conjoints

| Lot | Attend |
|---|---|
| JPC-002 | décision V2 |
| JPC-003, JPC-006 | JPC-002 |
| JPC-004, JPC-008 | JPC-003 |
| JPC-005 | JPC-003 et JPC-006 |
| JPC-009 | JPC-003 et assez de résultats réels |
| JPC-013 | JP-147 et JP-179 : revue indépendante |
| JPC-014 | JP-150 et JP-174 : essais sur téléphones |
| JPC-016 | JP-141 et JP-301 : clé de signature |
| JPC-017 | réception de tous les tickets V1 |

Aucun ticket V1 n'attend un ticket V2.

### JPC-013 : qui valide quoi

Accord du 27 décembre 2026. Aucun envoi réel avant la dernière ligne.

| Qui | Rôle |
|---|---|
| ChatGPT | Prépare les preuves, relit la technique |
| Claude | Contre-vérifie les contrôles auxquels il n'a pas contribué |
| Auditeur indépendant | Valide les contrôles que les deux IA ont développés |
| Ahmed | Décide, puis autorise les actions réelles |

## Conventions Git

1. Une branche par lot : `coop/local/v1-lotNN-sujet`, tirée de `dev` ou du lot précédent.
2. Un commit dit ce qui change et cite ses tickets : `JP-333 : vrai Redis coupé et revenu`.
3. Une PR décrit le résultat, les essais lancés, ce qui n'a pas été vérifié, et l'ordre de fusion.
4. L'auteur affiché est le vrai auteur. Ni co-auteur inventé, ni PR ou ticket artificiel.
5. Fusion par `gh pr merge N --merge`, une à une, CI verte, après accord écrit d'Ahmed. Jamais de push forcé.
6. `main` ne bouge qu'après la revue finale et l'accord d'Ahmed.

## Contrôles automatiques

- `node docs/coop/check-assignments.mjs` : 348 + 17 tickets uniques, texte officiel inchangé, preuve présente.
- `node --test tests/recette-referentiel.test.mjs` : preuves citées présentes, tickets reportés jamais dits réalisés, ADR toutes indexées, bilan du rapport égal au registre.

## Réservations de fichiers

Le registre machine [CLAIMS_ACTIVE.json](CLAIMS_ACTIVE.json) servait à deux IA qui écrivaient en même temps. Les cinq réservations sont intégrées dans `dev` par les PR #14, #15 et #16. Le mécanisme reste testé ; il resservira si deux personnes travaillent en parallèle. Voir la [recette JP-298](RECETTE_JP298.md).

Point de départ commun : `4cf9bd2c85761072c06f89115bc55f8c856d74f2`. Relevé initial : [baseline L0](L0_BASELINE.md).
