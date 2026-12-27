// Ce qui tourne en ce moment, et ce qui l'arrête. Chaque sortie réseau repasse ici au moment de partir :
// un droit perdu entre le lancement et l'effet ne sert plus.
import { decide } from "./agent-permissions.mjs";
import { currentRun, withRun } from "./run-context.mjs";

/** Arrêt volontaire ou droit perdu. `code` : stopped, emergency, profile_changed, suspended, timeout, refused. */
export class Stopped extends Error {
  constructor(code, message, status = 409) {
    super(message);
    this.code = code;
    this.status = status;
  }
}
const REASONS = {
  stopped: "Tâche arrêtée à ta demande.",
  emergency: "Arrêt d’urgence : tâche interrompue avant l’étape suivante.",
  profile_changed: "Le profil actif a changé : tâche interrompue, rien n’est écrit pour l’autre profil.",
  suspended: "File suspendue : aucune nouvelle sortie réseau.",
  timeout: "Durée maximale de la tâche atteinte.",
};
export const stopFor = (code) =>
  new Stopped(code, REASONS[code] ?? "Tâche interrompue.", code === "emergency" ? 423 : 409);

// Arrêt d'urgence, branché par le serveur. Sans branchement (essais unitaires), rien n'est coupé.
let halted = () => false;
const open = new Set();
export function haltWhen(check) {
  halted = check;
}
export const isLocal = (family) => family === "Ollama local";

/**
 * À appeler juste avant toute sortie réseau, avec la famille de destination.
 * `sending` : un message part peut-être déjà ; le couper laisserait un résultat inconnu, on le laisse finir.
 * Rend le signal d'arrêt et `done()`, à appeler à la fin.
 */
export function outgoing(family, { sending = false } = {}) {
  const run = currentRun();
  if (halted() && !isLocal(family))
    throw new Stopped("emergency", "Arrêt d’urgence actif : aucune sortie réseau.", 423);
  run?.leaving(family);
  const controller = new AbortController(),
    entry = { family, sending, controller };
  open.add(entry);
  const signal = run ? AbortSignal.any([controller.signal, run.signal]) : controller.signal;
  return { signal, done: () => open.delete(entry) };
}
/** Coupe les lectures en cours. Les envois déjà partis continuent, pour que leur résultat soit connu. */
export function cutOutgoing() {
  let cut = 0;
  for (const entry of open)
    if (!entry.sending && !isLocal(entry.family)) {
      cut++;
      entry.controller.abort(stopFor("emergency"));
    }
  return { cut, sending: [...open].filter((e) => e.sending).length };
}

/**
 * Une tâche : son rôle, son profil figé et ses étapes. `still()` rend la raison de s'arrêter, ou null.
 * `trace` reçoit une ligne par étape : des codes et des durées, jamais de contenu.
 */
export function createRun({
  role,
  taskId = null,
  profileId = null,
  still = () => null,
  paused = () => false,
  trace = () => {},
}) {
  const controller = new AbortController();
  let step = null;
  const stop = (code) => controller.signal.aborted || controller.abort(stopFor(code));
  /** Vérifié entre deux étapes et au moment de chaque sortie. */
  function check() {
    const reason = still();
    if (reason) stop(reason);
    if (controller.signal.aborted) throw controller.signal.reason;
  }
  const refused = (tool, code, target = null) => {
    trace({ role, taskId, profileId, kind: "step", tool, decision: "refused", reason: code, target });
    return new Stopped("refused", "Action hors périmètre de l’agent.", 403);
  };
  const base = { role, taskId, profileId, signal: controller.signal, stop, check, note: () => {} };
  function call(caller, tool, work) {
    let verdict = decide({ role: caller, capability: tool });
    // Un agent appelé par un autre n'a que les droits communs aux deux.
    if (verdict.ok && caller !== role) verdict = decide({ role, capability: tool });
    if (!verdict.ok) throw refused(tool, verdict.code);
    check();
    const started = Date.now(),
      seen = { engine: "rules", target: null, tokens: null };
    step = { tool, since: new Date(started).toISOString() };
    const inner = {
      ...base,
      tool,
      leaving(family) {
        const allowed = decide({ role: caller, capability: tool, destination: family });
        if (!allowed.ok) throw refused(tool, allowed.code, family);
        check();
        if (paused() && !isLocal(family)) throw stopFor("suspended");
        seen.target = family;
        if (isLocal(family)) seen.engine = "local";
        if (family === "OpenAI") seen.engine = "cloud";
      },
      note: (more) => Object.assign(seen, more),
      // Une étape n'en lance pas une autre : la chaîne s'arrête à un seul emprunt.
      call: (_caller, next) => {
        throw refused(next, "depth");
      },
    };
    const end = (outcome, reason = null) => {
      step = null;
      trace({
        role,
        taskId,
        profileId,
        kind: "step",
        tool,
        decision: "allowed",
        reason,
        outcome,
        durationMs: Date.now() - started,
        ...seen,
      });
    };
    const failed = (e) => {
      end(e instanceof Stopped ? "stopped" : "failed", e instanceof Stopped ? e.code : String(e?.status ?? "internal"));
      throw e;
    };
    let result;
    try {
      result = withRun(inner, work);
    } catch (e) {
      failed(e);
    }
    if (typeof result?.then !== "function") return (end("done"), result);
    return result.then((value) => (end("done"), value), failed);
  }
  return {
    ...base,
    call,
    step: () => step,
    leaving: (family) => {
      throw refused(null, "outside_step", family);
    },
  };
}
