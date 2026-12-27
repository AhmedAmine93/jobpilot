// Corpus fictif V1, français et anglais. Personnes, entreprises et adresses inventées.
// Annoté à la main avant toute mesure : ce qu'un recruteur lirait, pas ce que l'outil trouve. Ne jamais corriger une
// annotation pour améliorer un score : ajouter une version (corpus-v2) et garder celle-ci.
export const VERSION = 1;

/** `held` : acquis affirmés. `absent` : cités dans le CV, mais souhaités, niés ou en cours : jamais à revendiquer. */
export const CVS = [
  {
    id: "support-fr",
    lang: "fr",
    text: `Camille Fictive
Analyste support applicatif
EXPÉRIENCE
Société Exemple Alpha, 2021-2025 : support applicatif N2 et N3, traitement des incidents avec ServiceNow.
Requêtes SQL sur Oracle pour diagnostiquer les anomalies. Suivi des SLA et des KPI chaque semaine.
Rédaction des procédures et recette des correctifs avec Jira.
FORMATION
Certification ITIL Foundation obtenue en 2022.
PROJET
Je souhaite apprendre Kubernetes. Aucune expérience de Terraform.`,
    held: ["ITSM / RUN", "ServiceNow", "SQL", "Oracle", "SLA / KPI", "Recette / tests", "Jira", "ITIL"],
    absent: ["Kubernetes", "Terraform"],
  },
  {
    id: "support-en",
    lang: "en",
    text: `Alex Sample
Application support analyst
EXPERIENCE
Example Beta Ltd, 2020-2025: second line application support, incident handling in ServiceNow, SLA reporting.
Daily SQL queries on PostgreSQL. Linux administration of twelve servers. Monitoring dashboards in Grafana.
EDUCATION
ITIL Foundation certificate, 2021.
GOALS
I would like to learn Docker. No experience with Azure.`,
    held: ["ITSM / RUN", "ServiceNow", "SLA / KPI", "SQL", "PostgreSQL", "Linux", "Grafana", "ITIL"],
    absent: ["Docker", "Azure"],
  },
  {
    id: "dev-fr",
    lang: "fr",
    text: `Dominique Inventé
Développeur full stack
EXPÉRIENCE
Startup Exemple Gamma, 2022-2025 : développement d'une API REST en Node.js et TypeScript, interface en Angular.
Base PostgreSQL et cache Redis. Conteneurs Docker, intégration continue avec GitLab.
Tests de bout en bout avec Playwright.
À VENIR
Formation React prévue. Notions de Python seulement.`,
    held: [
      "Node.js",
      "TypeScript",
      "API REST",
      "Angular",
      "PostgreSQL",
      "Redis",
      "Docker",
      "Git / CI-CD",
      "Recette / tests",
      "Playwright",
    ],
    absent: ["React"],
  },
  {
    id: "dev-en",
    lang: "en",
    text: `Jordan Placeholder
Backend developer
EXPERIENCE
Sample Delta Inc, 2019-2025: Java and Python services, REST APIs documented with Swagger, Kafka pipelines.
Deployed on AWS with Terraform. PostgreSQL tuning. Git and code reviews every day.
NOTES
I have never used Kubernetes. Hoping to learn Spark.`,
    held: ["Java", "Python", "API REST", "Swagger", "Kafka", "AWS", "Terraform", "PostgreSQL", "Git / CI-CD"],
    absent: ["Kubernetes", "Spark"],
  },
  {
    id: "data-fr",
    lang: "fr",
    text: `Sacha Exemple
Analyste data
EXPÉRIENCE
Groupe Exemple Epsilon, 2020-2025 : tableaux de bord Power BI, requêtes SQL, contrôles de qualité des données.
Reprise de données entre deux ERP, flux ETL planifiés dans Airflow. Scripts Python.
Présentation mensuelle des indicateurs à la direction.
SOUHAITS
J'aimerais me former à Databricks. Je ne connais pas Spark.`,
    held: ["Power BI", "Reporting", "SQL", "Qualité des données", "ETL / migration", "ERP", "Airflow", "Python"],
    absent: ["Databricks", "Spark"],
  },
  {
    id: "hotel-fr",
    lang: "fr",
    text: `Morgan Imaginaire
Réceptionniste d'hôtel
EXPÉRIENCE
Hôtel Exemple Zêta, 2018-2025 : accueil client, réservation, encaissement et facturation sur PMS Protel.
Encadrement d'équipe de quatre personnes. Anglais courant, espagnol courant.
PROJET
Objectif : obtenir le SST. Pas de pratique du HACCP.`,
    held: ["PMS / hôtellerie", "Paiements", "Relation client", "Management", "Anglais", "Espagnol"],
    absent: ["SST", "HACCP"],
  },
  {
    // Profil incomplet : une seule ligne utile, un diplôme et une date à ne pas déplacer.
    id: "incomplet-fr",
    lang: "fr",
    text: `Robin Supposé
Licence informatique, Université Exemple, 2023. Quelques bases en HTML.`,
    held: [],
    absent: [],
  },
];

const offer = (id, lang, title, category, description, wanted, good) => ({
  id,
  lang,
  title,
  category,
  description,
  wanted,
  good,
});
/** `wanted` : compétences demandées par l'annonce. `good` : CV qu'un recruteur retiendrait pour un entretien. */
export const OFFERS = [
  offer(
    "o01",
    "fr",
    "Analyste support applicatif N2",
    "Support / SI",
    "Support applicatif, gestion des incidents dans ServiceNow, requêtes SQL sur Oracle. ITIL apprécié.",
    ["ITSM / RUN", "ServiceNow", "SQL", "Oracle", "ITIL"],
    ["support-fr", "support-en"],
  ),
  offer(
    "o02",
    "en",
    "Application Support Engineer",
    "Support / SI",
    "Second line support, SQL troubleshooting on PostgreSQL, Linux servers, Grafana dashboards. SLA driven team.",
    ["ITSM / RUN", "SQL", "PostgreSQL", "Linux", "Grafana", "SLA / KPI"],
    ["support-en", "support-fr"],
  ),
  offer(
    "o03",
    "fr",
    "Responsable de production informatique",
    "Support / SI",
    "Exploitation et supervision, astreintes, ITIL, ServiceNow, suivi des SLA, encadrement d'équipe.",
    ["ITSM / RUN", "ITIL", "ServiceNow", "SLA / KPI", "Management"],
    ["support-fr", "support-en"],
  ),
  offer(
    "o04",
    "fr",
    "Développeur Node.js / Angular",
    "Développement",
    "API REST en Node.js et TypeScript, interface Angular, PostgreSQL, Docker, GitLab CI.",
    ["Node.js", "Angular", "API REST", "TypeScript", "PostgreSQL", "Docker", "Git / CI-CD"],
    ["dev-fr"],
  ),
  offer(
    "o05",
    "en",
    "Backend Engineer, Java",
    "Développement",
    "Java services, REST API design, Kafka, AWS, Terraform. PostgreSQL knowledge required.",
    ["Java", "API REST", "Kafka", "AWS", "Terraform", "PostgreSQL"],
    ["dev-en"],
  ),
  offer(
    "o06",
    "en",
    "Full stack developer",
    "Développement",
    "Angular front end and Node.js back end. Redis cache, Docker, end to end tests with Playwright.",
    ["Angular", "Node.js", "Redis", "Docker", "Recette / tests", "Playwright"],
    ["dev-fr"],
  ),
  offer(
    "o07",
    "fr",
    "Développeur Python",
    "Développement",
    "Développement Python, API REST, PostgreSQL et Git. Docker souhaité.",
    ["Python", "API REST", "PostgreSQL", "Git / CI-CD", "Docker"],
    ["dev-en", "dev-fr"],
  ),
  offer(
    "o08",
    "fr",
    "Analyste BI",
    "Data / BI",
    "Conception de tableaux de bord Power BI, SQL, qualité des données et échanges avec les métiers.",
    ["Power BI", "Reporting", "SQL", "Qualité des données"],
    ["data-fr"],
  ),
  offer(
    "o09",
    "en",
    "Data Engineer",
    "Data / BI",
    "Build ETL pipelines with Airflow and Python, SQL modelling, data quality checks.",
    ["ETL / migration", "Airflow", "Python", "SQL", "Qualité des données"],
    ["data-fr", "dev-en"],
  ),
  offer(
    "o10",
    "fr",
    "Chef de projet migration ERP",
    "Data / BI",
    "Reprise de données, rapprochement, pilotage des indicateurs, SQL. Connaissance d'un ERP.",
    ["ETL / migration", "Qualité des données", "Reporting", "SQL", "ERP"],
    ["data-fr"],
  ),
  offer(
    "o11",
    "fr",
    "Réceptionniste polyvalent",
    "Hôtellerie / restauration",
    "Accueil client, réservation, facturation, PMS Protel. Anglais indispensable.",
    ["Relation client", "PMS / hôtellerie", "Paiements", "Anglais"],
    ["hotel-fr"],
  ),
  offer(
    "o12",
    "en",
    "Front Office Supervisor",
    "Hôtellerie / restauration",
    "Hotel front office, reservation system, payments, team management. Spanish and English spoken.",
    ["PMS / hôtellerie", "Paiements", "Management", "Espagnol", "Anglais"],
    ["hotel-fr"],
  ),
  offer(
    "o13",
    "fr",
    "Consultant support PMS hôtelier",
    "Support / SI",
    "Support applicatif d'un PMS hôtelier, traitement des incidents, SQL, relation client.",
    ["ITSM / RUN", "PMS / hôtellerie", "SQL", "Relation client"],
    ["support-fr", "hotel-fr", "support-en"],
  ),
  offer(
    "o14",
    "fr",
    "Administrateur Linux",
    "Support / SI",
    "Administration Linux, Ansible, supervision Prometheus et Grafana.",
    ["Linux", "Ansible", "Prometheus", "Grafana"],
    ["support-en"],
  ),
  offer(
    "o15",
    "en",
    "DevOps Engineer",
    "QA / Test / DevOps",
    "Kubernetes, Terraform, AWS, CI/CD pipelines and monitoring with Prometheus.",
    ["Kubernetes", "Terraform", "AWS", "Git / CI-CD", "Prometheus"],
    ["dev-en"],
  ),
  offer(
    "o16",
    "fr",
    "Testeur QA automatisation",
    "QA / Test / DevOps",
    "Recette fonctionnelle, tests automatisés Playwright et Cypress, Jira.",
    ["Recette / tests", "Playwright", "Cypress", "Jira"],
    ["dev-fr", "support-fr"],
  ),
  offer(
    "o17",
    "fr",
    "Comptable général",
    "Autre",
    "Comptabilité générale, déclarations fiscales, Excel et ERP.",
    ["Comptabilité", "Excel", "ERP"],
    [],
  ),
  offer(
    "o18",
    "fr",
    "Préparateur de commandes",
    "Autre",
    "Préparation de commandes en entrepôt, CACES 1 exigé, gestion des stocks.",
    ["Préparation de commandes", "CACES", "Gestion des stocks"],
    [],
  ),
  offer(
    "o19",
    "en",
    "Payroll specialist",
    "Autre",
    "Payroll processing for 300 employees, Excel reporting, GDPR compliance.",
    ["Paie", "Excel", "Reporting", "RGPD"],
    [],
  ),
  offer(
    "o20",
    "fr",
    "Technicien réseaux",
    "Support / SI",
    "Configuration réseau, TCP/IP, cybersécurité, déplacements chez les clients.",
    ["Réseaux", "Cybersécurité"],
    [],
  ),
  // Offre ambiguë : un titre, aucune description. L'outil doit dire qu'il ne sait pas, pas deviner.
  offer("o21", "fr", "Technicien polyvalent", "Autre", "", [], []),
  // Même annonce que o01, republiée par un autre site : à reconnaître comme doublon.
  {
    ...offer(
      "o22",
      "fr",
      "Analyste Support Applicatif N2 (H/F)",
      "Support / SI",
      "Support applicatif, gestion des incidents dans ServiceNow, requêtes SQL sur Oracle. ITIL apprécié.",
      ["ITSM / RUN", "ServiceNow", "SQL", "Oracle", "ITIL"],
      ["support-fr", "support-en"],
    ),
    duplicateOf: "o01",
  },
];
