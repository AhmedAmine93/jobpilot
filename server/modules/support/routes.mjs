import { agentContext } from "../../../lib/agent-contracts.mjs";
import { body, fail, response } from "../../http/respond.mjs";
import { onlyKeys } from "../../http/validate.mjs";

// Maintenance, diagnostic, documentation et cybersécurité défensive.
export function createSupportRoutes(deps) {
  const { audit, csrf, logs, support } = deps;
  const run = (role, capability, task) => agentContext(role, { [capability]: task }).call(capability);
  const filter = (u, ...names) => {
    const unknown = [...u.searchParams.keys()].some((name) => !names.includes(name));
    if (unknown) fail("Filtre inconnu.");
    return Object.fromEntries([...u.searchParams].map(([name, value]) => [name, value.slice(0, 64)]));
  };
  // Une lecture des journaux par le support laisse une trace que le candidat retrouve ensuite.
  const traced = (action) => {
    if (support.session.role() === "support") audit.act(action);
  };
  return async function supportRoutes({ p, req, res, u }) {
    if (p === "/api/support/session" && req.method === "GET")
      return response(res, 200, { ...support.session.status(), csrf });
    if (p === "/api/support/session" && req.method === "POST") {
      const b = onlyKeys(await body(req), "open", "minutes", "password");
      if (typeof b.open !== "boolean") fail("Action inconnue.");
      return response(res, 200, b.open ? support.session.open(b) : support.session.close(b));
    }
    if (p === "/api/support/queue" && req.method === "POST")
      return response(res, 200, support.pause(onlyKeys(await body(req), "paused").paused));
    if (p === "/api/support/logs" && req.method === "GET") {
      const found = logs.search(filter(u, "level", "event", "requestId"));
      traced("support.logs.read");
      return response(res, 200, found);
    }
    if (p === "/api/support/audit" && req.method === "GET") {
      const found = support.auditTrail(filter(u, "state", "action"));
      traced("support.audit.read");
      return response(res, 200, found);
    }
    if (p === "/api/support/maintenance" && req.method === "GET")
      return response(res, 200, await run("maintenance", "inspectServices", support.maintenance));
    if (p === "/api/support/diagnostic" && req.method === "GET") {
      const days = u.searchParams.has("days") ? Number(u.searchParams.get("days")) : 7;
      return response(
        res,
        200,
        run("diagnostic", "explainFailures", () => support.diagnostic(days)),
      );
    }
    if (p === "/api/support/bundle" && req.method === "GET") return response(res, 200, await support.bundle());
    if (p === "/api/support/ask" && req.method === "POST") {
      const b = onlyKeys(await body(req), "question");
      return response(
        res,
        200,
        run("documentation", "searchDocs", () => support.documentation.ask(b.question)),
      );
    }
    if (p === "/api/support/security" && req.method === "GET")
      return response(
        res,
        200,
        run("security", "watchAudit", () => support.security.status()),
      );
    if (p === "/api/support/security/scan" && req.method === "POST") {
      if (onlyKeys(await body(req), "confirm").confirm !== true) fail("Confirme l’analyse du journal d’audit.");
      return response(res, 200, support.security.scan());
    }
    if (p === "/api/support/security/close" && req.method === "POST") {
      const b = onlyKeys(await body(req), "id", "confirm");
      return response(res, 200, support.security.close(b.id, b));
    }
    if (p === "/api/support/security/policy" && req.method === "POST")
      return response(res, 200, support.security.configure(await body(req)));
  };
}
