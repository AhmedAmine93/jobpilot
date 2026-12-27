# 0008 — Chiffrement, mot de passe et mode strict par défaut

**Contexte.** Le chiffrement, le mot de passe local et le refus des outils non isolés existaient en option. Ahmed a tranché le 26 décembre 2026.

**Décision.**

- **Installation neuve chiffrée** dès le premier fichier. Une installation existante n'est jamais convertie toute seule. `JOBPILOT_ENCRYPT=0` au premier démarrage refuse.
- **Mot de passe local obligatoire** avant chaque action sensible. Il est choisi à la première, puis se change sans pouvoir être retiré. La démonstration en est dispensée : ses données sont fictives et jetées.
- **Sous Windows, Poppler et Tesseract sont refusés** tant que l'utilisateur ne les autorise pas, car le système ne les isole pas. Un lecteur PDF intégré, dans un processus sans droits, prend le relais.
- **Étendu le 27 décembre 2026 à tout système sans confinement complet**, après la contre-revue (A03) : Linux avec `unshare` seul coupe le réseau mais laisse les outils lire et écrire dans le dossier personnel. Avec bubblewrap ou sous macOS, rien ne change.

**Vérifié avant d'activer.**

Récupération : sauvegarde restaurée ailleurs sans la clé d'origine, disque plein, coupure à chaque étape, rotation de clé gênée. Ce dernier essai a révélé une perte de données possible, corrigée. Voir `tests/recette-chiffrement.test.mjs`, `tests/recette-migrations.test.mjs`, `scripts/test-disk-full.mjs`.

Performances, `node scripts/benchmark-storage.mjs`, Linux, 2 cœurs, Node 24.24, offres fictives de 4 Ko :

| Offres | Base | Ouverture | Une écriture (médiane, 95 %) | Mémoire | Disque |
|---|---|---|---|---|---|
| 500 | en clair | 0,3 ms | 0,2 ms, 0,4 ms | 57 Mio | 2 Mio |
| 500 | chiffrée | 3,6 ms | 1,1 ms, 2 ms | 138 Mio | 3 Mio |
| 5 000 | en clair | 0,4 ms | 0,2 ms, 0,2 ms | 63 Mio | 20 Mio |
| 5 000 | chiffrée | 29 ms | 8,4 ms, 13 ms | 240 Mio | 21 Mio |
| 20 000 | en clair | 0,4 ms | 0,1 ms, 0,2 ms | 65 Mio | 79 Mio |
| 20 000 | chiffrée | 127 ms | 32 ms, 48 ms | 321 Mio | 80 Mio |

**Conséquences.**

- Chaque écriture coûte un temps proportionnel à la taille de la base. Sans effet visible jusqu'à quelques milliers d'offres ; au-delà de 20 000, prévoir une purge ou un autre format.
- La mémoire augmente de 80 à 260 Mio. Sur un PC de 4 Go, `JOBPILOT_ENCRYPT=0` reste possible avec un disque chiffré par le système.
- La clé reste par défaut à côté des données : elle protège un fichier de base copié seul, pas une copie de tout le dossier. L'écran Sécurité propose le coffre du système. Le faire d'office a été écarté : une réinstallation du système perdrait la clé, donc les données, chez quelqu'un qui n'a pas encore de sauvegarde.
- Le lecteur intégré lit le texte, pas les images. Un scan demande l'outil de capture du système.
