// Modules facultatifs, installés ensemble. npm efface ce qu'il ne connaît pas : ajouter un module redemande donc aussi
// ceux qui sont déjà là. Versions lues dans optional-deps/package.json.
// Usage : npm run setup -- browser mail qr push voice    (--chromium : navigateur de JobPilot même si Chrome ou Edge existe)
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { packInstalled, recommendedHearing, VOICE_PACKS } from "../lib/voice-packs.mjs";
import { voiceFolder } from "../server/voice-folder.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const GROUPS = {
  browser: ["playwright"],
  mail: ["imapflow", "mailparser", "nodemailer"],
  qr: ["qrcode"],
  push: ["web-push"],
  voice: ["sherpa-onnx-node"],
};
/** Modules à demander à npm : les groupes voulus, plus ceux déjà présents. */
export function modulesFor(groups, { versions, present }) {
  const unknown = groups.filter((g) => !Object.hasOwn(GROUPS, g));
  if (unknown.length || !groups.length) throw Error("Choisis parmi : " + Object.keys(GROUPS).join(", ") + ".");
  const wanted = new Set([...groups.flatMap((g) => GROUPS[g]), ...Object.keys(versions).filter(present)]);
  return [...wanted].sort().map((name) => name + "@" + versions[name]);
}
/** Une coupure se réessaie ; un refus du serveur ou un fichier modifié arrête tout de suite. */
export async function download(pack, dir, { fetcher = fetch, log = console.log, wait = sleep } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, pack.folder + ".tar.bz2"),
    part = file + ".part";
  log("Téléchargement : " + pack.label + " (" + Math.round(pack.bytes / 1e6) + " Mo), licence " + pack.licence);
  try {
    for (let attempt = 1; ; attempt++)
      try {
        await fetchTo(part, pack, fetcher, log);
        break;
      } catch (e) {
        if (e.final) throw e;
        if (attempt === 4)
          throw Error("Connexion coupée quatre fois de suite. Vérifie Internet, puis relance la même commande.");
        log("  Connexion coupée. Nouvel essai dans " + attempt * 5 + " secondes.");
        await wait(attempt * 5000);
      }
    fs.renameSync(part, file);
  } finally {
    fs.rmSync(part, { force: true });
  }
  return file;
}
const final = (message) => Object.assign(Error(message), { final: true });
async function fetchTo(part, pack, fetcher, log) {
  const res = await fetcher(pack.url);
  if (!res.ok) throw Object.assign(Error("Téléchargement refusé : HTTP " + res.status), { final: res.status < 500 });
  const hash = createHash("sha256"),
    out = fs.openSync(part, "w");
  let size = 0,
    shown = 0;
  try {
    for await (const chunk of res.body) {
      size += chunk.length;
      if (size > pack.bytes + 1024) throw final("Fichier plus gros que prévu : arrêt.");
      hash.update(chunk);
      for (let done = 0; done < chunk.length;) done += writeSome(out, chunk, done);
      const percent = Math.floor((size / pack.bytes) * 10);
      if (percent > shown) log("  " + (shown = percent) * 10 + " %");
    }
  } finally {
    fs.closeSync(out);
  }
  if (hash.digest("hex") !== pack.sha256)
    throw final("Empreinte inattendue pour " + pack.label + " : fichier supprimé, rien n’est installé.");
}
/** Disque plein, droit refusé : un nouvel essai n'y changerait rien. */
function writeSome(out, chunk, from) {
  try {
    const n = fs.writeSync(out, chunk, from);
    if (!n) throw Error("disque plein");
    return n;
  } catch (e) {
    throw final("Écriture impossible : " + e.message);
  }
}
const run = (command, args) => {
  // npm est un script sous Windows : sans interpréteur, il n'est pas trouvé. Les arguments sont tous fixes.
  const { status, error } = spawnSync(command, args, {
    cwd: root,
    stdio: "inherit",
    shell: process.platform === "win32" && command !== "tar",
  });
  if (error || status !== 0)
    throw Error(command + " a échoué" + (error ? " : " + error.message : " (code " + status + ")."));
};
async function voice() {
  const dir = voiceFolder(),
    hearing = recommendedHearing(os.totalmem() / 1073741824),
    chosen = process.argv.find((a) => a.startsWith("--modele="))?.split("=")[1] ?? hearing;
  const packs = VOICE_PACKS.filter((p) => p.kind === "say" || p.id === chosen);
  if (!packs.some((p) => p.kind === "hear"))
    throw Error(
      "Modèle inconnu. Choix : " +
        VOICE_PACKS.filter((p) => p.kind === "hear")
          .map((p) => p.id)
          .join(", "),
    );
  for (const pack of packs) {
    if (packInstalled(dir, pack)) {
      console.log("Déjà là : " + pack.label);
      continue;
    }
    const file = await download(pack, dir);
    // tar est fourni avec Windows, macOS et Linux. Celui de Windows 10 ne lit pas toujours ce format.
    try {
      run("tar", ["-xjf", file, "-C", dir]);
    } catch (e) {
      if (process.platform !== "win32") throw e;
      throw Error("Ton Windows ne sait pas ouvrir cette archive. Ouvre-la avec 7-Zip dans " + dir + ", puis relance.");
    }
    fs.rmSync(file, { force: true });
    if (!packInstalled(dir, pack)) throw Error("Archive incomplète : " + pack.label);
    console.log("Installé : " + pack.label);
  }
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const groups = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  try {
    const { dependencies: versions } = JSON.parse(
      fs.readFileSync(path.join(root, "optional-deps/package.json"), "utf8"),
    );
    const modules = modulesFor(groups, {
      versions,
      present: (name) => fs.existsSync(path.join(root, "node_modules", name, "package.json")),
    });
    console.log("Modules : " + modules.join(", "));
    run("npm", ["install", "--no-save", "--package-lock=false", "--ignore-scripts", ...modules]);
    if (groups.includes("browser")) {
      const { detectEngines } = await import("../lib/browser-service.mjs");
      const ready = detectEngines().find((e) => e.installed);
      if (ready && !process.argv.includes("--chromium"))
        console.log("Navigateur utilisé : " + ready.label + ". Aucun autre à télécharger.");
      else run("npx", ["playwright", "install", "chromium"]);
    }
    if (groups.includes("voice")) await voice();
    console.log("Terminé. Redémarre JobPilot.");
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
