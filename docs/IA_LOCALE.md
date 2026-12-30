# IA locale

**Un modèle n'est pas obligatoire.** Sans lui, des règles font tout le travail. Avec lui, deux choses changent :

- **Reporting** parle librement, au lieu de réponses écrites d'avance.
- **CV Optimizer** choisit quels extraits de ton CV mettre en avant. Il n'écrit rien de nouveau.

Le modèle tourne sur ton PC. Un échec local ne bascule **jamais** vers un service payant.

## Quel modèle

JobPilot lit la mémoire vive **et** celle de la carte graphique (AMD, NVIDIA, Intel). Ouvre **Moteur local** : il dit ce qui tient.

| Ce que ton PC a | Point de départ |
|---|---|
| Moins de 8 Go, sans carte | Règles seules |
| 8 à 16 Go, sans carte | 1 à 3 milliards de paramètres |
| Carte de 8 Go | 7 à 8 milliards |
| Carte de 16 Go | 14 à 20 milliards, par exemple `gpt-oss:20b` |

Ce sont des hypothèses. « Mesurer sur ce PC » les remplace. Si un modèle marche déjà, aucun achat n'est utile.

## Installer

1. Installe [Ollama](https://ollama.com/download).
2. Coupe sa partie cloud, puis redémarre-le :

   ```powershell
   setx OLLAMA_NO_CLOUD 1
   ```

   ```sh
   # macOS et Linux, en démarrage manuel
   OLLAMA_NO_CLOUD=1 ollama serve
   ```

3. Télécharge un modèle : `ollama pull gpt-oss:20b`.
4. **Moteur local** : choisis « Modèle local » et le modèle, puis **Approuver**. Tant que l'accord manque, l'écran le dit en haut, avec le bouton, et les règles répondent.

Un modèle qui change ensuite sous le même nom est refusé jusqu'à un nouvel accord.

## Régler

| Réglage | Effet |
|---|---|
| Appels et minutes par jour, par agent | Limite de JobPilot, pas du modèle. Conseillée selon ton PC, à changer librement |
| Modèle par agent | Un gros pour Reporting, un petit pour les CV, par exemple |
| Contexte | Plus grand : plus de mémoire. Si le modèle ne tient plus sur la carte, l'écran le montre |
| Garder en mémoire | 0 : la carte est libérée aussitôt, le premier mot met plus longtemps à venir |

**Moteur local → Matériel** montre le modèle chargé et sa part sur la carte, d'après Ollama. 100 % : tout y est.

## Lire le résultat

**Exécutions** dit pour chaque passage si le modèle a vraiment répondu, avec ses jetons et sa durée. Une tentative sans réponse s'affiche « mode réduit » : les règles ont fait le travail.

| Message | Que faire |
|---|---|
| Le modèle n'est pas approuvé | Moteur local → Approuver |
| Ollama ne répond pas | Lance Ollama. Il écoute sur `127.0.0.1:11434` |
| Mémoire insuffisante | Ferme un programme lourd, ou choisis un modèle plus petit |
| Le modèle a réfléchi sans donner de réponse | Contexte plus grand, ou autre modèle |
| Temps de calcul du jour atteint | Limite de JobPilot : change-la dans Moteur local |

Ne rends jamais Ollama accessible depuis le réseau.

## Ce que JobPilot envoie au modèle

- **CV** : les phrases qui affirment une compétence demandée. Jamais ton nom, ton adresse, ton téléphone, ton mail, ni un souhait.
- **Reporting** : tes derniers messages et des faits comptés par JobPilot. Jamais le contenu d'un mail ni une clé.
- Tout ce qu'il répond est relu : un envoi inventé ou un chiffre absent des faits est retiré.

## Et OpenAI ?

Désactivé, et facturé à part de ChatGPT. Il faut une clé, un accord dans JobPilot et un budget. Reporting ne l'utilise jamais.

## Ce qui reste à prouver

Ahmed a fait tourner `gpt-oss:20b` avec Ollama sur sa carte. Les essais automatiques, eux, utilisent un Ollama simulé. La qualité des réponses et la durée d'un appel sont à juger sur son PC : [checklist](CHECKLIST_AHMED.md). Fonctionnement interne : [MOTEUR_LOCAL.md](MOTEUR_LOCAL.md).
