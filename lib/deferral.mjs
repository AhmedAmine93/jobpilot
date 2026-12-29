// Ce qui n'est pas un échec : une attente dont on connaît la fin, ou une étape qui demande le candidat.
export const DEFER_KINDS = Object.freeze({
  provider: "Pause demandée par le service extérieur",
  internal: "Limite fixée dans JobPilot",
  resource: "Ressources du PC insuffisantes",
  spacing: "Délai entre deux recherches",
});

/** À reprendre seul, plus tard. `until` en millisecondes ; `source` nomme le service ou la limite. */
export class Deferred extends Error {
  constructor(message, { until, source = "JobPilot", kind = "provider", status = 429, sources = null }) {
    super(message);
    this.status = status;
    this.code = "deferred";
    this.until = until;
    this.source = source;
    this.kind = kind;
    if (sources) this.sources = sources;
  }
}

/** Rien ne repartira sans le candidat : accès refusé, clé rejetée, source non configurée. */
export class NeedsUser extends Error {
  constructor(message, { source = "JobPilot", action = "", status = 409, sources = null } = {}) {
    super(message);
    this.status = status;
    this.code = "needs_user";
    this.source = source;
    this.action = action;
    if (sources) this.sources = sources;
  }
}

/** Date de reprise donnée par un service (`Retry-After` en secondes ou en date), bornée entre une minute et sept jours. */
export function retryAfter(header, { now = Date.now(), fallbackMs = 3600000 } = {}) {
  const seconds = header == null || header === "" ? NaN : Number(header);
  const until = Number.isFinite(seconds) ? now + Math.max(0, seconds) * 1000 : Date.parse(header);
  return Math.min(now + 7 * 86400000, Math.max(now + 60000, Number.isFinite(until) ? until : now + fallbackMs));
}
