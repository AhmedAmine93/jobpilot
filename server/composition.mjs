import { createStore } from "./storage/database.mjs";
import { createRepositories } from "./core/repositories.mjs";
import { createCareerService } from "./modules/career/service.mjs";
import { createJobsService } from "./modules/jobs/service.mjs";
import { createMailService } from "./modules/mail/service.mjs";
import { createWorkshopService } from "./modules/workshop/service.mjs";
import { createWatchService } from "./modules/watch/service.mjs";
import { createApplicationsService } from "./modules/applications/service.mjs";
import { createAgentsService } from "./modules/agents/service.mjs";
import { createMobileService } from "./modules/mobile/service.mjs";
import { createSystemService } from "./modules/system/service.mjs";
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
import { auditLog } from "../lib/audit.mjs";
import { seedDemo } from "./demo-seed.mjs";
import { DEMO, VERSION } from "./config.mjs";

// Seul endroit qui connaît tous les modules : ils ne s’importent jamais entre eux.
export async function compose({ isListening }) {
  const app = { isListening, log: createLogger() };
  Object.assign(app, createStore(app));
  app.audit = auditLog(app.db, { version: VERSION });
  Object.assign(app, createRepositories(app));
  Object.assign(app, createCareerService(app));
  Object.assign(app, createJobsService(app));
  Object.assign(app, createMailService(app));
  Object.assign(app, createWorkshopService(app));
  // La file est créée plus tard par le module agents.
  Object.assign(app, createWatchService({ ...app, queue: { paused: () => app.queue.paused() } }));
  Object.assign(app, createApplicationsService(app));
  Object.assign(app, createAgentsService(app));
  Object.assign(app, await createMobileService(app));
  Object.assign(app, createSystemService(app));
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
  ].map((create) => create(app));
  return app;
}
