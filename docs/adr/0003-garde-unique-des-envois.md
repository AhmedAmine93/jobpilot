# 0003 — Une seule garde avant chaque envoi

**Contexte.** Plusieurs chemins peuvent envoyer un message : dossier, Outlook direct, réponse, compte relié et prise de contact.

**Décision.** Les actes externes de candidature passent par une garde commune, à l'autorisation puis juste avant l'envoi : arrêt d'urgence, incident ouvert, contrôle Qualité et anti-arnaque. Les réponses et les comptes reliés vérifient l'arrêt d'urgence.

**Conséquences.** Un nouveau chemin d'envoi doit appeler `externalGuard` ou `outreachGuard`. Seul le candidat peut lever une anomalie, avec un motif lié à une révision précise.
