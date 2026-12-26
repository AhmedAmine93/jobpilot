// Battement, démarrages et arrêts du service (JP-137). Aucune donnée personnelle : des dates, des durées, un motif.
import { monitorEventLoopDelay } from "node:perf_hooks";

export const DEFAULTS = Object.freeze({ heartbeatSeconds: 15, drainSeconds: 20, taskMinutes: 15 });
const RANGES = { heartbeatSeconds: [5, 300], drainSeconds: [0, 120], taskMinutes: [1, 120] };
const SHORT = 60000, // un arrêt brutal avant une minute compte comme un échec de démarrage
  WINDOW = 15 * 60000,
  LOOP = 5;
const fail = (message, status = 400) => {
  throw Object.assign(Error(message), { status });
};
export const serviceSettings = (saved = {}) =>
  Object.fromEntries(
    Object.entries(DEFAULTS).map(([key, value]) => {
      const [min, max] = RANGES[key],
        v = saved?.[key];
      return [key, Number.isInteger(v) && v >= min && v <= max ? v : value];
    }),
  );

export function serviceHealth(
  db,
  { get, set, version = "", log = null, audit = null, onBeat = () => {}, clock = Date.now },
) {
  db.exec(`CREATE TABLE IF NOT EXISTS service_runs(id INTEGER PRIMARY KEY AUTOINCREMENT,version TEXT NOT NULL,
    started INTEGER NOT NULL,beat INTEGER NOT NULL,stopped INTEGER,reason TEXT);`);
  const settings = () => serviceSettings(get("serviceSettings", {}));
  const last = db.prepare("SELECT * FROM service_runs ORDER BY id DESC LIMIT 1").get();
  const start = clock();
  // Un démarrage sans arrêt propre derrière lui : coupure, plantage ou processus tué.
  if (last && !last.stopped) {
    db.prepare("UPDATE service_runs SET stopped=beat,reason='unclean' WHERE id=?").run(last.id);
    audit?.act("service.unclean_stop");
  }
  const recent = db.prepare("SELECT * FROM service_runs ORDER BY id DESC LIMIT ?").all(LOOP);
  /** Démarrages en boucle : le service reste ouvert pour être réparé, mais les agents ne repartent pas seuls. */
  const looping =
    recent.length === LOOP &&
    recent.every((r) => r.reason === "unclean" && r.beat - r.started < SHORT && start - r.started < WINDOW);
  const { lastInsertRowid: id } = db
    .prepare("INSERT INTO service_runs(version,started,beat) VALUES(?,?,?)")
    .run(version, start, start);
  db.prepare("DELETE FROM service_runs WHERE id<=?").run(Number(id) - 200);
  if (looping) audit?.act("service.restart_loop");
  /** À appeler une fois à l'écoute : la première ligne écrite reste l'adresse de l'application. */
  function announce() {
    if (last && !last.stopped) log?.warn("service.unclean_stop", { durationMs: last.beat - last.started });
    if (looping) log?.error("service.restart_loop");
  }
  const lag = monitorEventLoopDelay({ resolution: 20 });
  lag.enable();
  let lagMs = 0,
    beatAt = start,
    timer = null,
    stopping = false;
  function beat() {
    db.prepare("UPDATE service_runs SET beat=? WHERE id=?").run(clock(), id);
    beatAt = clock();
    onBeat();
    lagMs = Math.round(lag.percentile(99) / 1e6);
    lag.reset();
  }
  // Chaque battement relit la cadence : un changement de réglage s'applique sans redémarrer.
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        beat();
      } catch {
        // Base indisponible : le battement vieillit, la sonde de santé le voit.
      }
      schedule();
    }, settings().heartbeatSeconds * 1000);
    timer.unref();
  }
  schedule();
  function status() {
    const age = Math.max(0, Math.round((clock() - beatAt) / 1000)),
      day = clock() - 86400000,
      runs = db.prepare("SELECT * FROM service_runs ORDER BY id DESC LIMIT 10").all();
    return {
      alive: !stopping && age <= settings().heartbeatSeconds * 3,
      startedAt: new Date(start).toISOString(),
      beatAt: new Date(beatAt).toISOString(),
      ageSeconds: age,
      lagMs,
      looping,
      stopping,
      starts24h: db.prepare("SELECT COUNT(*) AS n FROM service_runs WHERE started>=?").get(day).n,
      unclean24h: db.prepare("SELECT COUNT(*) AS n FROM service_runs WHERE started>=? AND reason='unclean'").get(day).n,
      settings: settings(),
      runs: runs.map((r) => ({
        version: r.version,
        startedAt: new Date(r.started).toISOString(),
        seconds: Math.round(((r.stopped ?? clock()) - r.started) / 1000),
        reason: r.reason || "running",
      })),
    };
  }
  function configure(b) {
    if (b?.confirm !== true) fail("Confirme les réglages du service.");
    const known = { ...b };
    delete known.confirm;
    for (const [key, value] of Object.entries(known)) {
      const range = Object.hasOwn(RANGES, key) && RANGES[key];
      if (!range || !Number.isInteger(value) || value < range[0] || value > range[1]) fail("Réglage invalide : " + key);
    }
    set("serviceSettings", { ...settings(), ...known });
    audit?.act("service.configured");
    schedule();
    return status();
  }
  /** À partir d'ici, plus rien de neuf ne démarre ; la tâche en cours a `drainSeconds` pour finir. */
  async function drain(busy) {
    stopping = true;
    const limit = Date.now() + settings().drainSeconds * 1000;
    while (busy() && Date.now() < limit) await new Promise((resolve) => setTimeout(resolve, 50));
    return !busy();
  }
  function stopped(reason) {
    clearTimeout(timer);
    lag.disable();
    db.prepare("UPDATE service_runs SET stopped=?,beat=?,reason=? WHERE id=?").run(clock(), clock(), reason, id);
    audit?.act("service.stopped");
  }
  return { announce, status, configure, settings, drain, stopped, beat, looping, stopping: () => stopping };
}
