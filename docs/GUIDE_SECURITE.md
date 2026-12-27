# Protéger tes données

Guide court, pour l'utilisateur. Le détail technique est dans [PROTECTION_DES_DONNEES.md](PROTECTION_DES_DONNEES.md).

## Les cinq gestes qui comptent

1. **Verrouille ta session** quand tu quittes le PC. Aucune application ne protège une session ouverte.
2. **Choisis un mot de passe local** dans **Sécurité**. Dix caractères au moins, une phrase est idéale. Il est demandé avant un export, une suppression ou un nouvel appareil.
3. **Mets la clé dans le coffre du système.** Par défaut, elle est à côté des données : une copie du dossier entier suffirait à tout lire. JobPilot arrêté :

   ```sh
   npm run maintenance -- key-system
   ```

   Fais une [sauvegarde](SAUVEGARDE_REPRISE.md) avant : une réinstallation du système efface ce coffre.
4. **Sauvegarde sur un autre disque**, une fois par semaine, et essaie la restauration une fois par mois.
5. **Mets à jour** Node.js, ton navigateur et ton système.

## Ce que fait JobPilot

| Risque | Protection |
|---|---|
| Envoi que tu n'as pas voulu | Un accord par envoi, lié au contenu exact, cinq minutes, une seule fois |
| Double envoi après une panne | Aucun réessai seul : l'état devient « incertain » et tu vérifies |
| Annonce ou mail piégé | Contenu traité comme une donnée, message suspect mis en quarantaine |
| Document infecté | Antivirus du système s'il existe, puis lecture dans un processus isolé |
| Mot de passe déjà divulgué | Refusé, grâce à une liste livrée avec le programme |
| Site inconnu | Tout appel hors de la liste connue est refusé |
| Téléphone volé | Session courte, révocation immédiate |
| Disque copié | Base et CV chiffrés |

## Arrêt d'urgence

**Commandement → Tout arrêter**, ou depuis le téléphone. Les envois et toutes les sorties réseau sont bloqués, la tâche en cours est arrêtée, les accords en attente sont annulés. Lever l'arrêt ne relance rien. Ce qui est déjà parti ne peut pas être rappelé : [arrêter et reprendre](SUPERVISION_AGENTS.md).

Un message déjà accepté par ton fournisseur ne peut pas être rappelé.

## Ce que JobPilot ne protège pas

- Un logiciel malveillant lancé avec ton compte.
- Une session laissée ouverte.
- Un fournisseur de messagerie piraté.
- Une sauvegarde dont le mot de passe est connu.
- L'absence de second facteur : c'est un [risque connu](VALIDATION_INDEPENDANTE.md), à discuter pour la V2.

## En cas de doute

| Situation | Que faire |
|---|---|
| Clé ou jeton exposé | Révoque chez le fournisseur, puis `npm run maintenance -- rotate-key` |
| Téléphone perdu | [Runbook](RUNBOOKS.md) |
| Journal d'audit signalé altéré | Copie le dossier, n'efface rien, [runbook](RUNBOOKS.md) |
| Faille trouvée | [Signalement privé](../SECURITY.md) |

Aucun test d'intrusion indépendant n'a encore eu lieu.
