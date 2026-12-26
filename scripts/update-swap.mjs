// Remplacement des fichiers d'une version, et son retour arrière. N'importe que Node : une copie de ce fichier est
// posée dans .jobpilot-update/ avant l'échange, pour réparer même si le reste du programme est à moitié en place.
//   node .jobpilot-update/recover.mjs
import fs from "node:fs";
import path from "node:path";

export const WORK = ".jobpilot-update";
const at = (root, ...parts) => path.join(root, WORK, ...parts);
const has = (file) => fs.existsSync(file);
export const readState = (root) =>
  has(at(root, "state.json")) ? JSON.parse(fs.readFileSync(at(root, "state.json"), "utf8")) : null;
export function writeState(root, state) {
  const file = at(root, "state.json"),
    fd = fs.openSync(file + ".new", "w", 0o600);
  fs.writeSync(fd, JSON.stringify(state, null, 2));
  fs.fsyncSync(fd);
  fs.closeSync(fd);
  fs.renameSync(file + ".new", file);
}

/** Chaque entrée : l'ancienne part dans previous/, la nouvelle prend sa place. Renommages seulement, sur un même disque. */
export function apply(root, { rename = fs.renameSync } = {}) {
  const state = readState(root);
  fs.mkdirSync(at(root, "previous"), { recursive: true });
  writeState(root, { ...state, phase: "swap" });
  for (const name of state.entries) {
    if (has(path.join(root, name))) rename(path.join(root, name), at(root, "previous", name));
    if (has(at(root, "next", name))) rename(at(root, "next", name), path.join(root, name));
  }
  writeState(root, { ...state, phase: "installed" });
}
/** Remet l'ancienne version, que l'échange ait été coupé ou terminé. Se relance sans risque. */
export function undo(root, { rename = fs.renameSync } = {}) {
  const state = readState(root);
  if (!state) throw Error("Aucune mise à jour à annuler.");
  fs.mkdirSync(at(root, "removed"), { recursive: true });
  if (state.phase !== "undo") writeState(root, { ...state, phase: "undo", interrupted: state.phase === "swap" });
  for (const name of [...state.entries].reverse()) {
    const old = has(at(root, "previous", name));
    // Rien à remettre : jamais remplacée (la nouvelle attend encore, ou n'existe pas), ou déjà traitée ici.
    if (!old && (state.dropped.includes(name) || has(at(root, "next", name)) || has(at(root, "removed", name))))
      continue;
    if (has(path.join(root, name))) rename(path.join(root, name), at(root, "removed", name));
    if (old) rename(at(root, "previous", name), path.join(root, name));
  }
  fs.rmSync(at(root), { recursive: true, force: true });
  return state;
}

if (process.argv[1] === import.meta.filename && path.basename(process.argv[1]) === "recover.mjs") {
  const root = path.dirname(import.meta.dirname);
  try {
    const { from } = undo(root);
    console.log("Version " + from + " remise en place.");
  } catch (e) {
    console.error("Réparation impossible : " + e.message);
    process.exitCode = 1;
  }
}
