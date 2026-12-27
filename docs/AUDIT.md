# Journal d'audit (JP-143)

Table `audit_log` de la base locale : date, type d'acteur, appareil ou agent, profil, action, cible opaque,
version de l'application, état, identifiant de corrélation (`X-Request-Id`, le même que dans les journaux).

## Ce qui est tracé

- Observation : toute requête API qui modifie (PC et mobile), plus `GET /api/backup`. Aucune cible n'est
  déduite de l'URL.
- Actes métier : validation et envoi de dossier, réponses et prises de contact, décisions de brouillon,
  profil créé, modifié ou supprimé, purge de mails, appareil associé ou révoqué. Ils sont écrits **dans la
  même transaction** que la modification. La référence est celle validée par le code (identifiant du dossier
  et révision pour les candidatures). Si l'audit échoue, la modification en base est annulée.
- Le cycle des tâches d'agents.

Un envoi déjà parti ne peut pas être annulé. Si l'audit échoue après l'acceptation par le fournisseur,
l'élément reste en `sending` (ou passe en `uncertain`), n'est jamais réessayé automatiquement et devient
`uncertain` au redémarrage. `accepted` ne veut **pas** dire livré.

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
- Pour les lignes d'observation HTTP et de tâches, un échec d'écriture n'annule pas l'opération.
- La version n'est renseignée que pour les dossiers et la suppression de profil.
- Aucune purge automatique.
- Au redémarrage, un envoi resté `sending` passe à `uncertain` : dossiers, réponses, mails de compte et contacts
  recruteur. Ce passage laisse une seule trace, dans la même transaction, et rien n'est renvoyé, même après plusieurs
  redémarrages (`tests/recette-securite.test.mjs`, `tests/recette-contre-revue-socle.test.mjs`).

## Suppression du PDF d'un profil

Le PDF est mis de côté (`.suppression`) puis détruit après la validation en base. Au démarrage, il est restauré
si le profil existe encore, détruit sinon. En cas d'échec, le fichier reste en place, l'événement
`privacy.file_pending` est journalisé et la reprise a lieu au démarrage suivant.

## Refus répétés

Chaque écriture refusée laisse une ligne. Au-delà de 200 refus en rafale, puis un par seconde, les suivants ne vont que dans le journal technique : une page étrangère qui insiste ne peut pas remplir un journal qui ne s’efface pas. Les refus de mot de passe et les actes métier sont toujours gardés.
