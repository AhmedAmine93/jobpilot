import { commandCenter } from "../../../lib/command-center.mjs";
import { emergencyStop } from "../../../lib/emergency-stop.mjs";
import { incidentRepository } from "../../../lib/incidents.mjs";
import { assessOffer } from "../../../lib/offer-risk.mjs";
import { sendQuota } from "../../../lib/limits.mjs";
import { qualityRepository } from "../../../lib/quality-review.mjs";

// Contrôle Qualité, anti-arnaque et incidents : une seule garde pour tous les actes externes de candidature.
export function createAssuranceService(deps) {
  const { activity, allJobs, applications, calendar, db, get, jobById, profiles, queue, resources, room, set } = deps;
  const { transaction } = deps;
  const transmitted = () => [
    ...applications.list().map((d) => ({ jobId: d.jobId, title: d.title, company: d.company, state: d.state })),
    ...allJobs()
      .filter((j) => j.appliedAt)
      .map((j) => ({ jobId: j.id, title: j.title, company: j.company, state: "recorded" })),
  ];
  const quality = qualityRepository(db, {
    jobById,
    requireProfile: profiles.requireProfile,
    transmitted,
    activity,
  });
  const incidents = incidentRepository(db, {
    profiles,
    jobById,
    dossiers: (id) => applications.list(id),
    suspend: applications.suspend,
    inspect: (id) => quality.inspect(applications.context(id)),
    room,
    calendar,
    // Même chemin que l'écran Profil : version, validation et événement.
    updateTarget: (id, profile, target) =>
      transaction(() => {
        const next = profiles.updateCandidate(id, {
          expectedVersion: profile.version,
          candidate: { ...profile.candidate, target },
        });
        activity.emit("profile.updated", {
          actor: "candidate",
          profileId: id,
          entityKind: "profile",
          entityId: id,
          dedup: next.version,
        });
        return next;
      }),
    activity,
  });
  const emergency = emergencyStop(db, { queue, activity, get, set });
  const command = commandCenter(db, {
    room,
    queue,
    resources,
    emergency,
    incidents,
    outgoing: deps.egress.usage,
    trace: deps.agentTrace,
  });
  const sends = sendQuota(db, { limit: () => resources.settings().sendsPerDay });
  // Commun à tous les envois, réponses comprises : arrêt d'urgence et plafond du jour.
  const sendGuard = (profileId) => {
    emergency.assertReleased();
    if (queue.profilePaused(profileId))
      throw Object.assign(Error("Profil en pause : reprends-le dans Commandement avant tout envoi."), { status: 423 });
    sends.assertRoom(profileId);
  };
  const externalGuard = (context) => {
    sendGuard(context.dossier.profileId);
    incidents.assertClear(context.dossier.profileId, context.dossier.jobId);
    quality.assertClear(context);
  };
  // Envois sans dossier (Outlook direct, prise de contact) : incident ouvert ou annonce très risquée.
  const outreachGuard = (profileId, job = null) => {
    sendGuard(profileId);
    incidents.assertClear(profileId, job?.id || "");
    if (job && assessOffer(job).level === "high")
      throw Object.assign(Error("Annonce signalée par l’anti-arnaque : passe par un dossier et lève l’anomalie."), {
        status: 409,
      });
  };
  return { quality, incidents, emergency, command, externalGuard, outreachGuard, sendGuard, sends };
}
