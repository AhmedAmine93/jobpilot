import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { licenceOk, licencesToReview, packages, PROJECTS } from "../scripts/inventory.mjs";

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

test("JP-142/178 : modules optionnels installés à la version auditée, sans script d'installation", () => {
  const { scripts } = json("package.json"),
    audited = json("optional-deps/package.json").dependencies,
    seen = {};
  for (const [name, command] of Object.entries(scripts).filter(([n]) => n.startsWith("setup:"))) {
    for (const [, module, version] of command.matchAll(/ ([a-z][a-z-]*)@(\S+)/g)) seen[module] = version;
    assert.doesNotMatch(
      command.split("&&")[0],
      / (?:imapflow|mailparser|nodemailer|qrcode|web-push|playwright)(?: |$)/,
    );
    if (name !== "setup:browser") assert.match(command, /--ignore-scripts/, name);
  }
  assert.deepEqual(seen, audited);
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
