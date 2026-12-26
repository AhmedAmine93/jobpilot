# 0007 — Versions signées hors ligne et migrations enregistrées

**Contexte.** JP-299 et JP-301 demandent une mise à jour qui ne perde rien, se vérifie et s'annule. JobPilot n'a ni serveur ni compte de publication, et ne doit rien télécharger seul.

**Décision.**

- Une version est une archive signée en Ed25519 par une clé qu'Ahmed garde hors ligne. Le programme ne connaît que des clés publiques (`lib/release-keys.mjs`, vide tant qu'Ahmed n'a pas créé la sienne). Aucune clé de publication dans la CI.
- L'installation essaie la nouvelle version à part, échange les dossiers par renommages et sait revenir en arrière après une coupure, avec un fichier autonome.
- Le schéma porte un numéro (`PRAGMA user_version`) et un registre (`server/storage/schema.mjs`). Avant une migration, la base est copiée. Une base plus récente que le programme est refusée.
- Le schéma, l'API et les événements sont figés dans `docs/contrats/` et comparés à chaque test.

**Conséquences.**

- Une version oubliée sur le PC reste valable : il n'y a ni révocation à distance, ni avertissement de nouvelle version.
- Perdre la clé privée oblige les utilisateurs à réinstaller à la main.
- La CI signe l'image Docker avec une clé jetable : elle prouve la chaîne, pas l'origine. Publier l'image demandera un registre et une clé, à décider.
- PostgreSQL (ADR 0004) reprendra le registre, pas les instructions SQL.
