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
  "cv.review.resolved": "resolvedCvReviews",
  "application.dossier.prepared": "preparedApplications",
  "application.dossier.approved": "approvedApplications",
  "application.dossier.sending": "attemptedApplications",
  "application.dossier.accepted": "accepted",
  "application.dossier.recorded": "declared",
  "application.submission.accepted": "accepted",
  "application.submission.recorded": "declared",
  "application.dossier.uncertain": "uncertainApplications",
  "interview.detected": "interviews",
  "application.offer.received": "potentialOffers",
  "negotiation.proposal.recorded": "recordedProposals",
  "application.rejection.received": "potentialRejections",
  "mail.recruiter.received": "mails",
  "agent.completed": "completedRuns",
  "agent.failed": "failedRuns",
  "agent.interrupted": "interruptedRuns",
  "task.queued": "queuedTasks",
  "task.completed": "completedTasks",
  "task.failed": "failedTasks",
  "task.started": "startedTasks",
  "task.interrupted": "interruptedTasks",
  "task.canceled": "canceledTasks",
  "task.deferred": "deferredTasks",
});
const names = [...new Set([...Object.values(METRICS), "submissions"])];
const ref = value => typeof value === "string" && value.length > 0 && value.length <= 500;
export const evidenceRef = value => typeof value === "string" && /^[A-Za-z0-9._:-]{1,100}$/.test(value);
// Historic UTC rows may omit milliseconds. Never accept normalized invalid dates.
export function canonicalActivityTimestamp(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) return null;
  const canonical=value.replace(/(?<!\.\d{3})Z$/, ".000Z");
  const date=new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString()===canonical ? canonical : null;
}
const invalid = message => Object.assign(new Error(message), { status: 400 });

/**
 * Return event-derived counts for a civil day in an explicit timezone.
 * An authenticated caller must supply its server-resolved profileId.
 * This module is not an authorization boundary for HTTP requests.
 * The count of submissions is the union of provider-accepted and
 * candidate-declared job references, never the sum. Attempts and uncertain
 * outcomes do not count as submissions. Counts are entities, not event rows.
 */
function reportingScope({ profileId, asOf = new Date(), timezone = "Europe/Paris", actor = null, category = null, from = null, to = null } = {}) {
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
  return {profileId, actor, category, from, to, day, civilDay, timezone:format.resolvedOptions().timeZone, latest, earliest, queryUpper};
}

const sourceFailure = () => Object.assign(new Error("Source de reporting incohérente."), {status:503});

function collector(scope, eventCategory) {
  const {profileId, actor, category, from, to, day, civilDay, timezone, latest} = scope;
  const result = Object.fromEntries(names.map(name => [name, { ids: new Set(), evidence: [] }]));
  let omittedEvents = 0, unclassifiedEvents = 0, lastEventAt = null;
  const add = (name, key, row) => {
    const metric = result[name];
    if (metric.ids.has(key)) return;
    metric.ids.add(key);
    // Bounded samples of opaque event references, not the underlying entities.
    if (metric.evidence.length < 10) metric.evidence.push({ eventId: row.event_id, at: row.occurred_at });
  };
  // The repository must produce an ordered stream from a single consistent
  // snapshot. Enforce server-resolved scope even if an adapter is defective.
  let previousAt = null;
  function accept(row) {
    if (!row || row.profile_id !== profileId || (actor !== null && row.actor !== actor)) throw sourceFailure();
    if (!Object.hasOwn(METRICS, row.event_type)) return;
    const canonical=canonicalActivityTimestamp(row.occurred_at);
    if (!canonical) { omittedEvents++; return; }
    const date=new Date(canonical);
    if (previousAt !== null && canonical > previousAt) throw sourceFailure();
    previousAt = canonical;
    const localDay = day(date);
    if (localDay < from || localDay > to || canonical > latest) return;
    if (row.schema_version !== 1 || !REPORT_ACTORS.includes(row.actor) || !ref(row.entity_id) || !ref(row.entity_kind) || !evidenceRef(row.event_id)) {
      omittedEvents++;
      return;
    }
    if (category !== null) {
      const currentCategory = eventCategory(row);
      if (!REPORT_CATEGORIES.includes(currentCategory)) { unclassifiedEvents++; return; }
      if (currentCategory !== category) return;
    }
    const evidenceRow = {event_id:row.event_id, occurred_at:canonical};
    lastEventAt ??= canonical;
    const key = JSON.stringify([row.entity_kind, row.entity_id]);
    const metric = METRICS[row.event_type];
    add(metric, key, evidenceRow);
    if (metric === "accepted" || metric === "declared") add("submissions", key, evidenceRow);
  }
  function finish() {return {
    schemaVersion: 1,
    day: civilDay,
    timezone,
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
  };}
  return {accept,finish};
}

// SQLite adapter: keep the current synchronous caller and selection semantics.
export function periodReportingProjection(db, options = {}) {
  const scope = reportingScope(options);
  const {profileId, actor, category, earliest, queryUpper} = scope;
  const query = "SELECT profile_id, actor, event_id, event_type, schema_version, entity_kind, entity_id, occurred_at FROM career_activity WHERE profile_id=? AND occurred_at>=? AND occurred_at<=?" +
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
  const proposals = category !== null && hasTable("negotiation_offers")
    ? db.prepare("SELECT CASE WHEN json_valid(payload) THEN json_extract(payload,'$.jobId') END AS job_id FROM negotiation_offers WHERE id=? AND profile_id=? AND revision=1") : null;
  const categoryCache = new Map();
  function eventCategory(row) {
    const jobId = row.entity_kind === "job" ? row.entity_id : row.entity_kind === "draft" ? drafts?.get(row.entity_id, profileId)?.job_id : row.entity_kind === "proposal" ? proposals?.get(row.entity_id, profileId)?.job_id : null;
    if (!jobId || !jobs) return null;
    if (!categoryCache.has(jobId)) {
      const current = jobs.get(jobId)?.category;
      categoryCache.set(jobId, REPORT_CATEGORIES.includes(current) ? current : null);
    }
    return categoryCache.get(jobId);
  }
  const projection = collector(scope, eventCategory);
  for (const row of db.prepare(query).iterate(...values)) projection.accept(row);
  return projection.finish();
}

/**
 * Read port for the future asynchronous PostgreSQL repository. It must open
 * ONE consistent read-only snapshot, supply a descending (occurred_at,
 * sequence) stream of minimal event rows, and await the consumer before
 * ending that snapshot. For the optional métier filter, current_category
 * must be resolved from the journal's profile-scoped job/draft/proposal reference
 * within that same snapshot. No SQL or connection ownership belongs here.
 * No partial report is returned on repository error, foreign scope or order
 * violation. Authorization remains the authenticated caller's responsibility.
 */
export async function periodReportingProjectionAsync(repository, options = {}) {
  const scope = reportingScope(options);
  if (!repository || typeof repository.withReportingSnapshot !== "function") throw sourceFailure();
  const request = Object.freeze({profileId:scope.profileId, actor:scope.actor, category:scope.category,
    earliest:scope.earliest, latest:scope.queryUpper, asOf:scope.latest});
  const projection = collector(scope, row => ["job","draft","proposal"].includes(row.entity_kind) ? row.current_category : null);
  // No raw event data is returned by the consumer; result is completed only
  // after the snapshot promise has resolved successfully.
  let invoked = false, consumed = false, broken = false;
  try {
    await repository.withReportingSnapshot(request, async rows => {
      if (invoked || !rows || typeof rows[Symbol.asyncIterator] !== "function") { broken = true; throw sourceFailure(); }
      invoked = true;
      try {
        for await (const row of rows) projection.accept(row);
        consumed = true;
      } catch {
        broken = true;
        throw sourceFailure();
      }
    });
  } catch {
    // Don't propagate a driver's error text, SQL, connection info or secrets.
    throw sourceFailure();
  }
  if (!consumed || broken) throw sourceFailure();
  return projection.finish();
}

// Compatibility entry point for the room's existing daily objectives.
export function dailyReportingProjection(db, options = {}) {
  const {from, to, ...daily} = options;
  return periodReportingProjection(db, daily);
}
