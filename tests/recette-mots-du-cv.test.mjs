// Le CV adapté, la lettre et les réponses ne disent que ce que le candidat a écrit.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { cvWording, extractSkills, makeCV, makeLetter, normalize, recommend } from "../public/core.mjs";
import { proposal } from "../lib/applications.mjs";
import { inspectDossier } from "../lib/quality-gate.mjs";

const cv = [
  "Camille Test",
  "Support applicatif N2",
  "",
  "EXPÉRIENCE",
  "Technicienne support applicatif, deux ans : traitement des incidents, tickets et SQL.",
].join("\n");
const job = {
  id: "j1",
  title: "Support N2",
  company: "Entreprise fictive",
  description: "Support N2, traitement des incidents, requêtes SQL, Terraform.",
  skills: "SQL",
};
const profile = { id: "p1", label: "Test", name: "Camille Test", version: 1, cv };
const has = (text, words) => (" " + normalize(text) + " ").includes(" " + normalize(words) + " ");

test("un nom de catégorie n'entre ni dans le CV, ni dans la lettre, ni dans les réponses", () => {
  const snapshot = proposal(job, profile);
  const answers = snapshot.answers.map((a) => a.answer).join("\n");
  const texts = [
    makeCV(job, cv),
    makeLetter(job, cv).body,
    snapshot.cv,
    snapshot.body,
    answers,
    recommend(job, cv).advice[0],
  ];
  for (const text of texts) {
    assert.doesNotMatch(text, /ITSM|\bRUN\b|Terraform/);
    assert.match(text, /SQL, Support applicatif/);
  }
  // L'analyse interne garde ses familles : le classement des offres ne change pas.
  assert.deepEqual(snapshot.analysis.matched, ["SQL", "ITSM / RUN"]);
});

test("chaque mot reconnu par le moteur est rendu avec le texte exact du CV", () => {
  const source = fs.readFileSync(new URL("../public/core.mjs", import.meta.url), "utf8");
  const entries = [...source.matchAll(/\["([^"]+)",\[((?:"[^"]*",?)+)\]\]/g)];
  assert.ok(entries.length > 80);
  for (const [, , list] of entries)
    for (const term of JSON.parse("[" + list + "]")) {
      const line = "Mission fictive : " + term + " au quotidien";
      const found = extractSkills(line);
      const said = cvWording(line, found);
      assert.ok(found.length && said.length, term);
      for (const words of said) assert.ok(line.includes(words), term + " → " + words);
      const letter = makeLetter({ title: "Poste", company: "X", description: term }, line).body;
      for (const skill of found) if (!has(line, skill)) assert.ok(!has(letter, skill), term + " → " + skill);
    }
});

test("accents, ponctuation, retours à la ligne et capitales du CV sont respectés", () => {
  const said = (text) => cvWording(text, extractSkills(text));
  assert.deepEqual(said("Développeuse .NET et C++"), [".NET"]);
  assert.deepEqual(said("Contrôle de\n  cohérence entre deux bases"), ["Contrôle de cohérence"]);
  assert.deepEqual(said("Contro\u0302le de cohe\u0301rence"), ["Contrôle de cohérence"]);
  assert.deepEqual(said("MAINTENANCE APPLICATIVE\nDeux ans de maintenance applicative."), ["maintenance applicative"]);
  assert.deepEqual(said("Réceptionniste d’hôtel"), ["hôtel"]);
  assert.deepEqual(cvWording("Texte sans rapport", ["ITSM / RUN"]), []);
  assert.deepEqual(cvWording("", ["SQL"]), []);
});

test("le Contrôle Qualité arrête un ancien brouillon qui porte encore un nom de catégorie", () => {
  const snapshot = proposal(job, profile);
  const codes = (text) =>
    inspectDossier({ dossier: {}, snapshot: { ...snapshot, cv: text }, job, profile }).findings.map((f) => f.code);
  assert.ok(!codes(snapshot.cv).includes("reworded-skill"));
  const old = "Camille Test\nCompétences du CV en lien avec l’offre : SQL, ITSM / RUN.\n" + cv;
  assert.ok(codes(old).includes("reworded-skill"));
});
