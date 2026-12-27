import { agentContext } from "../../../lib/agent-contracts.mjs";
import { assessOffer } from "../../../lib/offer-risk.mjs";
import { body, response } from "../../http/respond.mjs";
import { onlyKeys } from "../../http/validate.mjs";

// Qualité, anti-arnaque et incidents du profil actif.
export function createAssuranceRoutes(deps) {
  const { agentTrace, applications, command, emergency, incidents, profiles, quality, requiredJob } = deps;
  return async function assuranceRoutes({ p, req, res, u }) {
    const profileId = profiles.active().id;
    if (p === "/api/command" && req.method === "GET") return response(res, 200, command(profileId));
    if (p === "/api/command/timeline" && req.method === "GET")
      return response(
        res,
        200,
        agentTrace.list({
          profileId,
          cursor: u.searchParams.get("cursor"),
          role: u.searchParams.get("role"),
          limit: Number(u.searchParams.get("limit") ?? 100),
        }),
      );
    if (p === "/api/emergency" && req.method === "GET") return response(res, 200, emergency.status());
    if (p === "/api/emergency/engage" && req.method === "POST")
      return response(res, 200, emergency.engage(await body(req)));
    if (p === "/api/emergency/release" && req.method === "POST")
      return response(res, 200, emergency.release(await body(req)));
    if (p === "/api/quality" && req.method === "GET") {
      const context = applications.context(u.searchParams.get("dossierId"));
      const agent = agentContext("quality", { inspectDossier: () => quality.inspect(context) });
      return response(res, 200, agent.call("inspectDossier"));
    }
    if (p === "/api/quality/resolve" && req.method === "POST") {
      const b = onlyKeys(await body(req), "dossierId", "expectedRevision", "finding", "reason", "confirm");
      return response(res, 200, quality.resolve(applications.context(b.dossierId, profileId), b));
    }
    if (p === "/api/quality/risk" && req.method === "GET") {
      const job = requiredJob(u.searchParams.get("jobId"));
      const agent = agentContext("antifraud", { assessOffer: () => assessOffer(job) });
      return response(res, 200, agent.call("assessOffer"));
    }
    if (p === "/api/incidents" && req.method === "GET") return response(res, 200, incidents.list(profileId));
    if (p === "/api/incidents" && req.method === "POST")
      return response(res, 201, incidents.open(profileId, await body(req)));
    if (p.startsWith("/api/incidents/")) {
      const [id, op, extra] = p.slice("/api/incidents/".length).split("/");
      if (extra !== undefined) return;
      if (req.method === "GET" && !op) return response(res, 200, incidents.detail(profileId, id));
      if (req.method === "GET" && op === "slots") return response(res, 200, incidents.slots(profileId, id));
      if (req.method === "POST" && ["reserve", "meeting", "say", "plan", "simulate", "resolve"].includes(op))
        return response(res, 200, incidents[op](profileId, id, await body(req)));
      if (req.method === "POST" && op === "decide") {
        const { actionId, ...b } = await body(req);
        return response(res, 200, incidents.decide(profileId, id, actionId, b));
      }
    }
  };
}
