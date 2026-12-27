// Fichiers venus d'ailleurs : ouverts dans un processus à part, sans réseau, sans accès à tes données.
//  - nos analyseurs (Word, Excel, CSV…) : Node avec son modèle de permissions, plus l'isolation du système ;
//  - les outils externes (Poppler, Tesseract) : seulement si le système coupe le réseau ET confine le disque, sinon refus.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const READABLE = ["lib", "public"].map((dir) => path.join(ROOT, dir));
const WORKER = path.join(ROOT, "lib", "isolated", "documents.mjs");
const refuse = (message, status = 400) => {
  throw Object.assign(Error(message), { status });
};
const nodeHome = path.dirname(path.dirname(fs.realpathSync(process.execPath)));
const profile = (work) => {
  const q = (p) => '(subpath "' + fs.realpathSync(p).replaceAll('"', "") + '")';
  return (
    "(version 1)(allow default)(deny network*)(deny process-info*)(allow process-info* (target self))" +
    '(deny file-write*)(allow file-write* (literal "/dev/null")' +
    q(work) +
    ')(deny file-read-data (subpath "/Users") (subpath "/Volumes") (subpath "/private/var/folders"))' +
    "(allow file-read-data " +
    [work, nodeHome, ...READABLE].map(q).join(" ") +
    ")"
  );
};
// Chaque mode s'essaie vraiment avant d'être retenu : certains Linux interdisent les espaces de noms.
const MODES = [
  {
    id: "bubblewrap",
    platform: "linux",
    label: "Réseau coupé, disque limité au document (bubblewrap)",
    files: true,
    wrap: (command, args, work) => [
      "bwrap",
      [
        ..."--unshare-all --die-with-parent --new-session --clearenv --cap-drop ALL --proc /proc --dev /dev --tmpfs /tmp".split(
          " ",
        ),
        ...["/usr", "/bin", "/lib", "/lib64", "/etc/ld.so.cache", "/etc/alternatives", "/etc/fonts"].flatMap((p) => [
          "--ro-bind-try",
          p,
          p,
        ]),
        ...[nodeHome, ...READABLE].flatMap((p) => ["--ro-bind", p, p]),
        ...[
          "--remount-ro",
          "/",
          "--bind",
          work,
          work,
          "--chdir",
          work,
          "--setenv",
          "PATH",
          "/usr/local/bin:/usr/bin:/bin",
          "--",
        ],
        command,
        ...args,
      ],
    ],
  },
  {
    id: "unshare",
    platform: "linux",
    label: "Réseau coupé (espaces de noms Linux), disque protégé pour nos analyseurs seulement",
    files: false,
    wrap: (command, args) => [
      "unshare",
      [..."--user --map-root-user --net --ipc --pid --fork --kill-child --".split(" "), command, ...args],
    ],
  },
  {
    id: "sandbox-exec",
    platform: "darwin",
    label: "Réseau coupé, disque limité au document (macOS)",
    files: true,
    wrap: (command, args, work) => ["sandbox-exec", ["-p", profile(work), command, ...args]],
  },
];
const cleanEnv = () => ({
  PATH: process.env.PATH || "",
  LANG: "C.UTF-8",
  ...(process.platform === "win32"
    ? { SystemRoot: process.env.SystemRoot || "", TEMP: os.tmpdir(), TMP: os.tmpdir() }
    : {}),
});
// Sous Linux, le document de passage reste en mémoire vive quand c'est possible.
function workspace() {
  const base = process.platform === "linux" && fs.existsSync("/dev/shm") ? "/dev/shm" : os.tmpdir();
  try {
    return fs.mkdtempSync(path.join(base, "jp-doc-"));
  } catch {
    return fs.mkdtempSync(path.join(os.tmpdir(), "jp-doc-"));
  }
}

/**
 * Au démarrage : efface les dossiers de passage laissés par un arrêt brutal. Un quart d'heure dépasse le plus long
 * traitement, et le propriétaire est vérifié : le dossier d'une autre instance ou d'un autre compte reste en place.
 */
export function sweepWorkspaces({ now = Date.now(), minutes = 15, roots = ["/dev/shm", os.tmpdir()] } = {}) {
  let swept = 0;
  for (const root of new Set(roots.filter((dir) => fs.existsSync(dir))))
    for (const name of fs.readdirSync(root).filter((n) => /^jp-(doc|controle)-\w{6}$/.test(n)))
      try {
        const dir = path.join(root, name),
          stat = fs.lstatSync(dir);
        if (!stat.isDirectory() || now - stat.mtimeMs < minutes * 60000) continue;
        if (process.getuid && stat.uid !== process.getuid()) continue;
        erase(dir);
        swept++;
      } catch {}
  return swept;
}

let known;
export function isolation() {
  if (known) return known;
  const work = workspace();
  try {
    const mode = MODES.filter((m) => m.platform === process.platform).find((m) => {
      const [command, args] = m.wrap(process.execPath, ["-e", "0"], work);
      return spawnSync(command, args, { env: cleanEnv(), timeout: 10000, stdio: "ignore" }).status === 0;
    });
    known = mode
      ? { id: mode.id, label: mode.label, network: true, files: mode.files, wrap: mode.wrap }
      : {
          id: "node",
          label: "Permissions Node seulement : outils externes non isolés par le système",
          network: false,
          files: false,
          wrap: (command, args) => [command, args],
        };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
  return known;
}
export const isolationStatus = () => {
  const { id, label, network, files } = isolation();
  return { id, label, network, files };
};
const hasPrlimit = process.platform === "linux" && fs.existsSync("/usr/bin/prlimit");

// Un antivirus peut tenir un fichier un instant : on réessaie avant d'abandonner.
const erase = (dir) => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });

function launch(command, args, { work, input, timeout, maxOutput, limits = false }) {
  const [program, wrapped] = isolation().wrap(command, args, work);
  // Mémoire, temps processeur et taille des fichiers bornés pour les outils externes sous Linux.
  const [first, rest] =
    limits && hasPrlimit
      ? ["/usr/bin/prlimit", ["--as=1610612736", "--cpu=30", "--fsize=33554432", "--core=0", program, ...wrapped]]
      : [program, wrapped];
  return new Promise((resolve, reject) => {
    const child = spawn(first, rest, {
      cwd: work,
      env: cleanEnv(),
      shell: false,
      windowsHide: true,
      stdio: ["pipe", "pipe", "ignore"],
    });
    const chunks = [];
    let size = 0,
      done = false;
    const finish = (error, value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (!error) return resolve(value);
      // Le programme doit avoir disparu avant qu'on efface son dossier : Windows refuse sinon.
      if (!child.pid || child.exitCode !== null || child.signalCode !== null) return reject(error);
      child.once("exit", () => reject(error));
      child.kill("SIGKILL");
    };
    const timer = setTimeout(() => finish(Error("Le délai d’analyse du document est dépassé.")), timeout);
    child.stdout.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxOutput) finish(Error("Le document contient trop de texte."));
      else chunks.push(chunk);
    });
    child.stdin.on("error", () => {});
    child.on("error", (error) => finish(error));
    child.on("close", (code) => finish(null, { code, output: Buffer.concat(chunks) }));
    child.stdin.end(input);
  });
}

/**
 * Outil externe sur un fichier. Le dossier de travail est créé pour lui, puis détruit. Sans confinement complet, il
 * n'est pas lancé : `strict: false` vient d'un choix explicite de l'utilisateur, jamais d'un oubli de l'appelant.
 */
export async function runTools(bytes, name, steps, { timeout = 25000, maxOutput = 500000, strict = true } = {}) {
  if (strict !== false && !(isolation().network && isolation().files))
    throw Object.assign(Error("Ce système n’isole pas les outils externes : lecture refusée."), {
      status: 409,
      code: "NOT_ISOLATED",
    });
  const work = workspace(),
    file = path.join(work, name);
  try {
    fs.writeFileSync(file, bytes, { mode: 0o600 });
    let last;
    for (const [command, args] of steps(file, work)) {
      const tool = locate(command);
      if (!tool) throw Object.assign(Error("Outil absent."), { code: "ENOENT" });
      last = await launch(tool, args, { work, timeout, maxOutput, limits: true });
      if (last.code !== 0) throw Error("Extraction impossible : document illisible, protégé ou non pris en charge.");
    }
    return last.output.toString("utf8");
  } finally {
    erase(work);
  }
}
/** Chemin complet de l'outil : le même que celui du terminal de l'utilisateur, quel que soit l'environnement isolé. */
function locate(command) {
  if (path.isAbsolute(command)) return fs.existsSync(command) ? command : null;
  for (const dir of (process.env.PATH || "").split(path.delimiter).filter(Boolean))
    for (const name of process.platform === "win32" ? [command + ".exe", command] : [command])
      if (fs.existsSync(path.join(dir, name))) return path.join(dir, name);
  return null;
}

/** Options d'un Node qui ne peut lire que notre code d'analyse : ni écrire, ni lancer un programme, ni charger un module natif. */
export const isolatedNode = (script, readable = READABLE) => [
  "--permission",
  ...readable.map((dir) => "--allow-fs-read=" + dir + path.sep + "*"),
  "--disallow-code-generation-from-strings",
  "--max-old-space-size=256",
  "--no-warnings",
  script,
];
/** Nos propres analyseurs, dans un Node qui ne peut lire que leur code : ni disque, ni programme, ni réseau. */
export async function parseIsolated(task, bytes, options = {}, { timeout = 15000 } = {}) {
  const work = workspace();
  const args = isolatedNode(WORKER);
  let result;
  try {
    const header = Buffer.from(JSON.stringify({ task, options }) + "\n");
    result = await launch(process.execPath, args, {
      work,
      input: Buffer.concat([header, bytes]),
      timeout,
      maxOutput: 16 * 1024 * 1024,
    });
  } finally {
    erase(work);
  }
  let answer;
  try {
    answer = JSON.parse(result.output.toString("utf8"));
  } catch {
    refuse("Document illisible ou trop lourd : l’analyse a été arrêtée.");
  }
  if (answer.error) refuse(answer.error, answer.status);
  return answer.value;
}
