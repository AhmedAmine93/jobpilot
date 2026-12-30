// Pauses par fournisseur, gardées en base : l'une ne bloque pas les autres, et un redémarrage ne les oublie pas.
// Même forme qu'une Map (`get`, `set`) pour les lecteurs qui ne demandent que l'heure de fin.
const KINDS = ["quota", "access", "outage"];
export const PAUSE_LABELS = Object.freeze({
  quota: "Quota du fournisseur atteint",
  access: "Accès refusé par le site ou le service",
  outage: "Service indisponible",
});
/** Un refus d'accès n'a pas d'heure de reprise : il dure jusqu'à ce que le candidat ait vérifié. */
export const UNTIL_CHECKED = 8.64e15;

export function providerPauses(db, { clock = Date.now } = {}) {
  db.exec(`CREATE TABLE IF NOT EXISTS provider_pauses(provider TEXT PRIMARY KEY,until INTEGER NOT NULL,kind TEXT NOT NULL,
    reason TEXT NOT NULL,since INTEGER NOT NULL)`);
  const columns = db.prepare("PRAGMA table_info(provider_pauses)").all();
  if (!columns.some((c) => c.name === "doubtful")) {
    db.exec("ALTER TABLE provider_pauses ADD COLUMN doubtful INTEGER NOT NULL DEFAULT 0");
    // Refus enregistrés avant cette règle, avec une fin automatique : ils attendent désormais une vérification.
    db.prepare("UPDATE provider_pauses SET until=? WHERE kind='access' AND until>?").run(UNTIL_CHECKED, clock());
  }
  const row = (provider) => db.prepare("SELECT * FROM provider_pauses WHERE provider=?").get(provider);
  const get = (provider) => {
    const pause = row(provider);
    return pause && pause.until > clock() ? pause.until : undefined;
  };
  function set(provider, until, { kind = "quota", reason = "", doubtful = false } = {}) {
    if (!Number.isFinite(until) || !KINDS.includes(kind)) throw Error("Pause invalide.");
    const old = get(provider);
    // Un quota reçu ensuite n'efface pas un refus : il lui donnerait une fin.
    if (old === UNTIL_CHECKED && kind !== "access") return api;
    // Une pause plus longue déjà imposée n'est jamais raccourcie par une seconde réponse.
    db.prepare(
      `INSERT INTO provider_pauses VALUES(?,?,?,?,?,?) ON CONFLICT(provider) DO UPDATE SET until=excluded.until,
       kind=excluded.kind,reason=excluded.reason,since=excluded.since,doubtful=excluded.doubtful`,
    ).run(
      provider,
      Math.max(old ?? 0, Math.round(until)),
      kind,
      String(reason).slice(0, 200),
      clock(),
      Number(doubtful),
    );
    return api;
  }
  const view = (r) => ({
    provider: r.provider,
    until: r.until === UNTIL_CHECKED ? null : new Date(r.until).toISOString(),
    since: new Date(r.since).toISOString(),
    kind: r.kind,
    label: PAUSE_LABELS[r.kind],
    reason: r.reason,
    // Ce que le candidat peut réactiver lui-même. Un quota annoncé normalement se respecte.
    liftable: r.kind !== "quota" || !!r.doubtful,
  });
  const api = {
    get,
    set,
    refuse: (provider, reason) => set(provider, UNTIL_CHECKED, { kind: "access", reason }),
    has: (provider) => get(provider) !== undefined,
    detail: (provider) => (get(provider) ? view(row(provider)) : null),
    list: () => db.prepare("SELECT * FROM provider_pauses WHERE until>? ORDER BY until").all(clock()).map(view),
    /** Geste du candidat : il a vérifié l'accès, ou changé la clé. Un quota normal ne se lève pas à la main. */
    lift(provider) {
      return !!db
        .prepare("DELETE FROM provider_pauses WHERE provider=? AND (kind<>'quota' OR doubtful=1)")
        .run(provider).changes;
    },
    /** Clé remplacée : le quota de l'ancienne clé ne concerne plus la nouvelle. */
    forget: (provider) => db.prepare("DELETE FROM provider_pauses WHERE provider=?").run(provider),
  };
  return api;
}
