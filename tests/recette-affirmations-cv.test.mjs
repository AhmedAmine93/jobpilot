// JP-027, JP-028, JP-035, JP-216 : une correspondance aide à classer une offre, elle ne devient jamais une affirmation.
import test from "node:test";
import assert from "node:assert/strict";
import { analyze, makeCV, makeLetter, normalize, recommend } from "../public/core.mjs";
import { proposal } from "../lib/applications.mjs";
import { createCvPdf } from "../lib/cv-pdf.mjs";
import { createDocx, docxText } from "../lib/office-docs.mjs";
import { interviewPack } from "../lib/interview-pack.mjs";
import { inspectDossier } from "../lib/quality-gate.mjs";
import { requirements } from "../lib/recruitment-tools.mjs";
import { readJobPilotPdf } from "../lib/pdf-text.mjs";

const profileOf = (cv) => ({ id: "p1", label: "Test", name: "Camille Test", version: 1, cv });
const jobOf = (description, more = {}) => ({
  id: "j1",
  title: "Poste fictif",
  company: "Société Fictive",
  description,
  ...more,
});
const has = (text, words) => (" " + normalize(text) + " ").includes(" " + normalize(words) + " ");

/** Tout ce que JobPilot ajoute de lui-même : les lignes du CV source et l'objectif visé en sont retirés. */
function added(cv, job) {
  const source = new Set(cv.split("\n"));
  const own = (text) =>
    text
      .split("\n")
      .filter((line) => !source.has(line) && !line.startsWith("OBJECTIF :"))
      .join("\n");
  const dossier = proposal(job, profileOf(cv));
  return [
    own(makeCV(job, cv)),
    makeLetter(job, cv).body,
    own(dossier.cv),
    dossier.body,
    ...dossier.answers.filter((a) => ["skills", "motivation"].includes(a.id)).map((a) => a.answer),
    recommend(job, cv).advice.find((a) => a.startsWith("Remonter")) || "",
  ].join("\n");
}
/** [ce que dit le CV, ce que demande l'offre, ce qui doit être repris, ce qui ne doit jamais l'être] */
const check = (cases) => {
  for (const [cv, offer, kept, never] of cases) {
    const text = added("Camille Test\n" + cv, jobOf(offer));
    for (const word of kept) assert.ok(has(text, word), JSON.stringify(cv) + " : « " + word + " » attendu\n" + text);
    for (const word of never) assert.ok(!has(text, word), JSON.stringify(cv) + " : « " + word + " » inventé\n" + text);
  }
};

test("exemple de la mission : SQL et l'expérience déclarée restent, ITSM / RUN n'est pas attribué", () => {
  const cv = "Camille Test\nDeux ans de support, SQL et traitement des incidents.";
  const job = jobOf("Support N2, SQL et traitement des incidents.");
  assert.ok(makeCV(job, cv).includes("Deux ans de support, SQL et traitement des incidents."));
  const text = added(cv, job);
  assert.ok(has(text, "SQL"));
  for (const word of ["ITSM", "RUN", "ITIL", "N2", "certifié", "expert", "maîtrise"]) assert.ok(!has(text, word), word);
});

test("un mot voisin n'est pas la compétence : ITIL, ITSM, Oracle, Java, React Native, Kubernetes, certification", () => {
  check([
    ["Traitement des incidents", "ITIL exigé, incidents", ["incidents"], ["ITIL", "ITSM"]],
    ["Support applicatif", "Expertise ITSM, support applicatif", ["support applicatif"], ["ITSM", "RUN", "expertise"]],
    ["Requêtes SQL", "Administration Oracle, SQL", ["SQL"], ["Oracle", "administration"]],
    ["Développement JavaScript", "Java, JavaScript", ["JavaScript"], ["Java"]],
    ["Applications React", "React Native, React", ["React"], ["React Native", "Native"]],
    ["Images Docker", "Kubernetes, Docker", ["Docker"], ["Kubernetes"]],
    ["Déploiements sur AWS", "Certification AWS obligatoire", ["AWS"], ["certification", "certifié"]],
    ["Service Azure au quotidien", "Certifié Azure AZ-900", ["Azure"], ["certifié", "AZ"]],
    ["Tests manuels", "Selenium, tests", ["tests"], ["Selenium"]],
  ]);
  // L'inverse aussi : « React Native » dans le CV ne devient pas « React » tout court.
  const mobile = makeLetter(jobOf("React"), "Camille Test\nApplication React Native").body;
  assert.match(mobile, /React Native/);
});

test("une technologie de l'offre absente du CV est un écart, jamais une phrase", () => {
  const cv = "Camille Test\nRequêtes SQL au quotidien";
  const job = jobOf("SQL, Terraform, Ansible et Snowflake", { skills: "SQL, Snowflake" });
  assert.deepEqual(analyze(job, cv).matched, ["SQL"]);
  for (const word of ["Terraform", "Ansible", "Snowflake"]) assert.ok(!has(added(cv, job), word), word);
});

test("une compétence niée dans le CV n'est ni acquise, ni reprise, ni un point fort", () => {
  const offer = "Docker, Kubernetes, Oracle, SAP, SQL";
  const denied = [
    ["Pas d'expérience en Docker. Requêtes SQL.", "Docker"],
    ["Je ne connais pas Docker ; SQL au quotidien.", "Docker"],
    ["SQL au quotidien, mais aucune connaissance de Kubernetes ni Docker.", "Kubernetes"],
    ["Je n’ai jamais utilisé Oracle.\nSQL", "Oracle"],
    ["SQL. Sans expérience SAP.", "SAP"],
    ["SQL. Pas de Docker à ce jour.", "Docker"],
    ["Docker : non maîtrisé. SQL : pratiqué.", "Docker"],
    ["SQL daily. No experience with Kubernetes.", "Kubernetes"],
    ["SQL. I have never used Docker.", "Docker"],
    ["SQL. Not familiar with SAP.", "SAP"],
  ];
  for (const [line, skill] of denied) {
    const cv = "Camille Test\n" + line,
      job = jobOf(offer);
    const text = added(cv, job);
    assert.ok(!has(text, skill), line + "\n" + text);
    assert.ok(has(text, "SQL"), line + "\n" + text);
    const a = analyze(job, cv);
    assert.ok(a.gaps.includes(skill) && !a.matched.includes(skill), line);
    const strengths = interviewPack({ profile: profileOf(cv), job }).strengths.map((s) => s.skill);
    assert.ok(!strengths.includes(skill), "point fort d'entretien : " + line);
  }
  // Une négation qui porte sur autre chose ne retire rien.
  for (const line of [
    "Migration Oracle sans interruption de service",
    "Support sans faille sur Oracle",
    "Oracle, non certifié",
    "Pas de télétravail. Oracle au quotidien",
    "Aucune expérience Docker mais dix ans d’Oracle",
  ])
    assert.ok(analyze(jobOf("Oracle"), line).matched.includes("Oracle"), line);
});

test("une compétence seulement souhaitée, en cours ou à l'état de notions n'est pas affirmée", () => {
  check([
    [
      "SQL au quotidien\nCompétences souhaitées : Docker, Kubernetes",
      "SQL, Docker, Kubernetes",
      ["SQL"],
      ["Docker", "Kubernetes"],
    ],
    ["SQL\nÀ acquérir : Terraform", "SQL, Terraform", ["SQL"], ["Terraform"]],
    ["SQL\nJe souhaite me former à Kubernetes.", "SQL, Kubernetes", ["SQL"], ["Kubernetes"]],
    ["SQL\nEn cours d’apprentissage : Python", "SQL, Python", ["SQL"], ["Python"]],
    ["SQL\nNotions de Docker", "SQL, Docker", ["SQL"], ["Docker"]],
    ["SQL\nDocker (notions)", "SQL, Docker", ["SQL"], ["Docker"]],
    ["SQL\nWilling to learn Kubernetes", "SQL, Kubernetes", ["SQL"], ["Kubernetes"]],
    ["SQL\nCurrently learning Python", "SQL, Python", ["SQL"], ["Python"]],
    [
      "COMPÉTENCES SOUHAITÉES\n• Docker\n• Kubernetes\n\nEXPÉRIENCE\nSQL",
      "SQL, Docker, Kubernetes",
      ["SQL"],
      ["Docker", "Kubernetes"],
    ],
    // Citée avec réserve à un endroit et sans réserve ailleurs : elle est bien déclarée.
    ["Notions de Docker en 2019\nDéploiements Docker en production", "Docker", ["Docker"], []],
  ]);
});

test("déclarée, suggérée, à confirmer, niée et absente sont cinq réponses différentes", () => {
  const cv = "Camille Test\nSQL et traitement des incidents.\nNotions de Docker.\nAucune expérience SAP.";
  const { skills } = requirements(jobOf("SQL, ITSM, Docker, SAP et Terraform exigés"), { cv });
  const state = Object.fromEntries(skills.map((s) => [s.skill, s.state]));
  assert.deepEqual(state, {
    SQL: "reconnu dans le CV",
    "ITSM / RUN": "suggéré par « incidents », à confirmer",
    Docker: "cité avec réserve, à confirmer",
    SAP: "nié dans le CV",
    Terraform: "à confirmer / écart",
  });
  assert.equal(skills.find((s) => s.skill === "SAP").cvEvidence.length, 0);
});

test("ni niveau, ni diplôme, ni date, ni durée ne sont ajoutés, en français comme en anglais", () => {
  const facts =
    /\b(?:junior|confirm\w*|senior|expert\w*|ma[iî]tris\w*|dipl[oô]m\w*|master|licence|certifi\w*|\d+\s*(?:ans?|years?)|(?:19|20)\d{2})\b/i;
  const offer = "Expert confirmé SQL, 10 ans d'expérience, Master exigé, certifié ITIL, anglais courant. Incidents.";
  for (const cv of [
    "Camille Test\nTechnicienne junior depuis 2023\nLicence obtenue en 2022\nDeux ans de SQL et traitement des incidents",
    "Camille Test\nJunior support technician since 2023\nBachelor degree, 2022\nTwo years of SQL and incident handling",
  ]) {
    const text = added(cv, jobOf(offer));
    assert.doesNotMatch(text, facts);
    assert.ok(has(text, "SQL"));
    assert.ok(!has(text, "ITSM") && !has(text, "ITIL") && !has(text, "anglais"));
    // Rien n'est perdu non plus : chaque ligne du CV source reste, à l'identique.
    for (const line of cv.split("\n")) assert.ok(makeCV(jobOf(offer), cv).includes(line), line);
  }
});

test("le CV exporté en PDF et en DOCX ne dit rien de plus que le texte relu", async () => {
  const cv = "Camille Test\nSupport applicatif, développement .NET et SQL\nNotions de Docker\nAucune expérience SAP";
  const text = makeCV(jobOf("ITSM, C#, SQL, Docker, SAP"), cv);
  const pdf = readJobPilotPdf(createCvPdf(text));
  const docx = docxText(createDocx(text)).text;
  for (const out of [pdf, docx]) {
    for (const word of ["ITSM", "C#"]) assert.ok(!has(out, word), word);
    for (const word of ["Support applicatif", ".NET", "SQL", "Notions de Docker", "Aucune expérience SAP"])
      assert.ok(has(out, word), word);
  }
});

test("le Contrôle Qualité arrête une compétence niée, une durée, un niveau ou un diplôme ajoutés à la main", () => {
  const cv =
    "Camille Test\nTechnicienne junior, deux ans de SQL\nNotions de Docker\nAucune expérience SAP\nLicence obtenue en 2022";
  const job = jobOf("SQL, Docker, SAP");
  const snapshot = proposal(job, profileOf(cv));
  const codes = (extra) =>
    inspectDossier({
      dossier: {},
      snapshot: { ...snapshot, cv: snapshot.cv + "\n" + extra },
      job,
      profile: profileOf(cv),
    })
      .findings.filter((f) => f.severity !== "info")
      .map((f) => f.code);
  assert.deepEqual(codes(""), []);
  assert.deepEqual(codes("Administration SAP"), ["unsupported-skill"]);
  assert.deepEqual(codes("Déploiements Docker"), ["unsupported-skill"]);
  assert.deepEqual(codes("10 ans de SQL"), ["unsupported-claim"]);
  assert.deepEqual(codes("Experte SQL"), ["unsupported-claim"]);
  assert.deepEqual(codes("Master en informatique"), ["unsupported-claim"]);
  assert.deepEqual(codes("Deux ans de SQL"), []);
});
