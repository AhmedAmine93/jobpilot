// Mise à jour locale (JP-301). Aucun téléchargement : l'archive signée est un fichier que l'utilisateur a choisi.
//   node scripts/update-local.mjs install <archive.zip> <sauvegarde>   JobPilot arrêté
//   node scripts/update-local.mjs rollback                             revient à la version d'avant
//   node scripts/update-local.mjs prepare <sauvegarde>                 sauvegarde seule, avant une mise à jour manuelle
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { RELEASE_KEYS } from "../lib/release-keys.mjs";
import { assertUpgrade, verifyRelease } from "../lib/release.mjs";
import { runtimeLock } from "../lib/runtime-lock.mjs";
import { SCHEMA_VERSION } from "../server/storage/schema.mjs";
import { apply, readState, undo, WORK, writeState } from "./update-swap.mjs";

const ROOT = path.dirname(import.meta.dirname);
const versionOf = (root) => JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
const dataOf = (root) => path.resolve(process.env.JOBPILOT_DATA || path.join(root, "runtime"));

function maintenance(root, ...args) {
  const r = spawnSync(process.execPath, [path.join(root, "scripts/maintenance.mjs"), ...args], {
    encoding: "utf8",
    env: { ...process.env, JOBPILOT_DATA: dataOf(root) },
  });
  if (r.status !== 0) throw Error((r.stderr || r.stdout).trim().replace(/^Maintenance refusée : /, ""));
  return r.stdout.trim();
}
/** La version démarre-t-elle vraiment ? En démonstration, sur des données fictives, jamais sur celles de l'utilisateur. */
export async function tryStart(root, version) {
  const probe = net.createServer().listen(0, "127.0.0.1");
  await new Promise((resolve) => probe.once("listening", resolve));
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  const { JOBPILOT_DATA, JOBPILOT_MOBILE, JOBPILOT_METRICS, ...env } = process.env;
  const child = spawn(process.execPath, ["server.mjs", "--demo"], {
    cwd: root,
    env: { ...env, PORT: String(port), JOBPILOT_LOG: "off" },
    stdio: "ignore",
  });
  const exited = new Promise((resolve) => child.once("exit", resolve));
  try {
    const url = "http://localhost:" + port;
    for (let i = 0; i < 100 && child.exitCode === null; i++) {
      try {
        const health = await fetch(url + "/healthz", { signal: AbortSignal.timeout(2000) });
        const boot = await (await fetch(url + "/api/bootstrap", { signal: AbortSignal.timeout(5000) })).json();
        if (health.ok && boot.version === version) return;
        throw Object.assign(Error("La version " + version + " démarre mais ne répond pas comme prévu."), {
          final: true,
        });
      } catch (e) {
        if (e.final) throw e;
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
    }
    throw Error("La version " + version + " ne démarre pas sur ce PC.");
  } finally {
    child.kill();
    await exited;
  }
}

export async function install(archive, backup, { root = ROOT, keys = RELEASE_KEYS, say = console.log } = {}) {
  if (!archive || !backup)
    throw Error("Indique l’archive signée, puis un fichier de sauvegarde hors du dossier de données.");
  if (fs.existsSync(path.join(root, ".git"))) throw Error("Dossier de développement Git : mets-le à jour avec Git.");
  if (readState(root)?.phase === "swap")
    throw Error("Une mise à jour a été coupée. Répare d’abord : node " + WORK + "/recover.mjs");
  const from = versionOf(root),
    { manifest, files } = verifyRelease(fs.readFileSync(path.resolve(archive)), keys);
  assertUpgrade(manifest, { version: from, schemaVersion: SCHEMA_VERSION });
  say("Archive authentique : version " + manifest.version + ", " + files.size + " fichiers.");
  // Une installation sans données n'a rien à sauvegarder.
  const data = dataOf(root),
    hasData = ["jobpilot.sqlite", "jobpilot.base"].some((n) => fs.existsSync(path.join(data, n)));
  if (hasData) {
    say(maintenance(root, "backup", path.resolve(backup)));
    maintenance(root, "preview", path.resolve(backup));
    say("Sauvegarde relue et vérifiée.");
  }
  fs.mkdirSync(data, { recursive: true, mode: 0o700 });
  const unlock = runtimeLock(data),
    work = path.join(root, WORK);
  try {
    fs.rmSync(work, { recursive: true, force: true });
    for (const [name, bytes] of files) {
      const target = path.join(work, "next", name);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, bytes);
    }
    await tryStart(path.join(work, "next"), manifest.version);
    say("Essai à part réussi.");
    const next = [...new Set([...files.keys()].map((n) => n.split("/")[0]))],
      installed = readInstalled(root),
      entries = [...new Set([...next, ...installed])].sort();
    fs.writeFileSync(
      path.join(work, "next", "RELEASE.json"),
      JSON.stringify({ version: manifest.version, entries: next }),
    );
    fs.copyFileSync(path.join(import.meta.dirname, "update-swap.mjs"), path.join(work, "recover.mjs"));
    writeState(root, {
      phase: "ready",
      from,
      to: manifest.version,
      schemaFrom: SCHEMA_VERSION,
      schemaTo: manifest.schemaVersion,
      entries: [...entries, "RELEASE.json"],
      // Présentes avant, absentes de la nouvelle version.
      dropped: entries.filter((n) => !next.includes(n)),
      backup: hasData ? path.resolve(backup) : null,
    });
    try {
      apply(root);
      await tryStart(root, manifest.version);
    } catch (e) {
      undo(root);
      throw Error(e.message + " La version " + from + " a été remise en place.");
    }
    say(
      "Version " +
        manifest.version +
        " installée. Pour revenir à " +
        from +
        " : node scripts/update-local.mjs rollback",
    );
  } catch (e) {
    if (readState(root)?.phase !== "swap" && readState(root)?.phase !== "installed")
      fs.rmSync(work, { recursive: true, force: true });
    throw e;
  } finally {
    unlock();
  }
  return manifest.version;
}
function readInstalled(root) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, "RELEASE.json"), "utf8")).entries;
  } catch {
    return [];
  }
}
export function rollback({ root = ROOT, say = console.log } = {}) {
  const state = readState(root);
  if (!state) throw Error("Aucune version précédente gardée.");
  // La base passée au nouveau schéma ne s'ouvre plus avec l'ancienne version : sa copie d'avant est remise d'abord.
  if (state.schemaTo > state.schemaFrom && fs.existsSync(path.join(dataOf(root), "avant-migration")))
    say(maintenance(root, "undo-update"));
  const unlock = runtimeLock(dataOf(root));
  try {
    undo(root);
  } finally {
    unlock();
  }
  say("Version " + state.from + " remise en place." + (state.backup ? " Sauvegarde : " + state.backup : ""));
  return state.from;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === import.meta.filename) {
  const [command, ...args] = process.argv.slice(2);
  try {
    if (command === "install") await install(...args);
    else if (command === "rollback") rollback();
    else {
      const file = command === "prepare" ? args[0] : command;
      if (!file) throw Error("Commandes : install <archive> <sauvegarde> / rollback / prepare <sauvegarde>.");
      console.log(maintenance(ROOT, "backup", path.resolve(file)));
      console.log("Garde JOBPILOT_DATA inchangé et installe la nouvelle version dans un dossier séparé.");
    }
  } catch (e) {
    console.error("Mise à jour refusée : " + e.message);
    process.exitCode = 1;
  }
}
