// Construit et signe une version. La clé privée est lue dans un fichier hors du dépôt, jamais en argument ni en variable.
//   node scripts/release.mjs keygen <dossier hors dépôt>     crée la paire de clés, une seule fois
//   node scripts/release.mjs build <archive.zip> <clé.pem>   assemble l'interface construite et le serveur
//   node scripts/release.mjs verify <archive.zip>            contrôle avec les clés approuvées
import { spawnSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { RELEASE_KEYS } from "../lib/release-keys.mjs";
import { buildRelease, verifyRelease } from "../lib/release.mjs";
import { SCHEMA_VERSION } from "../server/storage/schema.mjs";

const root = path.dirname(import.meta.dirname);
// Ce qu'il faut pour fonctionner : ni tests, ni infrastructure, ni sources des interfaces.
export const FOLDERS = ["lib", "server", "public", "mobile", "scripts", "docs", "extension", "desktop-ui/dist/browser"];
export const FILES = ["server.mjs", "package.json", "ecosystem.config.cjs", "Lancer-JobPilot.bat"];
const TYPES = /\.(?:mjs|cjs|js|css|html|json|csv|md|txt|svg|png|ico|webmanifest|woff2|sh|ps1|bat|py|bin)$/;

export function collect(from = root) {
  const files = new Map();
  const add = (name) => files.set(name, fs.readFileSync(path.join(from, name)));
  for (const folder of FOLDERS) {
    const base = path.join(from, folder);
    if (!fs.existsSync(base)) continue;
    for (const entry of fs.readdirSync(base, { recursive: true, withFileTypes: true }))
      if (entry.isFile() && TYPES.test(entry.name))
        add(path.relative(from, path.join(entry.parentPath, entry.name)).replaceAll(path.sep, "/"));
  }
  for (const name of FILES) if (fs.existsSync(path.join(from, name))) add(name);
  for (const name of fs.readdirSync(from)) if (/^[A-Z0-9_]+\.md$/.test(name)) add(name);
  return files;
}

function outside(file) {
  const target = path.resolve(file);
  if (!path.relative(root, target).startsWith("..")) throw Error("Choisis un emplacement hors du dépôt.");
  return target;
}
const COMMANDS = {
  keygen(folder) {
    const dir = outside(folder);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    fs.writeFileSync(path.join(dir, "jobpilot-publication.pem"), privateKey.export({ type: "pkcs8", format: "pem" }), {
      flag: "wx",
      mode: 0o600,
    });
    console.log(
      "Clé privée créée. Garde-la hors ligne, avec une copie. Clé publique à ajouter dans lib/release-keys.mjs :",
    );
    console.log(publicKey.export({ type: "spki", format: "pem" }));
  },
  build(file, key) {
    if (!fs.existsSync(path.join(root, "desktop-ui/dist/browser/index.html")))
      throw Error("Interface non construite : npm run desktop:build.");
    const git = (...args) => spawnSync("git", args, { cwd: root, encoding: "utf8" }).stdout.trim();
    if (git("status", "--porcelain")) throw Error("Des modifications ne sont pas enregistrées dans Git.");
    const zip = buildRelease(collect(), {
      version: JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version,
      commit: git("rev-parse", "HEAD"),
      schemaVersion: SCHEMA_VERSION,
      // Date du commit, pas de l'horloge : même commit et même clé donnent la même archive, à l'octet près.
      now: new Date(git("log", "-1", "--format=%cI")),
      privateKey: fs.readFileSync(outside(key), "utf8"),
    });
    fs.writeFileSync(path.resolve(file), zip, { flag: "wx", mode: 0o600 });
    console.log("Version signée : " + path.resolve(file));
  },
  verify(file) {
    const { manifest } = verifyRelease(fs.readFileSync(path.resolve(file)), RELEASE_KEYS);
    console.log("Version " + manifest.version + ", " + manifest.files.length + " fichiers, commit " + manifest.commit);
  },
};
if (process.argv[1] && fs.realpathSync(process.argv[1]) === import.meta.filename) {
  const [command, ...args] = process.argv.slice(2);
  try {
    if (!Object.hasOwn(COMMANDS, command) || !args[0]) throw Error("Commandes : " + Object.keys(COMMANDS).join(" / "));
    COMMANDS[command](...args);
  } catch (e) {
    console.error("Refusé : " + e.message);
    process.exitCode = 1;
  }
}
