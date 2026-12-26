// Contrôles d'entrée communs : une donnée mal formée doit donner 400, jamais 500.
import { fail } from "./respond.mjs";

// Une clé « toString » ou « valueOf » remplace la conversion en texte et fait échouer le code métier.
const FORBIDDEN_KEYS = ["toString", "valueOf", "__proto__", "constructor", "prototype"];

export function rejectForbiddenKeys(value) {
  const pending = [value];
  while (pending.length) {
    const current = pending.pop();
    if (!current || typeof current !== "object") continue;
    for (const [key, child] of Object.entries(current)) {
      if (FORBIDDEN_KEYS.includes(key)) fail("Champ non autorisé.");
      pending.push(child);
    }
  }
}

export function requireText(input, ...names) {
  for (const name of names)
    if (typeof input[name] !== "string" || !input[name] || input[name].length > 500)
      fail("Identifiant manquant ou invalide.");
}

// Schéma fermé : un champ inconnu ne doit pas être ignoré en silence.
export function onlyKeys(input, ...allowed) {
  if (Object.keys(input).some((key) => !allowed.includes(key))) fail("Champ non autorisé.");
  return input;
}
