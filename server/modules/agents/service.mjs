import { agentEngine } from "../../../lib/agents.mjs";
import { clean } from "../../http/respond.mjs";
import { controlRoom } from "../../../lib/control-room.mjs";
import { setDirectRun } from "../../../lib/agent-contracts.mjs";
import { createRun } from "../../../lib/agent-runtime.mjs";
import { now } from "../../shared/dates.mjs";
import { randomUUID } from "node:crypto";
import { taskQueue } from "../../../lib/task-queue.mjs";

// Agents, file de tâches et salle de coordination.
export function createAgentsService(deps) {
  const {
    activity,
    agentTrace,
    aiText,
    allJobs,
    availabilityConfig,
    availabilityMonitor,
    certifications,
    collectPublications,
    db,
    event,
    get,
    inference,
    jobById,
    mailReport,
    profiles,
    publicationsDue,
    resources,
    runAvailabilityCycle,
    runWatch,
    set,
    watchConfigured,
    watchState,
    watcher,
    watches,
  } = deps;
  const agents = agentEngine(db, {
    inference,
    activity,
    scanPublications: async (trigger) => {
      const p = profiles.active().id,
        r = await collectPublications(p, trigger === "planifié");
      return { ...r, ...watcher.scan(p) };
    },
    onHandoffs: (profile, role) => {
      try {
        return room.consume(profile, role);
      } catch {
        deps.log.warn("agents.room.unavailable");
        return 0;
      }
    },
    mailReport,
    get,
    set,
    allJobs,
    jobById,
    profiles,
    certifications,
    hunt: (presetId) => runWatch({ id: presetId }, true),
    aiAvailable: () => Boolean(get("ai")),
    aiRewrite: (job, profile) => aiText(job, "cv", profile),
    saveVersion: (draft, text) => {
      const id = randomUUID();
      db.prepare(
        "INSERT INTO versions(id,job_id,label,text,created,profile_id,profile_label) VALUES(?,?,?,?,?,?,?)",
      ).run(id, draft.jobId, clean(draft.label, 180) || "CV agent", text, now(), draft.profileId, draft.profileLabel);
      event(draft.jobId, "cv", "Brouillon agent validé (" + draft.profileLabel + ")");
      return id;
    },
  });
  // A single local worker executes persisted tasks, never external writes.
  const taskScope = () => ({ profileId: profiles.active().id, profileVersion: profiles.active().version });
  const queue = taskQueue(db, {
    log: deps.log,
    audit: deps.audit,
    snapshot: taskScope,
    current: taskScope,
    resource: resources.pressure,
    perDay: () => resources.settings().tasksPerDay,
    draining: () => deps.health.stopping(),
    run: (role, input, trigger) =>
      role === "availability" ? runAvailabilityCycle() : agents.run(role, input, trigger),
    busy: () => agents.busy() || watchState.watchBusy || watchState.healthBusy,
    activity,
    trace: agentTrace.record,
    halted: () => deps.emergencyActive(),
  });
  // Un agent appelé depuis un écran passe par les mêmes droits. Seuls un refus et une sortie
  // réseau laissent une ligne : une lecture locale n'agit sur rien, et la base chiffrée s'écrit en entier à chaque ligne.
  setDirectRun((role) => {
    const { profileId, profileVersion } = taskScope();
    return createRun({
      role,
      profileId,
      still: () => {
        const at = taskScope();
        return at.profileId === profileId && at.profileVersion === profileVersion ? null : "profile_changed";
      },
      trace: (row) => {
        if (row.decision === "refused" || row.target) agentTrace.record(row);
      },
    });
  });
  const room = controlRoom(db, { queue });
  room.materialize(profiles.active().id);
  const roomTimer = setInterval(() => {
    try {
      room.materialize(profiles.active().id);
    } catch {}
  }, 3000);
  roomTimer.unref();

  const workerTimer = setInterval(() => {
    queue.execute().catch(() => {});
  }, 1000);
  workerTimer.unref();
  const agentTimer = setInterval(() => {
    if (queue.paused() || queue.profilePaused(profiles.active().id)) return;
    const next = watches.due()[0],
      last = get("watchLastRun");
    if (
      next &&
      !watchState.watchBusy &&
      watchConfigured() &&
      !(Date.now() < Date.parse(get("watchPausedUntil", ""))) &&
      (!last || Date.now() - Date.parse(last) >= 10000)
    ) {
      try {
        queue.enqueue("hunter", { presetId: next.id }, "scheduled");
      } catch {}
    }
    if (agents.due())
      try {
        queue.enqueue("daily", {}, "scheduled");
      } catch {}
    if (publicationsDue(profiles.active().id) && !queue.hasActive("watcher"))
      try {
        queue.enqueue("watcher", {}, "scheduled");
      } catch {}
    if (
      availabilityMonitor.status().enabled &&
      !watchState.watchBusy &&
      !watchState.healthBusy &&
      !queue.hasActive("availability") &&
      availabilityMonitor.plan(allJobs(), availabilityConfig()).length
    )
      try {
        queue.enqueue("availability", {}, "scheduled");
      } catch {}
  }, 60000);
  agentTimer.unref();
  return { agents, queue, room };
}
