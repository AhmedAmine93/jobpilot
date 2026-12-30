# Moteur local, composants et configuration

Écrans **Moteur local** et **Configuration** de l'interface `/app/`.

## Moteur local

Les règles répondent toujours. Un modèle Ollama est facultatif : il choisit des extraits du CV et fait parler Reporting.

- **File unique** (`lib/inference-pool.mjs`) : un calcul à la fois (deux à partir de 64 Go). Le candidat passe avant les agents. Huit demandes en attente au plus, une minute d'attente au plus. Appels et minutes par jour : un budget par agent, conseillé selon le matériel (`machineDefaults`) et réglable.
- **Contextes séparés** : un par rôle, profil et version du profil. L'historique n'est envoyé que pour Reporting : les derniers échanges de la conversation ouverte.
- **Mémoire** (`lib/resource-plan.mjs`) : la mémoire vraiment libre décide, pas la taille du PC. Elle est relue chaque seconde pendant le calcul. Sous la réserve, le calcul est coupé et les règles répondent.
- **Modes 4, 8, 16, 32 et 64 Go** : ce sont des hypothèses. « Mesurer sur ce PC » lance un exercice fictif ; dès lors, le pire usage mémoire observé remplace l'estimation.
- **Autres PC** : ils ne reçoivent que des listes de compétences. L'inférence reste sur ce PC.
- **Carte graphique** (`lib/gpu.mjs`) : registre de Windows, `nvidia-smi` ou `/sys/class/drm`, en lecture seule. RAM et VRAM sont comptées à part. Un modèle qui tient sur la carte est accepté même si peu de RAM est libre.
- **Preuve** : `/api/ps` d'Ollama dit quelle part est sur la carte. Ce qui a été constaté l'emporte sur le calcul.
- **Modèles qui réfléchissent** (GPT-OSS) : effort « bas » demandé, et place ajoutée pour que la réponse vienne après la réflexion.
- **Jamais de repli payant** : un échec local rend la main aux règles.

## Composants installés

`lib/components.mjs` lit l'empreinte SHA-256 de Poppler, Tesseract, Ollama et Chromium, et celle de chaque modèle. Rien n'est lancé ni téléchargé.

- Un modèle doit être approuvé avant sa première utilisation. S'il change ensuite sous le même nom, il est refusé.
- Un programme modifié est signalé mais pas bloqué, car les mises à jour du système le remplacent normalement.

**Changement pour un poste déjà en mode local :** le modèle est à approuver une fois. D'ici là, les règles répondent.

## Configuration

L'écran rassemble quotas, agents, modèle, horaires, comptes, notifications et sécurité, puis signale les incohérences. Les 500 derniers changements sont gardés (`server/storage/setting-history.mjs`). Aucun secret n'y entre. Revenir en arrière repasse par la validation normale ; rouvrir un budget payant demande un accord à part.
