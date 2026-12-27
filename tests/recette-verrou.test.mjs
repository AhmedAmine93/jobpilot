// Ticket GitHub #35, JP-137 : le verrou suit le processus qui le tient, pas son numéro.
import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { runtimeLock } from "../lib/runtime-lock.mjs";
import { openData, workspace } from "./helpers/server.mjs";

const LOCK = ".jobpilot.lock";
const MODULE = pathToFileURL(path.join(import.meta.dirname, "../lib/runtime-lock.mjs")).href;
const folder = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-garde-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  return dir;
};
/** Un autre processus prend le verrou, puis attend. Répond « pris » ou « refusé ». */
async function holder(t, dir) {
  const child = spawn(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import { runtimeLock } from ${JSON.stringify(MODULE)};
       try { runtimeLock(process.argv[1]); console.log("pris"); process.stdin.on("data", () => process.exit(0)); }
       catch (e) { console.log(e.code === "EEXIST" ? "refusé" : "erreur " + e.message); }`,
      dir,
    ],
    // Tué pendant qu'il écrit son relevé de couverture, il laisserait un fichier vide qui fait échouer toute la suite.
    { stdio: ["pipe", "pipe", "inherit"], env: { ...process.env, NODE_V8_COVERAGE: "" } },
  );
  const gone = once(child, "exit");
  t.after(() => child.kill("SIGKILL"));
  const [answer] = await once(child.stdout, "data");
  return {
    answer: String(answer).trim(),
    kill: () => (child.kill("SIGKILL"), gone),
    stop: () => (child.stdin.write("fin"), gone),
  };
}
const read = (dir) => JSON.parse(fs.readFileSync(path.join(dir, LOCK), "utf8"));
/** Change ce que dit le fichier, comme le ferait un numéro réattribué ou une horloge déréglée. */
function rewrite(dir, patch, minutes = 0) {
  const file = path.join(dir, LOCK),
    at = new Date(Date.now() - minutes * 60000);
  fs.writeFileSync(file, JSON.stringify({ ...read(dir), ...patch }));
  fs.utimesSync(file, at, at);
}
const refused = (dir) => assert.throws(() => runtimeLock(dir), { code: "EEXIST", message: /déjà ouvert/ });

test("#35 : tué net, son numéro donné à un programme vivant : le verrou est repris", { timeout: 60000 }, async (t) => {
  const dir = folder(t),
    first = await holder(t, dir);
  assert.equal(first.answer, "pris");
  await first.kill();
  assert.ok(fs.existsSync(path.join(dir, LOCK)), "un arrêt brutal laisse le fichier");
  rewrite(dir, { pid: process.ppid });
  const release = runtimeLock(dir);
  assert.equal(read(dir).pid, process.pid);
  release();
  assert.ok(!fs.existsSync(path.join(dir, LOCK)), "arrêt normal : verrou rendu");
});

test("#35, JP-166 : coupée pendant qu'elle pose son verrou, l'application redémarre aussitôt", (t) => {
  for (const cut of ["pendant writeFileSync", "avant linkSync", "après linkSync"]) {
    const dir = folder(t);
    // Un processus qui meurt net à l'instant choisi : fichier créé mais vide, puis autour de la pose.
    const child = spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `import fs from "node:fs";
         import { runtimeLock } from ${JSON.stringify(MODULE)};
         const die = () => process.kill(process.pid, "SIGKILL");
         const [when, step, dir] = process.argv.slice(1), real = fs[step];
         fs[step] = (file, ...rest) => {
           if (!String(file).includes(${JSON.stringify(LOCK)})) return real(file, ...rest);
           if (when === "pendant") fs.closeSync(fs.openSync(file, "a"));
           if (when === "après") real(file, ...rest);
           die();
         };
         runtimeLock(dir);
         die();`,
        ...cut.split(" "),
        dir,
      ],
      { encoding: "utf8", env: { ...process.env, NODE_V8_COVERAGE: "" } },
    );
    assert.equal(child.stderr, "", cut);
    const release = runtimeLock(dir);
    assert.equal(read(dir).pid, process.pid, cut);
    release();
    assert.deepEqual(fs.readdirSync(dir), [".jobpilot.garde"], "aucun reste : " + cut);
  }
});

test("#35 : sur un disque sans liens, ou plein, le verrou est posé comme avant, ou rien ne reste", (t) => {
  const link = fs.linkSync,
    write = fs.writeFileSync;
  t.after(() => Object.assign(fs, { linkSync: link, writeFileSync: write }));
  const dir = folder(t),
    locks = (d) => fs.readdirSync(d).filter((f) => f.startsWith(LOCK));
  fs.linkSync = () => {
    throw Object.assign(Error("liens refusés"), { code: "EPERM" });
  };
  const release = runtimeLock(dir);
  assert.equal(read(dir).pid, process.pid);
  assert.deepEqual(locks(dir), [LOCK]);
  release();
  // Disque plein : le verrou d'une autre machine n'est pas effacé au passage.
  const other = JSON.stringify({ pid: 1, host: "autre-machine", id: "x" });
  fs.writeFileSync(path.join(dir, LOCK), other);
  fs.writeFileSync = (file, ...rest) => {
    if (!String(file).includes(LOCK)) return write(file, ...rest);
    fs.closeSync(fs.openSync(file, "wx"));
    throw Object.assign(Error("plein"), { code: "ENOSPC" });
  };
  assert.throws(() => runtimeLock(dir), { code: "ENOSPC" });
  assert.equal(fs.readFileSync(path.join(dir, LOCK), "utf8"), other);
  assert.deepEqual(locks(dir), [LOCK]);
});

test("#35 : une instance active garde son verrou, quoi que dise le fichier", { timeout: 60000 }, async (t) => {
  const dir = folder(t),
    active = await holder(t, dir);
  const saved = read(dir);
  refused(dir);
  // Même numéro que nous : deux conteneurs qui partagent le dossier ont chacun un processus 1.
  rewrite(dir, { pid: process.pid });
  refused(dir);
  // Numéro disparu, vu depuis un autre espace de processus.
  rewrite(dir, { pid: 2 ** 30 });
  refused(dir);
  // Horloge avancée d'un jour : le dernier battement paraît antérieur au démarrage du PC.
  rewrite(dir, { pid: saved.pid }, os.uptime() / 60 + 1440);
  refused(dir);
  // Fichier effacé à la main pendant que JobPilot tourne.
  fs.rmSync(path.join(dir, LOCK));
  refused(dir);
  assert.ok(!fs.existsSync(path.join(dir, LOCK)), "un refus ne laisse pas de verrou");
  await active.stop();
  runtimeLock(dir)();
});

test("#35 : huit démarrages simultanés sur un verrou résiduel, un seul gagne", { timeout: 90000 }, async (t) => {
  const dir = folder(t);
  for (let round = 0; round < 3; round++) {
    const old = await holder(t, dir);
    await old.kill();
    rewrite(dir, { pid: process.ppid });
    const all = await Promise.all(Array.from({ length: 8 }, () => holder(t, dir)));
    assert.deepEqual(all.map((x) => x.answer).sort(), ["pris", ...Array(7).fill("refusé")]);
    await all.find((x) => x.answer === "pris").stop();
    assert.deepEqual(
      fs.readdirSync(dir).filter((n) => n.startsWith(LOCK)),
      [],
      "aucun reste",
    );
  }
});

test(
  "#35 : sans preuve du système, les anciennes règles restent, et un doute vaut refus",
  { timeout: 60000 },
  async (t) => {
    // Disque sans verrou système (certains partages réseau).
    const plain = folder(t),
      none = () => null;
    runtimeLock(plain, { guard: none })();
    fs.writeFileSync(path.join(plain, LOCK), JSON.stringify({ pid: process.ppid, host: os.hostname(), id: "x" }));
    assert.throws(() => runtimeLock(plain, { guard: none }), { code: "EEXIST" });
    // Garde effacée ou dossier recopié : la garde libre ne prouve plus rien, le numéro vivant suffit à refuser.
    const dir = folder(t),
      active = await holder(t, dir);
    const copy = folder(t);
    fs.writeFileSync(path.join(copy, LOCK), JSON.stringify({ ...read(dir), pid: process.ppid }));
    refused(copy);
    await active.stop();
    // Verrou d'une version d'avant cette correction : numéro vivant, refus et message clair, comme avant.
    fs.writeFileSync(path.join(dir, LOCK), JSON.stringify({ pid: process.ppid, host: os.hostname(), id: "x" }));
    refused(dir);
  },
);

test(
  "#35 : vrai serveur coupé net, numéro réattribué : il redémarre, données intactes",
  { timeout: 120000 },
  async (t) => {
    const { dir, start } = workspace(t, "jp-reprise-");
    let server = await start();
    const add = async (n) => {
      const body = { title: "Offre fictive " + n, company: "Société " + n, category: "Autres métiers" };
      const answer = await server.call("POST", "/api/jobs", { body });
      assert.ok(answer.status < 300, answer.text);
    };
    for (let round = 1; round <= 3; round++) {
      await add(round);
      await server.kill();
      rewrite(dir, { pid: process.ppid });
      server = await start();
      assert.equal((await server.call("GET", "/api/bootstrap")).data.jobs.length, round);
    }
    const second = await start().then(
      () => "démarré",
      () => "refusé",
    );
    assert.equal(second, "refusé", "deuxième instance sur les mêmes données");
    await add(4);
    await server.kill();
    const db = openData(dir);
    assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check, "ok");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM jobs").get().n, 4);
    db.close();
  },
);

test(
  "JP-125 : une sauvegarde interrompue ne laisse jamais un fichier qui en a l'air",
  { timeout: 90000 },
  async (t) => {
    const { dir, start } = workspace(t, "jp-coupee-");
    await (await start()).stop();
    const out = folder(t),
      file = path.join(out, "essai.backup");
    // Le support se remplit au milieu de l'écriture : l'erreur du système, provoquée au même endroit.
    const full = path.join(out, "plein.mjs");
    fs.writeFileSync(
      full,
      `import fs from "node:fs"; import { syncBuiltinESMExports } from "node:module";
     const stop = () => { throw Object.assign(Error("ENOSPC: no space left on device, write"), { code: "ENOSPC" }); };
     const open = fs.openSync, part = fs.writeSync, watched = new Set();
     fs.openSync = (target, ...rest) => {
       const fd = open(target, ...rest);
       if (String(target).includes("essai.backup")) watched.add(fd);
       return fd;
     };
     fs.writeSync = (fd, data, ...rest) => {
       if (!watched.has(fd)) return part(fd, data, ...rest);
       part(fd, data.subarray(0, 100)); stop();
     };
     const write = fs.writeFileSync;
     fs.writeFileSync = (target, data, options) => {
       if (!String(target).includes("essai.backup")) return write(target, data, options);
       write(target, data.subarray(0, 100), options); stop();
     };
     syncBuiltinESMExports();`,
    );
    const run = (command, ...node) =>
      spawnSync(process.execPath, [...node, "scripts/maintenance.mjs", command, file], {
        cwd: path.join(import.meta.dirname, ".."),
        env: { ...process.env, JOBPILOT_DATA: dir, JOBPILOT_BACKUP_PASSWORD: "phrase fictive 01" },
        encoding: "utf8",
      });
    const failed = run("backup", "--import", pathToFileURL(full).href);
    assert.equal(failed.status, 1, failed.stdout);
    assert.match(failed.stderr, /ENOSPC|plein/);
    assert.deepEqual(fs.readdirSync(out), ["plein.mjs"], "aucun reste sur le support");
    assert.ok(!fs.existsSync(path.join(dir, "last-backup.json")), "aucune date de sauvegarde annoncée");
    for (const command of ["backup", "preview", "drill"]) {
      const done = run(command);
      assert.equal(done.status, 0, command + " : " + done.stderr);
    }
    const kept = fs.readFileSync(file);
    assert.match(run("backup").stderr, /existe déjà/);
    assert.ok(fs.readFileSync(file).equals(kept), "une sauvegarde existante n'est jamais remplacée");
  },
);
