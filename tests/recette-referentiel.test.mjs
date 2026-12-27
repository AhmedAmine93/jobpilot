// Recette JPC-001 : cahier, registre, décisions et preuves disent la même chose.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { loadAssignments } from "../docs/coop/check-assignments.mjs";

const root = new URL("../", import.meta.url);
const read = (file) => fs.readFileSync(new URL(file, root), "utf8");
const rows = loadAssignments().assignments;
const V2 = ["JPC-002", "JPC-003", "JPC-004", "JPC-005", "JPC-006", "JPC-008", "JPC-009"];
const kind = (statut) =>
  /^(?:réalisé|clos)/.test(statut)
    ? "réalisé"
    : /^bloqué/.test(statut)
      ? "bloqué"
      : /^(?:partiel|en attente de décision|en cours)/.test(statut)
        ? "ouvert"
        : "";

test("JPC-001 : chaque preuve citée par un ticket V1 existe dans le dépôt", () => {
  const cited = /(?:docs|tests|scripts|infra|lib|server|public)\/[\w./-]+\.(?:mjs|md|csv|yml|json)/g;
  for (const row of rows.filter((r) => r.version_cible === "V1")) {
    assert.ok(kind(row.statut), row.id + " : statut inconnu, " + row.statut);
    for (const file of row.preuve.match(cited) || [])
      assert.ok(fs.existsSync(new URL(file, root)), row.id + " cite un fichier absent : " + file);
    if (kind(row.statut) !== "réalisé") assert.match(row.preuve, /manque|Nécessite/, row.id + " : dire ce qui manque");
  }
});

test("JPC-001 : un ticket reporté est en V2, justifié par l'ADR 0009, jamais présenté comme réalisé", () => {
  const adr = read("docs/adr/0009-perimetre-gele-v1.md");
  for (const id of V2) {
    const row = rows.find((r) => r.id === id);
    assert.equal(row.version_cible, "V2", id);
    assert.match(row.statut, /^reporté en V2 .* non réalisé$/, id);
    assert.match(row.preuve, /0009-perimetre-gele-v1/, id);
    assert.match(adr, new RegExp(`^\\| ${id} \\|`, "m"), id + " absent de l'ADR");
  }
  assert.deepEqual(
    rows.filter((r) => /reporté/.test(r.statut)).map((r) => r.id),
    V2,
  );
});

test("JPC-001 : toutes les décisions sont numérotées à la suite et indexées", () => {
  const index = read("docs/adr/README.md");
  const files = fs.readdirSync(new URL("docs/adr/", root)).filter((f) => /^\d{4}-/.test(f));
  files.sort().forEach((file, i) => {
    assert.equal(Number(file.slice(0, 4)), i + 1, file);
    assert.ok(index.includes(`](${file})`), file + " absent de l'index");
  });
});

test("JPC-001 : le bilan du rapport de livraison est celui du registre", () => {
  const v1 = rows.filter((r) => r.version_cible === "V1");
  const count = (name) => v1.filter((r) => kind(r.statut) === name).length;
  const report = read("docs/coop/RAPPORT_LIVRAISON_V1.md");
  const line = (label) => Number(report.match(new RegExp(`^\\| ${label} \\| (\\d+) \\|`, "m"))?.[1]);
  assert.equal(line("Tickets V1"), v1.length);
  assert.equal(line("Réalisés et testés, réception attendue"), count("réalisé"));
  assert.equal(line("Reçus par Ahmed"), 0);
  assert.equal(line("Bloqués par une action extérieure"), count("bloqué"));
  assert.equal(line("Partiels ou à décider"), count("ouvert"));
  assert.equal(line("Reportés en V2 le 26/12/2026"), V2.length);
});

test("§6 : chaque ticket bloqué figure dans la checklist d'Ahmed, et aucun autre n'y est dit bloqué", () => {
  const list = read("docs/CHECKLIST_AHMED.md");
  const blocked = rows.filter((r) => r.version_cible === "V1" && kind(r.statut) === "bloqué").map((r) => r.id);
  const summary = list.slice(list.indexOf("## Suivi des tickets"));
  const listed = [...summary.matchAll(/^\| (JPC?-\d{3}) \|/gm)].map((m) => m[1]);
  assert.deepEqual([...listed].sort(), [...blocked].sort());
});
