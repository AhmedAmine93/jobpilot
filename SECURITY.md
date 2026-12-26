# Politique de sécurité JobPilot

JobPilot est en développement. Ne pas traiter une version de développement comme un produit qualifié ou un service public hébergé.

## Signaler une vulnérabilité

Utiliser le [signalement privé GitHub](https://github.com/AhmedAmine93/jobpilot/security/advisories/new), pas un ticket public. Indiquer la branche, le SHA, les étapes de reproduction sur données fictives, l'impact et une piste de correction. Ne jamais transmettre de clé, CV réel, mail, journal personnel ou base de données. Le projet est maintenu par une seule personne : les délais ci-dessous sont des objectifs, pas des garanties.

Ne tester que des instances dont vous avez l'autorisation. Ne pas contacter de recruteur, déclencher un envoi ou accéder à des comptes tiers pour une preuve de concept.

## Secrets et données locales

Ne jamais commiter de clés ni de données utilisateur ; conserver les configurations personnelles hors du dépôt. En cas d'exposition avérée, révoquer ou renouveler immédiatement le secret auprès du fournisseur, puis coordonner le nettoyage des références Git et des copies exposées. Ne pas reproduire sa valeur dans un ticket.

Les contrôles CI complètent Secret Protection, Push Protection, Dependabot et CodeQL. Un scan vert ne démontre ni l'absence de vulnérabilité ni la conformité du produit.

## Versions suivies

| Branche | Corrections de sécurité |
|---|---|
| `dev` | Oui, en premier |
| `main` | Oui, par report depuis `dev` |
| Versions 2.x et antérieures | Non : mettre à jour |

## Traitement d'un signalement

| Étape | Objectif |
|---|---|
| Accusé de réception privé | 7 jours |
| Évaluation de la gravité sur données fictives | 14 jours |
| Correction critique ou élevée | 30 jours |
| Correction moyenne ou faible | Version suivante |

Une faille critique bloque toute fusion sans rapport avec sa correction. Chaque correction ajoute un test qui échouait avant elle.

## Publier une correction

1. Travailler dans l'avis privé GitHub, sans décrire la faille dans une branche publique.
2. Corriger, ajouter le test, exécuter la suite complète.
3. Fusionner dans `dev` puis `main`, avec l'accord du propriétaire.
4. Publier l'avis : versions touchées, effet, contournement, version corrigée, remerciement si souhaité.
5. Si un secret a pu fuiter, expliquer comment le révoquer. La procédure est dans `docs/RUNBOOKS.md`.
