// Contre-revue du 27 décembre 2026, A03 (JP-118) : sans confinement complet, aucun outil externe n'est lancé.
// Chaque environnement est refait avec un PATH choisi : bubblewrap, `unshare` seul, puis ni l'un ni l'autre.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createCvPdf } from "../lib/cv-pdf.mjs";
import { startServer } from "./helpers/server.mjs";

const sandbox = new URL("../lib/sandbox.mjs", import.meta.url).href;
const locate = (name) =>
  ["/usr/bin", "/bin", "/usr/local/bin"].map((d) => path.join(d, name)).find((p) => fs.existsSync(p));
const PNG = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), Buffer.alloc(64)]);

/** Un dossier d'outils : ceux d'isolation demandés, et de faux Poppler et Tesseract qui laissent une trace. */
function environment(t, tools) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-outils-")),
    trace = path.join(dir, "trace");
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const name of tools) fs.symlinkSync(locate(name), path.join(dir, name));
  for (const name of ["pdftotext", "pdftoppm", "tesseract"])
    fs.writeFileSync(path.join(dir, name), `#!/bin/sh\necho ${name} >> ${trace}\necho "Texte lu par ${name}"\n`, {
      mode: 0o755,
    });
  const env = { ...process.env, PATH: dir };
  const probe = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", `console.log((await import(${JSON.stringify(sandbox)})).isolation().id)`],
    { env, encoding: "utf8" },
  );
  return { PATH: dir, id: probe.stdout.trim(), launched: () => fs.existsSync(trace) };
}
const preview = (server, format, bytes, more = {}) =>
  server.call("POST", "/api/workshop/document-preview", {
    body: { profileId: server.profile.id, format, base64: bytes.toString("base64"), ...more },
  });
// Un PDF qui n'a pas été fait par JobPilot : c'est lui que Poppler ouvrirait.
const foreignPdf = Buffer.from(
  createCvPdf("Camille Test\nSQL et Oracle").toString("latin1").replace("% JobPilot CV", "% Autre outil"),
  "latin1",
);

for (const [name, tools] of [
  ["unshare", ["unshare"]],
  ["node", []],
])
  test(
    "A03 : service, environnement « " + name + " » : outils refusés par défaut, lecteur intégré gardé",
    { skip: process.platform !== "linux" && "environnements Linux", timeout: 60000 },
    async (t) => {
      const place = environment(t, tools);
      if (place.id !== name) return t.skip("indisponible ici : " + place.id);
      const server = await startServer({ PATH: place.PATH });
      t.after(server.stop);
      const { documents } = (await server.call("GET", "/api/protection")).data;
      assert.deepEqual([documents.id, documents.files, documents.strict], [name, false, true]);

      const pdf = await preview(server, "pdf", foreignPdf);
      assert.deepEqual([pdf.status, pdf.data.ok, pdf.data.engine], [200, true, "Lecteur intégré"], pdf.text);
      assert.match(pdf.data.text, /SQL et Oracle/);
      const image = await preview(server, "png", PNG, { ocr: true });
      assert.equal(image.status, 409, image.text);
      assert.match(image.data.error, /n’isole pas/);
      assert.equal(place.launched(), false, "aucun outil externe n'a démarré");

      // Seul un choix explicite l'autorise, et il se retire.
      const choose = (strict) => server.call("POST", "/api/protection/documents", { body: { strict } });
      assert.equal((await choose(false)).data.documents.strict, false);
      const accepted = await preview(server, "pdf", foreignPdf);
      assert.deepEqual([accepted.data.engine, place.launched()], ["Poppler", true], accepted.text);
      await choose(true);
      assert.equal((await preview(server, "pdf", foreignPdf)).data.engine, "Lecteur intégré");
    },
  );

test(
  "A03 : service, environnement « bubblewrap » : isolation complète, les outils restent utilisables par défaut",
  { skip: (process.platform !== "linux" || !locate("bwrap")) && "bubblewrap absent", timeout: 60000 },
  async (t) => {
    // Les vrais outils du système : bubblewrap ne montre que /usr, pas un dossier temporaire.
    const server = await startServer({ PATH: "/usr/bin:/bin" });
    t.after(server.stop);
    const { documents } = (await server.call("GET", "/api/protection")).data;
    if (documents.id !== "bubblewrap") return t.skip("indisponible ici : " + documents.id);
    assert.deepEqual([documents.files, documents.strict], [true, true]);
    const pdf = await preview(server, "pdf", foreignPdf);
    assert.equal(pdf.data.engine, locate("pdftotext") ? "Poppler" : "Lecteur intégré", pdf.text);
    assert.match(pdf.data.text, /SQL et Oracle/);
  },
);
