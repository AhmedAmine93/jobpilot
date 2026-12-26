// Dernières lignes du journal, gardées en mémoire pour être relues depuis l'interface.
// Elles sortent de lib/logger.mjs, qui n'écrit que des champs connus : aucun contenu privé n'arrive ici.
const LEVELS = ["info", "warn", "error"];
const TOKEN = /^[A-Za-z0-9_.:-]{1,64}$/;

export function logBuffer({ size = 2000 } = {}) {
  const lines = [];
  let dropped = 0;
  function add(line) {
    lines.push(line);
    if (lines.length > size) {
      lines.shift();
      dropped++;
    }
  }
  /** Les plus récentes d'abord. `level` est un minimum ; `event` un début de nom ; `requestId` une valeur exacte. */
  function search({ level = "info", event = "", requestId = "", limit = 200 } = {}) {
    const least = LEVELS.indexOf(level);
    if (least < 0 || !Number.isInteger(limit) || limit < 1 || limit > 500)
      throw Object.assign(Error("Filtre de journal invalide."), { status: 400 });
    if ([event, requestId].some((value) => value !== "" && !TOKEN.test(value)))
      throw Object.assign(Error("Filtre de journal invalide."), { status: 400 });
    const found = [];
    for (let i = lines.length - 1; i >= 0 && found.length < limit; i--) {
      const entry = JSON.parse(lines[i]);
      if (LEVELS.indexOf(entry.level) < least || !entry.event.startsWith(event)) continue;
      if (requestId && entry.requestId !== requestId) continue;
      found.push(entry);
    }
    return { entries: found, kept: lines.length, dropped };
  }
  return { add, search };
}
