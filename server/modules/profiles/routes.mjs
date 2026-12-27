import fs from "node:fs";
import { assertHarmless } from "../../../lib/antivirus.mjs";
import { body, fail, response } from "../../http/respond.mjs";
import { candidateSearch } from "../../../lib/candidate-profile.mjs";
import { createCvPdf } from "../../../lib/cv-pdf.mjs";
import { extractPdfText } from "../../../lib/documents.mjs";
import { normalize } from "../../../public/core.mjs";
import { onboardingInput } from "../../../lib/pilotage.mjs";

// Profils, candidat et CV.
export function createProfilesRoutes(deps) {
  const { activity, agents, files, inference, pdfBusy, profiles, set, strictDocuments } = deps;
  const { transaction, watchState, watches } = deps;
  return async function profilesRoutes({ p, req, res, u }) {
    if (p === "/api/onboarding" && req.method === "POST") {
      const b = await body(req),
        p = profiles.active(),
        fields = onboardingInput(b, p);
      if (agents.busy() || inference.status().busy) fail("Attends la fin du cycle.", 409);
      return response(
        res,
        200,
        transaction(() => {
          const q = profiles.update(p.id, { ...fields, expectedVersion: p.version });
          if (b.mode === "rules") {
            inference.configure({ mode: "rules", strategy: false });
            agents.configure({ cloudReview: false });
          }
          set("onboardingComplete", true);
          return profiles.summary(q);
        }),
      );
    }
    if (p === "/api/candidate" && req.method === "GET") {
      const q = profiles.requireProfile(u.searchParams.get("profileId"));
      return response(res, 200, { profileId: q.id, version: q.version, candidate: q.candidate });
    }
    if (p === "/api/candidate" && req.method === "PATCH") {
      if (agents.busy()) fail("Attends la fin du cycle avant de modifier le profil.", 409);
      const b = await body(req);
      const q = transaction(() => {
        const q = profiles.updateCandidate(b.profileId, b);
        activity.emit("profile.updated", {
          actor: "candidate",
          profileId: q.id,
          entityKind: "profile",
          entityId: q.id,
          dedup: q.version,
        });
        return q;
      });
      return response(res, 200, { profileId: q.id, version: q.version, candidate: q.candidate });
    }
    if (p === "/api/candidate/search" && req.method === "POST") {
      if (watchState.watchBusy || watchState.healthBusy || agents.busy())
        fail("Attends la fin de la recherche ou du cycle.", 409);
      const b = await body(req),
        q = profiles.requireProfile(b.profileId);
      if (q.version !== b.expectedVersion) fail("Profil modifié : recharge-le.", 409);
      return response(res, 201, watches.save(candidateSearch(q)));
    }
    if (p === "/api/profiles" && req.method === "POST") {
      if (agents.busy()) fail("Attends la fin du cycle.", 409);
      const b = await body(req);
      return response(
        res,
        201,
        transaction(() => {
          if (b.copyFrom) profiles.own(b.copyFrom);
          const q = profiles.create(b);
          activity.emit("profile.created", {
            actor: "candidate",
            profileId: q.id,
            entityKind: "profile",
            entityId: q.id,
            dedup: q.id,
          });
          return profiles.summary(q);
        }),
      );
    }
    if (p === "/api/profiles/activate" && req.method === "POST") {
      if (agents.busy()) fail("Attends la fin du cycle.", 409);
      const b = await body(req);
      return response(res, 200, profiles.summary(profiles.activate(b.id)));
    }
    if (p === "/api/profile" && req.method === "PATCH") {
      const b = await body(req);
      if (agents.busy()) fail("Attends la fin du cycle.", 409);
      return response(
        res,
        200,
        transaction(() => {
          const q = profiles.update(profiles.own(b.id).id, b);
          activity.emit("profile.updated", {
            actor: "candidate",
            profileId: q.id,
            entityKind: "profile",
            entityId: q.id,
            dedup: q.version,
          });
          return { ok: true, profile: profiles.summary(q) };
        }),
      );
    }
    if (p === "/api/cv/original" && req.method === "GET") {
      const f = profiles.pdfPath(u.searchParams.get("profileId"));
      if (!fs.existsSync(f)) fail("PDF source indisponible", 404);
      const pdf = files.read(f);
      res.writeHead(200, {
        "Content-Type": "application/pdf",
        "Content-Length": pdf.length,
        "Cache-Control": "no-store",
        "Content-Disposition": "inline; filename=CV-original.pdf",
        "X-Content-Type-Options": "nosniff",
      });
      return res.end(pdf);
    }
    if (p === "/api/cv/original" && req.method === "POST") {
      const b = await body(req),
        profile = profiles.requireProfile(b.profileId);
      if (typeof b.base64 !== "string" || b.base64.length > 4194304 || !/^[A-Za-z0-9+/=]+$/.test(b.base64))
        fail("PDF invalide ou trop volumineux (3 Mo maximum)");
      const bytes = Buffer.from(b.base64, "base64");
      if (bytes.length > 3 * 1024 * 1024 || bytes.subarray(0, 5).toString() !== "%PDF-")
        fail("Sélectionne un PDF valide");
      if (pdfBusy.has(profile.id)) fail("Une extraction est déjà en cours pour ce profil.", 409);
      pdfBusy.add(profile.id);
      try {
        await assertHarmless(bytes);
        const extraction = await extractPdfText(bytes, { strict: strictDocuments() });
        files.write(profiles.pdfPath(profile.id), bytes);
        return response(res, 201, { ok: true, profileId: profile.id, extraction });
      } finally {
        pdfBusy.delete(profile.id);
      }
    }
    if (p === "/api/cv/extract" && req.method === "POST") {
      const b = await body(req),
        profile = profiles.requireProfile(b.profileId),
        file = profiles.pdfPath(profile.id);
      if (!fs.existsSync(file)) fail("PDF source indisponible", 404);
      if (pdfBusy.has(profile.id)) fail("Une extraction est déjà en cours pour ce profil.", 409);
      pdfBusy.add(profile.id);
      try {
        return response(res, 200, {
          profileId: profile.id,
          extraction: await extractPdfText(files.read(file), { strict: strictDocuments() }),
        });
      } finally {
        pdfBusy.delete(profile.id);
      }
    }
    if (p === "/api/cv/pdf" && req.method === "POST") {
      const b = await body(req);
      let pdf;
      try {
        if (typeof b.text !== "string") fail("Le texte du CV est requis");
        pdf = createCvPdf(b.text, { layout: b.layout || "standard" });
      } catch (e) {
        fail(e.message);
      }
      const name =
        normalize(b.filename || "CV")
          .replace(/ /g, "_")
          .replace(/[^a-z0-9_-]/g, "")
          .slice(0, 100) || "cv";
      res.writeHead(200, {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="' + name + '.pdf"',
        "Content-Length": pdf.length,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      return res.end(pdf);
    }
  };
}
