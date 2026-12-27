// Contre-revue du 27 décembre 2026, A01 et A08 (JP-027, 028, 033, 035, 216) : dans le doute, rien n'est affirmé.
import test from "node:test";
import assert from "node:assert/strict";
import { AFFIRMED, analyze, extractSkills, makeLetter, normalize, skillInCv } from "../public/core.mjs";
import { proposal } from "../lib/applications.mjs";
import { createCvPdf } from "../lib/cv-pdf.mjs";
import { assembleEvidence, evidenceInput } from "../lib/inference.mjs";
import { interviewPack } from "../lib/interview-pack.mjs";
import { createDocx, docxText } from "../lib/office-docs.mjs";
import { readJobPilotPdf } from "../lib/pdf-text.mjs";
import { inspectDossier } from "../lib/quality-gate.mjs";
import { factualDraft, requirements } from "../lib/recruitment-tools.mjs";

const profileOf = (cv, more = {}) => ({ id: "p1", label: "Test", name: "Camille Test", version: 1, cv, ...more });
const jobOf = (description, more = {}) => ({
  id: "j1",
  title: "Support N2",
  company: "Société Fictive",
  description,
  ...more,
});
const has = (text, words) => (" " + normalize(text) + " ").includes(" " + normalize(words) + " ");
/** Ce que JobPilot ajoute de lui-même au CV, puis la lettre et les réponses. */
function outputs(cv, job) {
  const source = new Set(cv.split("\n")),
    { cv: text, body, answers } = proposal(job, profileOf(cv));
  const own = text.split("\n").filter((line) => !source.has(line) && !line.startsWith("OBJECTIF :"));
  return { cv: own.join("\n"), body, answers: answers.map((a) => a.answer).join("\n"), full: text };
}
const lines = (text) => text.trim().split("\n");

// Les trois phrases de la contre-revue d'abord, puis des tournures voisines.
const NOT_HELD = [
  "OBJECTIF\nApprendre Python",
  "COMPÉTENCES SOUHAITÉES\n• Python",
  ...lines(`
Formation Python souhaitée.
Je ne connais rien à Python.
Objectif : apprendre Python.
Python : à apprendre
J’aimerais découvrir Python
Formation Python prévue en 2027
Formation Python en cours
Prochaine étape : Python
Je débute en Python
Python, niveau débutant
Quelques bases de Python
Python (initiation)
Je n’y connais rien en Python
Python ne fait pas partie de mon parcours
Python n’est pas ma spécialité
Je manque d’expérience en Python
Lacunes en Python
Je vise une certification Python
Intéressée par Python
Zéro expérience Python
Je recherche une formation Python
Reconversion vers Python
Docker, Python et Terraform à apprendre
Docker, Python : non maîtrisés
Docker (notions), Python (notions)
Je souhaite travailler avec Python
Centres d’intérêt : Python, photographie
Python m’intéresse beaucoup
Je n’ai aucune notion de Python
Python : aucune expérience
Python : aucune
Python : non
Python (jamais utilisé)
Je ne sais pas coder en Python
Je ne suis pas à l’aise avec Python
Je n’utilise pas Python
Pas encore à l’aise en Python
Peu d’expérience en Python
Très peu de Python
Niveau faible en Python
Python niveau scolaire
Inscrite à une formation Python
En train d’apprendre Python
J’apprends Python
Autoformation Python en cours
Projet de formation : Python
Projet professionnel : devenir développeur Python
Volonté d’apprendre Python
À développer : Python
Axes d’amélioration : Python
Besoin de formation en Python
Aucun acquis en Python
Python : souhaité
Python reste à découvrir
Objectif : maîtriser Python
Objectif professionnel : poste de développeur Python
Python n’a jamais été mon métier
Je n’ai jamais eu l’occasion d’utiliser Python
Je n’ai pas eu l’occasion de pratiquer Python
Python, que je ne connais pas
Python, que je souhaite apprendre
Python et Docker, que je ne maîtrise pas
Tout le web, hormis Python
À l’exception de Python
Recherche une alternance en Python
Si nécessaire, je peux apprendre Python
Découverte de Python
Je rêve de Python
Python ? Bientôt
Python training desired.
I know nothing about Python.
Goal: learn Python.
Interested in Python
I lack Python experience
New to Python
Planning to study Python
I have yet to use Python
I'm learning Python
I don't have any Python experience
I haven't used Python
Not yet comfortable with Python
Little experience with Python
Python: none
Python: learning
Would like to learn Python
Je suis novice en Python
J’ai toujours voulu apprendre Python
J’ai l’intention d’apprendre Python
J’ai commencé à apprendre Python
Python (en apprentissage)
Python (autodidacte, débutant)
Python ❌
Python : ☆☆☆☆☆
Python : 0/5
Python : N/A
Python : faible
Python notions
Bases de Python
Compétences manquantes : Python
Bientôt formée à Python
Futur développeur Python
Sans connaître Python
Aucun projet Python à mon actif
Python, pas encore
Python est une technologie que j’aimerais découvrir
Reste à maîtriser : Python
Python à renforcer
MOOC Python commencé
Formation Python demandée
Formation Python abandonnée
Certification Python non obtenue
Certification Python (objectif 2027)
Objectif 2027 : Python
Inexpérimentée en Python
Goût pour Python
Mes collègues utilisent Python
Je suis en reconversion Python
Beginner Python
Never touched Python
Future Python developer
Not a Python expert
Python knowledge is limited
Enrolled in a Python course
Je ne connais ni Python ni Docker
Connaissance nulle en Python
Python non connu
Python inconnu
Souhait : Python
Certifications visées : Python
Poste visé : développeur Python
Recherche : stage Python
Python me serait utile
I'd love to learn Python
Target role: Python developer
Seeking a Python developer role
Looking for a Python position`),
];
const HELD = lines(`
Formation Python suivie en 2022
J’ai appris Python en autonomie, puis livré trois scripts
Machine learning avec Python en production
Python : 3 ans
Python (5 ans)
J’ai utilisé Python pendant deux ans
Formation de débutants en Python
Scripts Python, sans dépendance externe
Automatisation Python : aucune régression en production
Projet : migration vers Python
Objectif atteint : migration Python livrée
Objectifs commerciaux suivis avec Python
Recherche et développement en Python
Recherche d’incidents avec Python
Cours de Python donnés à des adultes
Bases de données pilotées avec Python
J’ai formé trois collègues à Python
Développement d’applications Python non critiques
Développement en cours d’une API Python
Début 2020 : migration Python
Tests de non-régression en Python
Passage de Java à Python réussi
Python au quotidien, Docker à apprendre
Maîtrise de Python
Langages : Python, SQL
Python avancé
Python (avancé)
Python : 4/5
Python ★★★★☆
Python : expert
Certification Python obtenue
Certifications : Python, SQL
Formation interne donnée sur Python
Remise à niveau d’un parc Python
Recueil du besoin, puis scripts Python
J’administre des serveurs Python
J’écris des scripts Python
Mise en place de Python pour les équipes data
Aucune expérience Docker mais dix ans de Python
Three years of Python development
Built Python tools for new customers
Trained staff to use Python`);

test("A01 : souhait, ignorance, objectif ou doute, en français et en anglais, ne deviennent jamais un acquis", () => {
  const job = jobOf("SQL, Python, Docker et Terraform exigés");
  for (const phrase of NOT_HELD) {
    const cv = "Camille Test\nRequêtes SQL au quotidien\n" + phrase,
      out = outputs(cv, job);
    for (const field of ["cv", "body", "answers"]) {
      for (const skill of ["Python", "Docker", "Terraform"])
        assert.ok(!has(out[field], skill), field + " affirme " + skill + " : " + phrase + "\n" + out[field]);
      assert.ok(has(out[field], "SQL"), field + " : SQL reste reconnu, avec " + phrase);
    }
    assert.ok(out.full.includes(phrase), "la phrase source reste intacte : " + phrase);
    // Ni point fort d'entretien, ni fait relié au CV, ni exigence remplie.
    const pack = interviewPack({ profile: profileOf(cv), job });
    assert.ok(!pack.strengths.some((s) => s.skill === "Python"), "point fort : " + phrase);
    assert.ok(!factualDraft(job, profileOf(cv)).facts.some((f) => f.skill === "Python"), "fait : " + phrase);
    assert.ok(
      requirements(job, profileOf(cv)).requiredGaps.some((s) => s.skill === "Python"),
      "écart : " + phrase,
    );
  }
});

test("A01 : les trois phrases de la contre-revue, rejouées dans le PDF, le DOCX, la lettre et les réponses", () => {
  const job = jobOf("SQL et Python exigés");
  for (const phrase of NOT_HELD.slice(2, 5)) {
    const cv = "Camille Test\n" + phrase + "\nRequêtes SQL au quotidien",
      out = outputs(cv, job);
    for (const text of [
      readJobPilotPdf(createCvPdf(out.full)),
      docxText(createDocx(out.full)).text,
      makeLetter(job, cv).body,
      out.answers,
    ]) {
      const own = text.split("\n").filter((line) => !normalize(line).includes(normalize(phrase)));
      assert.ok(!has(own.join("\n"), "Python"), phrase + "\n" + own.join("\n"));
      assert.ok(has(own.join("\n"), "SQL"), phrase);
    }
  }
});

test("A01 : une compétence réellement acquise reste citée, avec les mots du CV", () => {
  for (const phrase of HELD) {
    const out = outputs("Camille Test\n" + phrase, jobOf("Python exigé"));
    for (const field of ["cv", "body", "answers"]) assert.ok(has(out[field], "Python"), field + " : " + phrase);
  }
  // Un passage réservé n'efface pas une pratique dite ailleurs.
  assert.equal(skillInCv("Formation Python souhaitée\nScripts Python en production", "Python").state, "declared");
});

test("A01 : un souhait explicite ne gonfle pas le classement ; un simple doute ne l'abaisse pas", () => {
  const other = { title: "Poste fictif" };
  const rank = (cv) => analyze(jobOf("SQL et Python", other), "Camille Test\nSQL\n" + cv);
  assert.deepEqual(rank("Formation Python souhaitée.").gaps, ["Python"]);
  assert.deepEqual(rank("Objectif : apprendre Python.").gaps, ["Python"]);
  assert.equal(rank("Je ne connais rien à Python.").index, rank("").index);
  assert.deepEqual(rank("Notions de Python").matched, ["SQL", "Python"]);
  const cv = "Formation Python souhaitée.\nNotions de Docker\nJe jongle entre Linux et le reste";
  const { skills } = requirements(jobOf("Python, Docker, Linux", other), profileOf(cv));
  assert.deepEqual(Object.fromEntries(skills.map((s) => [s.skill, s.state])), {
    Python: "souhaité dans le CV, pas acquis",
    Docker: "cité avec réserve, à confirmer",
    Linux: "cité sans affirmation claire, à confirmer",
  });
});

// « ligne => compétences incertaines » : la prudence s'arrête à elles, le reste de la ligne est repris.
const ORDINARY = lines(`
Langages : JavaScript, TypeScript, Python, Java, PL/SQL
Bases de données : Oracle, PostgreSQL, MongoDB, Redis
Cloud : AWS, Azure, GCP (notions) => GCP
DevOps : Docker, Kubernetes, Git, PM2
Alternance de 3 ans : support N2/N3 et développement Angular, Node.js, Oracle
Formation d’ingénieur, Python et SQL en production
Formateur full stack : JavaScript, Node.js, React
Formateur en développement web et Python, 2026
Animation de cours JavaScript et React pour adultes
Mastère Big Data et IA : Python, Spark, SQL
Projet de fin d’études : prédiction en Python
Projet : application Angular et API REST
Certification Oracle SQL (2022)
Certifications : Oracle SQL, ITIL 4
Certifié ITIL 4 et AWS Cloud Practitioner
ITIL v4 (certification obtenue en 2022)
Migration d’Oracle vers PostgreSQL
Support aux utilisateurs, objectif de SLA tenu à 98 %
Suivi des SLA et KPI dans Power BI
Mise en place de Grafana et Prometheus, sans interruption
Automatisation des tests avec Selenium et Playwright
Je suis intervenu sur Oracle, SQL et Linux
J’interviens sur Oracle et SQL
Je participe aux recettes et j’écris les requêtes SQL
Mon rôle : support Oracle et SQL
Passionné de développement, 5 ans d’Angular
Autodidacte, j’utilise Docker et Linux tous les jours
Très bonne maîtrise de SQL et Excel
Bonnes connaissances en Linux et Docker
Connaissances solides de SAP et ITIL
Aisance avec Jira et ServiceNow
À l’aise avec Jira et ServiceNow
Ouvert aux nouvelles technologies, pratique de React et Node.js
Gestion d’un parc Linux ; prochaine étape du projet : Kubernetes => Kubernetes
Responsable de la formation interne sur Excel
Formation continue suivie : Power BI, 2023
Anglais courant, allemand scolaire => Allemand
Allemand : A2
English: fluent, German: basic => Allemand
Five years with Oracle and SQL
Responsible for AWS and Docker deployments
Trained in ITIL and ServiceNow
Python training completed in 2023
I have worked with Oracle, SQL and Linux
Développeur full stack JavaScript, React et Node.js recherchant de nouveaux défis
Recherche d’alternance pendant mes études ; stage React et MongoDB chez Fictif
Stage de 6 mois : e-commerce React, Node.js, MongoDB
Projets personnels : Python, Docker, agents LLM
Référent ITIL, conduite du changement
Aucun retard de livraison sur les projets Angular
Docker (notions), SQL, Python (notions) => Docker,Python
Python (initiation), SQL => Python
Docker : notions, SQL : avancé => Docker
Java, Docker (débutante), SQL avancé => Docker
Anglais courant, espagnol notions, allemand courant => Espagnol`);
test("A01 : les lignes ordinaires d'un CV ne perdent rien, une réserve ne déborde pas sur ses voisines", () => {
  for (const row of ORDINARY) {
    const [line, doubtful = ""] = row.split(" => "),
      affirmed = extractSkills(line).filter((s) => AFFIRMED.includes(skillInCv(line, s).state));
    const expected = extractSkills(line).filter((s) => !doubtful.split(",").includes(s));
    assert.deepEqual(affirmed, expected, line);
  }
});

test("A01 : un CV réaliste garde ses compétences ; seules les mentions incertaines sont retirées de l'accroche", () => {
  const cv = `Camille Test
Technicienne support applicatif N2/N3
Forte de cinq ans d’expérience, je souhaite rejoindre une équipe où mettre mes compétences SQL et Oracle à profit.
COMPÉTENCES
• Bases de données : Oracle, PostgreSQL, PL/SQL
• Développement : JavaScript, Node.js, React, .NET
• DevOps : Docker, Git, Linux, Azure (AZ-900)
EXPÉRIENCE
- Diagnostic d’incidents N2/N3 ; tests de non-régression avec Selenium
- Formation des utilisateurs à Excel et rédaction de procédures
LANGUES
Anglais professionnel, allemand notions
CENTRES D’INTÉRÊT
Python, photographie`;
  const job = jobOf(
    "SQL Oracle PL/SQL PostgreSQL JavaScript Node.js React C# Docker Linux Azure Selenium Excel allemand Python incidents",
  );
  const text = outputs(cv, job).cv;
  for (const word of lines(
    "Oracle\nSQL\nPL/SQL\nPostgreSQL\nJavaScript\nNode.js\nReact\n.NET\nDocker\nLinux\nAzure\nSelenium\nExcel",
  ))
    assert.ok(has(text, word), word + " attendu\n" + text);
  for (const word of ["allemand", "Python", "C#", "ITSM"]) assert.ok(!has(text, word), word + "\n" + text);
});

test("A01 : la rédaction assistée ne reçoit ni ne met en avant une compétence souhaitée, niée ou incertaine", () => {
  const cv = [
    "Camille Test",
    "Requêtes SQL au quotidien pour le support",
    "Formation Python souhaitée dès que possible",
    "Notions de Docker vues en autoformation",
    "Je ne connais rien à Terraform pour le moment",
    "COMPÉTENCES SOUHAITÉES",
    "Administration de grappes Kubernetes en production",
  ].join("\n");
  const job = jobOf("SQL, Python, Docker, Terraform et Kubernetes exigés", { title: "Poste fictif" });
  const input = evidenceInput(job, profileOf(cv), 8192);
  assert.deepEqual(input.existingSkills, ["SQL"]);
  assert.deepEqual(
    input.evidence.map((e) => e.line),
    ["Requêtes SQL au quotidien pour le support"],
  );
  const text = assembleEvidence(job, profileOf(cv), input, '{"ids":[1,2,3]}');
  assert.equal(text.split("Formation Python").length, 2, "présente une fois : la ligne source");
});

/** Contrôle d'un dossier dont un seul champ est modifié à la main. */
function inspect(field, extra, { cv = "Camille Test\nDeux ans de SQL", job = jobOf("SQL"), profile = {} } = {}) {
  const owner = profileOf(cv, profile),
    snapshot = proposal(job, owner);
  if (field === "custom") snapshot.customQuestions.push(extra);
  else if (["cv", "body"].includes(field)) snapshot[field] += "\n" + extra;
  else snapshot.answers.find((a) => a.id === field).answer += "\n" + extra;
  return inspectDossier({ dossier: {}, snapshot, job, profile: owner }).findings;
}
const facts = (findings) => findings.filter((f) => /^(?:unsupported|reworded)/.test(f.code));

test("A08 : une compétence absente est arrêtée dans le CV, la lettre et chaque réponse, avec le nom du champ", () => {
  for (const [field, where] of [
    ["cv", /CV/],
    ["body", /[Ll]ettre/],
    ["skills", /[Cc]ompétences en lien/],
    ["motivation", /[Pp]ourquoi/],
    ["certifications", /[Cc]ertifications/],
  ]) {
    for (const text of [
      "Je maîtrise Kubernetes.",
      "Mon expérience de Kubernetes est solide.",
      "Je jongle avec Kubernetes.",
    ]) {
      const [finding, ...others] = facts(inspect(field, text));
      assert.deepEqual([finding?.code, finding?.severity, others.length], ["unsupported-skill", "critical", 0], field);
      assert.match(finding.label + " " + finding.evidence, where);
      assert.match(finding.evidence, /Kubernetes/);
    }
    assert.deepEqual(facts(inspect(field, "Je maîtrise SQL.")), [], field);
  }
  const custom = (question, answer) => facts(inspect("custom", { question, answer, required: false }));
  assert.equal(custom("Votre outil préféré ?", "Kubernetes, tous les jours").length, 1);
  assert.equal(custom("Maîtrisez-vous Kubernetes ?", "Oui, depuis longtemps").length, 1, "le oui reprend la question");
  assert.deepEqual(custom("Maîtrisez-vous Kubernetes ?", "Non, pas encore"), []);
  assert.deepEqual(custom("Maîtrisez-vous Kubernetes ?", ""), []);
  // Le même texte dans deux champs donne deux constats, à lever séparément.
  const keys = ["body", "skills"].map((f) => facts(inspect(f, "Je maîtrise Kubernetes."))[0].key);
  assert.notEqual(keys[0], keys[1]);
});

test("A08 : durée, niveau, diplôme et nom changé sont aussi vus dans la lettre", () => {
  const codes = (text, options) => facts(inspect("body", text, options)).map((f) => f.code);
  assert.deepEqual(codes("J’ai dix ans d’expérience en SQL."), ["unsupported-claim"]);
  assert.deepEqual(codes("Je suis experte SQL."), ["unsupported-claim"]);
  assert.deepEqual(codes("Je suis titulaire d’un master."), ["unsupported-claim"]);
  assert.deepEqual(codes("J’ai deux ans d’expérience en SQL."), []);
  assert.deepEqual(codes("Votre annonce demande dix ans d’expérience."), []);
  assert.deepEqual(codes("Je développe en C#.", { cv: "Camille Test\nDéveloppement .NET" }), ["reworded-skill"]);
  assert.deepEqual(codes("Disponible dès janvier 2027."), [], "une date de disponibilité n'est pas un parcours");
});

test("A08 : une exigence de l'offre, une citation, un souhait ou un aveu ne sont pas des affirmations", () => {
  const job = jobOf("Kubernetes exigé, SQL", {
    title: "Administrateur Kubernetes",
    company: "Kubernetes Services Fictif",
  });
  assert.ok(has(proposal(job, profileOf("Camille Test\nDeux ans de SQL")).body, "Kubernetes"));
  assert.deepEqual(facts(inspect("body", "", { job })), [], "offre seule");
  for (const text of lines(`
Votre annonce demande Kubernetes.
Votre annonce Kubernetes a retenu toute mon attention.
Vous recherchez une personne à l’aise avec Kubernetes.
Le poste exige « Kubernetes en production ».
L’offre cite Kubernetes, SQL et Linux.
J’ai lu avec intérêt votre annonce, qui demande Kubernetes.
Je vous contacte au sujet de votre besoin Kubernetes.
Je postule au poste d’Administrateur Kubernetes chez Kubernetes Services Fictif.
Votre annonce mentionne Kubernetes, que je ne connais pas encore.
Vous demandez Kubernetes : je n’ai pas cette compétence aujourd’hui.
Pourriez-vous préciser l’usage de Kubernetes dans votre équipe ?
Je ne connais pas Kubernetes, et je souhaite l’apprendre.
Je serais heureux de me former à Kubernetes.
Kubernetes serait nouveau pour moi.
Your team runs Kubernetes.
Your advert mentions Kubernetes, which I have not used yet.
I am applying for your Kubernetes role.`))
    for (const field of ["body", "motivation"])
      assert.deepEqual(facts(inspect(field, text, { job })), [], field + " : " + text);
  // Une exigence reprise à son compte redevient une affirmation.
  for (const text of lines(`
Votre annonce demande Kubernetes, que je maîtrise.
Votre besoin Kubernetes correspond à mon expérience.
Vous utilisez Kubernetes : j’ai travaillé avec pendant longtemps.
Vous cherchez un profil Kubernetes : c’est exactement mon profil.
Vous cherchez un expert Kubernetes ? C’est mon quotidien.
Fort de mon expérience Kubernetes, je saurai répondre à votre besoin.
Je souhaite mettre mon expérience Kubernetes à votre service.
Mon CV mentionne notamment, en lien avec votre annonce : Kubernetes.
Comme demandé dans votre annonce, je maîtrise Kubernetes.
Kubernetes n’a plus de secret pour moi.
Je suis administrateur Kubernetes.
Nous avons déployé Kubernetes avec mon équipe.
Your team runs Kubernetes and I have used it daily.
My Kubernetes experience matches your needs.`))
    assert.ok(
      facts(inspect("body", text, { job })).some((f) => f.code === "unsupported-skill"),
      text,
    );
});

test("A08 : ce que le candidat a déclaré ailleurs dans son profil compte comme source", () => {
  const profile = { headline: "Administratrice Kubernetes" };
  assert.deepEqual(facts(inspect("body", "Je maîtrise Kubernetes.", { profile })), []);
  assert.deepEqual(facts(inspect("headline", "", { profile })), []);
  // Une ligne ambiguë du CV source, reprise telle quelle, n'est pas une invention du dossier.
  assert.deepEqual(facts(inspect("cv", "", { cv: "Camille Test\nSQL\nJe jongle avec Kubernetes" })), []);
});

test("A08 : un dossier que JobPilot vient de préparer n'est jamais arrêté par son propre contrôle des faits", () => {
  const cvs = [
    "CV\nTechnicien support applicatif N2/N3\nSQL, PL/SQL, Oracle, ITIL (certifié 2022)\nMastère Big Data",
    "CV\nAngular, Node.js, .NET, React Native, Oracle JET\nJe souhaite apprendre Python\nNotions de Docker\nJe jongle avec Linux",
    "CV\nFive years of SQL\nCurrently learning Kubernetes\nNo experience with SAP",
  ];
  const titles = [
    "Développeur senior Java",
    "Expert Kubernetes confirmé",
    "Consultant ITSM / RUN",
    "Master 2 : stage Python",
  ];
  const description =
    "Java, C#, Kubernetes, Docker, Python, SAP, tests et ITIL exigés. Expert, dix ans d'expérience, Master.";
  for (const cv of cvs)
    for (const title of titles)
      for (const company of ["Oracle France", "Docker Senior Services", "Société Fictive"])
        for (const name of ["Camille Test", "Git Java", "Candidat"]) {
          const job = jobOf(description, { title, company }),
            profile = profileOf(cv, { name });
          const findings = inspectDossier({ dossier: {}, snapshot: proposal(job, profile), job, profile }).findings;
          assert.deepEqual(facts(findings), [], [title, company, name].join(" | "));
        }
});
