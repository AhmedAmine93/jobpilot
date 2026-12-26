# Protection des branches et portes de fusion

## État réel

| Règle sur `dev` et `main` | Dans GitHub le 26 décembre 2026 | Dans [dev-main.json](../.github/protection/dev-main.json) |
|---|---|---|
| Suppression interdite | active | oui |
| Réécriture de l'historique interdite | active | oui |
| Passage obligatoire par une PR, discussions résolues | **non** | oui |
| `Quality gate` et `Gitleaks - historique complet` au vert | **non** | oui |
| CodeQL sans alerte de sécurité moyenne ou plus | **non** | oui |

L'activation, demandée par Ahmed le 26 décembre, a été essayée depuis la session de l'IA. L'accès lui est refusé (HTTP 403) : modifier les règles d'un dépôt est réservé au propriétaire. La commande ci-dessous reste à lancer.

Tant que la colonne du milieu dit « non », une fusion malgré un échec reste possible : seule la discipline l'empêche.

## Activer (Ahmed, une fois)

Depuis ton PC, avec le compte propriétaire :

```sh
gh api -X PUT repos/AhmedAmine93/jobpilot/rulesets/30309459 --input .github/protection/dev-main.json
gh api repos/AhmedAmine93/jobpilot/rulesets/30309459 --jq '.rules[].type'
```

Sans `gh` : Settings → Rules → Rulesets → New ruleset → Import a ruleset, puis supprime l'ancien.

Pour les PR empilées, active la règle avant la première fusion. Si CodeQL ne démarre pas après un changement de base, ferme puis rouvre la PR.

Retour arrière : passe la règle en « Disabled » dans le même écran.

## Choix

- **Zéro approbation exigée** : tu es seul propriétaire et GitHub interdit d'approuver sa propre PR. Mets 1 dès qu'un second compte relit.
- **Branche à jour non exigée** : les lots sont empilés et les machines macOS de GitHub font attendre. La CI repasse sur `dev` après chaque fusion ; si elle échoue, la fusion suivante attend.
- **`infra`, préproduction et mobile natif non exigés** : ils ne se lancent que si leurs fichiers changent. Une règle les attendrait pour rien sur les autres PR. Leur échec reste visible et bloque la fusion par convention.
- **Aucun contournement**, propriétaire compris.

## Portes de fusion

| Vers | Conditions |
|---|---|
| Branche de lot | Tests du lot écrits et lancés |
| `dev` | Contrôles ci-dessus, tickets et preuves dans la PR, accord d'Ahmed |
| `main` | Recette complète sur la version, aucun défaut critique ou haut ouvert, accord écrit d'Ahmed, avance rapide depuis `dev` |
| Version publiée | [Signature](MISES_A_JOUR.md) avec la clé d'Ahmed : personne d'autre ne peut l'approuver |
