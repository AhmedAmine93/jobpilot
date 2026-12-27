// Journal et audit d'un appel HTTP, écrits quand la réponse se termine.
import { randomUUID } from "node:crypto";
import { routeOf, withRequest } from "./logger.mjs";

// Quel contrôle a refusé : saisie, accès, règle métier ou cadence.
const CONTROLS = {
  400: "input",
  401: "access",
  403: "access",
  405: "input",
  409: "business",
  411: "input",
  413: "input",
};
Object.assign(CONTROLS, { 415: "input", 422: "input", 429: "rate", 507: "business" });
// Lectures en POST : leurs filtres sont dans le corps pour ne pas apparaître dans une adresse.
const READ_POSTS = new Set(["/api/pilotage"]);
// Lus chaque seconde tant que Commandement est ouvert : comptés, mais notés seulement en cas de refus ou d'erreur.
const FREQUENT = new Set(["/api/command/timeline", "/api/v1/command/timeline"]);
const SENSITIVE_READS = new Set(["/api/backup"]);

export function observeRequest(req, res, { log, audit, actor, profileId, counters, refusals }, handle) {
  const requestId = randomUUID();
  const started = process.hrtime.bigint();
  res.setHeader("X-Request-Id", requestId);
  const who = { actor, profileId };
  res.auditActor = who;
  res.once("close", () =>
    withRequest(requestId, () => {
      const path = String(req.url).split("?")[0];
      const route = routeOf(path);
      const status = res.writableFinished ? res.statusCode : 499;
      const durationMs = Number((process.hrtime.bigint() - started) / 1000000n);
      if (status !== 499) counters?.record(status, durationMs);
      const level = status >= 500 ? "error" : status >= 400 ? "warn" : "info";
      if (status >= 400 || (route !== "static" && !FREQUENT.has(route)))
        log?.[level]("http.request", {
          method: req.method,
          route,
          status,
          durationMs,
          control: CONTROLS[status],
          ...res.failure,
        });
      const mutation = !["GET", "HEAD"].includes(req.method) && !READ_POSTS.has(route);
      if (!audit || route === "static" || (!mutation && !SENSITIVE_READS.has(route))) return;
      const state = status === 499 ? "uncertain" : status >= 500 ? "failed" : status >= 400 ? "refused" : "accepted";
      // Une page étrangère peut répéter ses essais sans fin : au-delà, le journal technique suffit.
      if (state === "refused" && refusals?.()) return;
      try {
        // Pas de cible ici : seuls les actes métier enregistrent une référence validée.
        audit.record({ ...who, action: req.method + " " + route, state });
      } catch (e) {
        log?.error("audit.write_failed", { errorName: e?.name });
      }
    }),
  );
  return withRequest(requestId, handle, who);
}
