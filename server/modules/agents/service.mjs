import { agentEngine } from "../../../lib/agents.mjs";
import { OFFER_CHAIN, teamPlanner, together } from "../../../lib/team.mjs";
import { clean } from "../../http/respond.mjs";
import { createCycles } from "./cycles.mjs";
import { createExecutions } from "./executions.mjs";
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
  const { cycles, readiness, risky } = createCycles(deps);
  const agents = agentEngine(db, {
    cycles,
    refused: risky,
    inference,
    activity,
    scanPublications: async (trigger) => {
      const p = profiles.active().id,
        r = await collectPublications(p, trigger === "planifié");
      const known = deps.companies(p);
      return {
        ...r,
        ...watcher.scan(p),
        companies: known.length,
        suggestions: known.filter((c) => c.suggestion).length,
      };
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
    hunt: (presetId, sources) => runWatch({ id: presetId, sources }, true),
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
  // Un seul serveur exécute la file. Aucune tâche n’écrit à l’extérieur.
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
      role === "availability"
        ? runAvailabilityCycle({ force: ["équipe", "relais", "manuel"].includes(trigger) })
        : agents.run(role, input, trigger),
    busy: () => watchState.watchBusy || watchState.healthBusy,
    // Deux agents de voies différentes avancent ensemble. La recherche et la vérification partagent les mêmes sites.
    capacity: () => (resources.pressure().blocked ? 1 : resources.settings().parallelAgents),
    compatible: (role, running) =>
      together(role, running) &&
      (!["hunter", "availability"].includes(role) || (!watchState.watchBusy && !watchState.healthBusy)),
    onFinished: (task, result) => relay(task, result),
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

  const team = teamPlanner(db, {
    queue,
    activity,
    ready: readiness,
    // Le Hunter a une tâche par recherche enregistrée : l'une peut être reportée pendant que l'autre avance.
    inputs: (role) =>
      role === "daily" ? [{ team: true }] : role === "hunter" ? huntable().map((p) => ({ presetId: p.id })) : [{}],
  });
  const huntable = () => {
    const all = watches.all().filter((p) => p.keywords),
      planned = all.filter((p) => p.auto);
    return planned.length
      ? planned
      : all
          .filter((p) => p.id === watches.selected().id)
          .concat(all)
          .slice(0, 1);
  };
  /** Ce qu'un agent vient de trouver part aux suivants, sauf si l'équipe entière est déjà en route derrière lui. */
  function relay(task, result) {
    const profileId = profiles.active().id,
      found = result.result ?? {};
    if (["hunter", "watcher"].includes(task.role)) retryPaused(task, found);
    if (task.team_id && queue.team(task.team_id).some((t) => t.state === "queued" && t.id !== task.id)) return;
    if (task.role === "hunter" && found.added) team.relay(profileId, OFFER_CHAIN);
    if (task.role === "watcher" && found.imported) team.relay(profileId, OFFER_CHAIN);
    if (task.role === "mail" && found.relevant) team.relay(profileId, ["reply", "interview"]);
  }
  /** Une source en pause est redemandée seule, à l'heure qu'elle a donnée. Les autres ne sont pas sollicitées deux fois. */
  function retryPaused(task, found) {
    const waiting = (found.sources ?? []).filter(
      (s) => s.resumeAt && ["paused", "failed", "partial"].includes(s.state),
    );
    if (!waiting.length || task.attempt >= 3) return;
    const at = waiting.map((s) => s.resumeAt).sort()[0];
    queue.enqueue(
      "hunter",
      { presetId: task.input.presetId, sources: [...new Set(waiting.map((s) => s.key))] },
      "relay",
      {
        attempt: task.attempt + 1,
        notBefore: at,
        reason: {
          kind: waiting[0].kind === "internal" ? "internal" : "provider",
          source: waiting
            .map((s) => s.name)
            .join(", ")
            .slice(0, 80),
          message: waiting[0].reason ?? "Source en pause.",
        },
      },
    );
  }

  /**
   * Pause, reprise ou fermeture d'une fenêtre. Reprendre une session déjà finie relance sa seule source : le blocage est
   * levé parce que le candidat le demande, jamais tout seul. Un quota du site reste respecté.
   */
  async function steerBrowser(profileId, id, op) {
    if (op === "pause") return deps.browsers.pause(profileId, id);
    if (op === "close") return deps.browsers.close(profileId, id);
    const session = deps.browsers.resume(profileId, id);
    if (!session.ended) return session;
    const [kind, ref] = session.sourceKey.split(":");
    if (session.agent === "watcher") {
      if (!deps.publications.lift(profileId, ref))
        throw Object.assign(Error("Ce site a demandé une pause : elle est respectée."), { status: 409 });
      return { ...session, task: queue.enqueue("watcher").task };
    }
    const paused = deps.providerPauses.detail(session.sourceKey);
    if (paused?.kind === "quota")
      throw Object.assign(
        Error(
          "Quota du site : reprise à " +
            new Date(paused.until).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) +
            ".",
        ),
        { status: 409 },
      );
    deps.providerPauses.lift(session.sourceKey);
    if (!["browser", "careers"].includes(kind)) throw Object.assign(Error("Source inconnue."), { status: 404 });
    return {
      ...session,
      task: queue.enqueue("hunter", { presetId: huntable()[0].id, sources: [session.sourceKey] }).task,
    };
  }

  const workerTimer = setInterval(() => {
    try {
      queue.pump();
    } catch {
      deps.log.warn("agents.queue.unavailable");
    }
  }, 1000);
  workerTimer.unref();
  const agentTimer = setInterval(() => {
    if (queue.paused() || queue.profilePaused(profiles.active().id)) return;
    // Équipe démarrée : un seul calendrier pour tous. Sinon, les anciennes planifications continuent, une par une.
    if (team.active(profiles.active().id)) return void team.tick(profiles.active().id);
    const next = watches.due()[0];
    if (next && watchConfigured() && !queue.hasActive("hunter")) {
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
  return { agents, queue, room, team, steerBrowser, executions: createExecutions({ db, queue }) };
}
