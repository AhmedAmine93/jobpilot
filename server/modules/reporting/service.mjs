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
  return { reporting };
}
