import fs from "node:fs";
import { CATEGORIES, STATUSES } from "../../../public/core.mjs";
import { DEMO, VERSION } from "../../config.mjs";
import { IMAP_HOSTS } from "../../../lib/mail-providers.mjs";
import { createCompatibility } from "./compatibility.mjs";
import { now } from "../../shared/dates.mjs";
import { response } from "../../http/respond.mjs";
import { secureStoredMail } from "../../../lib/mail-security.mjs";

// Chargement initial et sauvegarde.
export function createOverviewRoutes(deps) {
  const {
    activity,
    agents,
    allJobs,
    applications,
    availabilityMonitor,
    calendar,
    certifications,
    csrf,
    db,
    get,
    gmail,
    imapStatus,
    inference,
    interviews,
    learning,
    negotiation,
    notifications,
    oauthConfig,
    profiles,
    publicWatch,
    queue,
    replies,
    secrets,
    watches,
  } = deps;
  const compatibility = createCompatibility();
  return async function overviewRoutes({ p, req, res }) {
    if (p === "/api/bootstrap" && req.method === "GET") {
      const profile = profiles.active(),
        jobs = compatibility(allJobs(), profile.cv);
      return response(res, 200, {
        demo: DEMO,
        version: VERSION,
        onboarded: get("onboardingComplete", false),
        profile: { ...profile, hasOriginalPDF: fs.existsSync(profiles.pdfPath(profile.id)) },
        profiles: profiles.all().map(profiles.summary),
        jobs,
        csrf,
        metadata: get("importStats", { importedRows: 0, duplicates: 0 }),
        applications: applications.list(),
        statuses: STATUSES,
        categories: CATEGORIES,
        watch: publicWatch(),
        inference: inference.status(),
        gmail: gmail.status(),
        imap: imapStatus(),
        imapProviders: Object.keys(IMAP_HOSTS),
        outlook: {
          ...oauthConfig(),
          connected: Boolean(get("outlookToken")),
          lastSync: get("lastSync"),
          syncDetails: get("syncDetails"),
          syncError: get("syncError"),
          account: get("outlookAccount"),
        },
        ai: { configured: Boolean(get("ai")), model: secrets("ai")?.model || "gpt-4.1-mini" },
        events: db.prepare("SELECT * FROM events ORDER BY id DESC LIMIT 200").all(),
        versions: db
          .prepare("SELECT id,job_id,label,created,profile_id,profile_label FROM versions ORDER BY created DESC")
          .all(),
      });
    }
    if (p === "/api/backup" && req.method === "GET")
      return response(res, 200, {
        format: "jobpilot-backup-v3",
        queue: queue.backup(),
        notifications: notifications.backup(),
        calendar: calendar.backup(),
        replies: replies.backup(),
        applications: applications.backup(),
        activity: activity.backup(),
        date: now(),
        profile: profiles.active(),
        profiles: profiles.all(),
        activeProfileId: profiles.active().id,
        watchPresets: watches.all(),
        availabilitySchedule: availabilityMonitor.status(),
        jobs: allJobs(),
        events: db.prepare("SELECT * FROM events").all(),
        versions: db.prepare("SELECT * FROM versions").all(),
        mails: db
          .prepare("SELECT payload FROM mails")
          .all()
          .map((r) => secureStoredMail(JSON.parse(r.payload))),
        certificationRecords: certifications.records(),
        certificationProgress: certifications.progressRecords(),
        learningPlans: learning.backup(),
        interviewSessions: interviews.backup(),
        negotiation: negotiation.backup(),
        agents: agents.backup(),
        inference: inference.status(),
        boards: get("boards", []),
      });
  };
}
