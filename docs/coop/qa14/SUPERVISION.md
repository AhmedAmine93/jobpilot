# Contrôle des agents et de la supervision • code 16ab374

Revue fonctionnelle sur données synthétiques, sans appel de modèle, compte, portail, appareil ni envoi. Les protections observées sont bornées aux cas testés. Aucun avis indépendant de sécurité n’est émis.

| Exigence | Preuve observée | Décision restante |
|---|---|---|
| S1 périmètre | [ROLES.csv](ROLES.csv), lib/agent-contracts.mjs:3–30, lib/agent-scope.mjs:33–47. 8 entrées dans le moteur, 21 contrats d’outils et 22 rôles de salle, inventaires non additifs. 27 intentions reconnues et 54 demandes hors sujet ou mixtes refusées sans appel du gestionnaire. Les 21 contrats refusent un outil non prévu. | Les callbacks ici sont fictifs. Prouver l’autorisation effective au dernier moment, l’intersection des droits sur délégation et le comportement d’une tâche interrompue. |
| S2 cloisonnement | lib/inference-pool.mjs:25–40. Sur chaque contrat, cache isolé lors du changement de rôle, profil ou version. Une nouvelle session après clear ne retrouve pas la valeur. JP-155 et 200 utilisent des profils distincts. | F2 ouvert. Vérifier la rétention des copies, historiques, suppressions et travaux en vol avec la politique documentaire. |
| S3 confinement | lib/sandbox.mjs:178–192, service protection:33, documents:18–75. Unshare seul et environnement Node seul refusent par défaut l’outil externe. PDF intégré fonctionnel, OCR non isolé refusé. Bubblewrap positif sur Ubuntu CI. | Matrice OS ci-dessous. Le choix strict:false existe. Maintenir le mode strict. La garde des capacités ne prouve pas l’isolation des autres processus. |
| S4 sorties | JP-111, 136 et 318. Tests doublés sur plafonds, panne sans bascule payante, suspension des sources et limites. Pas d’accès réel. | Fournir preuves de destinations et volumes par connecteur et sous-processus sur banc autorisé. Le garde CI contre les appels accidentels n’est pas un pare-feu. |
| S5 marqueurs | profils.mjs utilise A-41 avec un second profil, un champ coffre fictif et une adresse réservée. Champ coffre absent, adresse présente dans l’extrait F2. | Refaire avec marqueurs distincts pour diagnostics, journal, écran verrouillé, exports, notifications, tâches simultanées et après révocation. |
| S6 consentement | Tests JP-095, 162, 176, 325 et A05. Changement de compte, droit expiré, confirmation et reprise incertaine. | Mesurer les commandes déjà parties et celles en file au moment précis du stop. Aucun nouvel acte après acquittement. |
| S7 visibilité | lib/command-center.mjs:7–48 expose état, preuve, âge et mesures. JP-233/237 réussi. Le composant permet actualisation, pause et annulation. | F3 ouvert. Distinguer estimation, absence de mesure et valeur nulle. Ne livrer au navigateur que les métadonnées autorisées. |
| S8 transport | lib/activity.mjs:39–66. Rejeu par curseur, limite 17, deux profils alternés et doublons. Premier essai SQLite réussi. | Vérifier le transport, le retour arrière du curseur, le changement de profil et l’arrêt de la diffusion après révocation. |
| S9 latence | activite.mjs passe sur 100 événements A et 100 B. Mesure exclusivement en mémoire. | Aucun verdict sur la cible p95 de bout en bout. Voir protocole. |
| S10 réception | [CONTROLES.csv](CONTROLES.csv) et [TICKETS.csv](TICKETS.csv). | Visa par une personne indépendante, P0 par P0. JPC-013 ouvert. |

## Quelles protections sont établies ?

| Famille | Linux local | Windows et macOS | Limite |
|---|---|---|---|
| Documents et OCR | Refus observé sans isolation disque complète, contrôle positif bubblewrap sur CI séparée | Jobs spécialisés verts sur 16ab374, aucun poste physique ici | Conserver le lecteur sûr si l’outil est indisponible. Relever le niveau réel sur chaque poste. |
| Agents, processeurs de tâches | Contrats et tests de reprise sur fixtures | CI générale uniquement dans cette revue | Ni le contrat JS ni la file ne prouvent un processus isolé par agent. |
| Navigateur | Parcours CI avec pages d’essai, pas de portail réel | Essai sur poste à fournir | Séparer profil du navigateur et sessions personnelles, exiger périmètre réseau autorisé. |
| Inférence | Sélection d’extraits locale simulée. Pas de moteur chargé | Non observé | Aucun contrôle du processus Ollama extérieur démontré. F2 doit être corrigé avant données privées. |
| Compagnons | DOM simulé et logique native | Construction Android et simulateur iOS | Observer la purge au retour de veille réelle et les permissions après perte ou révocation. |

## F3 • Protocole d’acceptation du suivi en direct

1. Sur un banc de démo sans connecteurs, ouvrir Commandement et Activité. Utiliser un identifiant par événement, des horloges synchronisées et des marqueurs de test pseudonymes. Mesurer séparément le délai de persistance, la réception réseau et le premier rendu visible, jamais les durées des agents comme substitut.
2. Produire au moins 100 changements dans le profil A, intercaler le profil B. Inclure attente, démarrage, refus, pause, accord, annulation et fin. Répéter après un envoi redondant de chaque identifiant. Le test SQLite n’exerce que la couche de persistance.
3. Pour chaque identifiant A, conserver heure de création, de réception, de rendu, première et dernière séquences. Vérifier zéro perte, zéro doublon visible et zéro B. Un identifiant perdu fait échouer le contrôle même si le p95 des autres est bon.
4. Sur 100 valeurs triées, relever 50e, 95e et maximum. Cible proposée de 2 s au 95e en avant-plan sans action manuelle. Séparer explicitement les périodes de panne, sans les effacer du rapport.
5. Suspendre l’onglet, couper la connexion, attendre deux battements puis vérifier l’état périmé. Reprendre par curseur, vérifier les trous, changer de profil et révoquer. Aucun événement de l’ancienne session après bascule. Purger les vues et les caches.
6. Suspendre une tâche en attente, demander l’arrêt global puis constater l’acquittement. Montrer les tâches déjà en vol et les états incertains. Ne pas relancer une action sous prétexte de reconnexion. Refaire sur deux téléphones en lecture autorisée.

### Mesure effectivement réalisée

SQLite en mémoire, Node 24.24.0, activité locale. Pour chaque événement A, insertion puis lecture immédiate du plus récent, nouvelle tentative identique puis insertion B. 100 identifiants A restitués dans l’ordre exact par pages, sans doublon ni B. p50 0,165 ms, p95 0,467 ms, maximum 2,808 ms sur la première exécution. Le temps varie selon le poste. Le navigateur, le réseau et l’application native ne sont pas inclus.

### Pour le relecteur extérieur

Conserver la grille des 147 P0. Pour chaque exigence, faire consigner le périmètre, la version, le cas, la preuve expurgée, l’environnement et ses restrictions, le nom du relecteur non auteur, la date et sa décision. L’auto-évaluation ASVS du dépôt ne constitue pas un visa. Ne pas activer un compte réel pour combler une preuve manquante. Les résultats d’un environnement simulé doivent être complétés sur le matériel prévu lorsque le critère l’exige.