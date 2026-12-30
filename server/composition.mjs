import { createStore } from "./storage/database.mjs";
import { createRepositories } from "./core/repositories.mjs";
import { createCareerService } from "./modules/career/service.mjs";
import { createJobsService } from "./modules/jobs/service.mjs";
import { createMailService } from "./modules/mail/service.mjs";
import { createWorkshopService } from "./modules/workshop/service.mjs";
import { createWatchService } from "./modules/watch/service.mjs";
import { createApplicationsService } from "./modules/applications/service.mjs";
import { createAgentsService } from "./modules/agents/service.mjs";
import { createAssuranceService } from "./modules/assurance/service.mjs";
import { createProtectionService } from "./modules/protection/service.mjs";
import { createReportingService } from "./modules/reporting/service.mjs";
import { createSupportService } from "./modules/support/service.mjs";
import { createMobileService } from "./modules/mobile/service.mjs";
import { createSystemService } from "./modules/system/service.mjs";
import { createAssuranceRoutes } from "./modules/assurance/routes.mjs";
import { createProtectionRoutes } from "./modules/protection/routes.mjs";
import { createReportingRoutes } from "./modules/reporting/routes.mjs";
import { createSupportRoutes } from "./modules/support/routes.mjs";
import { createMailRoutes } from "./modules/mail/routes.mjs";
import { createPlanningRoutes } from "./modules/planning/routes.mjs";
import { createMobileRoutes } from "./modules/mobile/routes.mjs";
import { createSystemRoutes } from "./modules/system/routes.mjs";
import { createWorkshopRoutes } from "./modules/workshop/routes.mjs";
import { createProfilesRoutes } from "./modules/profiles/routes.mjs";
import { createWatchRoutes } from "./modules/watch/routes.mjs";
import { createOverviewRoutes } from "./modules/overview/routes.mjs";
import { createAgentsRoutes } from "./modules/agents/routes.mjs";
import { createApplicationsRoutes } from "./modules/applications/routes.mjs";
import { createCareerRoutes } from "./modules/career/routes.mjs";
import { createJobsRoutes } from "./modules/jobs/routes.mjs";
import { createLogger } from "../lib/logger.mjs";
import { logBuffer } from "../lib/log-buffer.mjs";
import { auditLog } from "../lib/audit.mjs";
import { agentTrace } from "../lib/agent-trace.mjs";
import { haltWhen } from "../lib/agent-runtime.mjs";
import { egressGuard } from "../lib/limits.mjs";
import { httpCounters } from "../lib/metrics.mjs";
import { serviceHealth } from "../lib/service-health.mjs";
import { seedDemo } from "./demo-seed.mjs";
import { DEMO, VERSION } from "./config.mjs";

// Seul endroit qui connaît tous les modules : ils ne s’importent jamais entre eux.
export async function compose({ isListening }) {
  // Le journal part sur la sortie standard ; ses dernières lignes restent lisibles dans l'interface.
  const logs = logBuffer();
  const write = (line) => {
    logs.add(line);
    process.stdout.write(line);
  };
  const app = { isListening, logs, log: createLogger({ write }) };
  Object.assign(app, createStore(app));
  app.audit = auditLog(app.db, { version: VERSION });
  app.counters = httpCounters();
  app.health = serviceHealth(app.db, {
    get: app.get,
    set: app.set,
    version: VERSION,
    log: app.log,
    audit: app.audit,
    onBeat: app.unlockRuntime.touch,
  });
  // Avant tout connecteur : chaque appel HTTP sortant du serveur passe par ce compteur.
  app.egress = egressGuard(app.db, { perDay: () => app.resources.settings().externalPerDay, log: app.log });
  globalThis.fetch = app.egress.wrap(globalThis.fetch);
  // Lu à chaque sortie, dans la base : un arrêt posé par le téléphone ou avant un redémarrage vaut aussi.
  app.emergencyActive = () => app.get("emergencyStop", {}).active === true;
  haltWhen(app.emergencyActive);
  app.agentTrace = agentTrace(app.db, { active: () => app.profiles.active().id });
  Object.assign(app, createProtectionService(app));
  Object.assign(app, createRepositories(app));
  Object.assign(app, createCareerService(app));
  Object.assign(app, createJobsService(app));
  Object.assign(app, createMailService(app));
  Object.assign(app, createWorkshopService(app));
  // La file est créée plus tard par le module agents.
  Object.assign(
    app,
    createWatchService({
      ...app,
      queue: { paused: () => app.queue.paused(), profilePaused: (id) => app.queue.profilePaused(id) },
      applicationsOf: (id) => app.applications.list(id),
    }),
  );
  // Un accord retiré coupe les automatismes et les accès déjà ouverts, tout de suite.
  app.consentRevoked = (kind) => {
    if (kind === "cloud") {
      app.agents.configure({ cloudReview: false });
      if (!app.inference.status().busy) app.inference.configure({ strategy: false });
    }
    if (kind === "mobile") revokeDevices();
  };
  const revokeDevices = () => {
    for (const device of app.pairing.devices()) if (!device.revoked) app.pairing.revoke(device.id);
  };
  /** Mot de passe changé après un doute : téléphones et autres PC doivent être associés de nouveau. */
  app.closeOtherSessions = () => {
    revokeDevices();
    app.workers.revokeAll();
  };
  // La garde (Qualité, incidents) dépend des dossiers : elle est branchée juste après.
  app.guard = { assertExternal: (context) => app.externalGuard(context) };
  Object.assign(app, createApplicationsService(app));
  Object.assign(app, createAgentsService(app));
  // Cinq démarrages ratés de suite : l'interface reste ouverte pour réparer, les agents attendent un accord.
  if (app.health.looping) app.queue.setPaused(true);
  Object.assign(app, createAssuranceService(app));
  Object.assign(app, createReportingService(app));
  Object.assign(app, await createMobileService(app));
  Object.assign(app, createSystemService(app));
  Object.assign(app, createSupportService(app));
  if (app.finishSchema()) app.audit.act("schema.migrated");
  if (DEMO) seedDemo(app);
  // L’ordre est celui de la résolution des routes.
  app.routes = [
    createMailRoutes,
    createPlanningRoutes,
    createMobileRoutes,
    createSystemRoutes,
    createWorkshopRoutes,
    createProfilesRoutes,
    createWatchRoutes,
    createOverviewRoutes,
    createAgentsRoutes,
    createApplicationsRoutes,
    createCareerRoutes,
    createJobsRoutes,
    createAssuranceRoutes,
    createReportingRoutes,
    createSupportRoutes,
    createProtectionRoutes,
  ].map((create) => create(app));
  return app;
}
