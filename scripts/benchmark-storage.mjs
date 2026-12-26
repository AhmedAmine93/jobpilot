// Coût réel du chiffrement de la base, sur données fictives : ouverture, écriture, transaction, mémoire, disque.
// Usage : node scripts/benchmark-storage.mjs [nombre d'offres…]   (défaut : 500 5000 20000)
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { openDatabase, sealFolder } from "../server/storage/sealed-database.mjs";

const pick = (sorted, share) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))];
const ms = (from) => Number(process.hrtime.bigint() - from) / 1e6;
const round = (n) => Math.round(n * 10) / 10;

function measure(offers, sealed) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-mesure-"));
  const key = randomBytes(32);
  try {
    // Une offre moyenne : 4 Ko de texte peu répétitif.
    const text = () => randomBytes(1500).toString("hex") + " offre fictive".repeat(70);
    const plain = new DatabaseSync(path.join(dir, "jobpilot.sqlite"));
    plain.exec(
      "PRAGMA journal_mode=WAL; CREATE TABLE jobs(id TEXT PRIMARY KEY,payload TEXT); CREATE TABLE events(id INTEGER PRIMARY KEY,job_id TEXT,type TEXT)",
    );
    plain.exec("BEGIN");
    const add = plain.prepare("INSERT INTO jobs VALUES(?,?)");
    for (let i = 0; i < offers; i++) add.run("offre-" + i, text());
    plain.exec("COMMIT");
    plain.close();
    if (sealed) sealFolder(dir, key);
    let at = process.hrtime.bigint();
    const db = openDatabase(dir, key);
    const open = ms(at);
    const patch = db.prepare("UPDATE jobs SET payload=? WHERE id=?"),
      times = [];
    for (let i = 0; i < 60; i++) {
      const value = text();
      at = process.hrtime.bigint();
      patch.run(value, "offre-" + ((i * 37) % offers));
      times.push(ms(at));
    }
    at = process.hrtime.bigint();
    db.exec("BEGIN");
    for (let i = 0; i < 100; i++) patch.run(text(), "offre-" + ((i * 53) % offers));
    db.exec("COMMIT");
    const batch = ms(at);
    at = process.hrtime.bigint();
    db.prepare("SELECT COUNT(*) AS n FROM jobs WHERE payload LIKE '%fictive%'").get();
    const read = ms(at);
    db.close();
    times.sort((a, b) => a - b);
    const size = fs.readdirSync(dir).reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0);
    return {
      offres: offers,
      base: sealed ? "chiffrée" : "en clair",
      ouvertureMs: round(open),
      ecritureMs: round(pick(times, 0.5)),
      ecriture95Ms: round(pick(times, 0.95)),
      cent_ecrituresMs: round(batch),
      lectureCompleteMs: round(read),
      memoireMio: Math.round(process.memoryUsage().rss / 1048576),
      disqueMio: Math.round(size / 1048576),
    };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[2] === "--une") {
  process.stdout.write(JSON.stringify(measure(Number(process.argv[3]), process.argv[4] === "chiffree")));
} else {
  const sizes = process.argv.slice(2).map(Number).filter(Boolean);
  const rows = [];
  // Un processus par mesure : la mémoire de l'une ne compte pas dans l'autre.
  for (const n of sizes.length ? sizes : [500, 5000, 20000])
    for (const mode of ["claire", "chiffree"]) {
      const r = spawnSync(process.execPath, [import.meta.filename, "--une", String(n), mode], { encoding: "utf8" });
      if (r.status) throw Error(r.stderr);
      rows.push(JSON.parse(r.stdout));
    }
  console.log(os.platform() + " " + os.arch() + ", " + os.availableParallelism() + " cœurs, Node " + process.version);
  console.table(rows);
}
