import { DATA, DEMO, ORIGIN } from "../config.mjs";
import { activityRepository } from "../../lib/activity.mjs";
import { certificationRepository } from "../../lib/certifications.mjs";
import { createCvPdf } from "../../lib/cv-pdf.mjs";
import { fail } from "../http/respond.mjs";
import { inferenceService } from "../../lib/inference.mjs";
import { localBenchmark } from "../../lib/pilotage.mjs";
import { mailAccountRepository } from "../../lib/mail-accounts.mjs";
import { notificationRepository } from "../../lib/notifications.mjs";
import { profileRepository } from "../../lib/profiles.mjs";
import { randomBytes } from "node:crypto";
import { resourceRepository } from "../../lib/resource-policy.mjs";
import { watchRepository } from "../../lib/watch-presets.mjs";

// Dépôts partagés par plusieurs domaines.
export function createRepositories(deps) {
  const { db, get, seal, secrets, set, unseal } = deps;
  const benchmark = localBenchmark();
  const profiles = profileRepository(db, { get, set, dataDir: DATA });
  const activity = activityRepository(db, { audit: deps.audit });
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
  const resources = resourceRepository(db, { get, set });
  const inference = inferenceService(db, { get, set, cloudCredentials: () => secrets("ai"), resource: resources });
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
    inference,
  };
}
