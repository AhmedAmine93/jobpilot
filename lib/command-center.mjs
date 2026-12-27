// Centre de commandement (JP-233, JP-237) : état réel par agent, durées mesurées, coût déclaré et fraîcheur.
import { confinement } from "./confinement.mjs";

// Lecture seule. Une mesure absente vaut null, jamais zéro ni estimation présentée comme un fait.
const DAY = 86400000;
const percentile = (sorted, p) =>
  sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] : null;

// Actes externes, chemin par chemin : [table, colonne d'état, filtre du profil]. Les deux tables sans profil
// appartiennent aux boîtes du profil principal. Un contact écrit par mail est déjà compté avec son envoi.
const ACTS = [
  ["career_applications", "state", "profile_id=?"],
  ["mailbox_send_intents", "state", "profile_id=?"],
  ["recruiter_outreach", "state", "profile_id=? AND intent_id IS NULL"],
  ["career_reply_drafts", "state", null],
  ["sends", "status", null],
];
const ACT_STATES = {
  waiting: ["draft", "approved", "pending"],
  sending: ["sending", "en cours", "tentative"],
  sent: ["accepted", "accepté", "declared", "recorded"],
  uncertain: ["uncertain", "incertain/échec"],
};
export function commandCenter(
  db,
  { room, queue, resources, emergency, incidents, outgoing = () => [], trace = null, clock = () => Date.now() },
) {
  const exists = (table) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table);
  function acts(profileId) {
    const total = Object.fromEntries(Object.keys(ACT_STATES).map((k) => [k, 0]));
    for (const [table, column, mine] of ACTS) {
      if (!exists(table) || (!mine && profileId !== "principal")) continue;
      const rows = db
        .prepare(
          `SELECT ${column} AS state,COUNT(*) AS n FROM ${table}${mine ? " WHERE " + mine : ""} GROUP BY ${column}`,
        )
        .all(...(mine ? [profileId] : []));
      for (const { state, n } of rows)
        for (const [name, states] of Object.entries(ACT_STATES)) if (states.includes(state)) total[name] += n;
    }
    return total;
  }
  function connectors(profileId) {
    const today = new Map(outgoing().map((row) => [row.destination, row])),
      last = new Map((trace?.targets(profileId) ?? []).map((row) => [row.target, row]));
    return [...new Set([...last.keys(), ...today.keys()])].sort().map((name) => ({
      name,
      last: last.has(name)
        ? { state: last.get(name).state, reason: last.get(name).reason, at: last.get(name).at }
        : null,
      callsToday: today.get(name)?.calls ?? 0,
      refusedToday: today.get(name)?.refused ?? 0,
    }));
  }

  return function overview(profileId) {
    const live = room.snapshot(profileId);
    const mine = "json_extract(CASE WHEN json_valid(scope) THEN scope END,'$.profileId')=?";
    const since = (days) => new Date(clock() - days * DAY).toISOString();
    const tasks = db
      .prepare(
        "SELECT id,role,state,started_at,finished_at,stop_requested_at,error_code FROM career_tasks WHERE " +
          mine +
          " AND created_at>=? ORDER BY created_at DESC LIMIT 5000",
      )
      .all(profileId, since(30));
    const last = db.prepare(
      "SELECT event_id,occurred_at FROM career_activity WHERE profile_id=? AND actor=? ORDER BY sequence DESC LIMIT 1",
    );
    const agents = live.agents.map((agent) => {
      const own = tasks.filter((t) => t.role === agent.role);
      const recent = own.filter((t) => (t.finished_at || "") >= since(1));
      const durations = own
        .filter((t) => t.state === "succeeded" && t.started_at && t.finished_at)
        .map((t) => Date.parse(t.finished_at) - Date.parse(t.started_at))
        .sort((a, b) => a - b);
      const event = last.get(profileId, agent.role);
      return {
        role: agent.role,
        label: agent.label,
        state: agent.state,
        task: own.find((t) => ["running", "queued"].includes(t.state))?.id || null,
        last:
          own
            .filter((t) => t.finished_at)
            .slice(0, 1)
            .map((t) => ({ state: t.state, reason: t.error_code, at: t.finished_at }))[0] ?? null,
        done24h: recent.filter((t) => t.state === "succeeded").length,
        failed24h: recent.filter((t) => ["failed", "interrupted"].includes(t.state)).length,
        durationMs: { samples: durations.length, p50: percentile(durations, 0.5), p95: percentile(durations, 0.95) },
        proof: event
          ? {
              eventId: event.event_id,
              at: event.occurred_at,
              ageMinutes: Math.max(0, Math.round((clock() - Date.parse(event.occurred_at)) / 60000)),
            }
          : null,
      };
    });
    const usage = resources.status(),
      jobs = queue.status(profileId),
      busy = tasks.find((t) => t.state === "running");
    return {
      asOf: new Date(clock()).toISOString(),
      emergency: emergency.status(),
      openIncidents: incidents.list(profileId).incidents.filter((i) => i.state === "open").length,
      queue: { paused: live.paused, profilePaused: jobs.profilePaused, pending: live.pending, counts: jobs.counts },
      running: busy
        ? {
            task: busy.id,
            role: busy.role,
            since: busy.started_at,
            tool: jobs.step?.tool ?? null,
            stopRequestedAt: busy.stop_requested_at,
          }
        : null,
      acts: acts(profileId),
      connectors: connectors(profileId),
      confinement: confinement(),
      agents,
      pressure: usage.pressure,
      // Jetons déclarés par le fournisseur, distincts de la réservation prudente. Aucun montant n'est calculé.
      ai: ["Ollama", "OpenAI"].map((provider) => {
        const row = usage.stats.find((s) => s.provider === provider);
        return {
          provider,
          paid: provider === "OpenAI",
          calls: row?.calls || 0,
          declaredTokens: row?.reportedTokens ?? null,
          reservedTokens: row?.reservedTokens ?? null,
        };
      }),
      notice: "Durées mesurées sur 30 jours. Les jetons réservés sont une borne de sécurité, pas une facture.",
    };
  };
}
