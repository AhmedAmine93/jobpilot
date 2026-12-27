// Recette JP-123, 124 et 164 : ce qui est sur le disque, avec et sans la clé. Données fictives.
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { createCvPdf } from "../lib/cv-pdf.mjs";
import { keyMode, loadMaster, moveKey, prepareNextKey, sealer, useKey } from "../lib/keys.mjs";
import { osVault, osVaultWorks, storeInOs, readFromOs } from "../lib/os-vault.mjs";
import { openStorage, rotateKeys } from "../server/storage/open.mjs";
import { SEALED, SEALED_JOURNAL, SealedDatabase } from "../server/storage/sealed-database.mjs";
import { startServer } from "./helpers/server.mjs";

const SECRET = "TEXTE-PRIVE-FICTIF";
const folder = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-chiffre-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const files = (dir) => fs.readdirSync(dir).map((name) => [name, fs.readFileSync(path.join(dir, name))]);
const readable = (dir, word = SECRET) =>
  files(dir)
    .filter(([, bytes]) => bytes.includes(word) || bytes.includes(Buffer.from(word, "utf16le")))
    .map(([name]) => name);
/** Petite base au format de l'application, en clair. */
function seed(dir, rows = 50) {
  const key = loadMaster(dir),
    db = new DatabaseSync(path.join(dir, "jobpilot.sqlite")),
    { seal } = sealer(key);
  db.exec(
    "PRAGMA journal_mode=WAL; CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT NOT NULL); CREATE TABLE jobs(id INTEGER PRIMARY KEY,payload TEXT); CREATE INDEX jobs_payload ON jobs(payload); CREATE TABLE mailbox_accounts(id TEXT,encrypted TEXT)",
  );
  const set = db.prepare("INSERT INTO settings VALUES(?,?)");
  set.run("initialized", "true");
  set.run("ai", JSON.stringify(seal({ key: "cle-api-fictive" })));
  set.run("keyProbe", JSON.stringify(seal("ok")));
  db.prepare("INSERT INTO mailbox_accounts VALUES('a',?)").run(seal({ token: "jeton-fictif" }));
  for (let i = 0; i < rows; i++) db.prepare("INSERT INTO jobs(payload) VALUES(?)").run(SECRET + " " + i);
  fs.writeFileSync(path.join(dir, "CV-original.pdf"), "%PDF-" + SECRET);
  db.close();
}
function want(dir, wanted, options) {
  const { db } = openStorage(dir, options);
  db.prepare("INSERT OR REPLACE INTO settings VALUES('databaseEncryption',?)").run(JSON.stringify({ wanted }));
  db.close();
  return openStorage(dir, options);
}
const count = (db) => db.prepare("SELECT COUNT(*) AS n FROM jobs").get().n;

test(
  "JP-164 : application réelle chiffrée, aucun texte privé dans aucun fichier ni journal",
  { timeout: 40000 },
  async (t) => {
    const server = await startServer({ JOBPILOT_ENCRYPT: "1" });
    t.after(server.stop);
    const { call } = server;
    const pdf = createCvPdf("Personne " + SECRET + "\nSQL");
    await call("POST", "/api/jobs", {
      body: { title: SECRET, company: SECRET, category: "Bases de données", description: SECRET },
    });
    await call("PATCH", "/api/profile", { body: { cv: SECRET, expectedVersion: server.profile.version } });
    await call("POST", "/api/ai/config", { body: { key: "sk-" + SECRET, model: "gpt-4.1-mini" } });
    const uploaded = await call("POST", "/api/cv/original", {
      body: { profileId: server.profile.id, base64: pdf.toString("base64") },
    });
    assert.equal(uploaded.status, 201, uploaded.text);
    const names = fs.readdirSync(server.dir);
    assert.ok(names.includes(SEALED) && names.includes(SEALED_JOURNAL) && names.includes("CV-original.pdf"));
    assert.ok(!names.some((n) => /sqlite/.test(n)), names.join());
    assert.deepEqual(readable(server.dir), []);
    for (const word of ["SQLite format 3", "%PDF-", "CREATE TABLE"]) assert.deepEqual(readable(server.dir, word), []);
    assert.ok(!server.output().includes(SECRET));
    // Avec la clé, tout est bien là.
    assert.equal((await call("GET", "/api/bootstrap")).data.jobs[0].title, SECRET);
    assert.match((await call("GET", "/api/cv/original?profileId=" + server.profile.id)).text, /^%PDF-/);
    assert.equal((await call("GET", "/api/protection")).data.encryption.active, true);
  },
);

test(
  "JP-123 : arrêt brutal pendant les écritures, tout ce qui a été confirmé est relu",
  { timeout: 40000 },
  async (t) => {
    const dir = folder(t);
    seed(dir, 0);
    want(dir, true).db.close();
    const script = `
    import { openStorage } from "./server/storage/open.mjs";
    const { db } = openStorage(${JSON.stringify(dir)});
    const add = db.prepare("INSERT INTO jobs(payload) VALUES(?)");
    for (let i = 1; ; i++) { add.run("ligne " + i); process.stdout.write(i + "\\n"); }`;
    let last = 0;
    for (let round = 0; round < 4; round++) {
      const child = spawn(process.execPath, ["--input-type=module", "-e", script], {
        stdio: ["ignore", "pipe", "ignore"],
      });
      // Une durée fixe ne garantit aucun volume sur un disque lent. Attendre six
      // confirmations complètes par tour, puis tuer pendant les écritures suivantes.
      let confirmed = 0, partial = "", stop, interrupted = false;
      const deadline = setTimeout(() => child.kill("SIGKILL"), 8000);
      child.stdout.on("data", (chunk) => {
        const lines = (partial + chunk).split("\n");
        partial = lines.pop();
        if (lines.length) confirmed = Number(lines.at(-1));
        if (confirmed >= 6 && !stop) {
          stop = setTimeout(() => { interrupted = child.kill("SIGKILL"); }, 150 + round * 60);
        }
      });
      try {
        // close attend aussi les confirmations déjà présentes dans le tube.
        await once(child, "close");
      } finally {
        clearTimeout(deadline);
        clearTimeout(stop);
      }
      assert.ok(interrupted && confirmed >= 6, "Écritures insuffisantes avant arrêt au tour " + (round + 1));
      const { db } = openStorage(dir);
      const total = count(db);
      assert.ok(total >= last + confirmed, "confirmées : " + (last + confirmed) + ", relues : " + total);
      assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
      last = total;
      db.close();
    }
    assert.ok(last > 20);
  },
);

test("JP-123 : trame inachevée ignorée, journal ou base modifiés refusés, ancien journal sans effet", (t) => {
  const dir = folder(t);
  seed(dir, 5);
  const { db } = want(dir, true);
  for (let i = 0; i < 6; i++) db.prepare("INSERT INTO jobs(payload) VALUES(?)").run("ajout " + i);
  db.close();
  const base = path.join(dir, SEALED),
    journal = path.join(dir, SEALED_JOURNAL),
    [good, goodBase] = [fs.readFileSync(journal), fs.readFileSync(base)];
  const reopened = () => {
    const s = openStorage(dir),
      n = count(s.db);
    s.db.close();
    return n;
  };
  assert.equal(reopened(), 11);
  fs.writeFileSync(journal, good.subarray(0, good.length - 7));
  assert.equal(reopened(), 10, "seule la dernière transaction, non confirmée, manque");
  const middle = Buffer.from(good);
  middle[300] ^= 1;
  fs.writeFileSync(journal, middle);
  assert.throws(reopened, /altéré/);
  // Journal d'une autre génération : un arrêt pendant le tassement en laisse un.
  const other = Buffer.from(good);
  other[25] ^= 1;
  fs.writeFileSync(journal, other);
  assert.equal(reopened(), 5);
  fs.writeFileSync(journal, good);
  const changed = Buffer.from(goodBase);
  changed[changed.length - 1] ^= 1;
  fs.writeFileSync(base, changed);
  assert.throws(reopened, /altérée/);
  fs.writeFileSync(base, goodBase.subarray(0, goodBase.length - 100));
  assert.throws(reopened, /tronquée/);
});

test("JP-164 : clé absente, étrangère ou mauvais mot de passe : refus clair, données intactes", (t) => {
  const dir = folder(t);
  seed(dir);
  want(dir, true).db.close();
  const image = () => files(dir).filter(([n]) => n.startsWith("jobpilot")),
    before = image(),
    key = path.join(dir, "local.key"),
    good = fs.readFileSync(key);
  fs.rmSync(key);
  assert.throws(() => openStorage(dir), /Clé locale absente/);
  assert.ok(!fs.readdirSync(dir).includes("local.key"), "aucune clé neuve n'est créée à côté de données chiffrées");
  fs.writeFileSync(key, randomBytes(32), { flag: "wx" });
  assert.throws(() => openStorage(dir), /Clé incorrecte/);
  fs.writeFileSync(key, good);
  const password = "mot-de-passe-maitre-fictif";
  moveKey(dir, "password", { newPassword: password });
  assert.equal(keyMode(dir), "password");
  assert.ok(!fs.existsSync(key));
  assert.throws(() => openStorage(dir, { password: "mauvais-mot-de-passe-long" }), /Mot de passe incorrect/);
  assert.throws(() => openStorage(dir, { password: "" }), /Mot de passe/);
  assert.deepEqual(image(), before);
  const opened = openStorage(dir, { password });
  assert.equal(count(opened.db), 50);
  opened.db.close();
});

test("JP-164 : même contrôle sur une base en clair, la clé d'une autre installation est refusée", (t) => {
  const dir = folder(t);
  seed(dir);
  fs.writeFileSync(path.join(dir, "local.key"), randomBytes(32));
  assert.throws(() => openStorage(dir), /n’est pas celle de ces données/);
  fs.rmSync(path.join(dir, "local.key"));
  assert.throws(() => openStorage(dir), /Clé locale absente/);
  assert.equal(keyMode(dir), null);
});

test("JP-123 : aller et retour, base et CV, y compris après un arrêt au mauvais moment", (t) => {
  const dir = folder(t);
  seed(dir);
  const plain = fs.readFileSync(path.join(dir, "jobpilot.sqlite")),
    pdf = fs.readFileSync(path.join(dir, "CV-original.pdf"));
  let s = want(dir, true);
  assert.equal(s.sealed, true);
  assert.deepEqual(readable(dir), []);
  assert.deepEqual(s.files.read(path.join(dir, "CV-original.pdf")), pdf);
  s.db.close();
  // Arrêt juste après la mise en place du fichier chiffré : l'ancien était encore là.
  fs.writeFileSync(path.join(dir, "jobpilot.sqlite"), plain);
  // Arrêt pendant la conversion d'un CV : l'original mis de côté était encore lisible.
  fs.writeFileSync(path.join(dir, "cv-second.pdf.clair"), "%PDF-" + SECRET);
  s = openStorage(dir);
  assert.deepEqual(readable(dir), []);
  assert.equal(s.files.read(path.join(dir, "cv-second.pdf")).toString(), "%PDF-" + SECRET);
  // Le CV d'un profil ne peut pas être présenté comme celui d'un autre.
  fs.copyFileSync(path.join(dir, "cv-second.pdf"), path.join(dir, "cv-tiers.pdf"));
  assert.throws(() => s.files.read(path.join(dir, "cv-tiers.pdf")), /altéré/);
  fs.rmSync(path.join(dir, "cv-tiers.pdf"));
  s.db.close();
  s = want(dir, false);
  assert.equal(s.sealed, false);
  assert.equal(count(s.db), 50);
  assert.deepEqual(fs.readFileSync(path.join(dir, "CV-original.pdf")), pdf);
  assert.ok(!fs.existsSync(path.join(dir, SEALED)));
  s.db.close();
});

for (const sealed of [false, true])
  test(
    "JP-124 : rotation, " + (sealed ? "base chiffrée" : "base en clair") + ", jetons gardés, ancienne clé inutile",
    (t) => {
      const dir = folder(t);
      seed(dir);
      want(dir, sealed).db.close();
      const old = loadMaster(dir);
      const secrets = () => {
        const { db, unseal } = openStorage(dir);
        const value = (sql) => Object.values(db.prepare(sql).get())[0];
        const result = [
          unseal(JSON.parse(value("SELECT value FROM settings WHERE key='ai'"))).key,
          unseal(value("SELECT encrypted FROM mailbox_accounts")).token,
          count(db),
        ];
        db.close();
        return result;
      };
      const expected = ["cle-api-fictive", "jeton-fictif", 50];
      assert.deepEqual(secrets(), expected);
      // Arrêt avant que les données changent : la clé préparée est oubliée, l'ancienne reste.
      prepareNextKey(dir);
      assert.deepEqual(secrets(), expected);
      assert.deepEqual(loadMaster(dir), old);
      assert.ok(rotateKeys(dir) >= 3);
      assert.notDeepEqual(loadMaster(dir), old);
      assert.deepEqual(secrets(), expected);
      // Arrêt après les données mais avant l'adoption : la nouvelle clé est reconnue et prise.
      const current = loadMaster(dir);
      fs.renameSync(path.join(dir, "local.key"), path.join(dir, "local.key.next"));
      fs.writeFileSync(path.join(dir, "local.key"), old);
      assert.deepEqual(secrets(), expected);
      assert.deepEqual(loadMaster(dir), current);
      fs.writeFileSync(path.join(dir, "local.key"), old);
      assert.throws(secrets, sealed ? /Clé incorrecte/ : /n’est pas celle/);
    },
  );

test("JP-124 : une clé par usage, et les valeurs d'avant la séparation restent lisibles", async () => {
  const master = randomBytes(32),
    other = sealer(randomBytes(32)),
    { seal, unseal } = sealer(master);
  assert.notDeepEqual(useKey(master, "base"), useKey(master, "valeurs"));
  assert.notDeepEqual(useKey(master, "base"), master);
  assert.throws(() => other.unseal(seal("x")));
  const { createCipheriv } = await import("node:crypto");
  const nonce = randomBytes(12),
    c = createCipheriv("aes-256-gcm", master, nonce),
    data = Buffer.concat([c.update(JSON.stringify("ancien")), c.final()]);
  assert.equal(unseal(Buffer.concat([nonce, c.getAuthTag(), data]).toString("base64")), "ancien");
  assert.notEqual(seal("même valeur"), seal("même valeur"));
});

test("JP-166 : disque plein, l'écriture est refusée et la mémoire revient à l'état du disque", (t) => {
  const dir = folder(t);
  seed(dir, 3);
  want(dir, true).db.close();
  const db = new SealedDatabase(dir, useKey(loadMaster(dir), "base")),
    add = db.prepare("INSERT INTO jobs(payload) VALUES(?)");
  const real = fs.writeSync;
  let calls = 0;
  fs.writeSync = (fd, data, offset, length, position) => {
    // La moitié de la trame passe, puis le disque est plein.
    if (calls++ === 0) return real(fd, data, offset, Math.floor(length / 2), position);
    throw Object.assign(Error("plein"), { code: "ENOSPC" });
  };
  try {
    assert.throws(
      () => add.run("perdue"),
      (e) => e.status === 507 && /disque plein/.test(e.message),
    );
    calls = 0;
    db.exec("BEGIN");
    add.run("a");
    add.run("b");
    assert.throws(() => db.exec("COMMIT"), /Rien n’a été modifié/);
  } finally {
    fs.writeSync = real;
  }
  assert.equal(count(db), 3);
  add.run("après");
  db.close();
  const { db: again } = openStorage(dir);
  assert.equal(count(again), 4);
  again.close();
});

test("JP-123/166 : tassement impossible après une écriture déjà sûre, aucun échec annoncé, rien de perdu", (t) => {
  // Chaque étape du tassement échoue à son tour, comme sur un disque presque plein ou un fichier tenu ailleurs.
  // Windows n'a pas de synchronisation de dossier : cette étape n'y existe pas.
  const steps = [
    "openSync",
    "renameSync",
    "second renameSync",
    ...(process.platform === "win32" ? [] : ["dossier openSync"]),
  ];
  for (const step of steps) {
    const dir = folder(t);
    seed(dir, 3);
    want(dir, true).db.close();
    const open = () => new SealedDatabase(dir, useKey(loadMaster(dir), "base"));
    let db = open();
    db.exec("CREATE TABLE gros(x BLOB)");
    const big = db.prepare("INSERT INTO gros VALUES(randomblob(3000000))");
    big.run();
    big.run();
    const name = step.split(" ").at(-1),
      keep = fs[name];
    let failures = 0,
      calls = 0;
    fs[name] = (...args) => {
      const target = String(args[0]);
      if (step.startsWith("dossier") && target === dir) {
        failures++;
        throw Object.assign(Error("dossier non synchronisé"), { code: "EIO" });
      }
      if (step.startsWith("dossier")) return keep(...args);
      if (target.includes("jobpilot.base") && target.endsWith(".new") && (name === step || ++calls === 2)) {
        failures++;
        throw Object.assign(Error("plein"), { code: "ENOSPC" });
      }
      return keep(...args);
    };
    try {
      // Cette écriture dépasse le seuil : elle est dans le journal, puis le tassement échoue.
      const { changes } = big.run();
      assert.equal(Number(changes), 1, step);
      assert.ok(failures >= 1, step + " : la panne a bien eu lieu");
      const add = () => db.prepare("INSERT INTO jobs(payload) VALUES(?)").run("pendant la panne");
      // Un dossier que le disque ne confirme plus : l'écriture suivante est refusée, pas promise.
      if (step.startsWith("dossier")) assert.throws(add, { status: 507 });
      else add();
    } finally {
      fs[name] = keep;
    }
    const rows = (x) => [count(x), x.prepare("SELECT COUNT(*) AS n FROM gros").get().n];
    const jobs = step.startsWith("dossier") ? 3 : 4;
    assert.deepEqual(rows(db), [jobs, 3], step);
    // Coupure sans fermeture : tout ce qui a été annoncé est relu.
    let again = open();
    assert.deepEqual(rows(again), [jobs, 3], step + " : relu après coupure");
    again.close();
    // La place est revenue : la suite s'écrit et le tassement réussit.
    db.close();
    db = open();
    db.prepare("INSERT INTO jobs(payload) VALUES(?)").run("après");
    db.close();
    again = open();
    assert.deepEqual(rows(again), [jobs + 1, 3], step + " : la suite est gardée");
    again.close();
  }
});

test(
  "JP-123 : une installation neuve est chiffrée, une ancienne reste comme elle est",
  { timeout: 60000 },
  async (t) => {
    const env = { ...process.env };
    delete process.env.JOBPILOT_ENCRYPT;
    t.after(() => Object.assign(process.env, env));
    const dir = folder(t),
      other = folder(t);
    const first = await startServer({ JOBPILOT_DATA: dir });
    assert.equal((await first.call("GET", "/api/protection")).data.encryption.active, true);
    await first.stop();
    assert.ok(fs.existsSync(path.join(dir, SEALED)));
    assert.ok(!fs.existsSync(path.join(dir, "jobpilot.sqlite")), "jamais de base en clair, même au premier démarrage");
    // Refus explicite, puis redémarrage sans rien préciser : la base déjà là décide.
    await (await startServer({ JOBPILOT_DATA: other, JOBPILOT_ENCRYPT: "0" })).stop();
    const again = await startServer({ JOBPILOT_DATA: other });
    assert.equal((await again.call("GET", "/api/protection")).data.encryption.active, false);
    await again.stop();
    assert.ok(!fs.existsSync(path.join(other, SEALED)));
  },
);

test("JP-124/166 : rotation gênée à chaque étape, l'ancienne clé ou la nouvelle ouvre toujours les données", (t) => {
  for (const step of [1, 2, 3, 4]) {
    const dir = folder(t);
    seed(dir, 5);
    want(dir, true).db.close();
    const keep = fs.renameSync;
    let calls = 0;
    fs.renameSync = (from, to) => {
      if (String(from).includes("jobpilot.base") && ++calls === step)
        throw Object.assign(Error("plein"), { code: "ENOSPC" });
      return keep(from, to);
    };
    try {
      rotateKeys(dir);
    } catch {
      // Un refus est permis ; perdre les données ne l'est pas.
    } finally {
      fs.renameSync = keep;
    }
    const { db } = openStorage(dir);
    assert.equal(count(db), 5, "panne au renommage " + step);
    db.close();
  }
});

const real = osVaultWorks();
test(
  "JP-124 : coffre réel du système (" + (osVault()?.name || "aucun") + ")",
  { skip: !real && process.env.JOBPILOT_TEST_OS_VAULT !== "1" && "aucun coffre ouvert ici" },
  (t) => {
    assert.equal(real, true, "le coffre du système doit répondre dans cet environnement");
    const dir = folder(t);
    seed(dir);
    want(dir, true).db.close();
    const key = loadMaster(dir);
    moveKey(dir, "system");
    assert.deepEqual([keyMode(dir), fs.existsSync(path.join(dir, "local.key"))], ["system", false]);
    for (const text of [key.toString("base64"), key.toString("hex")]) assert.deepEqual(readable(dir, text), []);
    assert.deepEqual(
      files(dir).filter(([, b]) => b.includes(key)),
      [],
      "la clé n'est plus dans le dossier",
    );
    assert.deepEqual(loadMaster(dir), key);
    assert.ok(rotateKeys(dir) >= 3);
    let s = openStorage(dir);
    assert.equal(count(s.db), 50);
    s.db.close();
    // Entrée effacée du coffre : les données deviennent illisibles.
    const entry = path.join(dir, "local.key.os"),
      kept = loadMaster(dir);
    if (process.platform !== "win32") {
      osVault().remove(JSON.parse(fs.readFileSync(entry, "utf8")).id);
      assert.throws(() => openStorage(dir), /Clé absente du coffre/);
      fs.writeFileSync(entry, JSON.stringify(storeInOs(kept)));
    }
    moveKey(dir, "file");
    s = openStorage(dir);
    assert.equal(count(s.db), 50);
    s.db.close();
  },
);

test("JP-124 : coffre muet ou menteur, la clé ne quitte pas le dossier", (t) => {
  const dir = folder(t);
  seed(dir);
  const liar = { name: "faux", store: () => null, read: () => "autre", remove() {} },
    mute = {
      ...liar,
      store: () => {
        throw Error("fermé");
      },
    };
  for (const vault of [liar, mute]) assert.throws(() => moveKey(dir, "system", { vault }));
  assert.equal(keyMode(dir), "file");
  assert.throws(() => readFromOs({ version: 1, id: "x" }, liar), /absente du coffre/);
});

test(
  "Maintenance : chiffrer, renouveler la clé, sauvegarder, restaurer ailleurs, déchiffrer",
  { timeout: 60000 },
  (t) => {
    const dir = folder(t),
      work = folder(t),
      archive = path.join(work, "sauvegarde.jpbak"),
      copy = path.join(work, "copie");
    const run = (args, data = dir) =>
      spawnSync(process.execPath, ["scripts/maintenance.mjs", ...args], {
        encoding: "utf8",
        env: { ...process.env, JOBPILOT_DATA: data, JOBPILOT_BACKUP_PASSWORD: "phrase-de-sauvegarde-fictive" },
      });
    const ok = (args, data) => {
      const r = run(args, data);
      assert.equal(r.status, 0, args + " : " + r.stderr);
    };
    seed(dir);
    const db = new DatabaseSync(path.join(dir, "jobpilot.sqlite"));
    db.exec("CREATE TABLE cv_profiles(id TEXT)");
    db.close();
    for (const command of ["encrypt", "rotate-key", "reset-password"]) ok([command]);
    assert.deepEqual(readable(dir), []);
    ok(["backup", archive]);
    assert.ok(!fs.readFileSync(archive).includes(SECRET));
    ok(["drill", archive]);
    ok(["restore", archive], copy);
    ok(["decrypt"], copy);
    const restored = new DatabaseSync(path.join(copy, "jobpilot.sqlite"), { readOnly: true });
    assert.equal(count(restored), 50);
    restored.close();
    assert.ok(fs.existsSync(path.join(dir, SEALED)), "l'original n'a pas bougé");
    assert.match(run(["inconnue"]).stderr, /Commandes/);
  },
);
