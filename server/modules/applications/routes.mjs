import { agentContext } from "../../../lib/agent-contracts.mjs";
import { body, fail, response } from "../../http/respond.mjs";
import { onlyKeys } from "../../http/validate.mjs";

// Candidatures et estimation.
export function createApplicationsRoutes(deps) {
  const { agents, applications, prefill, predictive, profiles, requiredJob } = deps;
  const ownProfile = (profile) => {
    if (profile.id !== profiles.active().id)
      fail("Active le profil « " + profile.label + " » pour modifier ou envoyer ce dossier.", 403);
  };
  return async function applicationsRoutes({ p, req, res, u }) {
    if (p === "/api/predictive" && req.method === "GET") {
      const q = profiles.requireProfile(u.searchParams.get("profileId"));
      const ctx = agentContext("predictive", {
        score: () => predictive.score(requiredJob(u.searchParams.get("jobId")), q),
        modelStatus: () => predictive.modelStatus(q.id),
      });
      return response(res, 200, { profileId: q.id, model: ctx.call("modelStatus"), prediction: ctx.call("score") });
    }
    if (p === "/api/applications" && req.method === "GET") return response(res, 200, { dossiers: applications.list() });
    if (p === "/api/applications/plan" && req.method === "GET") {
      const q = profiles.requireProfile(u.searchParams.get("profileId"));
      const ctx = agentContext("application", { plan: () => applications.plan(q.id) });
      return response(res, 200, { profileId: q.id, suggestions: ctx.call("plan") });
    }
    if (p === "/api/applications" && req.method === "POST") {
      if (agents.busy()) fail("Attends la fin du cycle des agents.", 409);
      const b = await body(req);
      ownProfile(profiles.requireProfile(b.profileId));
      const ctx = agentContext("application", { prepare: () => applications.create(b) });
      return response(res, 201, ctx.call("prepare"));
    }
    if (p.startsWith("/api/applications/")) {
      const parts = p.slice("/api/applications/".length).split("/");
      if (parts.length > 2) fail("Route introuvable.", 404);
      const [id, op] = parts;
      // Consultation commune ; toute modification ou tout envoi exige le profil du dossier.
      if (req.method !== "GET") ownProfile(profiles.requireProfile(applications.detail(id).profileId));
      if (req.method === "POST" && op === "outcome") {
        const b = await body(req);
        const q = profiles.requireProfile(b.profileId);
        return response(res, 200, predictive.outcome(applications.detail(id, q.id), b));
      }
      if (req.method === "GET" && !op) return response(res, 200, applications.detail(id));
      if (req.method === "GET" && op === "history")
        return response(res, 200, applications.history(id, Number(u.searchParams.get("revision"))));
      if (req.method === "GET" && op === "pdf") {
        const pdf = applications.pdf(id);
        res.writeHead(200, {
          "Content-Type": "application/pdf",
          "Content-Disposition": "attachment; filename=CV-JobPilot.pdf",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        });
        return res.end(pdf);
      }
      if (op === "prefill" && req.method === "GET") return response(res, 200, prefill.status(id));
      if (op === "prefill" && req.method === "POST")
        return response(res, 200, await prefill.preview(id, onlyKeys(await body(req), "url", "authorized")));
      if (op === "prefill-fill" && req.method === "POST")
        return response(res, 200, await prefill.fill(id, onlyKeys(await body(req), "digest", "confirm")));
      if (op === "prefill-release" && req.method === "POST")
        return response(res, 200, prefill.release(id, onlyKeys(await body(req), "confirm")));
      if (op === "prefill-close" && req.method === "POST") {
        onlyKeys(await body(req));
        return response(res, 200, await prefill.close());
      }
      if (req.method === "PATCH" && !op) return response(res, 200, applications.edit(id, await body(req)));
      if (req.method === "POST" && ["regenerate", "reopen", "approve", "record", "authorize", "send"].includes(op)) {
        const b = await body(req);
        if (["regenerate", "reopen", "approve"].includes(op) && agents.busy())
          fail("Attends la fin du cycle des agents.", 409);
        if (op === "regenerate") return response(res, 200, applications.regenerate(id, b));
        if (op === "reopen") return response(res, 200, applications.reopen(id, b));
        if (op === "approve") return response(res, 200, applications.approve(id, b));
        if (op === "record") return response(res, 200, applications.record(id, b));
        if (op === "authorize") return response(res, 201, applications.prepareSend(id, b));
        if (op === "send") return response(res, 200, await applications.execute(id, b));
      }
    }
  };
}
