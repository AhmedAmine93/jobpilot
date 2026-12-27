// File unique vers le moteur local : priorités, délais, séparation des contextes, arrêt sur surcharge.
import { currentRun, keepRun, withRun } from "./run-context.mjs";

const fail = (message, status, code) => {
  throw Object.assign(Error(message), { status, code });
};
export const PRIORITIES = Object.freeze({ candidate: 0, agent: 1, background: 2 });
const WAITING = 8,
  SESSIONS = 12,
  REPLIES = 20;

export function inferencePool({
  parallel = () => 1,
  pressure = () => ({ blocked: false, freeMiB: null, reasons: [] }),
  unload = async () => {},
  waitMs = 60000,
  sampleMs = 1000,
  clock = Date.now,
} = {}) {
  const waiting = [],
    running = new Set(),
    sessions = new Map(),
    residents = new Map(),
    leaving = new Map();
  let order = 0;

  // Un contexte par rôle, profil et version : rien ne passe de l'un à l'autre.
  function session(role, profile) {
    const key = JSON.stringify([role, profile.id, profile.version ?? 1]);
    const replies = sessions.get(key) || new Map();
    sessions.delete(key);
    sessions.set(key, replies);
    if (sessions.size > SESSIONS) sessions.delete(sessions.keys().next().value);
    return {
      get: (id) => replies.get(id),
      set(id, value) {
        replies.set(id, value);
        if (replies.size > REPLIES) replies.delete(replies.keys().next().value);
      },
    };
  }
  function next() {
    while (waiting.length && running.size < Math.max(1, parallel())) {
      waiting.sort((a, b) => a.priority - b.priority || a.order - b.order);
      const job = waiting.shift();
      clearTimeout(job.timer);
      void start(job);
    }
  }
  async function start(job) {
    running.add(job);
    const controller = new AbortController();
    let minFree = Infinity,
      stopped = "";
    // Posé avant toute attente : un arrêt pendant le retrait d'un autre modèle est vu lui aussi.
    const aborted = new Promise((_, reject) =>
      controller.signal.addEventListener("abort", () =>
        reject(Object.assign(Error(stopped), { status: 429, code: "overload" })),
      ),
    );
    aborted.catch(() => {});
    const quit = () => stop("Calcul local arrêté avec sa tâche.");
    const stop = (reason) => {
      stopped ||= reason;
      controller.abort();
    };
    const observe = () => {
      const p = pressure();
      if (Number.isFinite(p.freeMiB)) minFree = Math.min(minFree, p.freeMiB);
      if (p.blocked) stop("Surcharge du PC : " + p.reasons.join(", ") + ".");
      return p.freeMiB;
    };
    const limit = setTimeout(() => stop("Temps de calcul dépassé."), job.maxSeconds * 1000);
    let watch;
    try {
      if (job.signal?.aborted) quit();
      else job.signal?.addEventListener("abort", quit, { once: true });
      const freeBefore = observe();
      if (stopped) fail(stopped, 429, "overload");
      watch = setInterval(observe, sampleMs);
      watch.unref?.();
      // Un modèle inutilisé est retiré de la mémoire avant d'en charger un autre.
      // L'usage est relu à chaque tour : une autre demande a pu commencer pendant l'attente.
      for (const model of [...residents.keys()]) {
        if ([...running].some((r) => r.model === model) || !residents.delete(model)) continue;
        // Hors de toute tâche : libérer la mémoire reste permis même si celle qui l'a déclenché est arrêtée.
        const gone = withRun(null, () => unload(model)).catch(() => {});
        leaving.set(model, gone);
        void gone.then(() => leaving.get(model) === gone && leaving.delete(model));
        await Promise.race([gone, aborted]);
      }
      // Ce modèle est peut-être en train de quitter la mémoire : on ne le recharge pas au même instant.
      await Promise.race([leaving.get(job.model), aborted]);
      const keep = () => waiting.some((w) => w.model === job.model);
      const run = job.task({ signal: controller.signal, keepLoaded: keep() });
      run.catch(() => {});
      const value = await Promise.race([run, aborted]);
      if (keep()) residents.set(job.model, clock());
      job.resolve({
        value,
        usedMiB: Number.isFinite(freeBefore) ? Math.max(0, Math.round(freeBefore - minFree)) : null,
      });
    } catch (e) {
      job.reject(e);
    } finally {
      clearTimeout(limit);
      clearInterval(watch);
      job.signal?.removeEventListener("abort", quit);
      running.delete(job);
      next();
    }
  }
  function run({ role, profileId, model, priority = "agent", maxSeconds = 120 }, task) {
    if (!Object.hasOwn(PRIORITIES, priority) || !role || !profileId) fail("Demande d'inférence invalide.", 400);
    if (waiting.length >= WAITING) fail("Moteur IA local saturé. Les règles restent disponibles.", 429, "saturated");
    return new Promise((resolve, reject) => {
      const job = { role, profileId, model, priority: PRIORITIES[priority], maxSeconds, resolve, reject };
      // Lancé plus tard par une autre tâche : le calcul garde les droits et l'arrêt de celle qui l'a demandé.
      job.task = keepRun(task);
      job.signal = currentRun()?.signal ?? null;
      job.order = order++;
      job.timer = setTimeout(() => {
        waiting.splice(waiting.indexOf(job), 1);
        reject(Object.assign(Error("Moteur IA local occupé trop longtemps."), { status: 429, code: "saturated" }));
      }, waitMs);
      // Arrêtée pendant l'attente : la demande quitte la file sans jamais charger de modèle.
      job.signal?.addEventListener(
        "abort",
        () => {
          const at = waiting.indexOf(job);
          if (at < 0) return;
          waiting.splice(at, 1);
          clearTimeout(job.timer);
          reject(job.signal.reason);
        },
        { once: true },
      );
      waiting.push(job);
      next();
    });
  }
  return {
    run,
    session,
    clear: () => sessions.clear(),
    busy: () => running.size + waiting.length > 0,
    status: () => ({
      running: [...running].map(({ role, model }) => ({ role, model })),
      waiting: waiting.length,
      sessions: sessions.size,
      loaded: [...residents.keys()],
    }),
  };
}
