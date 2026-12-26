/** Traduit « #settings » (ancienne interface) en « #/settings ». Renvoie null si rien n'est à changer. */
export function legacyHash(hash: string): string | null {
  const match = /^#([a-z]+)$/.exec(hash);
  return match ? '#/' + match[1] : null;
}
