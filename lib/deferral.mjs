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

const DAY = 86400000,
  SHORTEST = 60000,
  LONGEST = 366 * DAY,
  SUSPECT = 7 * DAY;
// Les trois écritures de date admises par HTTP, et la forme ISO. Le reste n'est pas une date : `Date.parse` lit « essai 1 ».
const HTTP_DATES =
    /^(?:[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT|[A-Z][a-z]+, \d{2}-[A-Z][a-z]{2}-\d{2} \d{2}:\d{2}:\d{2} GMT|\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:\d{2}))$/,
  ASCTIME = /^[A-Z][a-z]{2} [A-Z][a-z]{2} [ \d]\d \d{2}:\d{2}:\d{2} \d{4}$/;

/**
 * Seul lecteur de `Retry-After` (secondes entières ou date). Un délai valide est respecté en entier, jamais raccourci.
 * Absent ou illisible : `fallbackMs`. Au-delà d'un an, la valeur est impossible : arrêt d'une semaine, à vérifier.
 */
export function readDelay(header, { now = Date.now(), fallbackMs = 3600000, shortest = SHORTEST } = {}) {
  const text = String(header ?? "").trim();
  const until = /^\d+$/.test(text)
    ? now + Number(text) * 1000
    : HTTP_DATES.test(text)
      ? Date.parse(text)
      : ASCTIME.test(text)
        ? Date.parse(text + " GMT")
        : NaN;
  if (Number.isNaN(until)) return { retryAt: now + fallbackMs, doubtful: false };
  if (until > now + LONGEST) return { retryAt: now + SUSPECT, doubtful: true };
  return { retryAt: Math.max(now + shortest, until), doubtful: false };
}
export const retryAfter = (header, options) => readDelay(header, options).retryAt;

/** Quota atteint : l'erreur porte l'heure de reprise, et dit quand le service a annoncé un délai impossible. */
export function quotaReached(message, header, options) {
  const delay = readDelay(header, options);
  return Object.assign(
    Error(message + (delay.doubtful ? " Le délai annoncé est impossible : vérifie ce service dans Veille." : "")),
    { status: 429, ...delay },
  );
}
/** Accès refusé par un service extérieur : ni une limite de JobPilot, ni une fenêtre fermée, ni un droit d'agent. */
export const isRefusal = (e) =>
  [401, 403].includes(e?.status) && !e.internal && !e.byUser && !["session_closed", "refused"].includes(e.code);
