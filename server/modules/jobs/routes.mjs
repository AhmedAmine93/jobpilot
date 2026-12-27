import { CATEGORIES, makeCV, makeLetter, recommend, safeUrl } from "../../../public/core.mjs";
import { agentContext } from "../../../lib/agent-contracts.mjs";
import { body, clean, fail, response } from "../../http/respond.mjs";
import { candidateSkillEvidence } from "../../../lib/candidate-profile.mjs";
import { localDate, now } from "../../shared/dates.mjs";
import { offerIndex } from "../../../lib/job-identity.mjs";
import { randomUUID } from "node:crypto";
import { requirements } from "../../../lib/recruitment-tools.mjs";

import { requireText } from "../../http/validate.mjs";
// Offres, analyses et versions de CV.
export function createJobsRoutes(deps) {
  const {
    activity,
    aiText,
    allJobs,
    checkJobAvailability,
    db,
    event,
    importJobs,
    inference,
    patchJob,
    profiles,
    putJob,
    requiredJob,
    secrets,
    storeSecret,
    transaction,
  } = deps;
  return async function jobsRoutes({ p, req, res, u }) {
    if (p === "/api/jobs" && req.method === "POST") {
      const b = await body(req);
      if (!clean(b.title) || !clean(b.company)) fail("Poste et entreprise obligatoires");
      if (!CATEGORIES.includes(b.category)) fail("Famille invalide");
      const j = {
        id: "own-" + randomUUID(),
        title: clean(b.title, 300),
        company: clean(b.company, 200),
        category: b.category,
        location: clean(b.location, 200),
        contract: clean(b.contract, 100),
        salary: clean(b.salary, 150),
        experience: clean(b.experience, 200) || "À vérifier",
        description: clean(b.description, 40000),
        skills: clean(b.skills, 1000),
        url:
          safeUrl(b.url) ||
          "https://www.google.com/search?q=" + encodeURIComponent(b.company + " " + b.title + " emploi"),
        linkType: safeUrl(b.url) ? "source" : "search",
        source: "Ajout manuel",
        availability: "À revérifier",
        status: "À étudier",
        imported: localDate(),
      };
      const existing = offerIndex(allJobs()).inspect(j);
      if (existing.ambiguous)
        fail("Plusieurs offres correspondent à ces références. Vérifie les liens avant d’ajouter.", 409);
      if (existing.match) return response(res, 200, { ...existing.match, duplicate: true });
      transaction(() => {
        putJob(j);
        event(j.id, "add", "Offre ajoutée");
        activity.emit("offer.discovered", { actor: "candidate", entityKind: "job", entityId: j.id, dedup: j.id });
      });
      return response(res, 201, j);
    }
    if (p === "/api/jobs/availability/check" && req.method === "POST") {
      const b = await body(req),
        ctx = agentContext("hunter", { checkAvailability: () => checkJobAvailability(b) });
      return response(res, 200, await ctx.call("checkAvailability"));
    }
    if (p === "/api/jobs/import" && req.method === "POST") {
      const b = await body(req);
      return response(res, 201, importJobs(b.jobs));
    }
    if (p.startsWith("/api/jobs/") && req.method === "PATCH") {
      return response(res, 200, patchJob(requiredJob(decodeURIComponent(p.slice(10))), await body(req)));
    }
    if (p.startsWith("/api/analysis/") && req.method === "GET") {
      const j = requiredJob(decodeURIComponent(p.slice(14))),
        profile = profiles.requireProfile(u.searchParams.get("profileId")),
        cv = profile.cv;
      // Comparer avec le CV d'un autre profil le lit, sans rien écrire dans sa chronologie.
      if (profile.id === profiles.active().id)
        activity.emit("cv.analysis.completed", {
          actor: "analyst",
          profileId: profile.id,
          entityKind: "job",
          entityId: j.id,
          dedup: profile.version + ":" + j.id + ":" + (j.updatedAt || j.imported || ""),
        });
      return response(res, 200, {
        ...recommend(j, cv),
        ...candidateSkillEvidence(profile, j),
        requirements: requirements(j, profile),
        cv: makeCV(j, cv),
        letter: makeLetter(j, cv, "candidature", profile.name),
        followup: makeLetter(j, cv, "relance", profile.name),
        profileId: profile.id,
        profileLabel: profile.label,
        profileOptions: profiles.compare(j),
      });
    }
    if (p === "/api/versions" && req.method === "POST") {
      const b = await body(req);
      requireText(b, "jobId");
      requiredJob(b.jobId);
      const profile = profiles.requireProfile(b.profileId),
        id = randomUUID();
      if (!clean(b.text)) fail("Texte du CV requis.");
      db.prepare(
        "INSERT INTO versions(id,job_id,label,text,created,profile_id,profile_label) VALUES(?,?,?,?,?,?,?)",
      ).run(id, b.jobId, clean(b.label, 180) || "CV adapté", clean(b.text, 60000), now(), profile.id, profile.label);
      event(b.jobId, "cv", "Version du CV enregistrée (" + profile.label + ")");
      return response(res, 201, { id, profileId: profile.id });
    }
    if (p.startsWith("/api/versions/") && req.method === "GET") {
      const v = db.prepare("SELECT * FROM versions WHERE id=?").get(p.slice(14));
      if (!v) fail("Version introuvable", 404);
      profiles.own(v.profile_id);
      return response(res, 200, v);
    }
    if (p === "/api/ai/config" && req.method === "POST") {
      const b = await body(req);
      if (b.remove) {
        storeSecret("ai", null);
        return response(res, 200, { ok: true });
      }
      const previous = secrets("ai");
      const key = clean(b.key, 500) || previous?.key;
      if (!key) fail("Clé requise");
      storeSecret("ai", { key, model: clean(b.model, 80) || "gpt-4.1-mini" });
      return response(res, 200, { ok: true });
    }
    if (p === "/api/ai/generate" && req.method === "POST") {
      const b = await body(req);
      if (b.confirm !== true) fail("Consentement requis pour transmettre le CV et l’offre à OpenAI");
      if (!["cv", "letter", "analysis"].includes(b.mode)) fail("Mode invalide");
      const job = requiredJob(b.jobId),
        profile = profiles.requireProfile(b.profileId);
      if (inference.settings().mode !== "rules") {
        if (b.mode === "cv") return response(res, 200, await inference.refineOrRules(job, profile));
        if (b.mode === "letter")
          return response(res, 200, {
            text: makeLetter(job, profile.cv, "candidature", profile.name).body,
            provider: "Règles locales",
          });
        return response(res, 200, { text: recommend(job, profile.cv).advice.join("\n"), provider: "Règles locales" });
      }
      return response(res, 200, { text: await aiText(job, b.mode, profile), provider: "OpenAI" });
    }
  };
}
