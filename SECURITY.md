# Politique de sécurité JobPilot

JobPilot est en développement. Ne pas traiter une version de développement comme un produit qualifié ou un service public hébergé.

## Signaler une vulnérabilité

Utiliser le [signalement privé GitHub](https://github.com/AhmedAmine93/jobpilot/security/advisories/new), pas un ticket public. Indiquer la branche, le SHA, les étapes de reproduction sur données fictives, l'impact et une piste de correction. Ne jamais transmettre de clé, CV réel, mail, journal personnel ou base de données. Le mainteneur examinera les signalements selon ses disponibilités ; aucun délai de réponse garanti.

Ne tester que des instances dont vous avez l'autorisation. Ne pas contacter de recruteur, déclencher un envoi ou accéder à des comptes tiers pour une preuve de concept.

## Secrets et données locales

Ne jamais commiter de clés ni de données utilisateur ; conserver les configurations personnelles hors du dépôt. En cas d'exposition avérée, révoquer ou renouveler immédiatement le secret auprès du fournisseur, puis coordonner le nettoyage des références Git et des copies exposées. Ne pas reproduire sa valeur dans un ticket.

Les contrôles CI complètent Secret Protection, Push Protection, Dependabot et CodeQL. Un scan vert ne démontre ni l'absence de vulnérabilité ni la conformité du produit.
