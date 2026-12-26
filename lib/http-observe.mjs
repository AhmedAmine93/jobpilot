// Journal et audit d'un appel HTTP, écrits quand la réponse se termine.
import { randomUUID } from "node:crypto";
import { routeOf, withRequest } from "./logger.mjs";

const SENSITIVE_READS = new Set(["/api/backup"]);

export function observeRequest(req, res, { log, audit, actor, profileId }, handle) {
  const requestId = randomUUID();
  const started = process.hrtime.bigint();
  res.setHeader("X-Request-Id", requestId);
  res.once("close", () =>
    withRequest(requestId, () => {
      const path = String(req.url).split("?")[0];
      const route = routeOf(path);
      const status = res.writableFinished ? res.statusCode : 499;
      const level = status >= 500 ? "error" : status >= 400 ? "warn" : "info";
      if (status >= 400 || route !== "static")
        log?.[level]("http.request", {
          method: req.method,
          route,
          status,
          durationMs: Number((process.hrtime.bigint() - started) / 1000000n),
          ...res.failure,
        });
      const mutation = !["GET", "HEAD"].includes(req.method);
      if (!audit || route === "static" || (!mutation && !SENSITIVE_READS.has(route))) return;
      const state = status === 499 ? "uncertain" : status >= 500 ? "failed" : status >= 400 ? "refused" : "accepted";
      try {
        // Seul un identifiant opaque (avec un chiffre) est conservé comme cible.
        const target = path.split("/").find((part) => /^(?=.*\d)[A-Za-z0-9-]{8,64}$/.test(part));
        audit.record({ actor, profileId, ...res.auditActor, action: req.method + " " + route, target, state });
      } catch (e) {
        log?.error("audit.write_failed", { errorName: e?.name });
      }
    }),
  );
  return withRequest(requestId, handle);
}
