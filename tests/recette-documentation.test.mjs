// Recette JP-113, 140, 146, 152, 153, 302, 342 : la documentation de sécurité doit rester vraie.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { parseCsv } from "../docs/coop/check-assignments.mjs";

const root = path.dirname(import.meta.dirname);
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("JP-153 : chaque contrôle de la matrice cite un test qui existe, chaque frontière est couverte", () => {
  const rows = parseCsv(read("docs/MATRICE_CONTROLES.csv"));
  assert.ok(rows.length >= 30);
  for (const row of rows) {
    const names = [...read(row.fichier_test).matchAll(/\btest\(\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)].map((m) => m[2]);
    assert.ok(
      names.some((name) => name.replaceAll("\\", "").includes(row.test)),
      row.fichier_test + " ne contient pas « " + row.test + " »",
    );
    assert.match(row.ticket, /^JPC?-\d{3}$/);
  }
  const boundaries = new Set(rows.map((r) => r.frontiere));
  for (const name of ["PC", "Navigateur", "Téléphone", "Worker", "Fournisseurs", "Contenus", "Modèle", "Envois"])
    assert.ok(boundaries.has(name), name);
});

test("JP-113/302 : les liens entre documents mènent à un fichier présent", () => {
  const files = [
    "SECURITY.md",
    "docs/MODELE_MENACES.md",
    "docs/REVUE_PERIODIQUE.md",
    "docs/RUNBOOKS.md",
    "docs/SAUVEGARDE_REPRISE.md",
    "docs/PROTECTION_DES_DONNEES.md",
    "docs/VALIDATION_INDEPENDANTE.md",
  ];
  files.push(...fs.readdirSync(path.join(root, "docs/adr")).map((f) => "docs/adr/" + f));
  for (const file of files)
    for (const [, target] of read(file).matchAll(/\]\((?!https?:|#)([^)#]+)/g))
      assert.ok(fs.existsSync(path.join(root, path.dirname(file), target)), file + " → " + target);
  for (const [, script] of read("docs/RUNBOOKS.md").matchAll(/`npm run ([\w:]+)`/g))
    assert.ok(JSON.parse(read("package.json")).scripts[script], script);
});

test("JP-140 : chaque workflow épingle ses actions, reste en lecture seule et n'utilise aucun secret", () => {
  const dir = path.join(root, ".github/workflows");
  for (const name of fs.readdirSync(dir)) {
    const text = fs.readFileSync(path.join(dir, name), "utf8");
    assert.match(text, /^permissions:\r?\n {2}contents: read/m, name);
    assert.doesNotMatch(text, /:\s*write\b|\$\{\{[^}]*secrets\.|pull_request_target/, name);
    for (const [, action] of text.matchAll(/uses:\s*(\S+)/g))
      assert.ok(action.startsWith("./") || /@[a-f0-9]{40}$/.test(action), name + " : " + action);
  }
});

test("JP-147 : les 253 exigences ASVS 5.0.0 de niveau 1 et 2 ont un statut, une note et des preuves présentes", () => {
  const rows = parseCsv(read("docs/ASVS_NIVEAU_2.csv"));
  assert.deepEqual([rows.length, rows.filter((r) => r.niveau === "1").length], [253, 70]);
  assert.equal(new Set(rows.map((r) => r.exigence)).size, 253);
  const count = {};
  for (const { exigence, niveau, statut, note, preuve } of rows) {
    assert.match(exigence, /^V\d{1,2}\.\d{1,2}\.\d{1,2}$/);
    assert.match(niveau, /^[12]$/);
    assert.ok(note, exigence);
    assert.ok(statut === "Sans objet" || preuve, exigence + " : preuve attendue");
    for (const file of preuve.split(" ").filter(Boolean)) assert.ok(fs.existsSync(path.join(root, file)), file);
    count[statut] = (count[statut] || 0) + 1;
  }
  // Le résumé publié suit la matrice : on ne peut pas l'embellir à la main.
  const summary = read("docs/VALIDATION_INDEPENDANTE.md");
  for (const [label, name] of [
    ["Conforme", "Conforme selon l'auto-évaluation"],
    ["Partiel", "Partiel"],
    ["Non conforme", "Non conforme"],
    ["Sans objet", "Sans objet"],
  ])
    assert.ok(summary.includes("| " + name + " | " + count[label] + " |"), label + " : " + count[label]);
});
