# JobPilot 1.5.0 — premier incrément du socle local

21 décembre 2026 · Branche dev · Node.js 24 / SQLite locale

## Livré et testé

- **Profil professionnel PC** : schéma versionné dans le stockage existant des profils CV, compétences et niveaux 0 à 5 ou inconnus, expériences, diplômes et certifications avec associations par identifiant. Statuts visée/en cours/obtenue/expirée, validation des dates et des références. Le CV source n'est jamais réécrit par cet éditeur.
- **Critères** : un profil peut servir à créer une veille non planifiée. L'analyse des offres tient compte des critères structurés (contrat, salaire, expérience, télétravail, traitement des inconnues). La couverture du profil déclaratif est séparée de la couverture du CV source ; les preuves liées sont déclaratives, pas vérifiées par un organisme. Les compétences déclarées alimentent les suggestions de certifications sans être inventées dans le CV. Lorsque le profil change, les nouvelles versions rendent obsolètes les analyses et brouillons liés ; un brouillon créé avec une version de profil différente doit être régénéré.
- **Journal** : séquences monotones (des gaps sont possibles), types et messages fixes, outbox locale, dédoublonnage par clé métier, rattrapage paginé, marque de lecture, affichage des 60 événements récents (polling local 4 s). Des opérations telles que l'import, la création de brouillons et des mutations profil/agent utilisent une transaction avec leurs événements. Le journal ne stocke pas le corps d'un CV ni d'un mail, ni les clés. Les ID de ressources et sauvegardes restent privés. Les nouveaux événements couvrent les étapes effectivement réalisées par le projet ; détecter un entretien/refus/proposition dans un mail n'est pas une confirmation et ne modifie pas automatiquement la candidature.
- **Contrats** : sept rôles existants avec capacité fixe de dispatch et contrôle des paramètres. Les modèles ne se donnent pas de nouveaux outils, et il n'existe pas de capacité de dépôt ou d'envoi dans les contrats. Ce contrôle n'est pas une isolation système ; l'application historique reste mono-propriétaire, avec profils CV distincts. Les connecteurs ne sont pas encore tous intégrés au même garde de capacités.
- **PC** : inventaire CPU, RAM totale/disponible, disque libre si accessible, OS ; préréglages ultra-léger/léger/équilibré/puissant ou personnalisé. Appliquer un préréglage revient au moteur de règles avec contexte et limites correspondantes, désactive la supervision et la reformulation automatiques OpenAI. Aucun modèle n'est téléchargé. GPU/VRAM, performances et forte concurrence ne sont pas vérifiés ; les suggestions sont indicatives. Les paramètres Ollama et hybride restent séparés.

## Tickets du cahier des charges

| Ticket | État | Justification |
|---|---|---|
| JP-089 | Reçu, périmètre local | Version, profil isolé, migration de stockage existant et contrôle de conflit testés |
| JP-091 | Reçu, périmètre déclaratif | Relations éditables et validées, qualifications visées/expirées distinctes des obtenues, cohérence des dates |
| JP-073, JP-074, JP-075, JP-076, JP-078 | Partiel | Journal, outbox, événements disponibles, synchronisation locale et lectures ; manque calendrier, dépôt portail, filtres avancés, livraison et recette mobile |
| JP-090, JP-092, JP-094, JP-095 | Partiel | Saisie PC, niveaux, critères, classement, certifs et versions ; manque taxonomie enrichie, import structuré vérifié, recalcul ciblé et historique complet |
| JP-097, JP-098, JP-099, JP-103, JP-104 | Partiel | Garde de capacités, tests négatifs ; manque schemas d'output complets, isolation fine, garde globale et budgets par tâche |
| JP-105, JP-107, JP-108, JP-109, JP-111 | Partiel | Diagnostic/préréglages CPU-RAM, mode règles, plafonds existants ; manque GPU, bench, contrôle dynamique, mobile et coûts cumulés |

Bilan conservateur : **2 tickets reçus, 110 restent ouverts** (19 des ouverts ci-dessus amorcés, les autres à traiter ou à recetter). Les 112 identifiants initiaux sont conservés. Le statut reçu ne constitue pas un audit de sécurité ni une recette multi-OS.

## Vérification

Sur l'environnement Linux Node.js 24, `npm test` : 41 tests réussis, dont les 34 tests précédents. Nouveau test API avec données fictives, création d'un profil versionné, filtre, génération de brouillon, refus de validation obsolète, journal et reprise après redémarrage, zéro appel IA. Tests négatifs de références, contexte et rejeu. Rendu UI contrôlé par le test automatisé de DOM simulé ; pas de recette manuelle graphique ni tests sur appareils réels. Aucun compte de messagerie, fournisseur d'offres, modèle ou clé réelle n'a été utilisé.

## Limites / prochaine itération

1. Renforcer le journal (rétention et purge, filtres, outbox livrable, événements d'erreur, file/reprise, préférences). Aucune notification push distante pour l'instant.
2. Sécuriser le pairage et l'API mobile (authentification, révocation, accès chiffré, file d'approbations) avant tout accès réseau. Le serveur reste localhost.
3. Développer les agents calendrier, réponse et dépôt assisté, avec contrôle d'autorisation par acte et preuve externe. Les anciens envois Outlook restent sur confirmation explicite ; pas d'acceptation automatique d'une proposition.
4. Mettre à jour et vérifier les connecteurs et capacités sur comptes autorisés, puis tester les profils matériels sur machines réelles.

Le PC doit rester actif pour que ses agents s'exécutent. Ne pas exposer le serveur sur Internet ; la sauvegarde et la base locale contiennent des données privées. La protection de toutes les données au repos et l'isolation multi-utilisateur restent des chantiers.
