# IA locale

**Un modèle n'est pas obligatoire.** Sans lui, des règles font tout le travail. Avec lui, une seule chose change : il choisit quels extraits de ton CV mettre en avant. Il n'écrit rien de nouveau et ne reçoit aucun outil.

## Faut-il l'installer ?

| Mémoire du PC | Conseil |
|---|---|
| Moins de 8 Go | Reste en mode « Règles » |
| 8 à 16 Go | Petit modèle, 1 à 3 milliards de paramètres |
| 16 à 32 Go | 3 à 7 milliards |
| 32 Go et plus | 7 à 14 milliards |

Ce sont des hypothèses de départ. Seule la mesure sur ton PC fait foi : voir l'étape 5.

## Installer

1. Installe [Ollama](https://ollama.com/download) (Windows, macOS ou Linux).
2. Garde-le strictement local. Avant de le démarrer, coupe sa partie cloud :

   ```powershell
   # Windows, puis redémarre Ollama
   setx OLLAMA_NO_CLOUD 1
   ```

   ```sh
   # macOS et Linux, en démarrage manuel
   OLLAMA_NO_CLOUD=1 ollama serve
   ```

3. Télécharge un petit modèle, une seule fois :

   ```sh
   ollama pull qwen2.5:1.5b
   ```

4. Dans JobPilot, **Moteur local** → choisis « Ollama » et le modèle, puis **approuve** son empreinte. Un modèle qui change ensuite sous le même nom est refusé.
5. Clique sur **Mesurer sur ce PC**. L'exercice est fictif. Le résultat remplace les hypothèses ci-dessus.

## Ce que JobPilot contrôle

- Un calcul à la fois. Tes demandes passent avant celles des agents.
- La mémoire libre est relue chaque seconde. Si elle manque, le calcul est coupé et les règles répondent.
- Au plus quinze minutes de calcul par rôle et par jour.
- Un contexte séparé par profil et par rôle. Aucun historique n'est envoyé.
- La réponse du modèle ne peut désigner que des extraits existants. Toute autre réponse est jetée.

## Régler

| Symptôme | Réglage |
|---|---|
| Lent | Contexte à 1 024, un modèle plus petit |
| PC qui rame | Mode « Règles », ou un seul brouillon par cycle |
| « Mémoire insuffisante » | Ferme des programmes, ou change de modèle |
| « Modèle non approuvé » | Il a été mis à jour : vérifie, puis approuve de nouveau |
| Ollama non détecté | Il doit écouter sur `127.0.0.1:11434` |

Ne rends jamais Ollama accessible depuis le réseau.

## Et OpenAI ?

Désactivé, et facturé à part de ChatGPT. Il faut une clé, un accord écrit dans JobPilot et un budget. Un échec local ne bascule **jamais** vers un service payant.

## Ce qui reste à prouver

Aucun vrai modèle n'a encore été essayé : les essais utilisent un Ollama simulé. Les mesures à faire sur tes PC sont dans la [checklist](CHECKLIST_AHMED.md) (JP-060, 177, 235, 251). Fonctionnement interne : [MOTEUR_LOCAL.md](MOTEUR_LOCAL.md).
