import { agentContext } from "../../../lib/agent-contracts.mjs";
import { voiceService } from "../../../lib/voice.mjs";
import { voiceFolder } from "../../voice-folder.mjs";
import { createAssistant } from "./assistant.mjs";
import { reportingRepository } from "../../../lib/reporting.mjs";

// Reporting : lecture seule sur les données du profil demandé.
export function createReportingService(deps) {
  const { activity, allJobs, applications, db, get, incidents, profiles, quality, queue, set } = deps;
  const reporting = reportingRepository(db, {
    requireProfile: profiles.requireProfile,
    allJobs,
    dossiers: (id) => applications.list(id),
    inspect: (id) => quality.inspect(applications.context(id)),
    health: (id) => ({
      paused: queue.paused(),
      incidents: incidents.list(id).incidents.filter((i) => i.state === "open").length,
    }),
    activity,
    get,
    set,
  });
  const timer = setInterval(() => {
    for (const profile of profiles.all())
      try {
        reporting.digest(profile.id);
      } catch {
        deps.log.warn("reporting.digest_failed");
      }
  }, 15 * 60000);
  timer.unref();
  // Toute question au modèle passe par le contrôle des droits de Reporting, comme pour un autre agent.
  deps.asReporting = (capability, work) => agentContext("reporting", { [capability]: work }).call(capability);
  const voice = voiceService({ dir: voiceFolder(), get, set });
  const assistant = createAssistant(deps);
  // Reporting demande un appel quand un agent est vraiment bloqué, si le candidat l'a voulu, une fois par heure au plus.
  const callTimer = setInterval(() => {
    try {
      const profileId = profiles.active().id,
        reason = voice.status().settings.calls && assistant.attention(profileId).find((x) => x.level === "blocked");
      if (reason && !deps.emergencyActive())
        activity.emit("reporting.call.requested", {
          actor: "reporting",
          profileId,
          entityKind: "profile",
          entityId: profileId,
          dedup: new Date().toISOString().slice(0, 13),
        });
    } catch {
      deps.log.warn("reporting.call_failed");
    }
  }, 60000);
  callTimer.unref();
  return { reporting, assistant, voice };
}
