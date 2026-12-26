// Artefact de version (JP-301) : archive, empreintes et signature Ed25519. Aucun téléchargement ici.
import { createHash, createPrivateKey, createPublicKey, sign, verify } from "node:crypto";
import { zipStored } from "./office-docs.mjs";

const MANIFEST = "RELEASE.json",
  SIGNATURE = "RELEASE.sig",
  MAX = 200 * 1048576;
const refuse = (message) => {
  throw Error(message);
};
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
// Chemins relatifs simples : ni racine, ni remontée, ni nom réservé de Windows, ni caractère de contrôle.
const safePath = (name) =>
  name.length <= 200 &&
  name
    .split("/")
    .every(
      (part) =>
        /^[\w@+()-][\w@+(). -]*$|^\.(?:env\.example|gitkeep)$/.test(part) &&
        !/[. ]$/.test(part) &&
        !/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(part),
    );

export function compareVersions(a, b) {
  const parse = (v) => {
    const m = /^(\d+)\.(\d+)\.(\d+)(?:-([\w.]+))?$/.exec(v) || refuse("Numéro de version invalide : " + v);
    return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] || ""];
  };
  const x = parse(a),
    y = parse(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  // Une préversion précède la version finale.
  return x[3] === y[3] ? 0 : !x[3] ? 1 : !y[3] ? -1 : x[3] < y[3] ? -1 : 1;
}

/** @param {Map<string,Buffer>} files */
export function buildRelease(files, { version, commit, schemaVersion, minNode = 24, privateKey, now = new Date() }) {
  const list = [...files]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([path, bytes]) => {
      if (!safePath(path)) refuse("Chemin refusé dans la version : " + path);
      return { path, size: bytes.length, sha256: sha256(bytes) };
    });
  const manifest = Buffer.from(
    JSON.stringify({
      name: "jobpilot",
      version,
      commit,
      builtAt: now.toISOString(),
      schemaVersion,
      minNode,
      files: list,
    }),
  );
  const signature = sign(null, manifest, createPrivateKey(privateKey)).toString("base64");
  return zipStored([
    [MANIFEST, manifest],
    [SIGNATURE, Buffer.from(signature)],
    ...list.map(({ path }) => [path, files.get(path)]),
  ]);
}

/** Lit une archive « stockée », la seule forme que buildRelease produit. */
function entries(zip) {
  if (zip.length > MAX) refuse("Archive trop volumineuse.");
  const files = new Map();
  let at = 0;
  while (at + 30 <= zip.length && zip.readUInt32LE(at) === 0x04034b50) {
    const flags = zip.readUInt16LE(at + 6),
      method = zip.readUInt16LE(at + 8),
      size = zip.readUInt32LE(at + 18),
      raw = zip.readUInt32LE(at + 22),
      nameLength = zip.readUInt16LE(at + 26),
      start = at + 30 + nameLength + zip.readUInt16LE(at + 28);
    if (flags & ~0x0800 || method !== 0 || size !== raw || start + size > zip.length) refuse("Archive non reconnue.");
    const name = zip.subarray(at + 30, at + 30 + nameLength).toString("utf8");
    if (files.has(name)) refuse("Fichier en double dans l’archive : " + name);
    files.set(name, zip.subarray(start, start + size));
    at = start + size;
  }
  const end = zip.length - 22;
  if (!files.size || end <= at || zip.readUInt32LE(end) !== 0x06054b50 || zip.readUInt16LE(end + 10) !== files.size)
    refuse("Archive non reconnue ou tronquée.");
  return files;
}

/**
 * Rien n'est rendu avant que tout soit vérifié : signature d'une clé connue, puis chaque empreinte, sans fichier
 * absent ni ajouté.
 */
export function verifyRelease(zip, trusted) {
  if (!trusted.length) refuse("Aucune clé de publication n’est encore approuvée : mise à jour impossible.");
  const files = entries(zip),
    raw = files.get(MANIFEST),
    signature = files.get(SIGNATURE);
  if (!raw || !signature) refuse("Archive sans manifeste signé.");
  const bytes = Buffer.from(signature.toString("utf8"), "base64");
  if (!trusted.some((key) => verify(null, raw, createPublicKey(key), bytes)))
    refuse("Signature inconnue ou fausse : cette archive ne vient pas d’une source approuvée.");
  const manifest = JSON.parse(raw.toString("utf8"));
  if (manifest.name !== "jobpilot" || !Array.isArray(manifest.files)) refuse("Manifeste non reconnu.");
  files.delete(MANIFEST);
  files.delete(SIGNATURE);
  for (const { path, size, sha256: expected } of manifest.files) {
    const content = files.get(path);
    if (!safePath(path)) refuse("Chemin refusé : " + path);
    if (!content || content.length !== size || sha256(content) !== expected)
      refuse("Fichier absent ou altéré : " + path);
  }
  if (files.size !== manifest.files.length) refuse("Fichier non déclaré dans l’archive.");
  return { manifest, files };
}

/** Une version plus ancienne, ou qui ne connaît pas le schéma des données, ne remplace pas l'actuelle. */
export function assertUpgrade(manifest, { version, schemaVersion, node = process.versions.node }) {
  if (compareVersions(manifest.version, version) <= 0)
    refuse("Version " + manifest.version + " refusée : la version " + version + " est déjà installée ou plus récente.");
  if (manifest.schemaVersion < schemaVersion) refuse("Cette version ne sait pas lire les données actuelles.");
  if (Number(node.split(".")[0]) < manifest.minNode) refuse("Node " + manifest.minNode + " ou plus récent est requis.");
}
