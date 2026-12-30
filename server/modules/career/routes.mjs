import { CATEGORIES, normalize } from "../../../public/core.mjs";
import { agentContext } from "../../../lib/agent-contracts.mjs";
import { body, fail, response } from "../../http/respond.mjs";
import { costEvidence, durationEvidence } from "../../../lib/learning.mjs";
import { interviewPack } from "../../../lib/interview-pack.mjs";
import { scoreCertifications } from "../../../lib/certifications.mjs";

// Certifications, négociation, entretiens et formation.
export function createCareerRoutes(deps) {
  const { agents, allJobs, applications, calendar, certifications, db, interviews, learning, negotiation, profiles } =
    deps;
  const { requiredJob } = deps;
  // Dossier de préparation : CV réellement transmis et rendez-vous dont le libellé cite l'entreprise ou le poste.
  const pack = (jobId, language) => {
    const profile = profiles.active();
    const job = requiredJob(jobId);
    const dossier = applications.list(profile.id).find((d) => d.jobId === job.id) || null;
    const version = dossier?.approvedVersionId
      ? db.prepare("SELECT id,text FROM versions WHERE id=?").get(dossier.approvedVersionId)
      : null;
    const names = [job.company, job.title].map(normalize).filter(Boolean);
    const appointments = calendar
      .status()
      .blocks.filter((b) => b.kind === "interview" && names.some((n) => normalize(b.label).includes(n)));
    return interviewPack({ job, profile, dossier, version, appointments, language });
  };
  return async function careerRoutes({ p, req, res, u }) {
    if (p === "/api/interviews/pack" && req.method === "GET")
      return response(res, 200, pack(u.searchParams.get("jobId"), u.searchParams.get("language") || "fr"));
    if (p === "/api/certifications" && req.method === "GET") {
      const family = u.searchParams.get("family") || "",
        q = profiles.requireProfile(u.searchParams.get("profileId"));
      if (family && !CATEGORIES.includes(family)) fail("Famille invalide.");
      const today = new Date().toLocaleDateString("en-CA"),
        r = scoreCertifications(certifications.all(q.id), allJobs(), q, family, today);
      return response(res, 200, {
        ...r,
        certifications: r.certifications.map((c) => ({
          ...c,
          budgetPrice: costEvidence(c, today),
          budgetDuration: durationEvidence(c, today),
        })),
      });
    }
    if (p === "/api/certifications" && req.method === "POST") {
      const b = await body(req),
        q = profiles.requireProfile(b.profileId);
      return response(res, 201, certifications.create(b, q.id));
    }
    if (p.startsWith("/api/certifications/")) {
      const parts = p.slice("/api/certifications/".length).split("/");
      if (parts.length > 2) fail("Route introuvable.", 404);
      const [id, op] = parts;
      if (req.method === "PATCH" && !op) {
        const b = await body(req),
          q = profiles.requireProfile(b.profileId);
        return response(res, 200, certifications.update(id, b, q.id));
      }
      if (req.method === "POST" && op === "review-link") {
        const b = await body(req),
          q = profiles.requireProfile(b.profileId);
        return response(res, 200, certifications.reviewLink(id, b, q.id));
      }
      if (req.method === "POST" && op === "declare") {
        if (agents.busy()) fail("Attends la fin du cycle des agents.", 409);
        const b = await body(req),
          q = profiles.requireProfile(b.profileId);
        return response(res, 200, learning.declare(q.id, id, b));
      }
    }
    if (p === "/api/negotiation" && req.method === "GET") {
      const q = profiles.requireProfile(u.searchParams.get("profileId"));
      const ctx = agentContext("negotiation", { compareOffers: () => negotiation.list(q.id) });
      return response(res, 200, ctx.call("compareOffers"));
    }
    if (p === "/api/negotiation/preferences" && req.method === "POST") {
      const b = await body(req),
        q = profiles.requireProfile(b.profileId);
      return response(res, 200, negotiation.savePreferences(q.id, b));
    }
    if (p === "/api/negotiation/offers" && req.method === "POST") {
      const b = await body(req),
        q = profiles.requireProfile(b.profileId);
      return response(res, 201, negotiation.create(q.id, b));
    }
    if (p.startsWith("/api/negotiation/offers/")) {
      const parts = p.slice("/api/negotiation/offers/".length).split("/");
      const [id, op] = parts;
      if (parts.length > 2) fail("Route introuvable.", 404);
      const q = profiles.requireProfile(u.searchParams.get("profileId"));
      if (req.method === "GET" && !op) return response(res, 200, negotiation.get(q.id, id));
      if (req.method === "GET" && op === "history")
        return response(res, 200, negotiation.version(id, q.id, Number(u.searchParams.get("revision"))));
      if (req.method === "PATCH" && !op) return response(res, 200, negotiation.update(q.id, id, await body(req)));
      if (req.method === "POST" && op === "draft") {
        const b = await body(req);
        const ctx = agentContext("negotiation", { prepareNegotiation: () => negotiation.prepare(q.id, id, b) });
        return response(res, 201, ctx.call("prepareNegotiation"));
      }
    }
    if (p === "/api/interviews" && req.method === "GET") {
      const q = profiles.requireProfile(u.searchParams.get("profileId"));
      return response(res, 200, interviews.list(q.id));
    }
    if (p === "/api/interviews" && req.method === "POST") {
      const b = await body(req),
        q = profiles.requireProfile(b.profileId);
      const ctx = agentContext("interview", { prepareInterview: () => interviews.create(q.id, b) });
      return response(res, 201, ctx.call("prepareInterview"));
    }
    if (p.startsWith("/api/interviews/")) {
      const parts = p.slice("/api/interviews/".length).split("/");
      const [id, op] = parts;
      if (parts.length > 2) fail("Route introuvable.", 404);
      const q = profiles.requireProfile(u.searchParams.get("profileId"));
      if (req.method === "GET" && !op) return response(res, 200, interviews.get(q.id, id));
      if (req.method === "POST" && op === "answer") {
        const b = await body(req);
        const ctx = agentContext("interview", { reviewAnswer: () => interviews.answer(q.id, id, b) });
        return response(res, 200, ctx.call("reviewAnswer"));
      }
    }
    if (p === "/api/learning" && req.method === "GET") {
      const q = profiles.requireProfile(u.searchParams.get("profileId"));
      return response(res, 200, learning.get(q.id));
    }
    if (p === "/api/learning/history" && req.method === "GET") {
      const q = profiles.requireProfile(u.searchParams.get("profileId"));
      return response(res, 200, learning.historical(q.id, Number(u.searchParams.get("revision"))));
    }
    if ((p === "/api/learning" || p === "/api/learning/preview") && req.method === "POST") {
      const b = await body(req),
        q = profiles.requireProfile(b.profileId);
      const ctx = agentContext("skills", {
        planLearning: () => (p.endsWith("/preview") ? learning.preview(q.id, b) : learning.save(q.id, b)),
      });
      return response(res, p.endsWith("/preview") ? 200 : 201, ctx.call("planLearning"));
    }
  };
}
