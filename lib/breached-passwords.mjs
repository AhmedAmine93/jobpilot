// Mots de passe déjà vus dans des fuites publiques, vérifiés sur ce PC : rien n'est envoyé dehors.
// La liste est un filtre de Bloom : elle reconnaît un mot de passe divulgué sans qu'on puisse la relire.
import fs from "node:fs";

export const BREACHED_FILE = new URL("./breached-passwords.bin", import.meta.url);
const HASHES = 14;
// Deux repères rapides de 32 bits. Ils ne servent qu'à chercher dans la liste, jamais à stocker un mot de passe.
function marks(word) {
  let a = 0xdeadbeef,
    b = 0x41c6ce57;
  for (const byte of Buffer.from(word)) {
    a = Math.imul(a ^ byte, 2654435761);
    b = Math.imul(b ^ byte, 1597334677);
  }
  const mix = (x, y) => (Math.imul(x ^ (x >>> 16), 2246822507) ^ Math.imul(y ^ (y >>> 13), 3266489909)) >>> 0;
  return [mix(a, b), (mix(b, a) | 1) >>> 0];
}
/** Positions d'un mot dans un filtre de `bits` bits. */
export function positions(word, bits) {
  const [a, b] = marks(word);
  return Array.from({ length: HASHES }, (_, i) => (a + i * b) % bits);
}
let filter;
/** Vrai pour tout mot de passe de la liste ; faux par erreur jamais, vrai par erreur une fois sur dix mille environ. */
export function breached(password) {
  filter ??= fs.readFileSync(BREACHED_FILE);
  return positions(password.toLowerCase(), filter.length * 8).every((at) => filter[at >> 3] & (1 << (at & 7)));
}
