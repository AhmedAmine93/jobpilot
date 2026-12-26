// Recette JP-299 : le schéma, l'API et les événements ne changent pas sans que le contrat le dise.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { apiPage } from "../scripts/api-doc.mjs";
import { breaking, currentContracts, readContract, shape } from "../scripts/contracts.mjs";

const HELP =
  " Si c'est voulu : ajoute une migration dans server/storage/schema.mjs, puis npm run contracts -- --write.";
let now;

test("JP-299 : schéma de la base identique au contrat de sa version", { timeout: 60000 }, async () => {
  now = await currentContracts();
  const { version, migrations, ...frozen } = readContract("schema"),
    { version: current, migrations: list, ...schema } = now.schema;
  assert.deepEqual([current, list], [version, migrations], "registre et contrat différents." + HELP);
  assert.deepEqual(schema, frozen, "schéma modifié." + HELP);
  assert.deepEqual(
    migrations.map((m) => m.version),
    migrations.map((_, i) => i + 1),
    "numéros continus",
  );
  assert.ok(migrations.every((m) => m.name && m.owner));
  assert.ok(Object.keys(schema.tables).length >= 60);
  for (const table of Object.keys(schema.tables))
    assert.match(schema.owners[table] || "", /^\S+\.mjs$/, table + " : un seul module responsable");
});

test("JP-299 : aucune route ni clé de réponse retirée ou changée de type", () => {
  const frozen = readContract("api");
  assert.deepEqual(
    frozen.routes.filter((r) => !now.api.routes.includes(r)),
    [],
    "route retirée",
  );
  assert.deepEqual(
    now.api.routes.filter((r) => !frozen.routes.includes(r)),
    [],
    "route nouvelle à enregistrer : npm run contracts -- --write",
  );
  for (const [name, before] of Object.entries(frozen.responses))
    assert.deepEqual(breaking(before, now.api.responses[name], name), []);
});

test("JP-299 : aucun type d'événement ni d'acte d'audit retiré, les nouveaux sont enregistrés", () => {
  const frozen = readContract("evenements");
  assert.equal(now.evenements.schemaVersion, frozen.schemaVersion);
  assert.deepEqual(now.evenements.activity, frozen.activity);
  assert.deepEqual(now.evenements.audit, frozen.audit);
});

test("JP-299 : la comparaison voit les ruptures et accepte les ajouts", () => {
  const before = shape({ a: 1, b: { c: "x" }, d: [{ e: 1 }, { e: 2, f: null }], g: null, h: [] });
  assert.deepEqual(
    breaking(before, shape({ a: 2, b: { c: "y", n: 1 }, d: [{ e: 3, f: "x" }], g: 5, h: ["z"], neuf: 1 })),
    [],
  );
  assert.deepEqual(breaking(before, shape({ a: "2", b: {}, d: { e: 1 }, g: 1, h: 1 })), [
    ".a : number devenu string",
    ".b.c : retiré",
    ".d : liste devenu objet",
    ".h : liste devenue number",
  ]);
});

test("documentation de l'API : à jour, chaque route a sa méthode", () => {
  const page = apiPage();
  assert.equal(page, fs.readFileSync("docs/API.md", "utf8").replaceAll("\r\n", "\n"), "npm run contracts -- --write");
  assert.doesNotMatch(page, /\| — \|/);
});
