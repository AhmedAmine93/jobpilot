import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { licenceOk, licencesToReview, packages, PROJECTS } from "../scripts/inventory.mjs";
import { download } from "../scripts/setup.mjs";

const json = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

test("JP-178 : chaque dossier a un verrou, chaque paquet une version, une empreinte et une licence permise", () => {
  const list = packages();
  for (const { dir } of PROJECTS) assert.ok(list.filter((p) => p.project === dir).length > 10, dir);
  for (const p of list) {
    assert.match(p.version, /^\d+\.\d+\.\d+/, p.name);
    assert.match(p.integrity || "", /^sha512-/, p.project + " : " + p.name + " sans empreinte");
  }
  assert.deepEqual(licencesToReview(list), []);
  assert.deepEqual(["MIT OR GPL-3.0", "(MIT AND BSD-3-Clause)", "GPL-3.0", "MIT AND GPL-3.0", null].map(licenceOk), [
    true,
    true,
    false,
    false,
    false,
  ]);
});

test("JP-178 : le serveur reste sans dépendance npm", () => {
  const app = json("package.json");
  assert.equal(app.dependencies ?? app.devDependencies ?? app.optionalDependencies, undefined);
});

test("JP-142/178 : modules optionnels à la version auditée, sans script d'installation, sans effacer les autres", async () => {
  const { scripts } = json("package.json"),
    versions = json("optional-deps/package.json").dependencies,
    { GROUPS, modulesFor } = await import("../scripts/setup.mjs");
  for (const [name, command] of Object.entries(scripts).filter(([n]) => n.startsWith("setup:")))
    assert.equal(command, "node scripts/setup.mjs " + name.slice(6), "une seule porte d'entrée");
  assert.deepEqual(Object.values(GROUPS).flat().sort(), Object.keys(versions).sort());
  const code = fs.readFileSync(new URL("../scripts/setup.mjs", import.meta.url), "utf8");
  assert.match(code, /"install", "--no-save", "--package-lock=false", "--ignore-scripts"/);
  // Défaut de la recette du 27/12 : installer le QR code effaçait le navigateur et la messagerie.
  const present = (name) => ["playwright", "imapflow"].includes(name);
  assert.deepEqual(modulesFor(["qr"], { versions, present }), ["imapflow@2.15.2", "playwright@1.57.0", "qrcode@1.5.4"]);
  assert.throws(() => modulesFor(["inconnu"], { versions, present }), /Choisis parmi/);
  assert.throws(() => modulesFor([], { versions, present }), /Choisis parmi/);
});

test("JP-178 : SBOM CycloneDX complet, sans chemin ni donnée du poste", () => {
  const r = spawnSync(process.execPath, ["scripts/inventory.mjs", "--cyclonedx"], {
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  assert.equal(r.status, 0, r.stderr);
  const bom = JSON.parse(r.stdout);
  assert.equal(bom.bomFormat, "CycloneDX");
  for (const name of ["@angular/core", "react-native", "imapflow", "mailparser", "Tesseract", "Ollama"])
    assert.ok(
      bom.components.some((c) => c.name === name),
      name,
    );
  assert.ok(!r.stdout.includes(process.cwd()));
});

test("Installation des voix : une coupure réseau est réessayée, un fichier modifié ou un refus ne l'est pas", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-voix-telechargement-")),
    content = Buffer.from("archive fictive"),
    pack = {
      label: "Voix fictive",
      folder: "voix",
      url: "https://exemple.invalid/voix.tar.bz2",
      licence: "essai",
      bytes: content.length,
      sha256: createHash("sha256").update(content).digest("hex"),
    };
  const lines = [],
    quiet = { log: (l) => lines.push(l), wait: async () => {} };
  let calls = 0;
  try {
    const file = await download(pack, dir, {
      ...quiet,
      // Coupé avant la réponse, puis au milieu du fichier, puis complet.
      fetcher: async () => {
        calls++;
        if (calls === 1) throw new TypeError("fetch failed");
        if (calls === 2)
          return new Response(
            new ReadableStream({
              start(c) {
                c.enqueue(content.subarray(0, 4));
                setTimeout(() => c.error(new TypeError("terminated")), 5);
              },
            }),
          );
        return new Response(content);
      },
    });
    assert.equal(calls, 3);
    assert.deepEqual(fs.readFileSync(file), content);
    assert.equal(lines.filter((l) => /nouvel essai/i.test(l)).length, 2);
    for (const [answer, message] of [
      [() => new Response("archive modifiée"), /Empreinte inattendue|plus gros/],
      [() => new Response("", { status: 404 }), /HTTP 404/],
    ]) {
      calls = 0;
      await assert.rejects(download(pack, dir, { ...quiet, fetcher: async () => (calls++, answer()) }), message);
      assert.equal(calls, 1, "un refus ou un fichier modifié ne se redemande pas");
    }
    calls = 0;
    const down = async () => {
      calls++;
      throw new TypeError("fetch failed");
    };
    await assert.rejects(download(pack, dir, { ...quiet, fetcher: down }), /connexion/i);
    assert.equal(calls, 4);
    assert.ok(!fs.readdirSync(dir).some((f) => f.endsWith(".part")), "aucun reste");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
