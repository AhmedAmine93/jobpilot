# JobPilot 3.0.0-dev — développement uniquement

22 décembre 2026. Lot de code demandé sans exécution des tests. Dernière version recettée localement : 2.9.0 (137 tests à cette version, pas un résultat de 3.0.0-dev).

**40 tickets ont reçu un incrément d'implémentation** et sont placés en « Code livré — à recetter ». Ce statut clôt le lot de développement seulement, pas les critères de réception, certains nécessitant encore des travaux ou une validation indépendante. Total : 29 reçus localement, 40 à recetter, 43 autres ouverts.

| Ticket | Code livré et limite |
|---|---|
| JP-007 | Script de mise à niveau avec sauvegarde préalable chiffrée, instructions de migration dans un dossier séparé ; restauration non recettée. |
| JP-008 | Scripts de démarrage utilisateur Windows (Task Scheduler) et Linux (systemd utilisateur), arrêt et retrait ; macOS non fourni. |
| JP-010 | Coffre AES-GCM enveloppé par mot de passe via scrypt, rotation du mot de passe ; pas d'intégration au coffre OS. |
| JP-011 | Archive runtime chiffrée, contrôle d’intégrité et aperçu/SQLite, restauration dans une destination neuve ; aucune restauration exécutée. |
| JP-012 | Export et suppression scoped du profil, aperçu rétention/purge des messages locaux non associés ; suppression bloquée quand des preuves/dossiers doivent rester. |
| JP-014 | Redaction d'erreurs HTTP et stockage réduit des erreurs, validation des fichiers Office, sélection de faits bornée pour l’IA ; audit exhaustif non fait. |
| JP-018 | Registre des sources françaises avec méthode et statut explicite, liens manuels et absence de promesse de couverture. |
| JP-021 | Extension navigateur à activation manuelle, lecture du contenu visible, aperçu JSON, export ; installation et conditions des portails non vérifiées. |
| JP-022 | Preview CSV/JSON/XLSX première feuille, HTML/Markdown à compléter, mapping et import confirmé ; formats complexes non recettés. |
| JP-023 | Critères séniorité, distance renseignée et heures déclarées, inconnues conservées ; pas de géocodage externe. |
| JP-025 | DOCX local, PDF et OCR image/Tesseract, PDF scanné première page optionnelle, aperçu à relire ; dépendances OCR non installées ni exécutées. |
| JP-026 | Langues CECR et justificatifs associés au profil versionné, conservation via les anciens clients. |
| JP-027 | Analyse déterministe explicable par prérequis, souhaits, ambiguïtés et extraits CV ; pas un score ATS externe. |
| JP-028 | Brouillon local factuel, provenance des extraits et écarts, IA limitée à des identifiants de preuves. |
| JP-029 | Layouts PDF/DOCX standard/compact, sélection explicite, texte sélectionnable visé ; rendu et longueur 1–2 pages à contrôler. |
| JP-030 | Export DOCX éditable et PDF, aperçu du texte avant confirmation ; format Word non testé. |
| JP-033 | Export ZIP d’un dossier approuvé à révision/digest exacts : PDF, lettre, réponses, références portfolio déclarées. |
| JP-036 | Extension activeTab, détection des champs de contact autorisés, aperçu et consentement, pas de soumission. |
| JP-037 | Garde préremplissage : portail allowlist, CAPTCHA détecté → arrêt, valeurs/champs exacts, une activation ; aucune candidature automatique. |
| JP-039 | Brouillons spontanés individuels, contact explicitement fourni, justification, déduplication et limite quotidienne ; aucun envoi. |
| JP-045 | Identifiants de threads Gmail/Outlook, regroupement prudent, ambiguïtés visibles et dissociation réversible avec trace. |
| JP-046 | Brouillon de relance dû, historique local par profil/offre/date, aucune relance automatique. |
| JP-047 | Échéances locales par profil, date, complétion et événement de rappel ; agenda fournisseur réel non vérifié. |
| JP-050 | Saisie/import déclaratif de qualifications structurées et preuves par profil, confirmation versionnée ; documents justificatifs non importés. |
| JP-058 | File enrichie par scope/version, backoff avant reprise et report des tâches ; crash/reprise non recettés. |
| JP-061 | Plafonds partagés de réservations, métrique fournisseur, cache local borné et empreinte anti-appel incertain ; facture non calculée. |
| JP-062 | Mémoire de références inspectable/supprimable par profil, notes locales sans historique privé de raisonnement. |
| JP-069 | Workflow manuel de contrôle syntaxique/inventaire, tests facultatifs sur demande explicite ; aucun workflow lancé. |
| JP-074 | Événement d’analyse CV directe, confirmation d'import et preuve de version, en complément des étapes d'agents existantes. |
| JP-075 | Événements de liaison mail et échéances, classification/synchronisation existantes ; chaîne complète à recetter. |
| JP-090 | Référentiel de catégories multi-métiers, alias reconnus et niveau 0–5 existant ; compétence libre conservée. |
| JP-092 | Import CV en aperçu et confirmation explicite liée à version, langues et certifications déclarées par utilisateur. |
| JP-094 | Agents de classement et adaptation rattachés au profil actif, exigences et critères versionnés. |
| JP-095 | Instantanés de version à l’enqueue, interruption contrôlée si profil changé, revalidation existante du dossier. |
| JP-096 | Export scoped et suppression prudente du profil avec révision, blocage des dossiers et sessions actifs. |
| JP-100 | Sources traitées comme données ; XML DTD refusés, pas de code issu de document, sortie IA bornée à des identifiants et faits. |
| JP-108 | Choix des préréglages depuis le compagnon web avec scope control/profil actif et confirmation ; revient aux règles. |
| JP-109 | Politique ressources, cache borné, garde mémoire/CPU et séquentialité existante, configuration côté hôte. |
| JP-110 | Planification reportée sur surcharge pour tâches non urgentes, motif et échéance de reprise, annulation en attente existante. |
| JP-111 | Budget partagé OpenAI avec estimation conservatrice et plafond configurable jusqu’à zéro ; aucune augmentation implicite. |

Fonctions complémentaires hors décompte : inventaire de dépendances/motifs de secrets (JP-015, sans audit CVE), durcissement HTTP (JP-013), consentements versionnés (JP-016), ressources et diagnostic (JP-105). Ces tickets restent ouverts/partiels.

## Limites importantes

Le lot est non testé et non recetté, y compris les migrations, le coffre, la suppression, la restauration, les formats Office, le compagnon et les contrôles de budget. Ne pas utiliser avec des données irremplaçables. Pas de nouvelle connexion réelle, envoi, appel IA ou candidature effectué lors du développement. Aucune validation Android/iOS native, aucun installateur signé, pas de recherche universelle sur tous les portails. Le mode navigateur reste soumis aux conditions et autorisations. La base SQLite n'est pas intégralement chiffrée ; le mot de passe protège le fichier clé, et la sauvegarde est chiffrée séparément.
