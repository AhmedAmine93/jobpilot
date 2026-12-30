// L'équipe : 22 agents, ce que chacun fait, ce qu'il attend des autres et à quel rythme il travaille.
// Table figée dans le code. Un agent ne peut ni s'ajouter, ni changer de rang, ni se donner un outil.
import { randomUUID } from "node:crypto";

const HOUR = 60;
const agent = (role, name, stage, mission, { after = [], every = 24 * HOUR, min = 15, lane = "local" } = {}) =>
  Object.freeze({ role, name, stage, mission, after: Object.freeze(after), every, min, lane });
export const STAGES = Object.freeze([
  "Collecte",
  "Vérification",
  "Analyse",
  "Préparation",
  "Suivi",
  "Appui",
  "Coordination",
]);
/** `lane` : deux agents d'une même voie ne travaillent jamais ensemble. `after` : les agents attendus s'ils sont du passage. */
export const TEAM = Object.freeze([
  agent("daily", "Orchestrateur", 6, "Répartit le travail, vérifie qui peut partir et dans quel ordre.", {
    lane: "coordination",
  }),
  agent("hunter", "Job Hunter", 0, "Cherche les offres sur tes sources autorisées et les enregistre.", {
    after: ["daily"],
    every: 12 * HOUR,
    min: 60,
    lane: "search",
  }),
  agent("watcher", "Guetteur", 0, "Repère les publications de recrutement et les entreprises qui recrutent.", {
    after: ["daily"],
    every: 12 * HOUR,
    min: 60,
    lane: "watch",
  }),
  agent("mail", "Mail Analyst", 0, "Classe les messages reçus et repère les réponses.", {
    after: ["daily"],
    every: HOUR,
    lane: "mail",
  }),
  agent("calendar", "Agenda", 0, "Relit tes disponibilités et signale les conflits d’entretien.", {
    after: ["daily"],
    every: 2 * HOUR,
    lane: "calendar",
  }),
  agent("availability", "Disponibilité", 1, "Vérifie que les annonces enregistrées sont toujours en ligne.", {
    after: ["hunter"],
    every: 24 * HOUR,
    min: 6 * HOUR,
    lane: "search",
  }),
  agent("antifraud", "Anti-arnaque", 1, "Relève les signaux d’arnaque et écarte les offres trop risquées.", {
    after: ["hunter", "watcher"],
    every: 12 * HOUR,
    lane: "analysis",
  }),
  agent("analyst", "Job Analyst", 2, "Compare chaque offre à ton CV et les classe.", {
    after: ["hunter", "watcher", "antifraud"],
    every: 12 * HOUR,
    lane: "analysis",
  }),
  agent("predictive", "Prédiction", 2, "Donne un indice de priorité à chaque offre retenue.", {
    after: ["analyst"],
    every: 12 * HOUR,
    lane: "analysis",
  }),
  agent("cv", "CV Optimizer", 3, "Prépare un brouillon de CV par offre, sans rien inventer.", {
    after: ["analyst", "predictive"],
    every: 12 * HOUR,
    lane: "analysis",
  }),
  agent("application", "Candidatures", 3, "Prépare le dossier. Il attend ta validation, rien ne part.", {
    after: ["cv", "antifraud"],
    every: 12 * HOUR,
    lane: "analysis",
  }),
  agent("quality", "Qualité", 3, "Contrôle chaque dossier avant que tu le valides.", {
    after: ["application"],
    every: 12 * HOUR,
    lane: "analysis",
  }),
  agent("reply", "Réponses", 4, "Prépare un brouillon de réponse aux recruteurs.", {
    after: ["mail"],
    every: HOUR,
    lane: "mail",
  }),
  agent("interview", "Coach entretien", 4, "Prépare une séance pour chaque entretien à venir.", {
    after: ["mail", "calendar"],
    every: 6 * HOUR,
  }),
  agent("negotiation", "Négociation", 4, "Compare les propositions reçues à tes critères.", {
    after: ["mail"],
    every: 24 * HOUR,
  }),
  agent("performance", "Performance", 4, "Mesure ton suivi et repère les relances à faire.", {
    after: ["mail"],
    every: 24 * HOUR,
    lane: "analysis",
  }),
  agent("skills", "Certifications", 4, "Repère les compétences demandées qui te manquent.", {
    after: ["analyst"],
    every: 24 * HOUR,
    lane: "analysis",
  }),
  agent("maintenance", "Maintenance", 5, "Contrôle la base, le disque, les sauvegardes et les services.", {
    after: ["daily"],
    every: 6 * HOUR,
    lane: "support",
  }),
  agent("security", "Cybersécurité", 5, "Relit le journal de sécurité et signale les anomalies.", {
    after: ["daily"],
    every: HOUR,
    lane: "support",
  }),
  agent("diagnostic", "Diagnostic", 5, "Regroupe les échecs et en donne la cause probable.", {
    after: ["maintenance", "hunter", "watcher", "quality"],
    every: 6 * HOUR,
    lane: "support",
  }),
  agent("documentation", "Documentation", 5, "Trouve le guide qui répond aux problèmes du moment.", {
    after: ["diagnostic"],
    every: 24 * HOUR,
    lane: "support",
  }),
  agent("reporting", "Reporting", 6, "Fait le point pour toi : ce qui a été fait, ce qui bloque, quoi décider.", {
    after: ["quality", "reply", "interview", "negotiation", "performance", "skills", "documentation", "availability"],
    every: 12 * HOUR,
    lane: "coordination",
  }),
]);
export const TEAM_ROLES = Object.freeze(TEAM.map((a) => a.role));
const BY_ROLE = new Map(TEAM.map((a) => [a.role, a]));
export const memberOf = (role) => BY_ROLE.get(role) ?? null;

/** Ce qui suit une nouvelle offre, de la vérification au contrôle du dossier. */
export const OFFER_CHAIN = Object.freeze(["antifraud", "analyst", "predictive", "cv", "application", "quality"]);
/** Deux agents peuvent travailler ensemble s'ils n'ont pas la même voie. */
export const together = (role, running) => running.every((other) => memberOf(other)?.lane !== memberOf(role)?.lane);

/** Ordre de départ d'une sélection : chacun après ceux qu'il attend, dans la limite de la sélection. */
export function order(roles) {
  const chosen = new Set(roles),
    placed = [],
    seen = new Set();
  const place = (role) => {
    if (seen.has(role) || !chosen.has(role)) return;
    seen.add(role);
    for (const before of memberOf(role).after) place(before);
    placed.push(role);
  };
  for (const { role } of TEAM) place(role);
  return placed;
}

const fail = (message, status = 400) => {
  throw Object.assign(Error(message), { status });
};
const MAX_EVERY = 7 * 24 * HOUR;

/**
 * Activation, rythmes et passages, par profil. `queue` exécute ; `ready(role)` dit si un agent a de quoi travailler ;
 * `inputs(role)` rend une entrée par tâche à créer (le Hunter en a une par recherche enregistrée).
 */
export function teamPlanner(db, { queue, activity = null, ready, inputs = () => [{}], clock = () => new Date() }) {
  db.exec(`CREATE TABLE IF NOT EXISTS team_state(profile_id TEXT PRIMARY KEY,active INTEGER NOT NULL,since TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS team_schedules(profile_id TEXT NOT NULL,role TEXT NOT NULL,enabled INTEGER NOT NULL,
    every_minutes INTEGER NOT NULL,next_at TEXT,PRIMARY KEY(profile_id,role));
  CREATE TABLE IF NOT EXISTS team_runs(id TEXT PRIMARY KEY,profile_id TEXT NOT NULL,trigger TEXT NOT NULL,roles TEXT NOT NULL,
    absent TEXT NOT NULL,started_at TEXT NOT NULL,finished_at TEXT,outcome TEXT);
  CREATE INDEX IF NOT EXISTS team_runs_profile ON team_runs(profile_id,started_at DESC);`);
  const now = () => clock().toISOString();
  const later = (minutes) => new Date(clock().getTime() + minutes * 60000).toISOString();
  const active = (profileId) => !!db.prepare("SELECT active FROM team_state WHERE profile_id=?").get(profileId)?.active;
  const rows = (profileId) =>
    new Map(
      db
        .prepare("SELECT * FROM team_schedules WHERE profile_id=?")
        .all(profileId)
        .map((r) => [r.role, r]),
    );
  const schedule = (profileId) => {
    const saved = rows(profileId);
    return TEAM.map(({ role, every, min }) => {
      const row = saved.get(role);
      return {
        role,
        enabled: row ? !!row.enabled : true,
        everyMinutes: row?.every_minutes ?? every,
        min,
        nextAt: row?.next_at ?? null,
      };
    });
  };
  const write = (profileId, role, { enabled, everyMinutes, nextAt }) =>
    db
      .prepare(
        `INSERT INTO team_schedules VALUES(?,?,?,?,?) ON CONFLICT(profile_id,role) DO UPDATE SET
         enabled=excluded.enabled,every_minutes=excluded.every_minutes,next_at=excluded.next_at`,
      )
      .run(profileId, role, Number(enabled), everyMinutes, nextAt);
  function configure(profileId, role, b) {
    const member = memberOf(role);
    if (!member) fail("Agent inconnu.");
    if (!b || typeof b !== "object" || Object.keys(b).some((k) => !["enabled", "everyMinutes"].includes(k)))
      fail("Réglage inconnu.");
    const old = schedule(profileId).find((s) => s.role === role),
      enabled = b.enabled ?? old.enabled,
      everyMinutes = b.everyMinutes ?? old.everyMinutes;
    if (typeof enabled !== "boolean") fail("Activation invalide.");
    if (!Number.isInteger(everyMinutes) || everyMinutes < member.min || everyMinutes > MAX_EVERY)
      fail("Fréquence de " + member.min + " minutes à 7 jours pour " + member.name + ".");
    write(profileId, role, {
      enabled,
      everyMinutes,
      nextAt: active(profileId) && enabled ? later(everyMinutes) : null,
    });
    activity?.emit("team.settings.saved", {
      actor: "candidate",
      profileId,
      entityKind: "team",
      entityId: role,
      dedup: randomUUID(),
    });
    return view(profileId);
  }

  /** Crée les tâches d'un passage. Un agent sans matière n'est pas lancé à vide : il est nommé, avec ce qui lui manque. */
  function launch(profileId, roles, trigger) {
    const id = randomUUID(),
      started = [],
      absent = [],
      tasks = new Map(),
      errors = [];
    for (const role of order(roles)) {
      const state = ready(role);
      if (!state.ready) {
        absent.push({ role, reason: state.reason, action: state.action ?? null });
        continue;
      }
      const dependsOn = memberOf(role).after.flatMap((before) => tasks.get(before) ?? []);
      const mine = [];
      for (const input of inputs(role))
        try {
          mine.push(queue.enqueue(role, input, trigger, { teamId: id, dependsOn }).task.id);
        } catch (e) {
          // Plafond de l'agent ou file pleine : les autres partent quand même.
          errors.push({ role, reason: e.message, action: null });
        }
      if (mine.length) {
        tasks.set(role, mine);
        started.push(role);
      }
    }
    absent.push(...errors.filter((e) => !started.includes(e.role)));
    db.prepare("INSERT INTO team_runs(id,profile_id,trigger,roles,absent,started_at) VALUES(?,?,?,?,?,?)").run(
      id,
      profileId,
      trigger,
      JSON.stringify(started),
      JSON.stringify(absent),
      now(),
    );
    db.prepare(
      "DELETE FROM team_runs WHERE profile_id=? AND id NOT IN (SELECT id FROM team_runs WHERE profile_id=? ORDER BY started_at DESC,rowid DESC LIMIT 200)",
    ).run(profileId, profileId);
    if (started.length)
      activity?.emit("team.started", { actor: "daily", profileId, entityKind: "team", entityId: id, dedup: id });
    const saved = schedule(profileId);
    if (active(profileId))
      for (const role of roles) {
        const s = saved.find((x) => x.role === role);
        if (s?.enabled) write(profileId, role, { ...s, nextAt: later(s.everyMinutes) });
      }
    queue.pump?.();
    return run(profileId, id);
  }
  function start(profileId, b) {
    if (b?.confirm !== true) fail("Confirme le démarrage de l’équipe.");
    db.prepare(
      "INSERT INTO team_state VALUES(?,1,?) ON CONFLICT(profile_id) DO UPDATE SET active=1,since=excluded.since",
    ).run(profileId, now());
    const roles = schedule(profileId)
      .filter((s) => s.enabled)
      .map((s) => s.role);
    if (!roles.length) fail("Active au moins un agent.", 409);
    return { run: launch(profileId, roles, "team"), ...view(profileId) };
  }
  /** Un seul agent, tout de suite. S'il n'a rien à traiter, la raison est rendue au lieu d'un passage vide. */
  function runOne(profileId, role, b) {
    if (!memberOf(role)) fail("Agent inconnu.", 404);
    if (b?.confirm !== true) fail("Confirme le lancement de cet agent.");
    const { ready: ok, reason } = ready(role);
    if (!ok) fail(reason, 409);
    const one = launch(profileId, [role], "manual");
    if (!one.roles.length) fail(one.absent[0]?.reason ?? "Lancement impossible.", 429);
    return one;
  }
  /** Arrête la répétition. Les tâches déjà en file restent visibles ; `cancel` les annule aussi. */
  function stop(profileId, b) {
    if (b?.confirm !== true) fail("Confirme l’arrêt de l’équipe.");
    db.prepare(
      "INSERT INTO team_state VALUES(?,0,?) ON CONFLICT(profile_id) DO UPDATE SET active=0,since=excluded.since",
    ).run(profileId, now());
    db.prepare("UPDATE team_schedules SET next_at=NULL WHERE profile_id=?").run(profileId);
    if (b.cancel === true)
      for (const t of queue.status(profileId).tasks)
        if (["queued", "running"].includes(t.state) && t.trigger !== "manual") queue.cancel(t.id, profileId);
    return view(profileId);
  }
  /** À chaque minute : ceux dont l'heure est venue partent ensemble, dans l'ordre. */
  function tick(profileId) {
    if (!active(profileId)) return null;
    const at = now(),
      due = schedule(profileId).filter((s) => s.enabled && (!s.nextAt || s.nextAt <= at) && !queue.hasActive(s.role));
    if (!due.length) return null;
    return launch(
      profileId,
      due.map((s) => s.role),
      "scheduled",
    );
  }
  /** Passage de relais : le travail trouvé par un agent appelle les suivants, sans attendre leur heure. */
  function relay(profileId, roles) {
    const enabled = new Set(
      schedule(profileId)
        .filter((s) => s.enabled)
        .map((s) => s.role),
    );
    const next = roles.filter((role) => enabled.has(role) && !queue.hasActive(role));
    return next.length ? launch(profileId, next, "relay") : null;
  }
  const OVER = ["succeeded", "failed", "interrupted", "canceled", "waiting"];
  function run(profileId, id) {
    const row = db.prepare("SELECT * FROM team_runs WHERE id=? AND profile_id=?").get(id, profileId);
    if (!row) return null;
    const all = queue.team(id);
    // Une tentative reprise remplace celle qui a été coupée.
    const replaced = new Set(all.map((t) => t.parent_id).filter(Boolean));
    const tasks = all.filter((t) => !replaced.has(t.id));
    const count = (...states) => tasks.filter((t) => states.includes(t.view.state)).length;
    const over = tasks.every((t) => OVER.includes(t.state) || t.view.state === "deferred");
    const absent = JSON.parse(row.absent);
    let outcome = row.outcome;
    if (over && tasks.length && !row.finished_at) {
      outcome =
        count("done") === tasks.length && !absent.length
          ? "complete"
          : count("done", "partial", "degraded")
            ? "partial"
            : "failed";
      db.prepare("UPDATE team_runs SET finished_at=?,outcome=? WHERE id=?").run(now(), outcome, id);
      if (row.trigger === "team")
        activity?.emit("team.completed", { actor: "daily", profileId, entityKind: "team", entityId: id, dedup: id });
    }
    return {
      id,
      trigger: row.trigger,
      startedAt: row.started_at,
      finishedAt: row.finished_at ?? (over && tasks.length ? now() : null),
      outcome: over ? outcome : "running",
      roles: JSON.parse(row.roles),
      absent,
      total: tasks.length,
      done: count("done"),
      partial: count("partial", "degraded"),
      failed: count("failed", "interrupted", "canceled"),
      deferred: count("deferred"),
      waiting: count("waiting"),
      running: count("running"),
      tasks: tasks.map(({ id, role, state, view, started_at, finished_at }) => ({
        id,
        role,
        state,
        view,
        startedAt: started_at,
        finishedAt: finished_at,
      })),
    };
  }
  const recent = (profileId, limit = 5) =>
    db
      .prepare("SELECT id FROM team_runs WHERE profile_id=? ORDER BY started_at DESC,rowid DESC LIMIT ?")
      .all(profileId, limit)
      .map((r) => run(profileId, r.id));
  function view(profileId) {
    const plan = new Map(schedule(profileId).map((s) => [s.role, s])),
      on = active(profileId);
    return {
      active: on,
      since: db.prepare("SELECT since FROM team_state WHERE profile_id=?").get(profileId)?.since ?? null,
      stages: STAGES,
      agents: TEAM.map(({ role, name, stage, mission, after }) => {
        const { enabled, everyMinutes, min, nextAt } = plan.get(role),
          state = ready(role),
          task = queue.latest(role, profileId);
        return {
          role,
          name,
          stage,
          mission,
          after,
          enabled,
          everyMinutes,
          minMinutes: min,
          nextAt: on && enabled ? nextAt : null,
          ready: state.ready,
          missing: state.ready ? null : { reason: state.reason, action: state.action ?? null },
          task: task && {
            id: task.id,
            ...task.view,
            trigger: task.trigger,
            attempt: task.attempt,
            startedAt: task.started_at,
            finishedAt: task.finished_at,
          },
        };
      }),
      runs: recent(profileId),
    };
  }
  return { active, schedule, configure, start, runOne, stop, tick, relay, launch, run, view };
}
