// HTML reçu d'une annonce ou d'un fichier → texte. Le résultat reste du texte : l'écran l'échappe toujours.
const ENTITIES = { lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'", nbsp: " ", amp: "&" };
// Un seul passage : « &amp;lt; » donne « &lt; », jamais « < ».
export const decodeEntities = (text) => text.replace(/&(lt|gt|quot|apos|#39|nbsp|amp);/g, (_, name) => ENTITIES[name]);
/** Répète jusqu'à ce que plus rien ne change : une balise ne peut pas se reformer avec les morceaux d'une autre. */
function removeAll(text, pattern) {
  for (let before = null; before !== text;) {
    before = text;
    text = text.replace(pattern, " ");
  }
  return text;
}
/** « encoded » : le HTML lui-même arrive échappé (Greenhouse). « lines » : garde les retours à la ligne des paragraphes. */
export function plainText(html, { encoded = false, lines = false } = {}) {
  let text = String(html ?? "");
  if (encoded) text = decodeEntities(text);
  for (const name of ["script", "style"])
    text = removeAll(text, new RegExp("<" + name + "\\b[^>]*>[\\s\\S]*?</" + name + "\\s*>", "gi"));
  if (lines) text = text.replace(/<br\s*\/?>|<\/(?:p|li|div|h\d)\s*>/gi, "\n");
  text = decodeEntities(removeAll(text, /<[^>]*>/g));
  return (lines ? text.replace(/[ \t]+/g, " ") : text.replace(/\s+/g, " ")).trim();
}
