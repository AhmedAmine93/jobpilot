// F1 et F2 (contre-revue du lot 14) : le savoir d'un tiers n'est pas celui du candidat ; rien de privé ne part au modèle.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { proposal } from "../lib/applications.mjs";
import { evidenceLines } from "../lib/cv-evidence.mjs";
import { assembleEvidence, evidenceInput } from "../lib/inference.mjs";
import { inspectDossier } from "../lib/quality-gate.mjs";
import { AFFIRMED, analyze, skillInCv } from "../public/core.mjs";

const job = { id: "j1", title: "Support N2", company: "Entreprise fictive", description: "SQL, Python et Docker" };
const profile = (cv) => ({ id: "p1", version: 1, label: "Test", name: "Camille Test", cv });

test("F1 : ce que fait une autre personne n'est jamais attribué au candidat", () => {
  for (const phrase of [
    "Ma collègue développe en Python, je travaille en SQL.",
    "Mon binôme code en Python et je gère SQL.",
    "Le stagiaire utilisait Python, moi SQL.",
    "Deux développeurs travaillent en Python, je les accompagne sur SQL.",
    "Il maîtrise Python, je maîtrise SQL.",
    "Je travaille en SQL, ma collègue développe en Python.",
    "Je gère SQL tandis que mon manager pratique Python.",
    "Mes collègues utilisent Python, Docker et Java, j’administre SQL.",
    "My colleague uses Python, I work with SQL.",
  ]) {
    const p = profile("Camille Test\n" + phrase);
    assert.ok(
      ["others", "unclear"].includes(skillInCv(p.cv, "Python").state),
      phrase + " → " + skillInCv(p.cv, "Python").state,
    );
    assert.equal(analyze(job, p.cv).matched.includes("Python"), skillInCv(p.cv, "Python").state === "unclear", phrase);
    const s = proposal(job, p, null, "2026-12-30"),
      fields = [
        s.cv.split("\n").find((l) => l.startsWith("En lien avec")) ?? "",
        s.body,
        s.answers.find((q) => q.id === "skills")?.answer ?? "",
      ];
    assert.ok(
      fields.every((f) => !/Python/.test(f)),
      phrase + " : " + fields.join(" | "),
    );
    if (!/, moi SQL/.test(phrase))
      assert.equal(skillInCv(p.cv, "SQL").state, "declared", "SQL reste à lui : " + phrase);
  }
});

// CR15-09 : une liste de métiers laissait passer 33 phrases sur 40. La règle part maintenant du sujet de la phrase.
const {
  jeux,
  metiers,
  pertes_assumees: lost,
} = JSON.parse(fs.readFileSync("tests/fixtures/savoir-des-autres.json", "utf8"));
const claimed = (cv) => {
  const s = proposal(job, profile(cv), null, "2026-12-30");
  return [
    s.cv.split("\n").find((l) => l.startsWith("En lien avec")) ?? "",
    s.body,
    s.answers.find((q) => q.id === "skills")?.answer ?? "",
  ].join(" | ");
};
test("F1 : fournisseur, ingénieur, responsable, sous-traitant… un autre sujet ou un autre auteur suffit", () => {
  for (const { tiers } of jeux)
    for (const [phrase, sql] of tiers) {
      const cv = "Camille Test\n" + phrase;
      assert.ok(!AFFIRMED.includes(skillInCv(cv, "Python").state), phrase);
      assert.doesNotMatch(claimed(cv), /Python/, "ni accroche, ni lettre, ni réponse : " + phrase);
      assert.deepEqual(
        evidenceLines(profile(cv), ["Python"], { min: 5 }).filter((l) => /Python/.test(l)),
        [],
        "ni preuve remise au modèle : " + phrase,
      );
      if (sql) assert.equal(skillInCv(cv, "SQL").state, "declared", "SQL reste à lui : " + phrase);
    }
});
test("F1 : ce que le candidat fait lui-même reste à lui, même quand d'autres personnes sont citées", () => {
  for (const { siens } of jeux)
    for (const phrase of siens.filter((p) => !lost.includes(p)))
      assert.equal(skillInCv("Camille Test\n" + phrase, "Python").state, "declared", phrase);
  for (const [phrase, held] of metiers.lignes)
    for (const skill of held)
      assert.ok(AFFIRMED.includes(skillInCv("Camille Test\n" + phrase, skill).state), skill + " : " + phrase);
  // Prudence assumée : ces lignes sont dites « à confirmer », jamais inventées ni niées.
  for (const phrase of lost)
    assert.ok(["unclear", "reserved"].includes(skillInCv("Camille Test\n" + phrase, "Python").state), phrase);
});

test("F1 : le contrôle qualité bloque une lettre qui s'attribue ce savoir", () => {
  const p = profile("Camille Test\nMa collègue développe en Python, je travaille en SQL."),
    snapshot = proposal(job, p, null, "2026-12-30");
  snapshot.body += "\nJe développe en Python.";
  const { findings } = inspectDossier({ dossier: {}, snapshot, job, profile: p, clock: () => Date.UTC(2026, 11, 30) });
  assert.ok(findings.some((f) => f.code === "unsupported-skill" && f.severity === "critical"));
});

test("F1 : une ligne de CV ordinaire garde ses compétences", () => {
  for (const phrase of [
    "Développeur Python, utilise Docker au quotidien",
    "Responsable d’exploitation : Python, SQL",
    "Équipe de 4 développeurs : refonte de l’API en Python",
    "J’encadre des développeurs et je code en Python",
    "Support aux utilisateurs, automatisation en Python",
    "Refonte de l’outil avec mon équipe, développement Python",
    "Tutorat de deux stagiaires, Python et SQL",
    "Le projet comprenait du développement Python",
    "Ma mission : développer des scripts Python",
    "Python, SQL, Docker",
    "J’utilise Python avec un collègue",
  ])
    assert.equal(skillInCv("Camille Test\n" + phrase, "Python").state, "declared", phrase);
});

test("F2 : le modèle reçoit la partie juste d'une ligne, jamais une adresse, un numéro, un nom ni un souhait", () => {
  const cases = [
    [
      "Support SQL en production depuis trois ans. Formation Python souhaitée. Contact : test@example.invalid",
      "Support SQL en production depuis trois ans.",
    ],
    [
      "Administration SQL pendant quatre ans, 06 12 34 56 78, 12 rue des Lilas 93400 Saint-Ouen",
      "Administration SQL pendant quatre ans",
    ],
    ["Support SQL et supervision Docker, souhaite apprendre Python", "Support SQL et supervision Docker"],
    ["Camille Test, administration SQL en production depuis 2019", "administration SQL en production depuis 2019"],
    ["Administration SQL, https://github.com/camille-fictive, astreintes une semaine sur quatre", ""],
    ["Migration SQL Server 2019 vers PostgreSQL, 12 bases, zéro perte", null],
  ];
  for (const [line, expected] of cases) {
    const [kept = ""] = evidenceLines(profile(line), ["SQL", "Docker"], { min: 10 });
    if (expected !== null) assert.equal(kept, expected.length >= 10 ? expected : kept, line);
    assert.doesNotMatch(kept, /@|06 12|rue des|93400|github|Camille|Python/, line);
  }
  const p = profile("Camille Test\n" + cases.map(([l]) => l).join("\n")),
    input = evidenceInput(job, p);
  assert.doesNotMatch(JSON.stringify(input.evidence), /@|06 12|rue des|93400|github|Camille/);
  assert.ok(input.evidence.length >= 3);
  // Ce que le modèle choisit revient mot pour mot du CV, sans la partie retirée.
  const text = assembleEvidence(job, p, input, JSON.stringify({ ids: [1] }));
  assert.match(text, /• Support SQL en production depuis trois ans\.\n/);
  assert.ok(p.cv.includes(input.evidence[0].line));
});

test("F1 : une phrase que la règle ne comprend pas n'est jamais une preuve, quel que soit le mot", () => {
  // Des mots inventés : aucune liste ne peut les connaître. Le doute doit aller à la question, pas à l'affirmation.
  for (const phrase of [
    "Le brimoulet a zirgué du Python.",
    "Zirgage de flombards Python.",
    "Flombard Python du brimoulet.",
    "J'ai zirgué un flombard Python.",
    "Python zirgué par Brimoulet.",
    "Un flombard de Python au brimoulet.",
  ])
    assert.ok(["unclear", "others"].includes(skillInCv("Camille Test\n" + phrase, "Python").state), phrase);
});
test("Une ligne très longue reste rapide à lire", () => {
  const cv = "Mon binôme code en Python, ".repeat(4000) + "je gère SQL";
  const from = performance.now();
  assert.equal(skillInCv(cv, "SQL").state, "declared");
  evidenceLines(profile("Support SQL, ".repeat(20000)), ["SQL"]);
  for (const long of ["Python et ", "développement de scripts Python ", "je j' mes Python ", "Python (Python : "])
    skillInCv(long.repeat(4000), "Python");
  assert.ok(performance.now() - from < 3000, Math.round(performance.now() - from) + " ms");
});
