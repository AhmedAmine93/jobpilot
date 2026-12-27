# Interface PC et compagnons · lot 13

Référence 6bb2cc8, code de #37. Lecture statique de desktop-ui, mobile et native-app. Journaux CI du [job Angular 161072663510](https://github.com/AhmedAmine93/jobpilot/actions/runs/52090255089/job/161072663510) et tests locaux. Les mesures de la section 10 du rapport de Claude restent attribuées à leur auteur. Voir [la revue](REVUE_INDEPENDANTE_V1.md) pour les critères A01 à A08.

## Angular 22

| Domaine et preuve | Lecture et décision |
|---|---|
| Structure | desktop-ui/src/app/features regroupe les fonctions, core les services et shared les éléments communs. 68 fichiers de composants sur 88 fichiers TS non spec parcourus. Composants autonomes par défaut, pas besoin de répéter standalone. **Sans intérêt actuel** de réintroduire des modules par écran. |
| Routes | app.routes.ts contient 38 loadComponent par import dynamique et ajoute canDeactivate keepDrafts aux écrans. Chargement différé conforme à la [documentation Angular](https://angular.dev/guide/routing/loading-strategies). @defer dans app.ts:29. **Recommandé V1** vérifier à froid que la première navigation n’attend pas une vue secondaire. Ne pas différer la première vue utile sans mesure. |
| État | Recherche textuelle dans 43 fichiers avec signal et 47 avec computed, 57 avec track. Ni stratégie OnPush explicite ni obligation d’en imposer une. **V2** profiler le cycle lourd A06 avant tout changement généralisé. |
| RxJS et nettoyage | Un subscribe explicite dans app.ts:207 sur les événements du routeur, durée de vie de la racine. core/poller.ts:19 lance un intervalle de 4 s, évite chevauchements et onglets masqués. **V2** si remontage ou tests intégrés multiples, arrêter intervalle et souscription à la destruction puis vérifier qu’il reste un seul rafraîchissement. |
| Réseau | app.config.ts installe le routeur, les écouteurs d’erreur et l’intercepteur HTTP. core/api.ts:27,49–86 ajoute CSRF aux mutations, lecture 30 s, une reprise conditionnelle, écriture 180 s. core/live.ts:15 et suivantes garde valeur, échec et numéro de lecture, écarte les réponses dépassées après destruction. Écarter une réponse ne coupe pas son transport. **Recommandé V1** vérifier réponse lente après navigation et bouton de nouvelle tentative. Annulation des lectures coûteuses en V2 si saturation mesurée, jamais de rejeu automatique d’écriture. |
| Typage et formulaires | tsconfig.json strict et strictTemplates. FormsModule dans deux fichiers, aucun ReactiveFormsModule relevé. Champs liés à des signaux, dossier-dialog.ts:294–296 suit l’état de revue. **Sans intérêt actuel** de migrer tous les écrans. **Recommandé V1** vérifier que la modification d’un champ invalide l’accord précédent et que l’erreur cible le bon champ. Les permissions demeurent vérifiées au serveur. |
| Listes | jobs.ts:163 découpe une collection déjà chargée. Les 104 Mo à 20 000 offres concernent la mémoire, aucun dépassement du budget de téléchargement n’en découle. **Recommandé V1** annoncer la limite d’usage mesurée. **V2** requêter par page si le profil confirme le coût des données. Virtualiser uniquement si le volume de lignes DOM demeure le facteur limitant. |
| Accessibilité | 25 fichiers portent une mention aria-. Ce comptage ne valide pas l’accessibilité. Journaux de parcours en clair/sombre et sur largeurs téléphone, tablette, portable. **Recommandé V1** tabulation complète, retour du focus après dialogue, Échap sans perte, zoom 200 %, annonce des erreurs et des mises à jour, test lecteur d’écran JP-241. |
| Langues | Aucune intégration Angular i18n trouvée dans le corpus TS. Les sorties métier FR/EN ne démontrent pas la traduction de l’interface. **V2** catalogue si une seconde langue d’interface est confirmée. Garder JP-241 en attente pour la couverture prévue. |
| Risques fonctionnels | **Bloquants V1** A01 et A08 concernent les sorties partagées des deux interfaces. Un libellé de thème interne ITSM / RUN ne doit pas être interprété comme une déclaration du candidat. A02 et A04 visent le compagnon web distinct. |

## Construction et équivalence

Le build de production du code affiche 444,37 kB initiaux, transfert estimé 114,32 kB. Budgets initial 600/900 kB, styles 4/8 kB dans angular.json. Le chiffre de 193,18 kB vient de la phase de tests. 29 tests unitaires dans quatre fichiers réussis. Parcours Chromium et Firefox terminés en CI. L’ancien échec de compilation de mobile.ts n’est pas reproduit par ce build. Aucun navigateur personnel ni mobile physique ici.

Le test tests/desktop-ui.test.mjs:74 compare docs/MATRICE_ECRANS.csv et les API de l’interface historique. Il passe. La matrice et les captures décrites dans docs/RECETTE_INTERFACE.md ne prouvent pas à elles seules la même ergonomie ou les mêmes refus. Comparer les deux interfaces sur la même base fictive, restaurée entre parcours.

| Parcours restant | Résultat à comparer sur / et /app/ |
|---|---|
| Profil, consentement et retrait | Même version après rechargement, aucun transfert par défaut |
| Offres, filtres, doublons | Mêmes identifiants, mêmes totaux et explication des exclusions |
| Dossier, lettre, réponses | Même preuve par affirmation, aucune compétence inventée, refus sans accord |
| Messagerie, agenda, activité | Même distinction entre tentative, résultat incertain et résultat confirmé |
| Sauvegarde et assistance | Diagnostic expurgé, mêmes refus de privilège et restauration isolée |

Conserver l’ancienne interface et ne pas déplacer la route racine sans décision d’Ahmed.

## Mobile, indépendamment du build PC

| Parcours | Niveau de preuve | Reste à observer |
|---|---|---|
| QR, code, confirmation, révocation | Test fonctionnel tests/recette-jp082.test.mjs:7 et DOM simulé recette-mobile-qr-web. Défi remplacé, comparaison côté PC, refus du rejeu. | Android et iOS, refus caméra, association manuelle et perte du téléphone. Révoquer sur PC et constater le refus au premier contact. |
| HTTPS, CA privée, Wi-Fi, VPN | Code private-ca, mobile-server et tests recette-certificat-mobile, recette-mobile-vpn. Plusieurs essais dépendent de l’inventaire réseau simulé ici. | Vérifier l’empreinte sur le PC, certificat reconnu, refus si identité incorrecte, reprise après changement IP, redémarrage et VPN privé. Ne jamais ignorer une alerte TLS. |
| Secret, rotation et droits | native-app/src/client.ts:98–122 vérifie la connexion courante avant rotation, délai quotidien puis délai de nouvelle tentative d’une heure. App.tsx:37 l’appelle. Tests natifs:190–240 avec coffre substitué. mobile/app.mjs:85–86 essaie la rotation à l’ouverture. | Vérifier après 24 h, réponse perdue, ancien appareil révoqué et nouvelle association. Une réponse perdue peut imposer une réassociation. |
| Synchronisation | Tests natifs:121–179, génération, curseur, réponse tardive, interruption d’écriture. Web : conflits de version du profil et sondage. | Couper la connexion pendant une modification fictive, redémarrer, vérifier absence de doublon et de validation différée. |
| 401, 403, 429, 503 | 401 session révoquée. 429 traité séparément au sondage natif App.tsx:42 et web app.mjs:310. 403/429 au tout premier appel web donnent « Hors ligne » dans le témoin. 503 donne le repli hors ligne. | A04. Vérifier aussi la distinction refus/indisponibilité en natif et la reprise sans boucle. |
| Cache et écran | SecureStore simulé, permissions déclarées et purge nominale observée. A02 contredit MOBILE.md:69 avec formulaire en cours. | Écran verrouillé, aperçu multitâche, purge et notifications sans données sensibles. |
| Notifications | Code mobile-push, native-push et tests de permissions. CI Android et simulateur iOS sur le code. | FCM et APNs sur deux appareils, refus, silence après révocation et une seule notification par événement. |

Les essais d’Ahmed sur matériel nécessitent une version identifiée. Aucun feu vert indépendant n’est déduit de ces lignes.
