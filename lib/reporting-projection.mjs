// Read-only reporting from committed activity. No network, model, mutations,
// raw documents, or cross-profile fallback. Event identities are evidence,
// not proof that a message was delivered or that a recruiter outcome is final.
export const METRICS = Object.freeze({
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
export function dailyReportingProjection(db, { profileId, asOf = new Date(), timezone = "Europe/Paris", actor = null } = {}) {
  if (!ref(profileId) || !(asOf instanceof Date) || !Number.isFinite(asOf.getTime()) || (actor !== null && !ref(actor))) {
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
  // A 48-hour look-back is wider than a civil day, including DST changes.
  // Local-day comparison below is authoritative; future events are excluded.
  const earliest = new Date(asOf.getTime() - 48 * 3600000).toISOString();
  const latest = asOf.toISOString();
  const queryUpper = new Date(asOf.getTime() + 1000).toISOString();
  const query = "SELECT event_id, event_type, schema_version, entity_kind, entity_id, occurred_at FROM career_activity WHERE profile_id=? AND occurred_at>=? AND occurred_at<=?" +
    (actor === null ? "" : " AND actor=?") + " ORDER BY julianday(occurred_at) DESC, sequence DESC";
  const values = actor === null ? [profileId, earliest, queryUpper] : [profileId, earliest, queryUpper, actor];
  const result = Object.fromEntries(names.map(name => [name, { ids: new Set(), evidence: [] }]));
  let omittedEvents = 0, lastEventAt = null;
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
    if (day(date) !== civilDay || date > asOf) continue;
    if (row.schema_version !== 1 || !ref(row.entity_id) || !ref(row.entity_kind) || !ref(row.event_id)) {
      omittedEvents++;
      continue;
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
    omittedEvents,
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
