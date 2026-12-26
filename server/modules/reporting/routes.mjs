import { body, response } from "../../http/respond.mjs";

// Dialogue, indicateurs, explications et rapports du profil actif.
export function createReportingRoutes(deps) {
  const { profiles, reporting } = deps;
  return async function reportingRoutes({ p, req, res, u }) {
    if (!p.startsWith("/api/reporting")) return;
    const id = profiles.active().id;
    const filters = () =>
      Object.fromEntries(
        ["from", "to", "category", "agent"].filter((k) => u.searchParams.get(k)).map((k) => [k, u.searchParams.get(k)]),
      );
    if (p === "/api/reporting" && req.method === "GET") return response(res, 200, reporting.conversation(id));
    if (p === "/api/reporting/ask" && req.method === "POST")
      return response(res, 200, reporting.ask(id, await body(req)));
    if (p === "/api/reporting/clear" && req.method === "POST")
      return response(res, 200, reporting.clear(id, await body(req)));
    if (p === "/api/reporting/settings" && req.method === "PATCH")
      return response(res, 200, reporting.configure(id, await body(req)));
    if (p === "/api/reporting/metrics" && req.method === "GET")
      return response(res, 200, reporting.measure(id, filters()));
    if (p === "/api/reporting/explain" && req.method === "GET")
      return response(res, 200, reporting.explain(id, u.searchParams.get("jobId")));
    if (p === "/api/reporting/report" && req.method === "GET") {
      const format = u.searchParams.get("format") || "json";
      const report = reporting.report(id, filters(), format);
      return response(res, 200, format === "markdown" ? { format, content: report } : report);
    }
  };
}
