// Recette JP-118/169 : lire un PDF sans outil externe, pour les systèmes qui ne l'isolent pas (Windows). CV fictif
// exporté par six logiciels ; documents abîmés, piégés, protégés ou scannés.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { deflateSync } from "node:zlib";
import { extractPdfText } from "../lib/documents.mjs";
import { readPdf } from "../lib/pdf-reader.mjs";
import { parseIsolated } from "../lib/sandbox.mjs";

const folder = path.join(import.meta.dirname, "fixtures/pdf"),
  files = fs.readdirSync(folder).sort(),
  open = (name) => fs.readFileSync(path.join(folder, name));
/** PDF minimal : des objets, dans l'ordre donné, à partir de 1. */
const pdf = (...objects) =>
  Buffer.concat([
    Buffer.from("%PDF-1.7\n"),
    ...objects.map((o, i) =>
      Buffer.concat([Buffer.from(i + 1 + " 0 obj\n"), Buffer.from(o), Buffer.from("\nendobj\n")]),
    ),
    Buffer.from("trailer\n<</Root 1 0 R>>\n%%EOF"),
  ]);
const stream = (body, extra = "") =>
  Buffer.concat([
    Buffer.from("<<" + extra + "/Length " + body.length + ">>\nstream\n"),
    body,
    Buffer.from("\nendstream"),
  ]);
const page = (content, resources = "/Font<</F 5 0 R>>") => [
  "<</Type/Catalog/Pages 2 0 R>>",
  "<</Type/Pages/Kids[3 0 R]/Count 1>>",
  "<</Type/Page/Parent 2 0 R/Contents 4 0 R/Resources<<" + resources + ">>>>",
  content,
  "<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>",
];

test("JP-169 : le même CV fictif, exporté par six logiciels, est lu avec ses accents et ses mots séparés", async () => {
  assert.equal(files.length, 6);
  for (const name of files) {
    const { text, pages } = readPdf(open(name));
    assert.ok(pages >= 1, name);
    assert.match(text, /Émilie Témoin-Fictive\n/, name);
    assert.match(text, /Administratrice Oracle (?:&|et) PostgreSQL/, name);
    assert.match(text, /5 ans d['’]expérience/, name);
  }
  for (const name of ["chromium.pdf", "libreoffice.pdf", "qt.pdf"]) {
    const { text } = readPdf(open(name));
    assert.match(text, /2021 – 2025 : Société Exemple, Paris\. Sauvegardes, reprise après sinistre/, name);
    assert.match(text, /cœur de métier.*45 000 €/s, name);
    // Deux colonnes : la colonne des compétences reste entière.
    assert.match(text, /Compétences\nSQL\nLinux\nAnsible\n/, name);
  }
  // Le même résultat dans le processus sans droits, qui est le seul chemin de l'application.
  assert.equal((await parseIsolated("pdf", open("chromium.pdf"))).text, readPdf(open("chromium.pdf")).text);
});

const poppler = spawnSync("pdftotext", ["-v"]).status === 0;
test("JP-169 : les mêmes mots que Poppler", { skip: !poppler && "Poppler absent" }, () => {
  const words = (text) =>
    new Set(
      text
        .normalize("NFKC")
        .toLowerCase()
        .match(/[\p{L}\p{N}]{2,}/gu),
    );
  for (const name of files) {
    const expected = words(spawnSync("pdftotext", [path.join(folder, name), "-"], { encoding: "utf8" }).stdout);
    // pdflatex dessine l'accent à part : Poppler coupe alors le mot, pas nous.
    if (name === "pdflatex.pdf") continue;
    const ours = words(readPdf(open(name)).text);
    const missing = [...expected].filter((word) => !ours.has(word));
    assert.ok(missing.length <= expected.size * 0.03, name + " : " + missing.join(", "));
  }
});

test("JP-118 : outil non isolé ou absent, notre lecteur prend le relais ; scan et PDF protégé expliqués", async () => {
  const without = (code) => ({
    runner: async () => {
      throw Object.assign(Error("refusé"), { code });
    },
  });
  for (const code of ["NOT_ISOLATED", "ENOENT"]) {
    const r = await extractPdfText(open("libreoffice.pdf"), without(code));
    assert.deepEqual([r.ok, r.engine], [true, "Lecteur intégré"]);
    assert.match(r.text, /Témoin-Fictive/);
  }
  const scanned = pdf(...page(stream(Buffer.from("q 600 0 0 800 0 0 cm /Im Do Q")), "/XObject<</Im 6 0 R>>"));
  const none = await extractPdfText(scanned, without("NOT_ISOLATED"));
  assert.equal(none.ok, false);
  assert.match(none.error, /Aucun texte lisible.*(?:colle|Copie)/);
  const secret = Buffer.from(
    pdf(...page(stream(Buffer.from("BT /F 12 Tf (x) Tj ET"))))
      .toString("latin1")
      .replace("/Root 1 0 R", "/Encrypt 9 0 R/Root 1 0 R"),
    "latin1",
  );
  assert.match((await extractPdfText(secret, without("ENOENT"))).error, /protégé/);
  // Une vraie erreur de Poppler n'est pas masquée par un second essai.
  assert.equal((await extractPdfText(open("qt.pdf"), without("AUTRE"))).error, "refusé");
});

test("JP-130 : bombe, boucles, imbrication et octets abîmés : une erreur ou du texte, jamais un blocage", () => {
  const text = "BT /F 12 Tf 50 700 Td (Texte fictif) Tj ET";
  assert.equal(readPdf(pdf(...page(stream(Buffer.from(text))))).text, "Texte fictif");
  // Table des objets absente ou longueur fausse : le texte est lu quand même.
  const lying = pdf(...page(stream(Buffer.from(text))))
    .toString("latin1")
    .replace("/Length 42", "/Length 7");
  assert.match(readPdf(Buffer.from(lying, "latin1")).text, /Texte fictif/);
  const bomb = deflateSync(Buffer.alloc(60 * 1024 * 1024, 32));
  assert.throws(() => readPdf(pdf(...page(stream(bomb, "/Filter/FlateDecode")))), /trop lourd/);
  // Un formulaire qui s'affiche lui-même, un arbre de pages qui boucle, des références en rond.
  const loop = page(stream(Buffer.from("/X Do")), "/Font<</F 5 0 R>>/XObject<</X 6 0 R>>");
  loop.push(stream(Buffer.from(text + " /X Do"), "/Type/XObject/Subtype/Form"));
  assert.match(readPdf(pdf(...loop)).text, /Texte fictif/);
  const round = page(stream(Buffer.from(text)));
  round[1] = "<</Type/Pages/Kids[2 0 R 3 0 R 2 0 R]/Count 1>>";
  assert.equal(readPdf(pdf(...round)).text, "Texte fictif");
  assert.throws(() => readPdf(pdf("2 0 R", "1 0 R")), /aucune page/);
  assert.throws(() => readPdf(pdf(...page("[".repeat(5000)))), /imbriqué/);

  // Abîmé au hasard, toujours de la même façon d'un essai à l'autre.
  let seed = 7;
  const random = (n) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  const started = Date.now();
  let readable = 0;
  for (let i = 0; i < 400; i++) {
    const bytes = Buffer.from(open(files[i % files.length]));
    for (let k = 0; k < 1 + random(40); k++) bytes[random(bytes.length)] = random(256);
    const cut = i % 5 === 0 ? bytes.subarray(0, random(bytes.length)) : bytes;
    try {
      if (readPdf(cut)?.text) readable++;
    } catch (error) {
      assert.equal(error.constructor, Error, files[i % files.length] + " essai " + i + " : " + error.stack);
    }
  }
  assert.ok(readable > 200, readable + " lus sur 400");
  assert.ok(Date.now() - started < 30000);
});
