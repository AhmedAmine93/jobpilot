import { DATA, DEMO, ORIGIN } from "../config.mjs";
import os from "node:os";
import { activityRepository } from "../../lib/activity.mjs";
import { componentRegistry } from "../../lib/components.mjs";
import { localPlan } from "../../lib/resource-plan.mjs";
import { certificationRepository } from "../../lib/certifications.mjs";
import { createCvPdf } from "../../lib/cv-pdf.mjs";
import { fail } from "../http/respond.mjs";
import { inferenceService } from "../../lib/inference.mjs";
import { localBenchmark } from "../../lib/pilotage.mjs";
import { mailAccountRepository } from "../../lib/mail-accounts.mjs";
import { notificationRepository } from "../../lib/notifications.mjs";
import { profileRepository } from "../../lib/profiles.mjs";
import { randomBytes } from "node:crypto";
import { diskMeter } from "../../lib/limits.mjs";
import { resourceRepository } from "../../lib/resource-policy.mjs";
import { watchRepository } from "../../lib/watch-presets.mjs";

// Dépôts partagés par plusieurs domaines.
export function createRepositories(deps) {
  // Les accords sont lus au moment d'agir : le module qui les garde est créé plus tard.
  const allowed = (kind) => deps.privacy?.allowed(kind) !== false;
  const { db, get, seal, secrets, set, unseal } = deps;
  const benchmark = localBenchmark();
  const profiles = profileRepository(db, { get, set, dataDir: DATA });
  const activity = activityRepository(db, { audit: deps.audit, trace: deps.agentTrace });
  const notifications = notificationRepository(db, { get, set });
  const watches = watchRepository({ get, set });
  const certifications = certificationRepository(db, { activity });
  const legacySending = new Set();
  const csrf = randomBytes(32).toString("hex");
  const accounts = mailAccountRepository(db, {
    seal,
    unseal,
    profiles,
    origin: ORIGIN,
    disabled: DEMO,
    assertAllowed: () => deps.privacy?.assertAllowed("mail"),
    activity,
    attachment: (profileId, versionId) => {
      if (typeof versionId !== "string" || versionId.length > 100) fail("Version invalide.");
      const v = db.prepare("SELECT text FROM versions WHERE id=? AND profile_id=?").get(versionId, profileId);
      if (!v) fail("Version CV hors profil.", 404);
      const pdf = createCvPdf(v.text);
      if (pdf.length > 3 * 1024 * 1024) fail("CV trop volumineux.");
      return pdf;
    },
  });

  const accountTimer = setInterval(() => {
    accounts.autoSync().catch(() => {});
  }, 60000);
  accountTimer.unref();
  const pdfBusy = new Set();
  const disk = diskMeter(DATA);
  const resources = resourceRepository(db, { get, set, disk });
  const components = componentRegistry({ get, set, models: () => inference.models() });
  const totalGiB = Math.min(os.totalmem(), process.constrainedMemory() || Infinity) / 1073741824;
  function inferencePlan({ model = null, context } = {}) {
    const { freeMiB, loadPerCore } = resources.pressure();
    return localPlan({
      totalGiB,
      freeMiB,
      loadPerCore,
      cores: os.availableParallelism(),
      policy: resources.settings(),
      model,
      context,
      measures: inference.measures(),
    });
  }
  const noEngine = async () => fail("Moteur local désactivé en démonstration.", 403);
  const inference = inferenceService(db, {
    ...(DEMO ? { fetcher: noEngine } : {}),
    get,
    set,
    cloudCredentials: () => (allowed("cloud") ? secrets("ai") : null),
    resource: resources,
    plan: inferencePlan,
    approved: components.requireModel,
  });
  return {
    benchmark,
    profiles,
    activity,
    notifications,
    watches,
    certifications,
    legacySending,
    csrf,
    accounts,
    pdfBusy,
    resources,
    components,
    totalGiB,
    inferencePlan,
    inference,
  };
}
