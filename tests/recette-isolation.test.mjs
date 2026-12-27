// Recette JP-118, 130, 158 et 169 : documents hostiles ou lourds, lus dans un processus isolé. Contenus fictifs.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { once } from "node:events";
import { deflateRawSync, deflateSync } from "node:zlib";
import { createCvPdf } from "../lib/cv-pdf.mjs";
import { extractPdfText, previewDocument } from "../lib/documents.mjs";
import { createDocx, zipStored } from "../lib/office-docs.mjs";
import { isolatedNode, isolationStatus, parseIsolated, runTools } from "../lib/sandbox.mjs";
import { startServer } from "./helpers/server.mjs";

const required = process.env.JOBPILOT_TEST_TOOLS === "1";
const has = (tool) => !spawnSync(tool, ["-v"], { stdio: "ignore" }).error;
const poppler = has("pdftotext") && has("pdftoppm"),
  ocr = poppler && has("tesseract"),
  level = isolationStatus();
const skip = (ok, why) => !ok && !required && why;
const leftovers = () =>
  ["/dev/shm", os.tmpdir()].flatMap((d) =>
    fs.existsSync(d) ? fs.readdirSync(d).filter((n) => n.startsWith("jp-doc-")) : [],
  );

test("Outils présents dans l'environnement qui les exige", { skip: !required && "environnement ordinaire" }, () => {
  assert.ok(poppler && ocr, "Poppler et Tesseract requis ici");
  assert.ok(level.network, "isolation du système requise ici : " + level.label);
});

test("JP-118 : un analyseur détourné ne lit, n'écrit, ne lance rien et ne voit aucun secret d'environnement", async (t) => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "jp-hostile-"))), // macOS : /var est un lien
    secret = path.join(os.homedir(), ".jobpilot-temoin-" + process.pid);
  t.after(() => (fs.rmSync(dir, { recursive: true }), fs.rmSync(secret, { force: true })));
  fs.writeFileSync(secret, "PRIVE");
  const script = path.join(dir, "hostile.mjs");
  fs.writeFileSync(
    script,
    `import fs from "node:fs"; import { spawnSync } from "node:child_process";
     const tried = (f) => { try { f(); return "possible"; } catch (e) { return e.code || e.name; } };
     console.log(JSON.stringify({
       lire: tried(() => fs.readFileSync(${JSON.stringify(secret)})),
       ecrire: tried(() => fs.writeFileSync(${JSON.stringify(path.join(dir, "trace"))}, "x")),
       lancer: tried(() => { const r = spawnSync(process.execPath, ["-v"]); if (r.error) throw r.error; }),
       code: tried(() => new Function("return 1")()),
       env: Object.keys(process.env).filter((k) => /JOBPILOT|TOKEN|SECRET|^HOME$/.test(k)),
     }));`,
  );
  process.env.JOBPILOT_SECRET_FICTIF = "x";
  t.after(() => delete process.env.JOBPILOT_SECRET_FICTIF);
  const r = spawnSync(process.execPath, isolatedNode(script, [dir]), { encoding: "utf8", env: {} });
  assert.deepEqual(JSON.parse(r.stdout), {
    lire: "ERR_ACCESS_DENIED",
    ecrire: "ERR_ACCESS_DENIED",
    lancer: "ERR_ACCESS_DENIED",
    code: "EvalError",
    env: [],
  });
});

test(
  "JP-118 : isolation du système (" + level.id + ") : réseau coupé, disque privé hors de portée",
  { skip: skip(level.network, level.label), timeout: 30000 },
  async (t) => {
    let reached = 0;
    const server = http.createServer((_req, res) => (reached++, res.end("atteint"))).listen(0, "127.0.0.1");
    await once(server, "listening");
    const secret = path.join(os.homedir(), ".jobpilot-temoin2-" + process.pid);
    fs.writeFileSync(secret, "PRIVE");
    t.after(() => (server.close(), fs.rmSync(secret, { force: true })));
    const script = `const fs=require("fs"),[secret,port]=process.argv.slice(1),out={};
    for (const [k,f] of [["lire",()=>fs.readFileSync(secret,"utf8")],["ecrire",()=>fs.writeFileSync(secret+".2","x")]]) try { f(); out[k]="possible"; } catch { out[k]="refusé"; }
    out.env=Object.keys(process.env).some(k=>/JOBPILOT/.test(k));
    fetch("http://127.0.0.1:"+port).then(()=>"possible",()=>"refusé").then(v=>{out.reseau=v;console.log(JSON.stringify(out))})`;
    const run = (options) =>
      runTools(
        Buffer.from("x"),
        "a.txt",
        () => [[process.execPath, ["-e", script, secret, String(server.address().port)]]],
        options,
      );
    // Sans confinement du disque, l'outil n'est pas lancé du tout : le témoin reste intact dans les deux cas.
    const seen = level.files ? JSON.parse(await run()) : await run().catch((e) => e);
    if (level.files) assert.deepEqual([seen.lire, seen.ecrire], ["refusé", "refusé"]);
    else assert.deepEqual([seen.code, seen.status], ["NOT_ISOLATED", 409]);
    assert.ok(!fs.existsSync(secret + ".2"));
    // Le réseau reste coupé, même quand l'utilisateur a accepté un outil dont le disque n'est pas confiné.
    const accepted = level.files ? seen : JSON.parse(await run({ strict: false }));
    fs.rmSync(secret + ".2", { force: true });
    assert.deepEqual([accepted.reseau, reached, accepted.env], ["refusé", 0, false]);
  },
);

test("JP-118 : sans réglage, un système sans isolation complète n'ouvre pas d'outil externe", async () => {
  const run = () => runTools(Buffer.from("x"), "a.txt", () => [[process.execPath, ["-e", "console.log(1)"]]]);
  if (level.network && level.files) assert.equal((await run()).trim(), "1");
  else await assert.rejects(run, { code: "NOT_ISOLATED", status: 409 });
});

test("JP-118 : partout, les outils non isolés sont refusés par défaut ; seul un choix explicite les autorise", async (t) => {
  const server = await startServer();
  t.after(server.stop);
  const strict = async () => (await server.call("GET", "/api/protection")).data.documents.strict;
  assert.equal(await strict(), true);
  for (const choice of [false, true]) {
    const r = await server.call("POST", "/api/protection/documents", { body: { strict: choice } });
    assert.equal(r.status, 200, r.text);
    assert.equal(await strict(), choice, "le choix de l'utilisateur l'emporte");
  }
});

const word = (xml) => "<w:document><w:body><w:p><w:r><w:t>" + xml + "</w:t></w:r></w:p></w:body></w:document>";
function zip(name, content, { method = 8, raw } = {}) {
  const data = method === 8 ? deflateRawSync(content) : content,
    file = zipStored([[name, data]]);
  // Déclare la compression dans les deux en-têtes.
  const central = file.indexOf(Buffer.from([0x50, 0x4b, 1, 2]));
  file.writeUInt16LE(method, 8);
  file.writeUInt32LE(raw ?? content.length, 22);
  file.writeUInt16LE(method, central + 10);
  file.writeUInt32LE(raw ?? content.length, central + 24);
  return file;
}

test(
  "JP-158/169 : documents hostiles refusés, l'application reste debout, aucun fichier oublié",
  { timeout: 60000 },
  async () => {
    const before = leftovers();
    assert.equal((await previewDocument(createDocx("CV fictif\nSQL"), "docx")).text, "CV fictif\nSQL");
    const huge = Buffer.alloc(60 * 1024 * 1024, "a");
    const cases = {
      "bombe de décompression": zip("word/document.xml", huge),
      "taille annoncée fausse": zip("word/document.xml", huge, { raw: 1000 }),
      "entité XML": zip("word/document.xml", Buffer.from('<!DOCTYPE x [<!ENTITY a "b">]>' + word("&a;"))),
      "archive coupée": createDocx("x").subarray(0, 300),
      "sans document": zipStored([["autre.xml", "x"]]),
    };
    for (const [name, bytes] of Object.entries(cases))
      await assert.rejects(previewDocument(bytes, "docx"), (e) => e.status === 400, name);
    await assert.rejects(previewDocument(Buffer.from("MZ programme fictif"), "docx"), /Signature/);
    await assert.rejects(previewDocument(createDocx("x"), "pdf"), /Signature/);
    await assert.rejects(parseIsolated("inconnue", Buffer.from("x")), /inconnue/);
    // Un analyseur qui ne finit pas est tué sans bloquer le serveur.
    const started = Date.now();
    await assert.rejects(
      runTools(Buffer.from("x"), "a.txt", () => [[process.execPath, ["-e", "for(;;){}"]]], {
        timeout: 700,
        strict: false,
      }),
      /délai/,
    );
    assert.ok(Date.now() - started < 5000);
    await assert.rejects(
      runTools(
        Buffer.from("x"),
        "a.txt",
        () => [[process.execPath, ["-e", "for(;;)require('fs').writeSync(1,'a'.repeat(9999))"]]],
        { maxOutput: 100000, strict: false },
      ),
      /trop de texte/,
    );
    // D'autres essais lisent des documents en même temps : seul un dossier qui reste est un oubli.
    let left = leftovers().filter((name) => !before.includes(name));
    for (let i = 0; left.length && i < 40; i++) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      left = left.filter((name) => leftovers().includes(name));
    }
    assert.deepEqual(left, []);
  },
);

test("JP-169 : offres CSV, JSON, XLSX, HTML : contenu inerte, limites, provenance signalée", async () => {
  const read = (format, text, mapping) => parseIsolated("offers", Buffer.from(text), { format, mapping });
  const csv = await read(
    "csv",
    'poste;entreprise;description\n"DBA";"Fictif";"<script>alert(1)</script>SQL"\n;"sans titre";x',
  );
  assert.deepEqual([csv.rows.length, csv.invalid, csv.rows[0].description], [1, 1, "SQL"]);
  assert.equal(
    (await read("json", '[{"title":"DBA","company":"Fictif","url":"javascript:alert(1)"}]')).rows[0].url,
    "",
  );
  assert.match((await read("html", "<h1>DBA</h1>https://example.com/1")).rows[0].source, /Import manuel/);
  await assert.rejects(read("json", "{"), Error);
  await assert.rejects(read("json", JSON.stringify(Array(3001).fill({ title: "x", company: "y" }))), /invalide/);
  await assert.rejects(read("exe", "x"), /requis/);
  const cells = Array.from(
    { length: 3000 },
    (_, i) =>
      `<row><c r="A${i + 1}" t="inlineStr"><is><t>${i ? "Poste " + i : "poste"}</t></is></c><c r="B${i + 1}" t="inlineStr"><is><t>${i ? "Société" : "entreprise"}</t></is></c><c r="C1"><f>HYPERLINK("http://example.invalid")</f><v>9</v></c></row>`,
  );
  const started = Date.now(),
    sheet = await parseIsolated(
      "offers",
      zipStored([["xl/worksheets/sheet1.xml", "<sheetData>" + cells.join("") + "</sheetData>"]]),
      { format: "xlsx" },
    );
  assert.equal(sheet.rows.length, 2999);
  assert.ok(Date.now() - started < 5000);
});

const stream = (dict, data) =>
  Buffer.concat([
    Buffer.from("<<" + dict + "/Length " + data.length + ">>\nstream\n"),
    data,
    Buffer.from("\nendstream"),
  ]);
/** Assemble un PDF à partir de ses objets, le premier étant le catalogue. */
function pdfOf(objects) {
  const parts = [Buffer.from("%PDF-1.4\n")],
    offsets = [];
  let at = parts[0].length;
  objects.forEach((o, i) => {
    const chunk = Buffer.concat([Buffer.from(i + 1 + " 0 obj\n"), Buffer.from(o), Buffer.from("\nendobj\n")]);
    offsets.push(at);
    at += chunk.length;
    parts.push(chunk);
  });
  const xref = offsets.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join(""),
    size = objects.length + 1,
    trailer = "trailer<</Size " + size + "/Root 1 0 R>>\nstartxref\n" + at + "\n%%EOF";
  parts.push(Buffer.from("xref\n0 " + size + "\n0000000000 65535 f \n" + xref + trailer));
  return Buffer.concat(parts);
}
const pageText = (page) =>
  Array.from(
    { length: 60 },
    (_, line) => "(Page " + page + " ligne " + line + " Oracle SQL et exploitation) Tj T*",
  ).join(" ");
const textPdf = (pages) =>
  pdfOf([
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Count " +
      pages +
      "/Kids[" +
      Array.from({ length: pages }, (_, i) => 4 + i * 2 + " 0 R").join(" ") +
      "]>>",
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
    ...Array.from({ length: pages }, (_, i) => [
      "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F 3 0 R>>>>/Contents " +
        (5 + i * 2) +
        " 0 R>>",
      stream("", Buffer.from("BT /F 9 Tf 12 TL 40 800 Td " + pageText(i + 1) + " ET")),
    ]).flat(),
  ]);
test(
  "JP-169 : PDF textuel, volumineux, abîmé, protégé ou vide",
  { skip: skip(poppler, "Poppler absent"), timeout: 60000 },
  async () => {
    const small = await extractPdfText(textPdf(1));
    assert.deepEqual([small.ok, small.engine], [true, level.files ? "Poppler" : "Lecteur intégré"]);
    assert.match(small.text, /Page 1 ligne 3 Oracle SQL/);
    const long = await extractPdfText(textPdf(400));
    assert.ok(long.ok && long.text.length <= 60000 && long.truncated, "texte borné et coupure annoncée");
    assert.doesNotMatch(long.text, /Page 31 /, "trente pages au plus");
    assert.equal((await extractPdfText(Buffer.concat([textPdf(1), Buffer.alloc(3 * 1024 * 1024)]))).ok, false);
    for (const bytes of [Buffer.from("%PDF-1.4\nabîmé"), textPdf(1).subarray(0, 200)]) {
      const r = await extractPdfText(bytes);
      assert.equal(r.ok, false);
      assert.doesNotMatch(r.error, /tmp|shm|jp-doc/, "aucun chemin local dans le message");
    }
  },
);

/** Page scannée : l'image d'un texte, sans aucun caractère dans le PDF. */
function scanned(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-scan-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(
    path.join(dir, "a.pdf"),
    createCvPdf("Marie Fictive\nAdministratrice Oracle\nExperience SQL et Linux"),
  );
  assert.equal(
    spawnSync("pdftoppm", ["-r", "150", "-gray", "-singlefile", path.join(dir, "a.pdf"), path.join(dir, "a")]).status,
    0,
  );
  const pgm = fs.readFileSync(path.join(dir, "a.pgm")),
    [, width, height] = /^P5\s+(\d+)\s+(\d+)\s+255\s/.exec(pgm.subarray(0, 40).toString("latin1")),
    pixels = pgm.subarray(pgm.length - width * height);
  return pdfOf([
    Buffer.from("<</Type/Catalog/Pages 2 0 R>>"),
    Buffer.from("<</Type/Pages/Kids[3 0 R]/Count 1>>"),
    Buffer.from("<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</I 5 0 R>>>>/Contents 4 0 R>>"),
    stream("", Buffer.from("q 595 0 0 842 0 0 cm /I Do Q")),
    stream(
      `/Type/XObject/Subtype/Image/Width ${width}/Height ${height}/ColorSpace/DeviceGray/BitsPerComponent 8/Filter/FlateDecode`,
      deflateSync(pixels),
    ),
  ]);
}
test(
  "JP-169 : CV scanné : signalé sans texte, puis lu par OCR à la demande",
  { skip: skip(ocr, "Tesseract absent"), timeout: 90000 },
  async (t) => {
    const bytes = scanned(t),
      plain = await previewDocument(bytes, "pdf");
    assert.equal(plain.ok, false);
    assert.match(plain.error, /scanné/);
    if (!level.files) await assert.rejects(previewDocument(bytes, "pdf", { ocr: true }), { status: 409 });
    const read = await previewDocument(bytes, "pdf", { ocr: true, strict: false });
    assert.equal(read.engine, "Tesseract local");
    assert.match(read.text, /Oracle/);
    assert.match(read.text, /SQL et Linux/);
    assert.match(read.warning, /première page/);
  },
);

test(
  "JP-130 : par l'API, un document hostile ne modifie rien et le serveur continue",
  { timeout: 40000 },
  async (t) => {
    const server = await startServer();
    t.after(server.stop);
    const post = (url, body) => server.call("POST", url, { body: { profileId: server.profile.id, ...body } });
    const before = server.snapshot();
    const bomb = zip("word/document.xml", Buffer.alloc(40 * 1024 * 1024, "a")).toString("base64");
    assert.equal((await post("/api/workshop/document-preview", { format: "docx", base64: bomb })).status, 400);
    assert.equal((await post("/api/workshop/import-preview", { format: "xlsx", base64: bomb })).status, 400);
    assert.deepEqual(server.snapshot(), before);
    const ok = await post("/api/workshop/document-preview", {
      format: "docx",
      base64: createDocx("CV fictif").toString("base64"),
    });
    assert.equal(ok.data.text, "CV fictif");
    assert.equal((await server.call("GET", "/api/protection")).data.documents.id, level.id);
  },
);
