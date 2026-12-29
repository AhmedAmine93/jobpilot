// Pauses par fournisseur, gardées en base : l'une ne bloque pas les autres, et un redémarrage ne les oublie pas.
// Même forme qu'une Map (`get`, `set`) pour les lecteurs qui ne demandent que l'heure de fin.
const KINDS = ["quota", "access", "outage"];
export const PAUSE_LABELS = Object.freeze({
  quota: "Quota du fournisseur atteint",
  access: "Accès refusé par le site ou le service",
  outage: "Service indisponible",
});

export function providerPauses(db, { clock = Date.now } = {}) {
  db.exec(`CREATE TABLE IF NOT EXISTS provider_pauses(provider TEXT PRIMARY KEY,until INTEGER NOT NULL,kind TEXT NOT NULL,
    reason TEXT NOT NULL,since INTEGER NOT NULL)`);
  const row = (provider) => db.prepare("SELECT * FROM provider_pauses WHERE provider=?").get(provider);
  const get = (provider) => {
    const pause = row(provider);
    return pause && pause.until > clock() ? pause.until : undefined;
  };
  function set(provider, until, { kind = "quota", reason = "" } = {}) {
    if (!Number.isFinite(until) || !KINDS.includes(kind)) throw Error("Pause invalide.");
    const old = get(provider);
    // Une pause plus longue déjà imposée n'est jamais raccourcie par une seconde réponse.
    db.prepare(
      `INSERT INTO provider_pauses VALUES(?,?,?,?,?) ON CONFLICT(provider) DO UPDATE SET
       until=excluded.until,kind=excluded.kind,reason=excluded.reason,since=excluded.since`,
    ).run(provider, Math.max(old ?? 0, Math.round(until)), kind, String(reason).slice(0, 200), clock());
    return api;
  }
  const view = (r) => ({
    provider: r.provider,
    until: new Date(r.until).toISOString(),
    since: new Date(r.since).toISOString(),
    kind: r.kind,
    label: PAUSE_LABELS[r.kind],
    reason: r.reason,
  });
  const api = {
    get,
    set,
    has: (provider) => get(provider) !== undefined,
    detail: (provider) => (get(provider) ? view(row(provider)) : null),
    list: () => db.prepare("SELECT * FROM provider_pauses WHERE until>? ORDER BY until").all(clock()).map(view),
    /** Seulement quand la cause a disparu : nouvelle clé, nouveau compte. Un quota ne se lève pas à la main. */
    lift(provider) {
      return !!db.prepare("DELETE FROM provider_pauses WHERE provider=? AND kind<>'quota'").run(provider).changes;
    },
    /** Clé remplacée : le quota de l'ancienne clé ne concerne plus la nouvelle. */
    forget: (provider) => db.prepare("DELETE FROM provider_pauses WHERE provider=?").run(provider),
  };
  return api;
}
