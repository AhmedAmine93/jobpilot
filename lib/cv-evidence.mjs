// Extraits du CV remis au modèle local : ce que le candidat affirme savoir faire, sans ses coordonnées ni ses souhaits.
import { AFFIRMED, extractSkills, normalize, skillInCv } from "../public/core.mjs";

const PRIVATE = [
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/,
  /(?:\+|\b00)?\d(?:[\s.()-]?\d){8,}/,
  /\bhttps?:|\bwww\.|\blinkedin\b|\bgithub\.com/i,
  /\b\d{1,4}\s?(?:bis|ter)?,?\s+(?:rue|avenue|av\.|boulevard|bd|place|all[ée]e|chemin|impasse|quai|route|cours|square|r[ée]sidence)\b/i,
  /\b\d{5}\s+\p{Lu}/u,
  /\b(?:n[ée]+\s+le|date de naissance|\d{2}\s+ans\s*(?:,|$)|c[ée]libataire|mari[ée]e?|permis\s+[AB]\b|nationalit[ée]|contact\s*:|t[ée]l[ée]?phone|domicili)/i,
];
/** Une phrase, un point-virgule ou une puce ; le point de « Node.js » et de « 3.5 » n'en est pas une fin. */
const SENTENCE = /(?<=[.;!?])\s+|\s*[•|]\s*/;

export function evidenceLines(profile, held, { min = 25, max = 300, limit = 12 } = {}) {
  const name = normalize(profile.name ?? ""),
    words = name.length > 3 ? name : null;
  const secret = (text) => PRIVATE.some((p) => p.test(text)) || (!!words && normalize(text).includes(words));
  const says = (text, s) => AFFIRMED.includes(skillInCv(text, s).state);
  /**
   * Tout ce que l'extrait nomme est affirmé, et au moins une compétence sert à l'offre. Un morceau se juge aussi dans sa
   * phrase : « spécialiste Python » seul semble parler du candidat, pas après « Mon responsable, ».
   */
  const fits = (text, sentence = text) => {
    const named = extractSkills(text),
      own = (s) => says(text, s) && says(sentence, s);
    return !secret(text) && held.some(own) && named.every(own);
  };
  const keep = (sentence) => {
    if (fits(sentence)) return sentence;
    // Un souhait ou une adresse au bout d'une phrase juste : la partie juste reste, mot pour mot.
    const parts = sentence.split(/,\s+/).filter((part) => fits(part, sentence));
    return parts.join(", ");
  };
  return String(profile.cv ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim().split(SENTENCE).map(keep).filter(Boolean).join(" ").trim())
    .filter((line) => line.length >= min && line.length <= max)
    .slice(0, limit);
}
