# 0006 — Chiffrement au repos sur SQLite, option réversible

**Contexte.** JP-123 demande le chiffrement complet de la base et des documents. L'ADR 0004 prévoyait de le décider avec la migration PostgreSQL. Cette migration n'est ni conçue ni planifiée, et la base reste en clair en attendant. Node n'intègre pas SQLCipher, et une dépendance native irait contre le choix « aucune dépendance à l'exécution ».

**Décision.** Chiffrer dès maintenant, sans toucher au schéma ni au moteur :

- la base vit en mémoire ; le disque ne reçoit qu'une image et un journal de pages chiffrés en AES-256-GCM (`server/storage/sealed-*.mjs`) ;
- les PDF des CV sont chiffrés un par un, leur nom étant lié au contenu ;
- une clé maîtresse dérive une clé par usage ; elle est gardée par le coffre du système, un mot de passe maître ou un fichier local ;
- c'est une **option**, désactivée par défaut, et elle se retire : `encrypt` et `decrypt` rendent la même base.

**Conséquences.**

- La base entière tient en mémoire : adapté à un poste personnel, pas à plusieurs gigaoctets.
- Perdre la clé rend les données illisibles. L'écran et la documentation le disent avant l'activation, et une sauvegarde est exigée.
- PostgreSQL ne pourra pas lire ce format : sa migration repartira de la base déchiffrée et choisira son propre chiffrement (disque ou colonnes). Des colonnes chiffrées ne seraient pas lisibles par les procédures stockées.

**Décidé ensuite.** Actif par défaut pour les nouvelles installations : [ADR 0008](0008-protections-par-defaut.md).
