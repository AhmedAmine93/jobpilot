// Installation neuve (JPC-016) : fabrique l'archive de version, l'installe dans un dossier vide au nom difficile, avec un
// compte sans outil de développement ni réseau, puis vérifie l'usage, le redémarrage, la sauvegarde et la désinstallation.
// Clé de signature éphémère : elle ne quitte pas la mémoire et ne vaut rien ailleurs.
// Prérequis : npm run desktop:build. Ne remplace pas l'essai sur un PC neuf.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash, generateKeyPairSync } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { buildRelease, verifyRelease } from "../lib/release.mjs";
import { SCHEMA_VERSION } from "../server/storage/schema.mjs";
import { collect } from "./release.mjs";

const root = path.dirname(import.meta.dirname);
const work = fs.mkdtempSync(path.join(os.tmpdir(), "jp-installation-"));
const home = path.join(work, "compte né (été)");
const download = path.join(work, "téléchargement");
const windows = process.platform === "win32";
const install = windows ? path.join(home, "AppData", "JobPilot") : path.join(home, ".local/share/jobpilot");
const step = (name) => console.log("ok    " + name);
// Ce que voit un compte neuf : son dossier, Node, et aucun réglage hérité de cette session.
const env = {
  HOME: home,
  USERPROFILE: home,
  APPDATA: path.join(home, "AppData"),
  LOCALAPPDATA: path.join(home, "AppData"),
  TMPDIR: work,
  TEMP: work,
  TMP: work,
  PATH: [path.dirname(process.execPath), ...(windows ? [] : ["/usr/bin", "/bin"])].join(path.delimiter),
  ...Object.fromEntries(
    ["SystemRoot", "ComSpec", "PATHEXT", "windir"].flatMap((k) => (process.env[k] ? [[k, process.env[k]]] : [])),
  ),
  NODE_OPTIONS: "--import=" + pathToFileURL(path.join(root, "scripts/ci-network-guard.mjs")).href,
  JOBPILOT_ANTIVIRUS: "0",
  JOBPILOT_BACKUP_PASSWORD: "phrase-fictive-de-test",
};
let child;
try {
  assert.ok(
    fs.existsSync(path.join(root, "desktop-ui/dist/browser/index.html")),
    "Lance d'abord npm run desktop:build.",
  );
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const { version } = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  const make = () =>
    buildRelease(collect(root), {
      version,
      commit: "0".repeat(40),
      schemaVersion: SCHEMA_VERSION,
      privateKey: privateKey.export({ type: "pkcs8", format: "pem" }),
      now: new Date("2026-01-01T00:00:00Z"),
    });
  const zip = make();
  const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
  assert.equal(digest(make()), digest(zip));
  step("archive fabriquée deux fois, identique à l'octet près : " + Math.round(zip.length / 1024) + " Kio");

  const { files, manifest } = verifyRelease(zip, [publicKey.export({ type: "spki", format: "pem" })]);
  for (const [name, bytes] of [...files, ["RELEASE.json", JSON.stringify(manifest)]]) {
    const file = path.join(download, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes);
  }
  // Le script d'installation du compte, comme le ferait un utilisateur.
  fs.mkdirSync(path.join(home, "AppData"), { recursive: true });
  const installer = () =>
    windows
      ? spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "scripts\\install-user.ps1"], {
          cwd: download,
          env: {
            ...env,
            PATH: env.PATH + ";" + path.join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0"),
          },
          encoding: "utf8",
        })
      : spawnSync("sh", ["scripts/install-user.sh"], { cwd: download, env, encoding: "utf8" });
  const installed = installer();
  assert.equal(installed.status, 0, installed.stdout + installed.stderr);
  assert.notEqual(installer().status, 0, "jamais d'écrasement");
  fs.rmSync(download, { recursive: true });
  assert.ok(!fs.existsSync(path.join(install, "node_modules")) && !fs.existsSync(path.join(install, ".git")));
  assert.ok(![...files.keys()].some((name) => /^(?:runtime|tests|infra|missions)/.test(name)), "ni données, ni essais");
  step(files.size + " fichiers signés, installés dans un compte avec espaces, accents et parenthèses");

  const probe = net.createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  env.PORT = String(port);
  const origin = "http://localhost:" + port;
  const run = (...args) => spawnSync(process.execPath, args, { cwd: install, env, encoding: "utf8" });
  const doctor = run("scripts/doctor.mjs");
  assert.equal(doctor.status, 0, doctor.stdout + doctor.stderr);
  step("diagnostic sans erreur");

  let csrf = "";
  const start = async () => {
    const at = Date.now();
    child = spawn(process.execPath, ["server.mjs"], { cwd: install, env, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => (output += chunk));
    await Promise.race([
      once(child.stdout, "data"),
      once(child, "exit").then(() => Promise.reject(Error("Démarrage refusé : " + output))),
    ]);
    const boot = await (await fetch(origin + "/api/bootstrap")).json();
    csrf = boot.csrf;
    return { boot, ms: Date.now() - at };
  };
  const stop = async () => {
    const gone = once(child, "exit");
    child.kill();
    await gone;
    child = null;
  };
  const post = (url, body) =>
    fetch(origin + url, {
      method: "POST",
      headers: { Origin: origin, "X-Jobpilot-CSRF": csrf, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  const first = await start();
  assert.equal(first.boot.jobs.length, 0, "aucune donnée livrée avec le programme");
  const page = await (await fetch(origin + "/app/")).text();
  const scripts = [...page.matchAll(/src="([^"]+\.js)"/g)].map((m) => m[1]);
  assert.ok(scripts.length, "interface Angular servie");
  for (const src of scripts) assert.equal((await fetch(new URL(src, origin + "/app/"))).status, 200, src);
  assert.equal((await fetch(origin + "/")).status, 200, "ancienne interface servie");
  step("premier démarrage en " + first.ms + " ms, les deux interfaces répondent");

  const runtime = path.join(install, "runtime");
  assert.ok(!fs.readdirSync(runtime).some((name) => /\.sqlite$/.test(name)), "aucune base en clair");
  const leaked = await post("/api/protection/password", { password: "password123" });
  assert.equal(leaked.status, 400, "la liste des mots de passe divulgués est bien livrée");
  const added = await post("/api/jobs", {
    title: "Offre fictive",
    company: "Société fictive",
    category: "Bases de données",
  });
  assert.equal(added.status, 201, await added.clone().text());
  await stop();
  const second = await start();
  assert.deepEqual(
    second.boot.jobs.map((j) => j.title),
    ["Offre fictive"],
  );
  await stop();
  step("installation chiffrée, mot de passe divulgué refusé, offre retrouvée après redémarrage");

  const backup = path.join(work, "avant.backup");
  for (const command of ["backup", "drill"]) {
    const r = run("scripts/maintenance.mjs", command, backup);
    assert.equal(r.status, 0, command + " : " + r.stdout + r.stderr);
  }
  step("sauvegarde chiffrée, puis exercice de restauration");

  const outside = fs.readdirSync(home, { recursive: true, withFileTypes: true }).filter((e) => {
    const inside = path.relative(install, path.join(e.parentPath, e.name));
    return e.isFile() && inside.startsWith("..");
  });
  assert.deepEqual(outside, [], "rien n'est écrit hors du dossier de JobPilot");
  fs.rmSync(install, { recursive: true, maxRetries: 5, retryDelay: 200 });
  assert.ok(!fs.existsSync(install));
  step("rien écrit hors du dossier ; désinstaller, c'est l'effacer");
  console.log(
    "Installation neuve réussie sur " + process.platform + " " + process.arch + ", Node " + process.version + ".",
  );
} finally {
  if (child) {
    child.kill();
    await once(child, "exit");
  }
  fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
