import { applicationPrefill } from "./prefill.mjs";
import { applicationRepository } from "../../../lib/applications.mjs";
import { clean, fail } from "../../http/respond.mjs";
import { now } from "../../shared/dates.mjs";
import { launchChromium } from "../../../lib/browser-search.mjs";
import { predictiveRepository } from "../../../lib/predictive.mjs";
import { randomUUID } from "node:crypto";

// Dossiers de candidature et estimation.
export function createApplicationsService(deps) {
  const {
    activity,
    allJobs,
    db,
    event,
    get,
    graph,
    guard,
    jobById,
    legacySending,
    oauthConfig,
    patchJob,
    profiles,
    requiredJob,
    watcher,
  } = deps;
  const predictive = predictiveRepository(db, { recruiterFeatures: watcher.features });
  const applicationAccount = () =>
    oauthConfig().send && get("outlookToken") && get("outlookAccountId")
      ? { ref: get("outlookAccountId"), label: get("outlookAccount") || "Compte Outlook connecté" }
      : null;
  const applications = applicationRepository(db, {
    predictive,
    guard,
    jobById,
    allJobs,
    requireProfile: profiles.requireProfile,
    versionById: (id) => (typeof id === "string" ? db.prepare("SELECT * FROM versions WHERE id=?").get(id) : null),
    legacyAttempt: (id) => !!db.prepare("SELECT id FROM sends WHERE job_id=? AND kind='candidature' LIMIT 1").get(id),
    legacyBusy: (id) => legacySending.has(id),
    account: applicationAccount,
    activity,
    saveVersion: (d) => {
      const id = randomUUID();
      db.prepare(
        "INSERT INTO versions(id,job_id,label,text,created,profile_id,profile_label) VALUES(?,?,?,?,?,?,?)",
      ).run(id, d.jobId, clean(d.label, 180), d.cv, now(), d.profileId, d.profileLabel);
      event(d.jobId, "cv", "Version du dossier de candidature validée");
      return id;
    },
    onRecorded: (id, proof) => {
      const j = requiredJob(id),
        pending = ["À étudier", "À préparer", "À reprendre"].includes(j.status);
      patchJob(
        j,
        {
          ...(pending ? { status: "Candidature envoyée" } : {}),
          appliedAt: j.appliedAt || proof.date,
          cvVersion: j.cvVersion && !pending ? j.cvVersion : proof.versionId,
          ...(proof.recipient ? { contact: proof.recipient } : {}),
        },
        proof.actor,
      );
    },
    send: async ({ to, subject, body, pdf, accountRef }) => {
      if (applicationAccount()?.ref !== accountRef) fail("Compte Outlook modifié.", 403);
      const message = {
        subject,
        body: { contentType: "Text", content: body },
        toRecipients: [{ emailAddress: { address: to } }],
        attachments: [
          {
            "@odata.type": "#microsoft.graph.fileAttachment",
            name: "CV.pdf",
            contentType: "application/pdf",
            contentBytes: pdf.toString("base64"),
          },
        ],
      };
      return graph("/me/sendMail", { method: "POST", body: JSON.stringify({ message, saveToSentItems: true }) });
    },
  });
  const prefill = applicationPrefill({ applications, profiles, guard, audit: deps.audit, launch: launchChromium });
  return { prefill, predictive, applications };
}
