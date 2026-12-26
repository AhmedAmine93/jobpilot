# Revue Angular de la PR 25 : compte rendu

Réponse à la note « JobPilot : consolidation Angular » du 26/12/2026 (relue au SHA 87ac456). Données fictives, aucun envoi réel, aucun appel payant. « Validé » veut dire : testé automatiquement par l'IA. La réception par Ahmed reste à faire.

| Point | Tickets | Statut | Ce qui a changé | Preuve |
|---|---|---|---|---|
| A01 Deux onglets, deux profils | JP-155 | Validé | **Défaut réel corrigé.** Chaque appel annonce le profil affiché ; le serveur refuse (409) si un autre onglet l'a changé. L'onglet se bloque et propose de revenir ou de suivre. Changer de profil recrée l'écran. | `tests/recette-angular-p0.test.mjs`, parcours « profil changé » |
| A02 Envoi externe | JP-122, JP-162, JP-163, JP-201 | Validé | Garde serveur inchangée. Écriture jamais rejouée par l'interface ; sans réponse, le résultat est annoncé inconnu. Contrats typés avant chaque accord. | `recette-jp162`, `recette-jp163`, `recette-securite`, `recette-assurance`, `desktop-ui.test.mjs` |
| A03 Saisie et conflits | JP-095, JP-155 | Validé, un reste | **Défaut réel corrigé.** Une fiche modifiée ailleurs n'écrase plus rien : l'utilisateur choisit. Accord demandé avant de quitter, de revenir en arrière, de recharger ou de fermer une fenêtre. | tests unitaires `core.spec.ts`, parcours « modifié dans un autre onglet » et « quitter une saisie » |
| A04 OAuth, secrets, CSP | JP-131, JP-154, JP-167 | Partiel | Retour vers l'interface d'origine, usage unique, sans adresse libre. Jeton et profil envoyés à l'API locale seulement. Stockage du navigateur : le thème, rien d'autre. | `recette-angular-p0`, `core.spec.ts`, `desktop-ui.test.mjs`. **Une vraie connexion reste à essayer.** |
| A05 Équivalence | JP-180 | Partiel | Matrice générée depuis le code ; un test échoue si une API de l'ancienne interface manque. | `docs/MATRICE_ECRANS.csv`, `desktop-ui.test.mjs`. **Dernière colonne : à qualifier avec Ahmed.** |
| A06 Chargement à la demande | aucun | Validé | Rien à différer : 108 Ko compressés au départ, aucun écran au-dessus de 9 Ko. Pas de `@defer` ni de préchargement. | `ng build` |
| A07 Volumétrie | JP-136, JP-177 | Validé jusqu'à 10 000 offres | L'indice CV/offre n'est recalculé que si l'offre ou le CV change. | mesures ci-dessous, `compatibility.test.mjs` |
| A08 Requêtes dépassées | JP-163 | Validé | Réponses en retard ignorées, délais de 30 s en lecture et 180 s en écriture, un seul nouvel essai et seulement en lecture. | `core.spec.ts`, parcours « serveur coupé » |
| A09 Typage | aucun | Partiel | Contrats vérifiés à l'exécution pour tout ce qui touche un envoi. Les autres réponses restent ouvertes (`Payload`). | `core/contracts.ts` |
| A10 Accessibilité | JP-180, JP-252 | Validé pour l'automatique | Clavier gardé dans les fenêtres, focus rendu, contrastes corrigés dans les deux thèmes, titre de page par écran. `ngModel` conservé : passer aux Reactive Forms n'apportait rien une fois les conflits gérés. | audit axe WCAG A et AA, 36 écrans × 2 thèmes. **Lecteur d'écran non essayé.** |
| A11 Qualité | JP-139, JP-140 | Validé | ESLint Angular et TypeScript, parcours dans Chromium et Firefox en CI. | `.github/workflows/ci.yml` |
| A12 Temps réel | aucun | Validé | Mesuré : 25 ms au pire pour deux lectures toutes les 4 s. Pas de SSE ni de WebSocket. | mesures ci-dessous |
| A13 Options | aucun | Écartées | Web Workers, NgRx, micro-frontends, SSR, Service Worker, Storybook, i18n : aucun besoin mesuré. | ADR 0005 |

## Mesures

`npm run benchmark:desktop`, machine de test à 2 cœurs (Xeon 2,3 GHz), Node 24. À refaire sur ton PC avant de fixer des seuils.

| | 1 000 offres | 10 000 avant | 10 000 après |
|---|---|---|---|
| Relire l'espace après une action | 20 ms | 1 335 ms | 185 ms |
| Ouvrir la liste | 352 ms | 1 613 ms | 563 ms |
| Une frappe dans la recherche | 47 ms | 55 ms | 50 ms |
| Mémoire de la page | 14 Mo | 25 Mo | 26 Mo |

Après un redémarrage, la première lecture recalcule tout : environ 1,3 s à 10 000 offres.

### Relevé du 26/12/2026, PR #32

Même machine, avec 500 puis 1 000 dossiers de candidature en plus des offres. `npm run benchmark:desktop` échoue maintenant si une mesure dépasse son seuil, fixé à environ trois fois ce relevé.

| | 1 000 offres, 500 dossiers | 10 000 offres, 1 000 dossiers | Seuil |
|---|---|---|---|
| Créer un dossier | 9 ms | 29 ms | 80 ms |
| Changer un statut | 10 ms | 29 ms | 80 ms |
| Relire l'espace | 97 ms (1,2 Mo) | 294 ms (11,4 Mo) | 1 000 ms |
| Ouvrir la liste | 316 ms | 620 ms | 2 000 ms |
| Une frappe dans la recherche | 35 ms | 56 ms | 150 ms |
| Écran Activité | 188 ms | 606 ms | 1 500 ms |
| Candidatures | 148 ms | 145 ms | 800 ms |
| Mémoire de la page | 14 Mo | 32 Mo | 100 Mo |

Points relus au même moment :

| Point | Constat |
|---|---|
| Chargement à la demande | 38 écrans sur 38, aucun chargé d'avance. Départ : 440 Ko, 113 Ko compressés. |
| TypeScript strict | `strict`, `strictTemplates` et `noImplicitReturns` actifs, aucun `any`. |
| Signals, RxJS et abonnements | État en signaux. Un seul abonnement permanent, dans le composant racine qui vit autant que la page. |
| Saisies protégées | Accord demandé avant de quitter, conflit montré au lieu d'écraser. `ngModel` partout, pas de Reactive Forms : le besoin est couvert et rien n'a été réécrit pour la forme. |
| Contrats, profils, accessibilité | `desktop-ui.test.mjs`, `recette-angular-p0.test.mjs`, audit axe : inchangés, réussis. |

## Risques restants

- Les réglages sans numéro de version (veille, notifications, agents, connexions) : si deux onglets les modifient à quelques secondes d'intervalle, le dernier gagne.
- Les secrets saisis (mots de passe, clés) ne sont pas comptés comme « saisie en cours » si tu quittes l'écran.
- L'audit automatique ne remplace pas un essai avec un lecteur d'écran.

## À faire avec Ahmed

Connexions Outlook, Gmail et IMAP, envoi réel, OpenAI et Ollama, caméra et dictée, vrai téléphone, second PC. Puis décider quand retirer l'ancienne interface.
