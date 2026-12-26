import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { writeDurably } from "./sealed-file.mjs";
import { shred } from "./sealed-database.mjs";

// CV d'origine (PDF) gardés à côté de la base. Chiffrés dès que la base l'est, lisibles dans les deux états.
const MAGIC = Buffer.from("JOBPILOT-FICHIER-V1\n");
export const PRIVATE_FILE = /^(?:CV-original|cv-[a-zA-Z0-9_-]+)\.pdf$/;
const sealedFile = (bytes) => bytes.subarray(0, MAGIC.length).equals(MAGIC);

export function privateFiles(folder, { key, sealed }) {
  // Le nom du fichier est lié au contenu : le CV d'un profil ne peut pas être présenté comme celui d'un autre.
  const context = (file) => Buffer.concat([MAGIC, Buffer.from(path.basename(file).replace(/\.suppression$/, ""))]);
  function read(file) {
    const bytes = fs.readFileSync(file);
    if (!sealedFile(bytes)) return bytes;
    const body = bytes.subarray(MAGIC.length),
      d = createDecipheriv("aes-256-gcm", key(), body.subarray(0, 12), { authTagLength: 16 });
    d.setAAD(context(file));
    d.setAuthTag(body.subarray(12, 28));
    try {
      return Buffer.concat([d.update(body.subarray(28)), d.final()]);
    } catch {
      throw Error("Document chiffré illisible ou altéré.");
    }
  }
  function write(file, bytes) {
    if (!sealed) return writeDurably(file, [bytes]);
    const nonce = randomBytes(12),
      c = createCipheriv("aes-256-gcm", key(), nonce);
    c.setAAD(context(file));
    const data = Buffer.concat([c.update(bytes), c.final()]);
    writeDurably(file, [MAGIC, nonce, c.getAuthTag(), data]);
  }
  /** Met tous les fichiers dans l'état de la base. Sans effet s'ils y sont déjà ; reprend après un arrêt. */
  function align() {
    let changed = 0;
    for (const name of fs.readdirSync(folder)) {
      const file = path.join(folder, name);
      if (!PRIVATE_FILE.test(name) || sealedFile(fs.readFileSync(file)) === sealed) continue;
      const bytes = read(file);
      if (sealed) {
        // L'original en clair est effacé, pas seulement remplacé.
        const aside = file + ".clair";
        fs.renameSync(file, aside);
        write(file, bytes);
        shred(aside);
      } else write(file, bytes);
      changed++;
    }
    for (const name of fs.readdirSync(folder)) {
      const original = name.slice(0, -6);
      if (!name.endsWith(".pdf.clair") || !PRIVATE_FILE.test(original)) continue;
      const aside = path.join(folder, name),
        file = path.join(folder, original);
      if (!fs.existsSync(file)) write(file, fs.readFileSync(aside));
      shred(aside);
    }
    return changed;
  }
  return { read, write, align };
}
