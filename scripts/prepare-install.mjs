// Exécuter depuis une copie de confiance indépendante du ZIP. Aucun code de l'archive n'est chargé ici.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { verifyRelease } from "../lib/release.mjs";
import { RELEASE_KEYS } from "../lib/release-keys.mjs";

export function prepareInstall(zip, destination, trusted = RELEASE_KEYS) {
  const { files, manifest } = verifyRelease(zip, trusted);
  if (Number(process.versions.node.split(".")[0]) < manifest.minNode)
    throw Error("Version de Node insuffisante.");
  for (const name of [
    "scripts/install-user.ps1",
    "scripts/install-user.sh",
    "server.mjs",
    "package.json",
  ]) {
    if (!files.has(name)) throw Error("Paquet incomplet : " + name);
  }
  // Création exclusive : ne jamais accepter un dossier prérempli, même vide, ou un lien existant.
  const target = path.resolve(destination);
  fs.mkdirSync(target, { mode: 0o700 });
  try {
    for (const [name, bytes] of [
      ...files,
      ["RELEASE.json", JSON.stringify(manifest)],
    ]) {
      const file = path.join(target, name);
      fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
      fs.writeFileSync(file, bytes, { flag: "wx", mode: 0o600 });
    }
  } catch (error) {
    fs.rmSync(target, { recursive: true, force: true });
    throw error;
  }
  return { files, manifest };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const [, , archive, destination] = process.argv;
  if (!archive || !destination || process.argv.length !== 4)
    throw Error(
      "Usage : node scripts/prepare-install.mjs archive.zip nouveau-dossier",
    );
  // Ouverte une seule fois : le fichier mesuré est bien celui qui est lu, même si quelqu'un le remplace entre-temps.
  const file = fs.openSync(archive, "r");
  let zip;
  try {
    if (fs.fstatSync(file).size > 200 * 1048576)
      throw Error("Archive trop volumineuse.");
    zip = fs.readFileSync(file);
  } finally {
    fs.closeSync(file);
  }
  const { manifest } = prepareInstall(zip, destination);
  console.log(
    "Signature et empreintes vérifiées. Version " +
      manifest.version +
      " extraite dans " +
      path.resolve(destination),
  );
}
