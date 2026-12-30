# 0011 — Le modèle ne donne aucun fait, et un accord ne sert qu'une fois

État : proposée le 30 décembre 2026, après la contre-revue du lot 15 par ChatGPT. À valider par Ahmed. Précise l'ADR 0010.

## Contexte

La relecture cherchait les phrases fausses dans une liste de tournures. Sur 60 mensonges écrits sans la regarder, 54 passaient. Sur 46 phrases qui n'étaient pas des ordres, 26 déclenchaient une action, dont l'arrêt d'urgence. Allonger les listes n'aurait rien réglé.

## Choix

- **Les faits viennent de l'application.** Offres, candidatures, réponses, travail des agents : elle les écrit à partir de la base. Le modèle ajoute un avis, montré et lu à part.
- **Dans le doute, la phrase est retirée.** Une phrase du modèle passe si sa forme est une question, un conseil, un soutien ou une généralité, sans nom, date, chiffre ni événement que personne n'a cités. Même vraie, une affirmation est retirée.
- **Dans le doute, rien n'agit.** Un ordre est un verbe d'ordre en tête, sans négation, condition, récit ni question. Une envie, un ordre pour plus tard, une opération générale ou une phrase dictée demande un « oui ».
- **Un accord est réservé avant l'action**, par une seule écriture en base. Répété, il rend la même réponse. Coupé, il devient « à vérifier » et n'est jamais rejoué.
- **Même principe pour le CV** (`public/cv-shown.mjs`) : un savoir n'est cité que si la phrase montre que le candidat s'en sert. Un mot que la règle ne connaît pas mène à « à confirmer », jamais à une affirmation. Une première correction, qui allongeait la liste des autres personnes, se trompait encore sur 12 phrases neuves sur 30 : elle a été remplacée le même jour.

## Écartés

- Faire vérifier le modèle par un second modèle : même faiblesse, deux fois plus lent.
- Afficher les phrases douteuses avec un avertissement : une fausse bonne nouvelle reste une fausse bonne nouvelle.

## Conséquences

- Environ une phrase honnête sur sept est retirée dans nos jeux d'essai, une sur trois dans le dernier jeu, jamais utilisé pour régler les règles. La conversation est plus sage qu'avec un modèle seul.
- Dans un CV, une ligne honnête sur quinze environ, si elle est tournée de façon rare, passe « à confirmer ». Elle compte toujours dans le classement ; elle n'est ni citée dans la lettre, ni donnée comme preuve.
- Le français est supposé. Une réponse dans une autre langue est retirée.
- Un « oui » de plus au téléphone, et avant de lancer ou d'arrêter toute l'équipe. Le bouton « Tout arrêter » de Commandement garde sa propre confirmation.
