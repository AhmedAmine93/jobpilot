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

// CR-05 : quatre disques possibles, avec ou sans verrou du système, avec ou sans liens physiques.
const DISKS = [
  { guard: true, links: true },
  { guard: true, links: false },
  { guard: false, links: true },
  { guard: false, links: false },
];
const named = (d) => (d.guard ? "avec" : "sans") + " garde, " + (d.links ? "avec" : "sans") + " liens";
/**
 * Un processus qui meurt net pendant la énième écriture ou pose du verrou. `pendant` : fichier créé, encore vide.
 * Rend `false` quand il n'y a plus de énième appel : tous les instants ont été essayés.
 */
function cutDuring(dir, disk, when, nth) {
  const child = spawnSync(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import fs from "node:fs";
       import { runtimeLock } from ${JSON.stringify(MODULE)};
       const [dir, when, nth, guard, links] = process.argv.slice(1);
       if (links === "false") fs.linkSync = () => { throw Object.assign(Error("liens refusés"), { code: "EPERM" }); };
       let calls = 0;
       for (const step of ["writeFileSync", "linkSync", "renameSync"]) {
         const real = fs[step];
         fs[step] = (file, ...rest) => {
           const mine = String(file).includes(${JSON.stringify(LOCK)}) && ++calls === Number(nth);
           if (mine && when === "pendant" && step === "writeFileSync") fs.closeSync(fs.openSync(file, "wx"));
           if (mine && when === "après") real(file, ...rest);
           if (mine) process.kill(process.pid, "SIGKILL");
           return real(file, ...rest);
         };
       }
       runtimeLock(dir, guard === "false" ? { guard: () => null } : {});
       console.log("posé");
       process.kill(process.pid, "SIGKILL");`,
      dir,
      when,
      String(nth),
      String(disk.guard),
      String(disk.links),
    ],
    { encoding: "utf8", env: { ...process.env, NODE_V8_COVERAGE: "" } },
  );
  assert.equal(child.stderr, "", named(disk));
  return !child.stdout.includes("posé");
}
const without = (disk) => (disk.guard ? {} : { guard: () => null });
const locks = (dir) => fs.readdirSync(dir).filter((f) => f.startsWith(LOCK));

test("CR-05, JP-166 : coupée à chaque instant de la pose du verrou, l'application redémarre aussitôt", (t) => {
  const link = fs.linkSync;
  t.after(() => (fs.linkSync = link));
  for (const disk of DISKS) {
    let cuts = 0;
    fs.linkSync = disk.links
      ? link
      : () => {
          throw Object.assign(Error("liens refusés"), { code: "EPERM" });
        };
    // « déjà coupée » : une préparation vide, laissée par une première coupure, est encore là.
    for (const [when, again] of ["avant", "pendant", "après"].flatMap((w) => [
      [w, false],
      [w, true],
    ]))
      for (let nth = 1; ; nth++) {
        const dir = folder(t),
          moment = [named(disk), when, nth, again ? "déjà coupée" : ""].join(", ");
        if (again) fs.writeFileSync(path.join(dir, LOCK + ".0.nouveau"), "");
        if (!cutDuring(dir, disk, when, nth)) break;
        cuts++;
        let release;
        assert.doesNotThrow(() => (release = runtimeLock(dir, without(disk))), moment);
        assert.equal(read(dir).pid, process.pid, moment);
        assert.deepEqual(locks(dir), [LOCK], "aucun reste : " + moment);
        release();
        assert.deepEqual(locks(dir), [], "rendu : " + moment);
      }
    assert.ok(cuts >= 4, named(disk) + " : " + cuts + " coupures");
  }
});

test("CR-05 : un verrou vide sans preuve de coupure, ou préparé par un processus vivant, reste refusé", (t) => {
  for (const disk of DISKS) {
    const dir = folder(t),
      file = path.join(dir, LOCK),
      closed = () => assert.throws(() => runtimeLock(dir, without(disk)), { code: "EEXIST" }, named(disk)),
      draft = (name, value) => fs.writeFileSync(file + "." + name + ".nouveau", JSON.stringify(value));
    fs.writeFileSync(file, "");
    closed();
    assert.equal(fs.readFileSync(file, "utf8"), "", "un doute n'efface rien");
    // Un autre processus, bien vivant, est en train de le remplir.
    draft("a", { pid: process.ppid, host: os.hostname(), id: "x" });
    closed();
    // Le même reste d'une coupure à côté ne donne pas le droit de lui prendre.
    draft("b", { pid: spawnSync(process.execPath, ["-e", "0"]).pid, host: os.hostname(), id: "y" });
    closed();
    // Préparé par une autre machine : rien ne dit d'ici qu'elle est arrêtée.
    fs.rmSync(file + ".a.nouveau");
    draft("b", { pid: 1, host: "autre-machine", id: "z" });
    closed();
    assert.equal(fs.readFileSync(file, "utf8"), "");
  }
});

test("#35 : sur un disque sans liens, ou plein, le verrou est posé comme avant, ou rien ne reste", (t) => {
  const link = fs.linkSync,
    write = fs.writeFileSync;
  t.after(() => Object.assign(fs, { linkSync: link, writeFileSync: write }));
  const dir = folder(t);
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
