// JP-166 : vrai disque plein, sur un petit système de fichiers donné par JOBPILOT_TEST_SMALL_DISK (vide, 24 à 64 Mio).
// Linux : sudo mount -t tmpfs -o size=40m tmpfs /chemin. Données fictives.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { openData, startServer } from "../tests/helpers/server.mjs";

const disk = process.env.JOBPILOT_TEST_SMALL_DISK;
if (!disk || fs.readdirSync(disk).length)
  throw Error("JOBPILOT_TEST_SMALL_DISK : dossier vide sur un petit disque attendu.");
const { bavail, bsize } = fs.statfsSync(disk);
if (bavail * bsize > 128 * 1048576) throw Error("Ce disque est trop grand pour l'essai.");
const filler = path.join(disk, "remplissage");
const fill = () => {
  const fd = fs.openSync(filler, "w");
  try {
    for (const size of [1048576, 4096, 1]) for (;;) fs.writeSync(fd, Buffer.alloc(size));
  } catch (e) {
    if (e.code !== "ENOSPC") throw e;
  } finally {
    fs.closeSync(fd);
  }
};
const old = JSON.parse(fs.readFileSync(new URL("../tests/fixtures/base-2.9.json", import.meta.url), "utf8"));

for (const encrypted of [false, true]) {
  const dir = path.join(disk, encrypted ? "chiffree" : "claire"),
    env = { JOBPILOT_DATA: dir, JOBPILOT_ENCRYPT: encrypted ? "1" : "0" },
    name = encrypted ? "base chiffrée" : "base en clair";
  fs.mkdirSync(dir);
  let server = await startServer(env);
  const add = (title, description = "SQL") =>
    server.call("POST", "/api/jobs", { body: { title, company: "Fictif", category: "Support / SI", description } });
  assert.ok((await add("Avant")).status < 300);
  fill();
  let refused = 0;
  for (let i = 0; i < 40; i++) {
    const r = await add("Pendant " + i, "x".repeat(8000));
    if (r.status >= 500) refused++;
    else assert.ok(r.status < 300, r.text);
  }
  assert.ok(refused > 0, name + " : le disque plein doit être rencontré");
  const seen = (await server.call("GET", "/api/bootstrap")).data.jobs.length;
  assert.equal((await server.call("GET", "/healthz")).status < 600, true);
  await server.kill();
  fs.rmSync(filler);
  // Ce qui a été annoncé enregistré l'est vraiment, ce qui a été refusé ne l'est pas.
  server = await startServer(env);
  assert.equal((await server.call("GET", "/api/bootstrap")).data.jobs.length, seen);
  assert.ok((await add("Après")).status < 300, "l'écriture reprend dès que la place revient");
  await server.stop();
  const db = openData(dir);
  assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM jobs").get().n, seen + 1);
  db.close();
  fs.rmSync(dir, { recursive: true });
  console.log("ok    " + name + " : " + refused + " écriture(s) refusée(s), aucune perte, reprise après libération");
}

const dir = path.join(disk, "migration");
fs.mkdirSync(dir);
const db = new DatabaseSync(path.join(dir, "jobpilot.sqlite"));
for (const sql of old.sql) db.exec(sql);
db.close();
fs.writeFileSync(path.join(dir, "local.key"), Buffer.from(old.cle), { mode: 0o600 });
const before = fs.readFileSync(path.join(dir, "jobpilot.sqlite"));
fill();
await assert.rejects(startServer({ JOBPILOT_DATA: dir }), /ENOSPC/);
fs.rmSync(filler);
assert.ok(fs.readFileSync(path.join(dir, "jobpilot.sqlite")).equals(before));
await (await startServer({ JOBPILOT_DATA: dir })).stop();
fs.rmSync(dir, { recursive: true });
console.log("ok    mise à jour depuis 2.9 : refusée sans rien toucher, réussie une fois la place rendue");
console.log("Disque plein réel : tous les contrôles réussissent.");
