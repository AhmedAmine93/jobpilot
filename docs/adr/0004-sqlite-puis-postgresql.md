# 0004 — SQLite aujourd'hui, PostgreSQL ensuite

**Contexte.** Ahmed veut PostgreSQL avec procédures, déclencheurs et une exploitation proche d'une production. Tout le code actuel utilise SQLite, intégré à Node.

**Décision.** SQLite reste la source de vérité tant que la migration n'est pas développée et testée. Redis ne stocke aucune donnée métier.

**Conséquences.** Une seule instance peut écrire. Le chiffrement complet de la base (JP-123) doit être décidé en même temps que cette migration, pour ne pas le faire deux fois. *Précisé par l'[ADR 0006](0006-chiffrement-au-repos.md) : chiffrement optionnel et réversible sur SQLite, sans attendre PostgreSQL.*

**Suite.** La V1 est livrée sur SQLite. La migration, ses étapes et ses limites sont dans l'[ADR 0009](0009-perimetre-gele-v1.md).
