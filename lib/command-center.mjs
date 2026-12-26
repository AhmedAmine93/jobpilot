// Centre de commandement (JP-233, JP-237) : état réel par agent, durées mesurées, coût déclaré et fraîcheur.
// Lecture seule. Une mesure absente vaut null, jamais zéro ni estimation présentée comme un fait.
const DAY = 86400000;
const percentile = (sorted, p) =>
  sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)] : null;

export function commandCenter(db, { room, queue, resources, emergency, incidents, clock = () => Date.now() }) {
  return function overview(profileId) {
    const live = room.snapshot(profileId);
    const mine = "json_extract(CASE WHEN json_valid(scope) THEN scope END,'$.profileId')=?";
    const since = (days) => new Date(clock() - days * DAY).toISOString();
    const tasks = db
      .prepare(
        "SELECT id,role,state,started_at,finished_at,error_code FROM career_tasks WHERE " +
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
    const usage = resources.status();
    return {
      asOf: new Date(clock()).toISOString(),
      emergency: emergency.status(),
      openIncidents: incidents.list(profileId).incidents.filter((i) => i.state === "open").length,
      queue: { paused: live.paused, pending: live.pending, counts: queue.status(profileId).counts },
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
