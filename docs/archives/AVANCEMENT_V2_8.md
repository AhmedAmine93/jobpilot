# JobPilot 2.8.0 — Premier lot de clôture des tickets

22 décembre 2026. La priorité de ce lot est la réception de critères enregistrés dans le backlog, sans déclarer terminées des intégrations externes non testées.

## JP-002 : diagnostic PC

Le moteur commun `lib/diagnostics.mjs` alimente la CLI `npm run doctor` et le panneau Paramètres → État des services → Lancer le diagnostic. Il distingue les services requis et facultatifs : version de Node, SQLite en mémoire, port, droits sur le répertoire, Ollama (TCP local), Poppler, Playwright, IMAP et mobile/push. Chaque anomalie propose une action ; aucune clé, aucun CV, aucun mail ni chemin privé n'est affiché. Le serveur déjà à l'écoute considère son propre port disponible ; le diagnostic CLI vérifie un port avant lancement. Les tests CLI/API et le DOM simulé couvrent ce parcours. Les modules détectés ne signifient pas que les fournisseurs sont opérationnels.

## JP-004 : mode démonstration isolé

```bash
npm run demo
```

Ouvrir http://localhost:4380 (ou le PORT explicitement configuré). Le titre et la bannière identifient la démo ; les trois offres, le profil, le mail et les états de suivi sont fictifs. Recherche sur les trois exemples hors ligne ; analyse du CV, dossier/brouillons, pipeline, certifications, tâches et notifications locales peuvent être explorés sans compte ni LLM. Les connecteurs externes, clés, envois réels, mobile/push et appels IA sont bloqués. Ne pas saisir de données personnelles dans cette instance.

La base et la clé sont créées dans un dossier temporaire unique, même si JOBPILOT_DATA désigne l'espace personnel. Arrêter normalement (Ctrl+C), puis relancer pour repartir des données originales. Un arrêt brutal peut laisser un dossier temporaire fictif. Le test d'intégration démarre le serveur avec un dossier personnel sentinelle et fetch interdit, vérifie le scénario, les refus d'actions externes, l'isolement et la réinitialisation.

## JP-009, JP-065 et JP-077

- JP-009 : [inventaire des données, menaces, flux et autorisations](SECURITE_DONNEES.md), avec durées réelles/absences de rétention. Pas un audit de sécurité ni une garantie de conformité.
- JP-065 : procédure unique `npm run verify` (tests et diagnostic). Les tests de migration, révision des profils, APIs et cas de panne sont reproductibles sans identifiants réels.
- JP-077 : les préférences locales sont reçues : toutes étapes/important/résumé, types masqués dans le push mais présents au journal, horaires silencieux. Tests déjà existants des préférences et transport simulé ; livraison physique et sécurité de bout en bout restent à recetter (JP-078/079/080/087).

## Bilan du backlog

**112 tickets : 9 reçus sur périmètre local/prototype, 103 ouverts dont 48 partiels et 55 autres.** Cinq réceptions supplémentaires : JP-002, JP-004, JP-009, JP-065 et JP-077. Le [registre de réception](SUIVI_TICKETS.md) reprend les preuves et les états ; les critères historiques ne sont pas modifiés.

## Recette et limites

130 tests automatisés locaux (129 précédents + 1 nouveau scénario démo, tests API/UI existants renforcés). Diagnostic local OK. Graphify vérifié : l'index était encore sur v2.6.0 alors que dev/main étaient en v2.7.0 au début ; les fichiers modifiés ont été lus directement. Pas de test réel Android/iOS, navigateur Chromium, portails ni messagerie ; pas de clôture de ces tickets. Les tests API/UI et le navigateur simulé ne remplacent pas la recette sur plusieurs OS. La démo n'est pas une nouvelle source d'offres réelles.

Prochain chantier P0 : sauvegarde chiffrée et restauration guidée (JP-011), onboarding (JP-001), export/suppression (JP-012) puis recette et sécurisation.
