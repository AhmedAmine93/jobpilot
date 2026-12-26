// Read-only reporting from committed activity. No network, model, mutations,
// raw documents, or cross-profile fallback. Event identities are evidence,
// not proof that a message was delivered or that a recruiter outcome is final.
import {CATEGORIES} from "../public/core.mjs";

export const REPORT_ACTORS = Object.freeze(["watcher","hunter","availability","analyst","cv","mail","skills","performance","daily","candidate","connector","system","calendar","reply","application","interview","negotiation"]);
export const REPORT_CATEGORIES = Object.freeze([...CATEGORIES]);
const METRICS = Object.freeze({
  "offer.discovered": "offers",
  "offer.analyzed": "analyzedOffers",
  "cv.analysis.completed": "analyses",
  "cv.revision.completed": "prepared",
  "application.dossier.prepared": "preparedApplications",
  "application.dossier.approved": "approvedApplications",
  "application.dossier.sending": "attemptedApplications",
  "application.dossier.accepted": "accepted",
  "application.dossier.recorded": "declared",
  "application.dossier.uncertain": "uncertainApplications",
  "interview.detected": "interviews",
  "application.offer.received": "potentialOffers",
  "application.rejection.received": "potentialRejections",
  "mail.recruiter.received": "mails",
  "agent.completed": "completedRuns",
  "agent.failed": "failedRuns",
  "task.queued": "queuedTasks",
  "task.completed": "completedTasks",
  "task.failed": "failedTasks",
});
const names = [...new Set([...Object.values(METRICS), "submissions"])];
const ref = value => typeof value === "string" && value.length > 0 && value.length <= 500;
const invalid = message => Object.assign(new Error(message), { status: 400 });

/**
 * Return event-derived counts for a civil day in an explicit timezone.
 * An authenticated caller must supply its server-resolved profileId.
 * This module is not an authorization boundary for HTTP requests.
 * The count of submissions is the union of provider-accepted and
 * candidate-declared job references, never the sum. Attempts and uncertain
 * outcomes do not count as submissions. Counts are entities, not event rows.
 */
export function periodReportingProjection(db, { profileId, asOf = new Date(), timezone = "Europe/Paris", actor = null, category = null, from = null, to = null } = {}) {
  if (!ref(profileId) || !(asOf instanceof Date) || !Number.isFinite(asOf.getTime()) || (actor !== null && !REPORT_ACTORS.includes(actor)) || (category !== null && !REPORT_CATEGORIES.includes(category))) {
    throw invalid("Périmètre de reporting invalide.");
  }
  let format;
  try {
    format = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" });
  } catch {
    throw invalid("Fuseau de reporting invalide.");
  }
  const day = date => {
    const parts = Object.fromEntries(format.formatToParts(date).map(({ type, value }) => [type, value]));
    return parts.year + "-" + parts.month + "-" + parts.day;
  };
  const civilDay = day(asOf);
  const dateKey = value => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw invalid("Date de rapport invalide.");
    const d = new Date(value + "T00:00:00.000Z");
    if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== value) throw invalid("Date de rapport invalide.");
    return d.getTime();
  };
  from ??= civilDay;
  to ??= civilDay;
  const fromMs = dateKey(from), toMs = dateKey(to);
  if (from > to || to > civilDay || toMs - fromMs > 30 * 86400000) throw invalid("Période de 1 à 31 jours, sans date future.");
  // Wide UTC bounds; civil day comparison below handles timezone and DST.
  const earliest = new Date(fromMs - 36 * 3600000).toISOString();
  const latest = asOf.toISOString();
  const queryUpper = new Date(Math.min(toMs + 60 * 3600000, asOf.getTime() + 1000)).toISOString();
  const query = "SELECT event_id, event_type, schema_version, entity_kind, entity_id, occurred_at FROM career_activity WHERE profile_id=? AND occurred_at>=? AND occurred_at<=?" +
    (actor === null ? "" : " AND actor=?") + " ORDER BY julianday(occurred_at) DESC, sequence DESC";
  const values = actor === null ? [profileId, earliest, queryUpper] : [profileId, earliest, queryUpper, actor];
  // The current catalogue is shared, but it is consulted ONLY for job references
  // already proven by a journal row of the authenticated profile. Drafts are
  // additionally scoped at lookup. Never read or return a job's full payload.
  const hasTable = name => Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name));
  const jobs = category !== null && hasTable("jobs")
    ? db.prepare("SELECT CASE WHEN json_valid(payload) THEN json_extract(payload,'$.category') END AS category FROM jobs WHERE id=?") : null;
  const drafts = category !== null && hasTable("agent_drafts")
    ? db.prepare("SELECT job_id FROM agent_drafts WHERE id=? AND profile_id=?") : null;
  const categoryCache = new Map();
  function eventCategory(row) {
    const jobId = row.entity_kind === "job" ? row.entity_id : row.entity_kind === "draft" ? drafts?.get(row.entity_id, profileId)?.job_id : null;
    if (!jobId || !jobs) return null;
    if (!categoryCache.has(jobId)) {
      const current = jobs.get(jobId)?.category;
      categoryCache.set(jobId, REPORT_CATEGORIES.includes(current) ? current : null);
    }
    return categoryCache.get(jobId);
  }
  const result = Object.fromEntries(names.map(name => [name, { ids: new Set(), evidence: [] }]));
  let omittedEvents = 0, unclassifiedEvents = 0, lastEventAt = null;
  const add = (name, key, row) => {
    const metric = result[name];
    if (metric.ids.has(key)) return;
    metric.ids.add(key);
    // Bounded samples of opaque event references, not the underlying entities.
    if (metric.evidence.length < 10) metric.evidence.push({ eventId: row.event_id, at: row.occurred_at });
  };
  for (const row of db.prepare(query).iterate(...values)) {
    if (!Object.hasOwn(METRICS, row.event_type)) continue;
    const date = new Date(row.occurred_at);
    // Historic rows can use whole-second UTC timestamps instead of milliseconds.
    const canonical = typeof row.occurred_at === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(row.occurred_at)
      ? row.occurred_at.replace(/(?<!\.\d{3})Z$/, ".000Z") : null;
    if (!Number.isFinite(date.getTime()) || date.toISOString() !== canonical) {
      omittedEvents++;
      continue;
    }
    const localDay = day(date);
    if (localDay < from || localDay > to || date > asOf) continue;
    if (row.schema_version !== 1 || !ref(row.entity_id) || !ref(row.entity_kind) || !ref(row.event_id)) {
      omittedEvents++;
      continue;
    }
    if (category !== null) {
      const currentCategory = eventCategory(row);
      if (currentCategory === null) { unclassifiedEvents++; continue; }
      if (currentCategory !== category) continue;
    }
    row.occurred_at = canonical;
    lastEventAt ??= canonical;
    const key = JSON.stringify([row.entity_kind, row.entity_id]);
    const metric = METRICS[row.event_type];
    add(metric, key, row);
    if (metric === "accepted" || metric === "declared") add("submissions", key, row);
  }
  return {
    schemaVersion: 1,
    day: civilDay,
    timezone: format.resolvedOptions().timeZone,
    asOf: latest,
    lastEventAt,
    actor,
    from, to, category,
    categorySource: category === null ? null : "current_catalog",
    omittedEvents, unclassifiedEvents,
    metrics: Object.fromEntries(names.map(name => [name, {
      count: result[name].ids.size,
      evidence: result[name].evidence,
      evidenceTruncated: result[name].ids.size > result[name].evidence.length,
    }])),
    // The existing journal cannot distinguish approval from dismissal for
    // cv.review.resolved or encode the compatibility verdict. Do not invent it.
    unavailable: ["compatibleOffers", "rejectedOffers", "unknownCompatibility", "approvedCv", "confirmedDelivery", "confirmedInterviews", "confirmedRecruiterOffers", "confirmedRejections"],
  };
}

// Compatibility entry point for the room's existing daily objectives.
export function dailyReportingProjection(db, options = {}) {
  const {from, to, ...daily} = options;
  return periodReportingProjection(db, daily);
}
