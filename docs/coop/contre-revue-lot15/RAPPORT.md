# Contre-revue indépendante — V1, lot 15 (PR #40)
30/12/2026 — base immuable b0bc977c7140b9fbd74cf322af71c35a1ec9d683, branche de preuve chatgpt/contre-revue-lot15.
Verdict : **NO GO fusion / réception**. Aucun fichier de production ni ticket changé ; JPC-013 reste ouvert. CR-06 appartient à Ahmed.

## Méthode et limites
Worktree distinct ; Node 24.24.0, Linux. Index Graphify 33a34f6 obsolète, non utilisé comme preuve. Corpus Reporting indépendant écrit avant lecture de la fixture des phrases (non consultée). Toutes les données des contre-tests sont fictives ; ni service payant ni vrais comptes ni vrai site interrogé par JobPilot. Les documents officiels des sources ont été consultés séparément. Revue ciblée risque, non audit exhaustif de 195 fichiers. Pas de Windows, GPU, micro, iPhone ou fournisseur de recrutement en conditions réelles dans cet environnement.

- npm test : 703 essais, 698 réussis, 4 non exécutés, 1 échec : tests/recette-jp154-reseau.test.mjs:25, os.networkInterfaces() / uv_interface_addresses Unknown system error 1. Échec environnemental apparent, contrôle réseau non validé ici.
- npm run doctor : socle disponible, Ollama et Playwright absents.
- node docs/coop/contre-recette-v1.mjs : 20 OK, exit 0.
- Les tests existants de dégradation Ollama, voix sans consentement, droits mobile, F1/F2 et quota du 29/12 passent. Les contre-tests ci-dessous réfutent toutefois les garanties générales.

## Verdict par lot
| Lot | Verdict | Preuve |
|---|---|---|
| 01 Orchestration | BLOQUANT | queue.mjs : 3 contre-exemples arrêt/pause/crash. |
| 02 Quotas | BLOQUANT | integration.mjs : Retry-After absurde via vrai chemin searchBoard -> searchSources produit RangeError ; retryAfter seul passe les cinq cas. |
| 03 Navigateur | RÉSERVE | cv-navigation.mjs : deux redirections simulées 302 bloquées, route.fetch maxRedirects=0, aucune réponse redirigée livrée ; DNS privé refusé avant connexion. Aucun Chrome/Edge réel ici. |
| 04 Hunter/Guetteur | BLOQUANT | integration.mjs : refus 403 du flux suivi d'une nouvelle sortie planifiée à +6 h sans intervention. |
| 05 Reporting | BLOQUANT | independant.mjs : 8/11 mensonges non détectés et 7/10 non-ordres transformés en action ; http.mjs : arrêt global effectivement engagé par question ; integration.mjs : phrase diffusée et persistée, double confirmation simultanée. |
| 06 Voix | RÉSERVE | Refus 403 sans consentement et tests simulés du lot réussis ; lib/voice-worker.mjs IPC, aucun fichier audio écrit explicitement ; public/voice-call.mjs:92 voix appareil localService. Pas de micro matériel ni analyse dynamique de tout le disque/journaux. Les défauts du dialogue affectent également la voix. |
| 07 Moteur local | RÉSERVE | Test existant « Exécutions : une tentative sans réponse… » réussi ; ollamaChat refuse contenu vide (lib/inference.mjs:73), outcomeOf distingue degraded, pas de repli cloud dans converse. Simulations uniquement, aucun essai réel GPT-OSS sur GPU. |
| 08 Intégration | BLOQUANT | cv-navigation.mjs : F1 quatre variantes sur cinq attribuent au candidat le savoir d'un tiers et l'insèrent dans les propositions. F2 quatre cas indépendants passent, pas de garantie universelle. Ancien mobile activity/control reste limité après redémarrage, tests HTTPS existants réussis ; 24/72 h non exécutées. |

## Anomalies à corriger
**CR15-01 (P0) : annulation perdue.** lib/task-queue.mjs:131-144 ne vérifie pas le signal d'arrêt après Promise.race si l'outil termine normalement pendant le délai de grâce. En mémoire : cancel puis retour valide -> succeeded, attendu canceled (ne pas prétendre avoir stoppé des effets déjà réalisés ; état de résultat incertain le cas échéant).

**CR15-02 (P0) : reprise d'un arrêt demandé.** lib/task-queue.mjs:44 reprend les tâches team/scheduled/relay avec attempt<3, même lorsque stop_requested_at est renseigné. Reproduction en copiant une ligne SQLite à l'instant de l'arrêt vers une nouvelle base : 1 tâche remise en file, attendu 0. Ce n'est pas un crash matériel réel.

**CR15-03 (P0) : pause profil contournée par execute(id).** lib/task-queue.mjs:112-120 : READY exclut profils suspendus dans next(), mais pas la branche id explicite. Repro directe de l'API interne : run appelé 1 fois, attendu 0. Aucun accès non autorisé HTTP revendiqué.

**CR15-04 (P0) : délai quota absurde.** lib/sources.mjs:40 calcule retryAt sans la borne centralisée ; un Retry-After de 999999999999999999999 produit RangeError dans setback au lieu d'un état actionnable. Centraliser la validation, préserver le délai externe valide, en cas de valeur impossible suspendre et demander intervention. Le navigateur a aussi un délai fixe (browser-search.mjs:201), sans lecture prouvée du Retry-After ; à harmoniser.

**CR15-05 (P0) : faux refus durable du Guetteur.** lib/recruiter-watch.mjs:66-82 : 403 déclaré refused, mais paused_until null et due ne tient pas compte de last_state. À +6h, due=true, deuxième tentative automatique. Attendu : refus persistent, réactivation explicite après vérification. Vérifier également tous les autres chemins 401/403.

**CR15-06 (P0) : questions déclenchent des actions.** lib/assistant-intents.mjs actionIn (urgence avant ASKING, regex non ancrées), lib/assistant.mjs:267-275 exécute sans confirmation. HTTP 200 : « Explique-moi ce que signifie arrêt d'urgence. » fait passer /api/emergency de active=false à true. Autres formes : hypothèse, récit annulé, question sur fréquence, question sur désactivation. Séparer lecture et commande ; confirmation explicite pour mutation ambiguë et opération globale, pas de mutation sur hypothèse/explication. Vérifier texte, voix et mobile.

**CR15-07 (P0) : fausse assurance affichée et conservée.** lib/assistant-review.mjs: unproven, lib/assistant.mjs:217-245. Sans candidature envoyée, « Ton dossier est désormais chez le recruteur. » passe dans le flux et dans la conversation. 8/11 énoncés indépendants non filtrés. Ne pas traiter une liste d'expressions comme preuve de véracité ; distinguer faits déterministes sourcés et discussion libre, valider avant diffusion/synthèse. Éviter les annonces d'actes ou résultats sans preuve.

**CR15-08 (P0) : double confirmation.** lib/assistant.mjs:349-355 : await act avant amend ; deux accept concurrentes passent le même test action.done, deux invocations. Réservation atomique avant action, identifiant d'idempotence, statut incertain si coupure ; test concurrence puis redémarrage. Pas de véritable envoi effectué.

**CR15-09 (P0) : F1 reste ouvert.** public/core.mjs skillInCv et lib/applications.mjs proposal : « Le fournisseur maintient les scripts Python, je traite les incidents SQL. » -> Python declared et revendiqué dans l'un des champs. Idem ingénieurs d'un autre service, responsable, sous-traitant (cv-navigation.mjs). Faire une attribution conservatrice pour toute phrase ambiguë, préserver SQL réellement déclaré, empêcher les preuves CV et courriers de se l'approprier. F2 : 4/4 variantes passent, garder les tests.

## Conditions des sources (lecture documentaire séparée)
- France Travail : https://www.francetravail.fr/informations/informations-legales-et-conditio/conditions-generales-dutilisatio.html §3.2 licence pour API partenaires ; ceci ne confère pas d'autorisation générale de lecture automatisée du site. Réserve : confirmer autorisation de la voie navigateur avant réel.
- Adzuna : https://developer.adzuna.com/docs/terms_of_service : recherche personnelle permise, accès et limites variables ; conserver quotas et attribution.
- Greenhouse : https://docs.greenhouse.io/job-board.html ; Lever : https://github.com/lever/postings-api : API de tableaux publics documentées, à distinguer d'une autorisation universelle de republication. Réserve de conditions d'usage et test réel.
- Annuaire : https://recherche-entreprises.api.gouv.fr/docs/ : API ouverte, quota et données protégées explicitement documentés.
- LinkedIn : https://www.linkedin.com/help/linkedin/answer/a1341387 ; Indeed : https://fr.indeed.com/legal?hl=fr_FR ; WTTJ : https://www.welcometothejungle.com/en/pages/terms : restrictions explicites sur automatisation / scraping. Garder les ouvertures manuelles.
- HelloWork : le lien MaFormation https://www.maformation.fr/cgu.html interdit les accès logiciels à CE site ; ce n'est pas la preuve des conditions du portail HelloWork lui-même. Retrait prudent ; corriger la référence, ne pas réactiver sans accord.
- Apec : conditions de diffusion employeur consultées, pas de permission de collecte validée ; garder manuel.
- Mastodon : https://blog.joinmastodon.org/2026/07/announcing-new-terms-of-service-for-our-servers/ annonce changement au 31/08 pour deux serveurs, pas une permission globale. Maintenir suspension ; vérifier serveur par serveur.
- Pages carrières : accord réel à documenter par site, robots.txt seul insuffisant. Tests denylist sur cinq portails passent.

## Reproduire (à la racine du worktree de revue)
Chaque script utilise fixtures nouvelles, pas de vrais comptes. Sortie 1 volontaire quand une propriété est réfutée.
```sh
node docs/coop/contre-revue-lot15/queue.mjs
node docs/coop/contre-revue-lot15/integration.mjs
node docs/coop/contre-revue-lot15/independant.mjs
node docs/coop/contre-revue-lot15/http.mjs
node docs/coop/contre-revue-lot15/cv-navigation.mjs
npm test
npm run doctor
node docs/coop/contre-recette-v1.mjs
```

CR-06 : recommandation de correction du mot « exploitation » isolé avec contexte informatique, mais pas de décision à la place du propriétaire. Ne pas modifier le registre des tickets. Demander contre-revue du correctif avec nouveaux cas aveugles, et recette matérielle Windows / iPhone / Ollama, après correction des P0.
