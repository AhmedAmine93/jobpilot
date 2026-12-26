# Journal d'audit (JP-143)

Table `audit_log` de la base locale : date, type d'acteur, appareil ou agent, profil, action, cible opaque,
version de l'application, état, identifiant de corrélation (`X-Request-Id`, le même que dans les journaux).

## Ce qui est tracé

- Toute requête API qui modifie (PC et mobile), plus `GET /api/backup`.
- Le cycle des tâches d'agents (`task.queued`, `started`, `completed`, `failed`, `canceled`, etc.).

`accepted` signifie que la requête a été acceptée, **pas** qu'un envoi a été livré. La livraison n'est pas
tracée ici.

## Contrôle et export

```
npm run audit:verify
node scripts/audit.mjs export diagnostic.json
```

Réservé à la personne qui a accès au dossier de données : aucune route HTTP n'expose le journal.

## Confidentialité

Ni corps de requête, ni paramètres d'URL, ni message d'erreur. La suppression d'un profil ne retire pas ses
lignes : elles ne contiennent que des identifiants opaques.

## Limites

- Les lignes sont chaînées par SHA-256 et des triggers refusent modification et suppression. Quelqu'un qui
  contrôle le fichier peut néanmoins retirer les triggers et recalculer la chaîne ; la troncature de la fin
  n'est pas détectée. Il faudrait ancrer l'empreinte de tête hors de la base.
- Si l'écriture d'audit échoue, l'opération n'est pas annulée : l'événement `audit.write_failed` est journalisé.
- Aucune purge automatique.
