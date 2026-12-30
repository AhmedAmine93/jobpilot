// Navigateur partagé par le Hunter et le Guetteur. Chaque lecture a sa session : un agent, un site, un profil jetable
// sans compte ni cookie de ton navigateur. Tu la vois, tu la suspends, tu la reprends, tu la fermes.
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { launchChromium } from "./browser-search.mjs";

const fail = (message, status = 400) => {
  throw Object.assign(Error(message), { status });
};
const env = (name) => process.env[name] ?? "";
/** Emplacements habituels. Edge est livré avec Windows : le Hunter n'a alors rien à télécharger. */
export const ENGINES = Object.freeze({
  chrome: {
    label: "Google Chrome",
    win32: () =>
      ["ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"].map((d) =>
        path.join(env(d), "Google/Chrome/Application/chrome.exe"),
      ),
    darwin: () => ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"],
    linux: () => ["/opt/google/chrome/chrome"],
  },
  msedge: {
    label: "Microsoft Edge",
    win32: () =>
      ["ProgramFiles(x86)", "ProgramFiles"].map((d) => path.join(env(d), "Microsoft/Edge/Application/msedge.exe")),
    darwin: () => ["/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"],
    linux: () => ["/opt/microsoft/msedge/msedge"],
  },
  chromium: { label: "Chromium de JobPilot" },
});
export function detectEngines({ platform = process.platform, exists = fs.existsSync, bundled = null } = {}) {
  return Object.entries(ENGINES).map(([id, engine]) => ({
    id,
    label: engine.label,
    installed:
      id === "chromium" ? !!bundled && exists(bundled) : (engine[platform]?.() ?? []).some((file) => exists(file)),
  }));
}
async function bundledPath() {
  try {
    return (await import("playwright")).chromium.executablePath();
  } catch {
    return null;
  }
}
const hasScreen = () =>
  ["win32", "darwin"].includes(process.platform) || !!process.env.DISPLAY || !!process.env.WAYLAND_DISPLAY;

export const SESSION_STATES = Object.freeze({
  opening: "Ouverture",
  running: "En cours",
  paused: "En pause",
  waiting: "Attend ton intervention",
  done: "Terminée",
  partial: "Terminée en partie",
  blocked: "Bloquée par le site",
  closed: "Fermée",
  failed: "Interrompue",
});
const LIVE = ["opening", "running", "paused", "waiting"];
const HOLD_MS = 4 * 60000;

export function browserService(
  db,
  { get, set, activity = null, launch = launchChromium, clock = Date.now, engines = null, screen = hasScreen },
) {
  db.exec(`CREATE TABLE IF NOT EXISTS browser_sessions(id TEXT PRIMARY KEY,profile_id TEXT NOT NULL,agent TEXT NOT NULL,task_id TEXT,
    source_key TEXT NOT NULL,source TEXT NOT NULL,engine TEXT NOT NULL,visible INTEGER NOT NULL,state TEXT NOT NULL,step TEXT,url TEXT,
    pages INTEGER NOT NULL DEFAULT 0,seen INTEGER NOT NULL DEFAULT 0,kept INTEGER NOT NULL DEFAULT 0,reason TEXT,
    started_at TEXT NOT NULL,updated_at TEXT NOT NULL,ended_at TEXT);
    CREATE INDEX IF NOT EXISTS browser_sessions_profile ON browser_sessions(profile_id,started_at DESC);`);
  const now = () => new Date(clock()).toISOString();
  // Une fenêtre ouverte n'a pas survécu à l'arrêt du serveur. Sa tâche, elle, est reprise par la file.
  db.prepare(
    "UPDATE browser_sessions SET state='failed',reason='JobPilot s’est arrêté pendant la lecture.',ended_at=?,updated_at=? WHERE ended_at IS NULL",
  ).run(now(), now());
  const live = new Map();
  let known = null;
  async function available() {
    if (engines) return engines;
    return (known ??= detectEngines({ bundled: await bundledPath() }));
  }
  const settings = () => {
    const saved = get("browserService", {});
    return { engine: Object.hasOwn(ENGINES, saved.engine) ? saved.engine : "auto", visible: saved.visible ?? screen() };
  };
  function configure(b) {
    if (!b || typeof b !== "object" || Object.keys(b).some((k) => !["engine", "visible"].includes(k)))
      fail("Réglage inconnu.");
    const next = { ...settings(), ...b };
    if ((next.engine !== "auto" && !Object.hasOwn(ENGINES, next.engine)) || typeof next.visible !== "boolean")
      fail("Réglage du navigateur invalide.");
    set("browserService", next);
    return next;
  }
  async function choose() {
    const list = (await available()).filter((e) => e.installed),
      { engine } = settings();
    const found = engine === "auto" ? list[0] : list.find((e) => e.id === engine);
    if (!found)
      fail(
        engine === "auto"
          ? "Aucun navigateur utilisable : installe Chrome ou Edge, ou lance npm run setup:browser."
          : ENGINES[engine].label + " est introuvable sur ce PC.",
        503,
      );
    return found;
  }
  const row = (id) => db.prepare("SELECT * FROM browser_sessions WHERE id=?").get(id);
  const view = (r) => ({
    id: r.id,
    agent: r.agent,
    taskId: r.task_id,
    sourceKey: r.source_key,
    source: r.source,
    engine: ENGINES[r.engine]?.label ?? r.engine,
    visible: !!r.visible,
    state: r.state,
    label: SESSION_STATES[r.state],
    live: live.has(r.id),
    step: r.step,
    url: r.url,
    pages: r.pages,
    seen: r.seen,
    kept: r.kept,
    reason: r.reason,
    startedAt: r.started_at,
    updatedAt: r.updated_at,
    endedAt: r.ended_at,
    // Reprendre après un blocage est un geste du candidat, jamais un nouvel essai automatique.
    actions: live.has(r.id)
      ? [r.state === "paused" || r.state === "waiting" ? "resume" : "pause", "close"]
      : r.state === "blocked" || r.state === "failed"
        ? ["resume"]
        : [],
  });
  const list = (profileId, limit = 40) =>
    db
      .prepare(
        "SELECT * FROM browser_sessions WHERE profile_id=? ORDER BY ended_at IS NOT NULL,started_at DESC,rowid DESC LIMIT ?",
      )
      .all(profileId, limit)
      .map(view);
  async function overview(profileId) {
    return { settings: settings(), engines: await available(), sessions: list(profileId) };
  }
  function patch(id, changes) {
    const names = Object.keys(changes);
    db.prepare("UPDATE browser_sessions SET " + names.map((n) => n + "=?").join(",") + ",updated_at=? WHERE id=?").run(
      ...Object.values(changes),
      now(),
      id,
    );
  }

  /**
   * Ouvre une session. `launch` est appelé par la lecture elle-même ; `step` est attendu avant chaque page : il bloque
   * tant que la session est en pause, et rend la durée passée à attendre pour que le temps de lecture n'en souffre pas.
   */
  async function open({ profileId, agent, taskId = null, sourceKey, source }) {
    const engine = await choose(),
      { visible } = settings(),
      id = randomUUID();
    db.prepare(
      "INSERT INTO browser_sessions(id,profile_id,agent,task_id,source_key,source,engine,visible,state,step,started_at,updated_at) VALUES(?,?,?,?,?,?,?,?,'opening','Ouverture du navigateur',?,?)",
    ).run(id, profileId, agent, taskId, sourceKey, source, engine.id, Number(visible), now(), now());
    db.prepare(
      "DELETE FROM browser_sessions WHERE profile_id=? AND ended_at IS NOT NULL AND id NOT IN (SELECT id FROM browser_sessions WHERE profile_id=? ORDER BY started_at DESC,rowid DESC LIMIT 200)",
    ).run(profileId, profileId);
    const s = { id, profileId, wake: null, browser: null, closing: null };
    live.set(id, s);
    const count = { pages: 0, seen: 0, kept: 0 };
    const stopped = () => Object.assign(Error(s.closing), { status: 409, code: "session_closed", byUser: !!s.byUser });
    /** Attend un geste : reprise, fermeture, ou fin du délai. */
    const hold = (ms) =>
      new Promise((resolve) => {
        const timer = ms ? setTimeout(() => s.wake?.("late"), ms) : null;
        timer?.unref?.();
        s.wake = (why) => {
          clearTimeout(timer);
          s.wake = null;
          resolve(why);
        };
      });
    const session = {
      id,
      visible,
      async launch() {
        const options = { headless: !visible, ...(engine.id === "chromium" ? {} : { channel: engine.id }) };
        try {
          s.browser = await launch(options);
        } catch (e) {
          // Aucun écran (service Windows, session verrouillée) : la lecture continue en arrière-plan et le dit.
          if (!visible) throw e;
          s.browser = await launch({ ...options, headless: true });
          patch(id, { visible: 0, reason: "Fenêtre impossible à afficher ici : lecture en arrière-plan." });
        }
        s.browser.on?.("disconnected", () => {
          if (live.has(id) && !s.leaving) s.closing ??= "Fenêtre fermée ou navigateur arrêté avant la fin.";
          s.wake?.("closed");
        });
        return s.browser;
      },
      async step(label, url) {
        const from = clock();
        if (s.closing) throw stopped();
        while (row(id).state === "paused") if ((await hold()) === "closed" || s.closing) throw stopped();
        count.pages++;
        patch(id, { state: "running", step: label, url: url.slice(0, 500), pages: count.pages });
        return clock() - from;
      },
      progress({ seen = 0, kept = 0 }) {
        count.seen += seen;
        count.kept += kept;
        patch(id, { seen: count.seen, kept: count.kept });
      },
      /** Contrôle d'accès affiché : la fenêtre reste ouverte pour toi, un temps limité. Rend vrai si tu demandes de réessayer. */
      async intervene(reason) {
        if (!row(id).visible) return false;
        patch(id, { state: "waiting", reason: String(reason).slice(0, 300), step: "Le site demande une vérification" });
        activity?.emit("search.browser.waiting", {
          actor: agent,
          profileId,
          entityKind: "search",
          entityId: sourceKey,
          dedup: id,
        });
        const why = await hold(HOLD_MS);
        if (why === "closed" || s.closing) throw stopped();
        if (why !== "resume") return false;
        patch(id, { state: "running", reason: null, step: "Nouvelle lecture de la page" });
        return true;
      },
      closing: () => (s.closing ? stopped() : null),
      /** La lecture ferme elle-même son navigateur : ce n'est pas une panne. */
      leaving: () => {
        s.leaving = true;
      },
      end(error = null, partial = "") {
        if (!live.delete(id)) return;
        const blocked = [401, 403, 429].includes(error?.status);
        const state = s.closing
          ? s.byUser
            ? "closed"
            : "failed"
          : error
            ? blocked
              ? "blocked"
              : "failed"
            : partial
              ? "partial"
              : "done";
        patch(id, {
          state,
          step: null,
          ended_at: now(),
          reason:
            s.closing ||
            (error ? String(error.message).slice(0, 300) : partial ? String(partial).slice(0, 300) : row(id).reason),
        });
      },
    };
    return session;
  }
  const mine = (id, profileId) => {
    const r = typeof id === "string" ? row(id) : null;
    if (!r || r.profile_id !== profileId) fail("Session introuvable.", 404);
    return r;
  };
  function pause(profileId, id) {
    const r = mine(id, profileId);
    if (!live.has(id) || !["opening", "running"].includes(r.state)) fail("Cette session n’est pas en cours.", 409);
    patch(id, { state: "paused" });
    return view(row(id));
  }
  /** Session encore ouverte : elle continue. Session finie sur un blocage : `ended` dit à l'appelant de relancer sa source. */
  function resume(profileId, id) {
    const r = mine(id, profileId),
      s = live.get(id);
    if (!s) {
      if (!["blocked", "failed"].includes(r.state)) fail("Cette session est terminée.", 409);
      return { ...view(r), ended: true };
    }
    if (!["paused", "waiting"].includes(r.state)) fail("Cette session n’est pas en pause.", 409);
    if (r.state === "paused") patch(id, { state: "running" });
    s.wake?.("resume");
    return { ...view(row(id)), ended: false };
  }
  async function close(profileId, id) {
    mine(id, profileId);
    const s = live.get(id);
    if (!s) fail("Cette session est déjà terminée.", 409);
    s.closing = "Fermée par toi.";
    s.byUser = true;
    s.wake?.("closed");
    await s.browser?.close().catch(() => {});
    return view(row(id));
  }
  const closeAll = () =>
    Promise.all(
      [...live.values()].map(async (s) => {
        s.closing ??= "Arrêt d’urgence.";
        s.wake?.("closed");
        await s.browser?.close().catch(() => {});
      }),
    );
  return {
    settings,
    configure,
    overview,
    list,
    open,
    pause,
    resume,
    close,
    closeAll,
    liveCount: () => live.size,
    isLive: (state) => LIVE.includes(state),
  };
}
