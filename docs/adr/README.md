# Décisions d'architecture

Une fiche par décision durable : contexte, choix, conséquences. On n'efface pas une décision : on la remplace par une nouvelle.

| N° | Décision | État |
|---|---|---|
| [0001](0001-monolithe-modulaire.md) | Monolithe modulaire plutôt que microservices | Acceptée |
| [0002](0002-regles-avant-modele.md) | Règles déterministes avant tout modèle | Acceptée |
| [0003](0003-garde-unique-des-envois.md) | Une seule garde avant chaque envoi | Acceptée |
| [0004](0004-sqlite-puis-postgresql.md) | SQLite aujourd'hui, PostgreSQL ensuite | Précisée par 0009 : migration reportée en V2 |
| [0005](0005-interface-angular.md) | Interface PC en Angular | Acceptée, ancienne interface encore présente |
| [0006](0006-chiffrement-au-repos.md) | Chiffrement au repos sur SQLite, option réversible | Acceptée, complétée par 0008 |
| [0007](0007-versions-signees-et-migrations.md) | Versions signées hors ligne et migrations enregistrées | Développée, clé de publication à créer par Ahmed |
| [0008](0008-protections-par-defaut.md) | Chiffrement, mot de passe et mode strict par défaut | Acceptée le 26 décembre 2026 |
| [0009](0009-perimetre-gele-v1.md) | Périmètre V1 gelé ; PostgreSQL, BullMQ, file Redis et Loki en V2 | Acceptée le 26 décembre 2026, précisée par 0010 |
| [0010](0010-reporting-libre-actions-fermees.md) | Reporting parle librement, agit par liste fermée ; la voix reste sur le PC | Acceptée le 29 décembre 2026, précisée par 0011 |
| [0011](0011-le-modele-ne-donne-aucun-fait.md) | Le modèle ne donne aucun fait ; dans le doute, rien n'agit ; un accord ne sert qu'une fois | Proposée le 30 décembre 2026 |
