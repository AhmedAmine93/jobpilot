import { describeRun, missingSources } from "../../../lib/run-summary.mjs";
import { memberOf } from "../../../lib/team.mjs";

const TRIGGERS = {
  manual: "Toi",
  scheduled: "Horaire",
  retry: "Reprise à la main",
  team: "Équipe",
  relay: "Relais d’un agent",
};
const clip = (v, n) => String(v ?? "").slice(0, n);

/**
 * Une ligne par exécution, relue dans quatre journaux : la tâche, son cycle, ses étapes et ses appels au modèle. Ce qui
 * n'a pas été mesuré vaut null. Une tentative de calcul sans réponse est comptée à part et ne passe jamais pour une réponse.
 */
export function createExecutions({ db, queue }) {
  const exists = (table) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table);
  function calls(taskId) {
    if (!exists("inference_calls")) return [];
    return db
      .prepare(
        "SELECT provider,model,status,input_tokens AS input,output_tokens AS output,seconds,tokens_per_second AS speed,gpu_percent AS gpu,context,error FROM inference_calls WHERE task_id=? ORDER BY created",
      )
      .all(taskId);
  }
  const steps = (taskId) =>
    exists("agent_trace")
      ? db
          .prepare(
            "SELECT tool,target,state,decision,reason,duration_ms AS ms FROM agent_trace WHERE task_id=? AND kind='step' ORDER BY rowid LIMIT 60",
          )
          .all(taskId)
      : [];
  function read(task, full = false) {
    const run = db
        .prepare(
          "SELECT id,status,result,error FROM agent_runs WHERE task_id=? ORDER BY started DESC,rowid DESC LIMIT 1",
        )
        .get(task.id),
      result = run?.result ? JSON.parse(run.result) : null,
      ai = calls(task.id),
      answered = ai.filter((c) => c.status === "terminé"),
      did = steps(task.id),
      missing = missingSources(result),
      ended = task.finished_at;
    const tried = ai.length > 0,
      // Ce que le cycle a utilisé pour de vrai, pas ce qui était réglé.
      engine = answered.length ? "modèle" : "règles";
    const left = [
      ...(task.view.action ? [task.view.action] : []),
      ...missing.map((m) => m.name + " : " + (m.reason ?? "non lu")),
      ...(result?.waiting ? [result.waiting + " dossier(s) à valider"] : []),
    ].slice(0, 8);
    const produced = describeRun(task.role, result);
    return {
      id: task.id,
      runId: run?.id ?? null,
      role: task.role,
      agent: memberOf(task.role)?.name ?? task.role,
      trigger: TRIGGERS[task.trigger] ?? task.trigger,
      teamId: task.team_id,
      attempt: task.attempt,
      deferrals: task.deferrals ?? 0,
      startedAt: task.started_at,
      finishedAt: ended,
      durationMs: ended && task.started_at ? Date.parse(ended) - Date.parse(task.started_at) : null,
      state: task.view.state,
      label: task.view.label,
      reason: task.view.reason ?? clip(run?.error, 250) ?? null,
      source: task.view.source,
      resumeAt: task.view.resumeAt,
      produced,
      engine,
      model: answered.at(-1)?.model ?? null,
      // Sans réponse du modèle, les règles ont fait le travail : c'est dit, avec la cause.
      fallback:
        tried && !answered.length
          ? clip(ai.at(-1)?.error, 200) || "Le modèle n’a pas répondu."
          : (result?.local?.reason ?? null),
      ai: tried
        ? {
            answers: answered.length,
            failures: ai.length - answered.length,
            inputTokens: ai.reduce((n, c) => n + (c.input ?? 0), 0),
            outputTokens: ai.reduce((n, c) => n + (c.output ?? 0), 0),
            seconds: Math.round(ai.reduce((n, c) => n + (c.seconds ?? 0), 0) * 10) / 10,
            tokensPerSecond: answered.at(-1)?.speed ?? null,
            gpuPercent: ai.findLast((c) => c.gpu !== null)?.gpu ?? null,
          }
        : null,
      tools: [...new Set(did.map((s) => s.tool).filter(Boolean))],
      sources: [
        ...new Set([
          ...did.map((s) => s.target).filter(Boolean),
          ...(Array.isArray(result?.sources) ? result.sources.map((s) => s.name).filter(Boolean) : []),
        ]),
      ],
      remaining: left,
      ...(full
        ? {
            steps: did,
            calls: ai,
            missing,
            details: Array.isArray(result?.sources) ? result.sources : [],
          }
        : {}),
    };
  }
  function list(profileId, { role = null, state = null, limit = 60 } = {}) {
    const rows = queue.history(profileId, { role, limit: state ? 300 : limit }).map((t) => read(t));
    return { executions: (state ? rows.filter((r) => r.state === state) : rows).slice(0, limit) };
  }
  function detail(profileId, id) {
    const task = queue.history(profileId, { id, limit: 1 })[0];
    if (!task) throw Object.assign(Error("Exécution introuvable."), { status: 404 });
    return read(task, true);
  }
  return { list, detail };
}
