// Construit lib/breached-passwords.bin : un filtre de Bloom des mots de passe divulgués d'au moins dix caractères.
// Usage : node scripts/build-breached-passwords.mjs liste.txt [autre.txt]
// Listes utilisées : SecLists (licence MIT), « xato-net-10-million-passwords-1000000 » et « 100k-most-used-passwords-NCSC ».
import fs from "node:fs";
import { BREACHED_FILE, positions } from "../lib/breached-passwords.mjs";

const words = new Set();
for (const file of process.argv.slice(2))
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const word = line.toLowerCase();
    if (word.length >= 10 && word.length <= 200) words.add(word);
  }
if (words.size < 1000) throw Error("Liste absente ou trop courte.");
// Vingt bits par mot : environ un mot de passe sain sur dix mille est refusé par erreur, et l'utilisateur en choisit un autre.
const bytes = Buffer.alloc(Math.ceil((words.size * 20) / 8));
for (const word of words) for (const at of positions(word, bytes.length * 8)) bytes[at >> 3] |= 1 << (at & 7);
fs.writeFileSync(BREACHED_FILE, bytes);
console.log(words.size + " mots de passe, " + bytes.length + " octets");
