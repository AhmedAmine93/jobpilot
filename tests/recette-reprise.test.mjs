// Recette JP-125 et JP-341 : sauvegarde chiffrée, exercice de reprise, retour arrière et perte de clé.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isSealed, PLAIN, SEALED } from "../server/storage/sealed-database.mjs";
import { openData, startServer } from "./helpers/server.mjs";

const root = path.dirname(import.meta.dirname);
const password = "phrase-fictive-de-test";
const run = (command, target, env = {}) => {
  const r = spawnSync(process.execPath, ["scripts/maintenance.mjs", command, target], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, JOBPILOT_BACKUP_PASSWORD: password, ...env },
  });
  return { status: r.status, text: r.stdout + r.stderr };
};

test("JP-341 : sauvegarde d'un vrai runtime, exercice chronométré, restauration à côté et dégâts détectés", async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "jp-reprise-"));
  const data = path.join(base, "runtime");
  const file = path.join(base, "sauvegarde.backup");
  try {
    const server = await startServer({ JOBPILOT_DATA: data });
    try {
      const added = await server.call("POST", "/api/jobs", {
        body: { title: "Offre fictive", company: "Société fictive", category: "Bases de données", description: "SQL" },
      });
      assert.ok(added.status < 300);
      const busy = run("backup", path.join(base, "actif.backup"), { JOBPILOT_DATA: data });
      assert.notEqual(busy.status, 0, "refus pendant que JobPilot tourne");
    } finally {
      await server.stop();
    }
    // Sous Windows, un arrêt brutal laisse le verrou : il est retiré ici comme le ferait l'utilisateur averti.
    fs.rmSync(path.join(data, ".jobpilot.lock"), { force: true });
    assert.notEqual(run("backup", path.join(data, "dedans.backup"), { JOBPILOT_DATA: data }).status, 0);
    const made = run("backup", file, { JOBPILOT_DATA: data });
    assert.equal(made.status, 0, made.text);
    assert.ok(Date.parse(JSON.parse(fs.readFileSync(path.join(data, "last-backup.json"), "utf8")).date));
    const bytes = fs.readFileSync(file);
    for (const word of ["Offre fictive", "SQLite format 3"])
      assert.ok(!bytes.includes(word), "contenu en clair : " + word);
    if (process.platform !== "win32") assert.equal(fs.statSync(file).mode & 0o077, 0, "droits réservés au compte");

    const drill = run("drill", file);
    assert.equal(drill.status, 0, drill.text);
    assert.match(drill.text, /Exercice réussi en \d+ ms : 1 offre/);

    const target = path.join(base, "restauration");
    const original = path.join(data, isSealed(data) ? SEALED : PLAIN);
    const before = fs.readFileSync(original);
    assert.equal(run("restore", file, { JOBPILOT_DATA: target }).status, 0);
    const db = openData(target);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM jobs").get().n, 1);
    db.close();
    assert.deepEqual(fs.readFileSync(original), before, "l'original reste le retour arrière");
    assert.notEqual(run("restore", file, { JOBPILOT_DATA: target }).status, 0, "jamais d'écrasement");

    const wrong = run("drill", file, { JOBPILOT_BACKUP_PASSWORD: "mauvaise-phrase-fictive" });
    assert.notEqual(wrong.status, 0);
    assert.match(wrong.text, /Mot de passe incorrect ou fichier altéré/);
    bytes[bytes.length - 5] ^= 1;
    fs.writeFileSync(path.join(base, "altere.backup"), bytes);
    assert.notEqual(run("drill", path.join(base, "altere.backup")).status, 0);
    const leftovers = fs.readdirSync(base).filter((n) => n.startsWith(".jobpilot-restore-"));
    assert.deepEqual(leftovers, []);
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
});
