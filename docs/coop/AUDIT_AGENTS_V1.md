# Agents et décisions humaines · 6bb2cc8

**8 entrées d’exécution, 21 contrats d’outils, 22 rôles de salle.** Ces inventaires se recouvrent. lib/agents.mjs:11–20 et 146–172 autorise huit valeurs de kind. lib/agent-contracts.mjs:3–28 définit les capacités disponibles si le service fournit le callback. lib/control-room.mjs:6–8 ajoute reporting au vocabulaire de la salle. Les messages passent par lib/agent-scope.mjs:44–47 avec intentions explicites, refus par défaut et modelCalls=0 pour ce chemin. Un nom dans l’interface ne démontre ni processus autonome, ni modèle dédié.

## Carte fonctionnelle

Les modules indiqués sont sous lib sauf précision. Les références d’essai désignent les fichiers de tests sans le suffixe .test.mjs ou les identifiants rapprochés dans la matrice. Une référence de famille ne certifie pas tous les outils. **Moteur** signifie exécutable par agentEngine.run, **service** désigne un chemin spécialisé, **salle** une projection. Les tests de fournisseurs sont simulés.

| Rôle et entrée | Entrée → sortie | Droits et limite | Tests | État V1 |
|---|---|---|---|---|
| Guetteur watcher / scanPublications | Publications autorisées → signaux et pistes | Veille uniquement. Contact distinct, opposition durable. Aucune collecte réelle ici. | recette-v1-correctifs, recette-guetteur-sources, JP-316/320 | Moteur, JP-313 ouvert |
| Recherche hunter / hunt | Preset → nouvelles offres et doublons | Sources configurées uniquement, pas de dépôt | search-v24, recette-collecte | Moteur, accès JP-017 requis |
| Analyste analyst / rank | Offres et profil actif → rang, couverture et écarts | Lecture du profil ciblé, ambiguïté des souhaits A01 | compatibility, recette-affirmations-cv | Moteur, partiel |
| CV cv / prepare, refineLocal, refineCloud | Classement et version du profil → brouillons à vérifier | Accord avant conservation de la version, cloud optionnel, A01 | agents, recette-mots-du-cv | Moteur, partiel |
| Messagerie mail / mailReport | Messages synchronisés → état et rapprochement | Connexion préalable, aucun droit d’envoyer via mailReport | recette-messagerie, JP-043 | Moteur, comptes à tester |
| Formation skills / skillsReport | Profil, offres et catalogue → écarts et parcours | Recommandation, aucune inscription implicite | learning, agents | Moteur local |
| Performance performance / performance | Candidatures enregistrées → observations | Pas de requalification d’une tentative en succès | agents, recette-reporting | Moteur local |
| Orchestration daily / supervise | Rang, performance, ressources → plan, CV, bilan, mail et formation | Automatisation configurable. Le cycle n’appelle pas automatiquement tous les rôles. | agents, recette-quotas, JP-111 | Moteur séquentiel |
| Disponibilité availability / checkAvailability | Lien → état daté | Source permise, état inconnu à conserver en cas de panne | availability-schedule | Service |
| Prédiction predictive / score, modelStatus | Données du pipeline → indice explicable | Conseil, vérifier origine et volume avant toute conclusion statistique | predictive | Service, aucune performance terrain attestée |
| Candidatures application / plan, prepare | Offre, profil, version → sélection et dossier | La lettre est produite par applications.proposal et public/core.makeLetter. Outil prepare sans droit d’envoi. Contrôler texte et destinataire. | applications, JP-162, contre-recette | Service, A01 et A08 |
| Réponses reply / prepare | Fil rapproché → brouillon | Approbation distincte. Un résultat inconnu impose rapprochement. | recette-messagerie, JP-038/044/322 | Service, JP-041/172 ouverts |
| Agenda calendar / check, sync | Événements et disponibilités → conflits, planning | Accord sur compte et opération, indisponibilité à signaler | recette-assurance, JP-047/201 | Service, agenda réel non testé |
| Entretien interview / prepareInterview, reviewAnswer | Offre, version, réponse → dossier et entraînement | Ne pas qualifier une version d’envoyée sans preuve | interview, recette-carriere:34–54 | Service local |
| Négociation negotiation / compareOffers, prepareNegotiation | Propositions → comparaison et arguments | Aucun engagement ni réponse au recruteur | negotiation | Service local |
| Qualité quality / inspectDossier | Dossier, profil, historique → écarts et verdict | N’approuve pas la candidature. Les vérifications factuelles sur lettre et réponses sont incomplètes. | recette-assurance:51, contre-recette | Service, A01/A08 bloquants |
| Anti-arnaque antifraud / assessOffer | Offre → signaux motivés | Relecture des risques, pas une garantie sur l’employeur | recette-assurance:19–41 | Service |
| Maintenance maintenance / inspectServices | État, file et sauvegarde → suggestion documentée | Réparation à confirmer, aucun shell libre | recette-support:16 | Service consultatif |
| Diagnostic diagnostic / explainFailures | Événements filtrés → causes et procédure | Ne pas exporter de contenu privé | recette-support:53 | Service |
| Documentation documentation / searchDocs | Question → extrait, version et écran | Corpus local borné, refus hors sujet | recette-support:86 | Service |
| Sécurité security / watchAudit | Journal → alertes et pause selon politique | Contention configurée, aucun test offensif | recette-support:108 | Service défensif |
| Reporting reporting / reporting-projection | Événements du profil → indicateurs et sources | Filtrage, dédoublonnage, distinction tentative et acceptation | recette-reporting:71, reporting-projection | Salle et service de lecture |

## Déroulement, budgets et reprise

1. L’exécution épingle le profil et sa version, refuse un second travail simultané et traite les notifications typées. Le Guetteur détecte une piste. Recherche et analyse ont leurs propres entrées. Le cycle quotidien de la ligne 165 classe, supervise et prépare. Aucun envoi de candidature ne figure dans ses callbacks.
2. L’atelier garde les brouillons avec empreinte et contrôle de péremption. Le stock en attente est limité à 100, la liste à 150. Les approbations mobiles de lib/mobile-approvals.mjs:18–57 filtrent par appareil et profil et permettent uniquement de créer ou écarter une version. Tester une nouvelle version entre préparation et approbation.
3. Les règles fonctionnent sans Ollama. Raffinement local dépend du moteur choisi. lib/inference.mjs:76–77 et 124–134 conditionne la stratégie distante. lib/agents.mjs:22–24,100–107 borne la revue cloud optionnelle à 1–3 par jour et sélectionne le profil actif. JP-111 teste mode règles, panne locale, absence de repli payant implicite et budget hybride sur doubles. Aucun crédit consommé. Ne jamais déduire le coût réel de ce test.
4. Le serveur journalise début, résultat ou erreur et libère le moteur dans finally. Un redémarrage classe les runs interrompus et conserve les derniers résultats bornés. Une file avec bail et une tentative d’envoi incertaine ont des règles différentes. Vérifier le résultat avant reprise, éviter tout second envoi. JP-201 couvre pause, conflit d’agenda, réunion et plan avec données fictives.
5. Le parcours concret de la lettre reste bloqué. Exécuter `node docs/coop/contre-recette-v1.mjs`. La matrice des faits dans le CV, la lettre et les réponses est décrite dans [A01 et A08](REVUE_INDEPENDANTE_V1.md). Aucun test réel de recruteur, aucun compte, aucun modèle chargé et aucune validation extérieure dans cette revue.
