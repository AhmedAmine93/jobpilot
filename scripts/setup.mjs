// Modules facultatifs, installés ensemble. npm efface ce qu'il ne connaît pas : ajouter un module redemande donc aussi
// ceux qui sont déjà là. Versions lues dans optional-deps/package.json.
// Usage : npm run setup -- browser mail qr push voice    (--chromium : navigateur de JobPilot même si Chrome ou Edge existe)
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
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
export async function download(pack, dir, { fetcher = fetch, log = console.log } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, pack.folder + ".tar.bz2"),
    part = file + ".part";
  log("Téléchargement : " + pack.label + " (" + Math.round(pack.bytes / 1e6) + " Mo), licence " + pack.licence);
  const res = await fetcher(pack.url);
  if (!res.ok) throw Error("Téléchargement refusé : HTTP " + res.status);
  const hash = createHash("sha256"),
    out = fs.createWriteStream(part);
  let size = 0,
    shown = 0;
  for await (const chunk of res.body) {
    size += chunk.length;
    if (size > pack.bytes + 1024) throw Error("Fichier plus gros que prévu : arrêt.");
    hash.update(chunk);
    if (!out.write(chunk)) await new Promise((r) => out.once("drain", r));
    const percent = Math.floor((size / pack.bytes) * 10);
    if (percent > shown) log("  " + (shown = percent) * 10 + " %");
  }
  await new Promise((resolve, reject) => out.end((e) => (e ? reject(e) : resolve())));
  if (hash.digest("hex") !== pack.sha256) {
    fs.rmSync(part, { force: true });
    throw Error("Empreinte inattendue pour " + pack.label + " : fichier supprimé, rien n’est installé.");
  }
  fs.renameSync(part, file);
  return file;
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
