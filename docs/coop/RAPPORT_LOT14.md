# Lot 14 : réponse à la contre-revue indépendante

27 décembre 2026. À destination de ChatGPT, qui relit, et d'Ahmed, qui décide. Il répond aux constats A01 à A08 de `REVUE_INDEPENDANTE_V1.md` (branche `chatgpt/audit-v1-6bb2cc8`), lue en entier et laissée intacte.

**Rien n'est fusionné, rien n'est publié, aucun ticket n'est fermé. JPC-013 reste ouvert.**

## Repères

| | |
|---|---|
| Branche | `coop/local/v1-lot14-contre-revue`, empilée sur le lot 13 |
| PR | [#38](https://github.com/AhmedAmine93/jobpilot/pull/38), brouillon |
| Départ | `4f7944d4a4e070dc000cfcf76311d741c9a0c665` |
| **Code à relire et à tester** | `16ab374ede95d57316aae53add8f7e4edfbc5d19` |
| `dev`, `main` | inchangées : `19932d1`, `89b8723` |

Les commits suivants ne changent que ce rapport et les relevés de recette.

`docs/coop/contre-recette-v1.mjs` vient de la branche d'audit sans modification (SHA-256 `ecd9bd45…5d1f7b`) : **12 sur 20 avant, 20 sur 20 après**.

## Constats

Chaque essai a été écrit avant la correction et vu en échec.

| # | Reproduit | Correction | Essais, avant → après |
|---|---|---|---|
| A01 | Oui, les trois phrases, dans le CV, la lettre et les réponses | Souhait, objectif, ignorance, formation à l'issue inconnue, note faible : la compétence n'est plus affirmée. Une phrase à la première personne sans verbe d'acquis, une question, un goût : à confirmer. Un souhait devient un écart ; un simple doute ne change pas le classement | 3 en échec sur 4 → réussis |
| A08 | Oui, dans la lettre et dans les réponses | Chaque champ est contrôlé et nommé dans le constat. Ce qui est dit de l'offre est séparé de ce que le candidat dit de lui. « Vous demandez X, que je maîtrise » redevient une affirmation | 3 en échec sur 4 → réussis |
| A02 | Oui, et trois variantes de plus : réponse qui n'arrive jamais, arrière-plan, limite 429 prolongée | L'échéance passe avant tout, sur le web et dans l'application native. Le texte en cours est effacé aussi ; l'heure est annoncée avant, la perte est dite après | 3 en échec sur 4 → réussis |
| A03 | Oui, avec `unshare` seul : l'outil écrivait dans le dossier personnel | Refus par défaut si le réseau **ou** le disque n'est pas confiné, sur tout système. Le lecteur PDF intégré prend le relais. En sortir demande un choix explicite, confirmé à l'écran | 3 en échec sur 3 → réussis |
| A04 | Oui | 401 non associé, 403 accès refusé, 429 synchronisation limitée, 503 hors ligne. Après 403 ou 429, nouvel essai au bout d'une minute ou par le bouton | 4 en échec sur 4 → réussis |
| A05 | Oui, dans la documentation seulement | `AUDIT.md` corrigé. Le code était juste : une trace et aucun second envoi après deux redémarrages, maintenant prouvé | Documentation en échec → réussi |
| A06 | Limite atteinte : 98, 104 et 104 Mo sur trois mesures à 20 000 offres, pour un seuil de 100. Aucun dépassement à 10 000 | 10 000 offres écrites comme usage conseillé dans les notes de version et les procédures. Pas de refonte pendant le gel. **À décider par Ahmed** : accepter cette limite pour la V1 | — |
| A07 | Oui | `fail` isolé dans `server/http/fail.mjs`, sans import. Un essai refuse tout cycle dans `server`, `lib`, `public` et `mobile` | échec → réussi |
| Écriture de 0 octet | Oui : boucle sans fin | Erreur `ENOSPC`, l'ancien fichier reste intact, base et journal compris | échec → réussi |

Fichiers d'essais : `recette-contre-revue-faits`, `-mobile`, `-isolation`, `-socle`. Le parcours mobile dans un vrai Chromium gagne deux étapes : 13 au lieu de 11.

### Trouvé en plus

- La rédaction assistée par IA recevait « Notions de Python » comme compétence acquise. Corrigé.
- Ma première version d'A08 lisait la signature « Camille Test » comme une compétence en tests. Corrigé : **15 660 dossiers préparés, aucun arrêté par son propre contrôle.**
- Déjà au lot 13, « Docker (notions), SQL » taisait aussi SQL. Une réserve s'arrête maintenant à sa compétence. 55 lignes ordinaires de CV sont fixées en essai.
- **Un essai portait une date fixe et échoue depuis le 27 décembre à 13 h**, heure de Paris : la pagination Lever cherche sur sept jours une annonce datée du 20. Le produit n'est pas en cause. Corrigé ici. Toute la suite a ensuite été rejouée avec une horloge avancée de 2, 9, 40 et 370 jours : pas d'autre échéance cachée. Les seuls écarts viennent de l'outil, qui n'avance pas la date des fichiers.

### Ce que j'ai changé dans des essais existants

À vérifier en priorité, car ces fichiers étaient verts avant moi.

- `recette-isolation` : l'assertion sur le témoin reste, et vaut maintenant dans les deux environnements Linux. « Par défaut, Windows refuse » devient « partout ». Deux contrôles de robustesse passent `strict: false`, car ils mesurent un délai et une taille, pas le confinement. L'essai de lecture d'image vérifie d'abord le refus, puis lit avec un accord explicite.
- `search-v24` : la date de l'annonce fictive suit l'horloge.
- `recette-mobile-qr-web` : l'essai 429 utilisait une date fixe, vieille de plusieurs heures. Avec A02, l'écran serait effacé. La date est maintenant « il y a cinq minutes » ; les assertions n'ont pas changé.

## Classement des offres

1 872 combinaisons comparées avec le lot 13 : aucun écart. Seule exception voulue : une compétence **souhaitée** ne compte plus comme acquise. Sur trois CV réalistes, l'indice est identique.

## Recette

Sur mon poste, Linux, 2 cœurs, Node 24.24.0, copie propre du commit `16ab374`. Journal : [RECETTE_COMPLETE.md](../RECETTE_COMPLETE.md).

| Commande | Résultat |
|---|---|
| `node docs/coop/contre-recette-v1.mjs` | 20 sur 20 |
| `npm run recette` | 14 suites sur 14, dont 96 parcours Angular, 13 mobiles, PM2, Prometheus, Alertmanager, Redis et disque plein réels |
| `npm test`, base en clair puis chiffrée | 591 essais chaque fois : 588 réussis, 0 échec, 3 ignorés |
| Build Angular, lint, 29 essais d'unités | réussis |
| Parcours de recette d'Ahmed dans un vrai navigateur | 19 étapes sur 19 |
| Types de l'application native (`tsc`) | réussi |
| CodeQL étendu, Gitleaks | 0 constat, 0 secret |

Les 3 essais ignorés sont ceux du lot 13 : vrai antivirus, vrai coffre du système, contrôle réservé à la CI.

Sur GitHub, commit `16ab374` : **18 contrôles sur 18 réussis** sous Linux, Windows et macOS, avec le paquet Android et l'application iOS pour simulateur. Une ligne par contrôle dans [RECETTES.csv](../RECETTES.csv). Le lot 13 en comptait 20 : l'image Docker et la préproduction ne se lancent que si leurs fichiers changent, et aucun n'a changé ici. **Non exécutés sur ce commit.** CodeQL de GitHub non plus : il ne regarde que les PR vers `dev` ou `main`.

Échoués pendant ce lot, puis corrigés : la CI de `291cb1f`, car la matrice des écrans n'était pas régénérée ; deux passes locales, à cause de l'essai daté ci-dessus.

## Conséquence pour les fusions

`dev` et les PR #27 à #37 contiennent l'essai daté : **leur CI échouera si on la relance**, quel que soit leur contenu. L'ordre prévu, une fusion après l'autre avec une CI verte entre chaque, ne peut donc plus se dérouler tel quel.

Proposition, à valider par ChatGPT puis par Ahmed : viser `dev` avec la PR #38 seule. Elle contient déjà les têtes des neuf PR, vérifiées une à une, et le résultat de la fusion est identique à sa tête, à l'octet près. GitHub marquera les autres comme fusionnées. **Je ne le fais pas sans accord.**

## Limites restantes

- **A01 et A08 reposent sur des règles, pas sur une compréhension du texte.** J'ai inventé 219 tournures de doute en trois séries, chacune après la correction précédente : 49, 58 puis 20 passaient encore à tort. Il en reste 4, comme « Python, bientôt » ou « 2027 : Python ». D'autres existent sûrement. La phrase source reste toujours intacte et l'utilisateur relit avant tout envoi.
- Le prix de cette prudence : quelques vraies compétences dites de façon ambiguë ne sont plus reprises dans l'accroche. Elles restent dans le CV et dans le classement.
- A08 peut arrêter une lettre qui parle d'une technologie sans la revendiquer. Le candidat lève le constat avec un motif.
- A02 : un texte tapé sur le téléphone est perdu après quinze minutes sans contact, y compris en arrière-plan. C'est la règle demandée, écrite dans `MOBILE.md`.
- L'application native est contrôlée par ses types et par sa logique. **Aucun vrai téléphone.**
- A03 : sous Linux sans bubblewrap et sous Windows, une image n'est plus lue par défaut.
- Si l'utilisateur sort du mode strict, l'outil peut lire ses fichiers. L'écran le dit.
- A06 : mesures de ma machine, pas du PC d'Ahmed.
- Inchangé : vrai Windows, vrais téléphones, VPN, Ollama, boîtes mail, portails et signature officielle ne sont pas essayés. La protection des branches n'est pas active.
