# 0010 — Reporting parle librement, mais n'agit que par une liste fermée ; la voix reste sur le PC

État : acceptée à la demande d'Ahmed, le 29 décembre 2026. Précise l'ADR 0009 : les tickets de voix JP-188, 190 et 199, prévus en V2, passent dans la V1.

## Contexte

Reporting ne répondait qu'à des questions prévues. Ahmed veut lui parler comme à un collègue, par écrit et au téléphone, et qu'il fasse travailler l'équipe. Un modèle libre peut se tromper, inventer un résultat ou obéir à une annonce piégée.

## Choix

- **La demande est lue par des règles, pas par le modèle.** Une action part seulement si la phrase du candidat la demande clairement. Une question, une négation ou un récit ne lance rien.
- **Liste fermée d'actions** : lancer, suspendre, régler, chercher, réunir, retenir une préférence, tout arrêter. Envoyer, déposer, supprimer, payer ou changer un droit n'y sont pas : Reporting ouvre l'écran prévu.
- **Une idée du modèle reste une proposition**, avec un bouton.
- **Tout ce qu'il écrit est relu** avant d'être montré : un acte sans preuve ou un chiffre absent des faits est retiré. Règle durcie par l'[ADR 0011](0011-le-modele-ne-donne-aucun-fait.md).
- **Voix locale** : Whisper (écoute) et Piper (lecture) par `sherpa-onnx`, dans un processus sans réseau. Le son n'est jamais écrit sur le disque. Pas d'écoute permanente : le micro s'ouvre au bouton « Appeler » et son état est toujours affiché.

## Écartés

- Laisser le modèle appeler des outils : il suffirait d'une annonce piégée pour lancer une action.
- La reconnaissance vocale du navigateur : elle peut passer par un service distant.
- Un service vocal payant.

## Conséquences

- Sans modèle, Reporting reste utile mais plus sec.
- Un module de 0,3 à 0,7 Go est à installer pour appeler.
- Sur iPhone, l'appel s'arrête si JobPilot passe en arrière-plan : iOS coupe le micro des pages web.
