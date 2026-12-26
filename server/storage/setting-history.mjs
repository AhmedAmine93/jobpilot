// Garde la trace de chaque changement de réglage. Aucun secret : seules les clés listées sont suivies.
// Les champs mesurés par l'application (dernier passage, résultat) ne sont pas des réglages.
const VOLATILE = ["lastRun", "lastError", "lastResult", "lastAttemptAt", "version"];
export const TRACKED = Object.freeze({
  resourcePolicy: "Quotas et seuils",
  agentSettings: "Agents automatiques",
  inference: "Moteur IA",
  hardwarePreset: "Puissance du PC",
  notificationPreferences: "Notifications et horaires calmes",
  availabilitySchedule: "Vérification des annonces",
  watchPresets: "Recherches enregistrées",
  browserWatch: "Sites de recherche",
  boards: "Pages carrières (Greenhouse, Lever)",
  privacyRetentionDays: "Durée de conservation",
  securityPolicy: "Réaction aux alertes de sécurité",
  componentApprovals: "Composants approuvés",
  databaseEncryption: "Chiffrement de la base",
  documentIsolation: "Isolation des documents",
  serviceSettings: "Battement et arrêt du service",
});
const KEEP = 500;
const strip = (value) =>
  Array.isArray(value)
    ? value.map(strip)
    : value && typeof value === "object"
      ? Object.fromEntries(
          Object.entries(value)
            .filter(([k]) => !VOLATILE.includes(k))
            .map(([k, v]) => [k, strip(v)]),
        )
      : (value ?? null);

export function settingHistory(db, { get, set, clock = () => new Date() }) {
  db.exec(`CREATE TABLE IF NOT EXISTS setting_changes(id INTEGER PRIMARY KEY AUTOINCREMENT,key TEXT NOT NULL,
    before TEXT NOT NULL,after TEXT NOT NULL,at TEXT NOT NULL)`);
  function trackedSet(key, value) {
    if (!Object.hasOwn(TRACKED, key)) return set(key, value);
    const before = JSON.stringify(strip(get(key))),
      after = JSON.stringify(strip(value)),
      result = set(key, value);
    if (before !== after) {
      db.prepare("INSERT INTO setting_changes(key,before,after,at) VALUES(?,?,?,?)").run(
        key,
        before,
        after,
        clock().toISOString(),
      );
      db.prepare(
        "DELETE FROM setting_changes WHERE id<=(SELECT id FROM setting_changes ORDER BY id DESC LIMIT 1 OFFSET ?)",
      ).run(KEEP);
    }
    return result;
  }
  const row = (r) => ({
    id: r.id,
    key: r.key,
    label: TRACKED[r.key] || r.key,
    before: JSON.parse(r.before),
    after: JSON.parse(r.after),
    at: r.at,
  });
  return {
    set: trackedSet,
    list: (limit = 60) => db.prepare("SELECT * FROM setting_changes ORDER BY id DESC LIMIT ?").all(limit).map(row),
    find(id) {
      const r = db.prepare("SELECT * FROM setting_changes WHERE id=?").get(id);
      return r ? row(r) : null;
    },
  };
}
