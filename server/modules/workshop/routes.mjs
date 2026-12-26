import { DATA } from "../../config.mjs";
import { assertHarmless } from "../../../lib/antivirus.mjs";
import { SOURCE_REGISTRY, factualDraft, requirements, skillReference } from "../../../lib/recruitment-tools.mjs";
import { alertQueue, benchmarkPreset, trackingReport } from "../../../lib/pilotage.mjs";
import { body, fail, redactError, response } from "../../http/respond.mjs";
import { createDocx, decodeUpload, zipStored } from "../../../lib/office-docs.mjs";
import { previewDocument } from "../../../lib/documents.mjs";
import { hardwareInfo } from "../../../lib/hardware.mjs";
import { isBrowserInstalled } from "../../../lib/browser-search.mjs";
import { now } from "../../shared/dates.mjs";
import { parseIsolated } from "../../../lib/sandbox.mjs";
import { safeUrl } from "../../../public/core.mjs";
import { secureStoredMail } from "../../../lib/mail-security.mjs";

import { requireText } from "../../http/validate.mjs";
// Atelier carrière, confidentialité et pilotage.
export function createWorkshopRoutes(deps) {
  const {
    activity,
    agents,
    allJobs,
    applications,
    benchmark,
    db,
    get,
    inference,
    mailById,
    mailState,
    pdfBusy,
    privacy,
    profiles,
    queue,
    requiredJob,
    resources,
    strictDocuments,
    transaction,
    workspace,
  } = deps;
  return async function workshopRoutes({ p, req, res, u }) {
    // Career workshop: all operations local, explicit writes and bounded previews.
    if (p === "/api/workshop" && req.method === "GET") {
      const q = profiles.active();
      return response(res, 200, {
        profileId: q.id,
        profileVersion: q.version,
        sourceRegistry: SOURCE_REGISTRY,
        skillReference: skillReference(),
        privacy: privacy.status(),
        workspace: workspace.list(q),
        runtime: hardwareInfo({ dataDir: DATA }),
        resource: resources.status(),
      });
    }
    if (p === "/api/workshop/resources" && req.method === "POST") {
      if (agents.busy() || inference.status().busy) fail("Attends la fin du cycle.", 409);
      return response(res, 200, resources.configure(await body(req)));
    }
    if (p === "/api/workshop/import-preview" && req.method === "POST") {
      const b = await body(req),
        bytes = decodeUpload(b);
      await assertHarmless(bytes);
      try {
        return response(res, 200, await parseIsolated("offers", bytes, { format: b.format, mapping: b.mapping }));
      } catch (e) {
        fail(redactError(e.message));
      }
    }
    if (p === "/api/workshop/document-preview" && req.method === "POST") {
      const b = await body(req),
        q = profiles.requireProfile(b.profileId);
      if (pdfBusy.has(q.id)) fail("Extraction en cours.", 409);
      pdfBusy.add(q.id);
      try {
        const bytes = decodeUpload(b);
        await assertHarmless(bytes);
        return response(res, 200, {
          ...(await previewDocument(bytes, b.format, { ocr: b.ocr === true, strict: strictDocuments() })),
          profileVersion: q.version,
          profileId: q.id,
        });
      } finally {
        pdfBusy.delete(q.id);
      }
    }
    if (p === "/api/workshop/document-confirm" && req.method === "POST") {
      const b = await body(req),
        q = profiles.requireProfile(b.profileId);
      if (
        agents.busy() ||
        b.confirm !== true ||
        q.version !== b.expectedVersion ||
        typeof b.text !== "string" ||
        !b.text.trim() ||
        b.text.length > 60000
      )
        fail("Confirme le texte relu et la version actuelle.", 409);
      return response(
        res,
        200,
        transaction(() => {
          const updated = profiles.update(q.id, { cv: b.text, expectedVersion: q.version });
          activity.emit("cv.document.reviewed", {
            actor: "candidate",
            profileId: q.id,
            entityKind: "profile",
            entityId: q.id,
            dedup: updated.version,
          });
          return profiles.summary(updated);
        }),
      );
    }
    if (p === "/api/workshop/docx" && req.method === "POST") {
      const b = await body(req),
        file = createDocx(b.text, b.layout || "standard");
      res.writeHead(200, {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": "attachment; filename=CV-JobPilot.docx",
        "Content-Length": file.length,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      return res.end(file);
    }
    if (p === "/api/workshop/analysis" && req.method === "GET") {
      const q = profiles.active(),
        j = requiredJob(u.searchParams.get("jobId"));
      return response(res, 200, { ...requirements(j, q), ...factualDraft(j, q) });
    }
    if (p === "/api/workshop/evidence" && req.method === "POST") {
      const b = await body(req),
        q = profiles.active();
      if (agents.busy() || b.confirm !== true || b.expectedVersion !== q.version)
        fail("Confirme la version actuelle.", 409);
      if (!Array.isArray(b.languages) || !Array.isArray(b.certifications)) fail("Langues et qualifications requises.");
      const candidate = { ...q.candidate, languages: b.languages, certifications: b.certifications };
      return response(
        res,
        200,
        transaction(() => {
          const updated = profiles.updateCandidate(q.id, { candidate, expectedVersion: q.version });
          activity.emit("profile.evidence.updated", {
            actor: "candidate",
            profileId: q.id,
            entityKind: "profile",
            entityId: q.id,
            dedup: updated.version,
          });
          return updated;
        }),
      );
    }
    if (p === "/api/workshop/criteria" && req.method === "POST") {
      const b = await body(req),
        q = profiles.active();
      if (agents.busy() || b.confirm !== true || q.version !== b.expectedVersion)
        fail("Version ou confirmation invalide.", 409);
      for (const [k, max] of [
        ["maxDistance", 500],
        ["maxHours", 80],
      ])
        if (b[k] != null && (!Number.isFinite(b[k]) || b[k] < 0 || b[k] > max)) fail("Limite invalide.");
      if (!["", "junior", "intermediaire", "senior"].includes(b.seniority)) fail("Séniorité invalide.");
      return response(
        res,
        200,
        profiles.updateCandidate(q.id, {
          expectedVersion: q.version,
          candidate: {
            ...q.candidate,
            target: { ...q.candidate.target, seniority: b.seniority, maxDistance: b.maxDistance, maxHours: b.maxHours },
          },
        }),
      );
    }
    if (p === "/api/workshop/followup" && req.method === "POST") {
      const b = await body(req);
      requireText(b, "jobId");
      return response(res, 200, workspace.followup(profiles.active(), b));
    }
    if (p === "/api/workshop/dossier-zip" && req.method === "POST") {
      const b = await body(req),
        d = applications.detail(b.id, profiles.active().id);
      if (
        b.confirm !== true ||
        b.expectedRevision !== d.revision ||
        b.digest !== d.digest ||
        !d.approvedVersionId ||
        d.stale
      )
        fail("Valide le dossier actuel et confirme l'export privé.", 409);
      const links = Array.isArray(b.links)
        ? b.links
            .slice(0, 10)
            .map((x) => safeUrl(x))
            .filter((u) => u && u.startsWith("https://"))
        : [];
      const archive = zipStored([
        ["CV-approuve.pdf", applications.pdf(d.id)],
        ["lettre.txt", d.snapshot.body || ""],
        [
          "reponses.json",
          JSON.stringify({ answers: d.snapshot.answers, customQuestions: d.snapshot.customQuestions }, null, 2),
        ],
        ["portfolio-liens.txt", links.join("\n")],
        [
          "manifest.json",
          JSON.stringify(
            {
              dossierId: d.id,
              revision: d.revision,
              versionId: d.approvedVersionId,
              pdfSha256: d.pdfSha256,
              exportedAt: now(),
              note: "Liens portfolio déclarés et relus, non vérifiés par JobPilot. Aucun envoi.",
            },
            null,
            2,
          ),
        ],
      ]);
      res.writeHead(200, {
        "Content-Type": "application/zip",
        "Content-Disposition": "attachment; filename=dossier-jobpilot-prive.zip",
        "Content-Length": archive.length,
        "Cache-Control": "no-store",
      });
      return res.end(archive);
    }
    if (p === "/api/workshop/spontaneous" && req.method === "POST")
      return response(res, 200, workspace.prepareSpontaneous(profiles.active(), await body(req)));
    if (p === "/api/workshop/note" && req.method === "POST")
      return response(res, 200, workspace.createNote(profiles.active(), await body(req)));
    if (p === "/api/workshop/note" && req.method === "DELETE") {
      const b = await body(req);
      if (b.confirm !== true) fail("Confirme la suppression.");
      requireText(b, "id");
      return response(res, 200, workspace.removeNote(profiles.active(), b.id));
    }
    if (p === "/api/workshop/deadline" && req.method === "POST")
      return response(res, 200, workspace.deadline(profiles.active(), await body(req)));
    if (p === "/api/workshop/deadline" && req.method === "PATCH") {
      const b = await body(req);
      requireText(b, "id");
      return response(res, 200, workspace.complete(profiles.active(), b));
    }
    if (["/api/workshop/mail-thread", "/api/workshop/mail-link"].includes(p) && profiles.active().id !== "principal")
      fail("Utilise un compte de messagerie associé au profil.", 403);
    if (p === "/api/workshop/mail-thread" && req.method === "GET") {
      const m = mailById(u.searchParams.get("id"));
      if (!m) fail("Message introuvable.", 404);
      const messages = db
        .prepare("SELECT payload FROM mails")
        .all()
        .map((r) => secureStoredMail(JSON.parse(r.payload)))
        .filter((r) => r.id === m.id || (m.threadId && r.threadId === m.threadId && r.provider === m.provider))
        .sort((a, b) => String(b.received || "").localeCompare(String(a.received || "")));
      return response(res, 200, {
        threadId: m.threadId || null,
        messages: messages.slice(0, 40).map((r) => ({
          id: r.id,
          subject: r.subject,
          received: r.received,
          linkedJob: r.linkedJob || null,
          category: r.category,
        })),
        ambiguous: new Set(messages.map((r) => r.linkedJob).filter(Boolean)).size > 1,
      });
    }
    if (p === "/api/workshop/mail-link" && req.method === "POST")
      return response(res, 200, workspace.linkMail(await body(req)));
    if (p === "/api/privacy/consent" && req.method === "POST")
      return response(res, 200, privacy.consent(await body(req)));
    if (p === "/api/privacy/retention" && req.method === "POST") {
      const b = await body(req);
      if (b.confirm !== true) fail("Confirmation requise.");
      return response(res, 200, privacy.retention(b.days));
    }
    if (p === "/api/privacy/profile" && req.method === "GET")
      return response(res, 200, privacy.deletionPreview(u.searchParams.get("id") || profiles.active().id));
    if (p === "/api/privacy/profile/export" && req.method === "POST") {
      const b = await body(req);
      if (b.confirm !== true) fail("Confirme l'export privé.");
      return response(res, 200, privacy.profileExport(b.profileId));
    }
    if (p === "/api/privacy/profile" && req.method === "DELETE") {
      if (agents.busy() || queue.busy() || applications.busy() || pdfBusy.size)
        fail("Attends la fin des opérations.", 409);
      return response(res, 200, privacy.deleteProfile(await body(req)));
    }
    if (p === "/api/privacy/purge" && req.method === "GET") return response(res, 200, privacy.purgePreview());
    if (p === "/api/privacy/purge" && req.method === "DELETE")
      return response(res, 200, privacy.purge(await body(req)));
    if (p === "/api/privacy/mail" && req.method === "GET") {
      const { ids, ...result } = privacy.oldMailPreview(u.searchParams.get("provider"));
      return response(res, 200, result);
    }
    if (p === "/api/privacy/mail" && req.method === "DELETE") {
      if (mailState.syncBusy || mailState.imapBusy) fail("Synchronisation en cours.", 409);
      return response(res, 200, privacy.pruneMail(await body(req)));
    }
    // Les filtres peuvent nommer une entreprise : l'interface les envoie dans le corps, jamais dans l'adresse.
    if (p === "/api/pilotage" && ["GET", "POST"].includes(req.method)) {
      const filters = req.method === "POST" ? await body(req) : Object.fromEntries(u.searchParams);
      const ds = db
          .prepare("SELECT job_id,profile_id,approved_version_id,proof FROM career_applications")
          .all()
          .map((d) => ({
            jobId: d.job_id,
            profileId: d.profile_id,
            approvedVersionId: d.approved_version_id,
            proof: d.proof ? JSON.parse(d.proof) : null,
          })),
        vs = db.prepare("SELECT id,profile_id FROM versions").all(),
        h = hardwareInfo({ dataDir: DATA });
      return response(res, 200, {
        onboarded: get("onboardingComplete", false),
        alerts: alertQueue(
          profiles.active().id === "principal"
            ? db
                .prepare("SELECT payload FROM mails")
                .all()
                .map((r) => JSON.parse(r.payload))
            : [],
          get("alertDecisions", {}),
        ),
        tracking: trackingReport(allJobs(), ds, vs, filters),
        hardware: {
          ...h,
          runtime: { node: process.version, browser: isBrowserInstalled(), sqlite: true },
          suggested: benchmarkPreset(h, benchmark.status()),
        },
        benchmark: benchmark.status(),
      });
    }
  };
}
