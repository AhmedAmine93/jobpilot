import { currentRun } from "../../../lib/run-context.mjs";
import { BROWSER_SITES, browserDefaults, isBrowserInstalled, searchBrowser } from "../../../lib/browser-search.mjs";
import { browserService } from "../../../lib/browser-service.mjs";
import { assistedSearches, searchCareerSite } from "../../../lib/career-sites.mjs";
import {
  CLOSED_AVAILABILITY,
  applyVerification,
  observeSearchResult,
  sourceSignature,
  verificationContext,
  verifyJobAvailability,
} from "../../../lib/offer-health.mjs";
import { DEMO } from "../../config.mjs";
import { hiringCompanies } from "./companies.mjs";
import { firmWatch } from "./firms.mjs";
import { publicationCollector } from "./publications.mjs";
import { agentContext } from "../../../lib/agent-contracts.mjs";
import {
  availabilityEligible,
  availabilitySchedule,
  executeAvailabilityCycle,
} from "../../../lib/availability-schedule.mjs";
import { demoSearch } from "../../../lib/demo.mjs";
import { fail } from "../../http/respond.mjs";
import { franceTravailClient } from "../../../lib/france-travail.mjs";
import { now } from "../../shared/dates.mjs";
import { offerIndex } from "../../../lib/job-identity.mjs";
import { Deferred, NeedsUser } from "../../../lib/deferral.mjs";
import { providerPauses } from "../../../lib/provider-pauses.mjs";
import { randomUUID } from "node:crypto";
import { recruiterWatch } from "../../../lib/recruiter-watch.mjs";
import { searchSources } from "../../../lib/sources.mjs";
import { watchSettings } from "../../../lib/watch.mjs";

// Veille et disponibilité des offres.
export function createWatchService(deps) {
  const {
    accounts,
    activity,
    allJobs,
    db,
    event,
    get,
    importJobs,
    jobById,
    profiles,
    putJob,
    queue,
    requiredJob,
    seal,
    secrets,
    set,
    transaction,
    unseal,
    watches,
  } = deps;
  const watchState = { watchBusy: false, healthBusy: false, healthLastAt: 0 };
  const watcher = recruiterWatch(db, {
    seal,
    unseal,
    activity,
    importOffer: importJobs,
    accounts,
    profile: profiles.requireProfile,
    external: !DEMO,
    companyOpposed: (profileId, company) => firms.opposed(profileId, company),
  });
  const firms = firmWatch(db, { watcher, demo: DEMO });
  // Une fenêtre par lecture, au nom de l'agent qui la demande. Le Hunter et le Guetteur ont chacun les leurs.
  const browsers = browserService(db, { get, set, activity });
  const supervised = (agent) => (where) => browsers.open({ agent, taskId: currentRun()?.taskId ?? null, ...where });
  const publications = publicationCollector(db, {
    watcher,
    activity,
    external: !DEMO,
    importOffer: importJobs,
    supervise: supervised("watcher"),
  });
  /** Lecture du Hunter dans une fenêtre suivie. La session est close quoi qu'il arrive, avec sa raison. */
  async function browse(profileId, sourceKey, source, read) {
    const session = await supervised("hunter")({ profileId, sourceKey, source });
    try {
      const result = await read(session);
      session.end(null, result.partialError);
      return result;
    } catch (e) {
      session.end(e);
      throw e;
    }
  }
  // Flux autorisés, puis pages publiques : même passage, mêmes règles de tri ensuite.
  async function collectPublications(profileId, scheduled = false) {
    deps.privacy?.assertAllowed("recruitment");
    const feeds = await watcher.collect(profileId, scheduled),
      pages = await publications.collect(profileId, scheduled);
    return {
      collected: feeds.collected + pages.collected,
      imported: pages.imported,
      sources: [...feeds.report, ...pages.report],
    };
  }
  /** Entreprises qui recrutent, vues par le Guetteur dans ce que JobPilot a déjà lu pour ce profil. */
  function companies(profileId) {
    const { publications: seen, contacts, settings } = watcher.list(profileId);
    return hiringCompanies({
      jobs: allJobs(),
      publications: seen,
      firms: firms.list(profileId),
      contacts,
      dossiers: deps.applicationsOf(profileId),
      wanted: settings.keywords || watches.selected().keywords || "",
    });
  }
  const publicationsDue = (profileId) => watcher.due(profileId) || publications.due(profileId);
  // En base, par fournisseur : une pause ne bloque que sa source et survit au redémarrage.
  const healthProviderPause = providerPauses(db);
  const availabilityMonitor = availabilitySchedule({ get, set });
  const availabilityConfig = () => ({
    boards: get("boards", []),
    ftEnabled: !!get("franceTravailCredentials"),
    providerPause: healthProviderPause,
  });
  const franceTravail = franceTravailClient({ credentials: () => secrets("franceTravailCredentials") });
  // Un site retiré du catalogue reste dans d'anciens réglages : il n'est plus jamais ouvert.
  const browserWatch = () => {
    const saved = get("browserWatch", browserDefaults());
    return { ...saved, sites: saved.sites.filter((id) => BROWSER_SITES.some((s) => s.id === id)) };
  };
  const watchConfigured = () =>
    DEMO ||
    Boolean(
      browserWatch().sites.length ||
      get("hunterSites", []).length ||
      (browserWatch().includeApis &&
        (get("watchCredentials") || get("franceTravailCredentials") || get("boards", []).length)),
    );
  const sourceName = (key) => {
    const [kind, id] = key.split(":");
    if (kind === "careers") return get("hunterSites", []).find((s) => s.id === id)?.company ?? "Site carrières";
    if (kind === "browser") return (BROWSER_SITES.find((s) => s.id === id)?.name ?? "Site") + " (navigateur)";
    const known = {
        adzuna: "Adzuna",
        francetravail: "France Travail",
        greenhouse: "Greenhouse",
        lever: "Lever",
        "lever-eu": "Lever EU",
      },
      board = id && get("boards", []).find((b) => b.provider === kind && b.slug === id);
    return (known[kind] ?? kind) + (id ? " · " + (board?.company ?? id) : "");
  };
  /** Pauses des sources d'offres, avec leur nom. Celles des messageries se règlent dans Paramètres. */
  const sourcePauses = () =>
    healthProviderPause
      .list()
      .filter((x) => !x.provider.startsWith("mail:"))
      .map((x) => ({ ...x, name: sourceName(x.provider) }));
  /** Geste du candidat : il a vérifié l'accès ou la clé. Rien n'est lancé, la source redevient seulement lisible. */
  function reopenSource({ source, confirm }) {
    const held = sourcePauses().find((x) => x.provider === source);
    if (!held) throw Object.assign(Error("Cette source n’est pas en pause."), { status: 404 });
    if (confirm !== true)
      throw Object.assign(Error("Confirme que tu as vérifié l’accès à cette source."), { status: 400 });
    if (!healthProviderPause.lift(source))
      throw Object.assign(Error("Ce service a demandé une pause : elle est respectée."), { status: 409 });
    if (source === "francetravail") franceTravail.clear();
    activity.emit("search.source.reopened", { actor: "candidate", entityKind: "search", entityId: source });
    return publicWatch();
  }
  function publicWatch() {
    return {
      ...watches.selected(),
      configured: watchConfigured(),
      browser: {
        ...browserWatch(),
        modeSaved: !!get("browserWatch"),
        installed: isBrowserInstalled(),
        catalog: BROWSER_SITES.map(({ id, name }) => ({ id, name })),
      },
      franceTravailConfigured: Boolean(get("franceTravailCredentials")),
      adzunaConfigured: Boolean(get("watchCredentials")),
      boards: get("boards", []),
      careerSites: get("hunterSites", []),
      assisted: assistedSearches(watches.selected()),
      availabilitySchedule: availabilityMonitor.status(),
      presets: watches.all(),
      pauses: sourcePauses(),
    };
  }
  async function runWatch(input, autoImport = false) {
    deps.privacy?.assertAllowed("recruitment");
    if (watchState.watchBusy || watchState.healthBusy)
      throw new Deferred("Une recherche ou vérification est déjà en cours.", {
        until: Date.now() + 15000,
        kind: "spacing",
        status: 409,
      });
    const credentials = secrets("watchCredentials"),
      preset = watches.requirePreset(input.id),
      q = watchSettings(preset);
    if (!watchConfigured() || !q.keywords)
      throw new NeedsUser("Configure une source et les mots-clés dans Veille.", {
        status: 400,
        source: "Veille",
        action: "Ouvre Veille, choisis une source et écris tes mots-clés.",
      });
    const last = Date.parse(get("watchLastRun") ?? "");
    if (Date.now() - last < 10000)
      throw new Deferred("Attends dix secondes avant une nouvelle recherche.", {
        until: last + 10000,
        kind: "spacing",
      });
    watchState.watchBusy = true;
    set("watchLastRun", now());
    watches.mark(preset.id, { lastRun: now(), lastError: "" });
    const searchRunId = randomUUID(),
      searchProfileId = profiles.active().id;
    try {
      activity.emit("search.started", {
        actor: "hunter",
        profileId: searchProfileId,
        entityKind: "search",
        entityId: preset.id,
        runId: searchRunId,
      });
      const result = DEMO
        ? demoSearch(q)
        : await searchSources({
            credentials: browserWatch().includeApis ? credentials : null,
            franceTravail: browserWatch().includeApis && get("franceTravailCredentials") ? franceTravail : null,
            boards: browserWatch().includeApis ? get("boards", []) : [],
            browserSites: browserWatch().sites,
            browserSearch: (id, query) =>
              browse(searchProfileId, "browser:" + id, BROWSER_SITES.find((s) => s.id === id).name, (session) =>
                searchBrowser(id, query, { session }),
              ),
            careerSites: get("hunterSites", []),
            careerSearch: (site, query) =>
              browse(searchProfileId, "careers:" + site.id, site.company, (session) =>
                searchCareerSite(site, query, { session }),
              ),
            query: q,
            providerPause: healthProviderPause,
            only: input.sources ?? null,
            onBrowserEvent: (id, phase) =>
              activity.emit("search.browser." + phase, {
                actor: "hunter",
                profileId: searchProfileId,
                entityKind: "search",
                entityId: "browser:" + id,
                runId: searchRunId,
                dedup: searchRunId,
              }),
          });
      // Arrêtée pendant la recherche, ou profil changé : rien n'est importé.
      currentRun()?.check();
      const stats = autoImport ? importJobs(result.results, searchProfileId) : null;
      markSearchObservations(result.results);
      watches.mark(preset.id, {
        lastResult: {
          found: result.results.length,
          sources: result.sources,
          rejected: result.rejected,
          unknown: result.unknown,
          sourceDuplicates: result.duplicates,
          sourceConflicts: result.conflicts,
          ...(stats || {}),
          autoImport,
        },
        lastError: "",
      });
      activity.emit("search.completed", {
        actor: "hunter",
        profileId: searchProfileId,
        entityKind: "search",
        entityId: preset.id,
        runId: searchRunId,
      });
      return { ...result, stats, presetId: preset.id };
    } catch (e) {
      activity.emit("search.failed", {
        actor: "hunter",
        profileId: searchProfileId,
        entityKind: "search",
        entityId: preset.id,
        runId: searchRunId,
      });
      watches.mark(preset.id, {
        lastError: e.message,
        lastResult: Array.isArray(e.sources) ? { found: 0, sources: e.sources, autoImport } : null,
      });
      // Report ou action attendue : la raison et l'heure remontent telles quelles jusqu'à la file et à l'écran.
      if (["deferred", "needs_user"].includes(e.code)) throw e;
      fail(e.message, e.status === 429 ? 429 : 502);
    } finally {
      watchState.watchBusy = false;
    }
  }
  function markSearchObservations(incoming) {
    const index = offerIndex(allJobs()),
      at = now();
    transaction(() => {
      for (const row of incoming) {
        const match = index.find(row);
        if (!match) continue;
        const j = requiredJob(match.id),
          next = observeSearchResult(j, row, at);
        if (next.availability !== j.availability) {
          event(j.id, "availability", "Annonce revue dans une recherche : vérifier de nouveau la source.");
          activity.emit("offer.availability.review", { actor: "hunter", entityKind: "job", entityId: j.id });
        }
        putJob(next);
        index.add(next);
      }
    });
  }
  async function checkJobAvailability(b, { canContinue = () => true, scheduled = false } = {}) {
    if (
      !b ||
      typeof b !== "object" ||
      Array.isArray(b) ||
      Object.keys(b).some((k) => !["ids", "confirm"].includes(k)) ||
      b.confirm !== true ||
      !Array.isArray(b.ids) ||
      !b.ids.length ||
      b.ids.length > 5 ||
      new Set(b.ids).size !== b.ids.length ||
      b.ids.some((id) => typeof id !== "string" || !id || id.length > 100)
    )
      fail("Confirme de 1 à 5 identifiants d’offres distincts.");
    if (watchState.watchBusy || watchState.healthBusy) fail("Une recherche ou vérification est déjà en cours.", 409);
    if (Date.now() - watchState.healthLastAt < 10000)
      fail("Attends dix secondes avant une nouvelle vérification.", 429);
    const list = b.ids.map(requiredJob);
    const context = verificationContext(8, healthProviderPause),
      boards = get("boards", []),
      ft = get("franceTravailCredentials") ? franceTravail : null,
      results = [];
    watchState.healthBusy = true;
    watchState.healthLastAt = Date.now();
    try {
      for (const snapshot of list) {
        if (!canContinue()) break;
        if (scheduled && !availabilityEligible(jobById(snapshot.id) || {})) {
          results.push({ id: snapshot.id, title: snapshot.title, skipped: true, reason: "Offre hors périmètre." });
          continue;
        }
        const report = await verifyJobAvailability(snapshot, { boards, franceTravail: ft, context, canContinue });
        if (report.interrupted || !canContinue()) break;
        const current = jobById(snapshot.id);
        if (!current || sourceSignature(current) !== sourceSignature(snapshot)) {
          results.push({
            id: snapshot.id,
            title: snapshot.title,
            skipped: true,
            reason: "Références modifiées pendant la vérification.",
          });
          continue;
        }
        const j = applyVerification(current, report);
        transaction(() => {
          putJob(j);
          event(
            j.id,
            "availability",
            "Vérification de la source : " + report.availability + " (" + report.checkedAt + ").",
          );
          activity.emit("offer.availability.checked", {
            actor: "hunter",
            entityKind: "job",
            entityId: j.id,
            dedup: report.checkedAt,
          });
          if (current.availability !== j.availability) {
            const type = CLOSED_AVAILABILITY.includes(j.availability)
              ? "offer.availability.unavailable"
              : j.availability === "Consultable"
                ? "offer.availability.restored"
                : "offer.availability.review";
            activity.emit(type, { actor: "hunter", entityKind: "job", entityId: j.id, dedup: report.checkedAt });
          }
        });
        results.push({ id: j.id, title: j.title, availability: j.availability, report });
      }
      return { results, remainingChecks: context.remaining, interrupted: results.length < list.length };
    } finally {
      watchState.healthBusy = false;
    }
  }
  function runAvailabilityCycle({ force = false } = {}) {
    return executeAvailabilityCycle({
      force,
      monitor: availabilityMonitor,
      jobs: allJobs,
      config: availabilityConfig,
      paused: () => queue.paused() || queue.profilePaused(profiles.active().id),
      coolingDown: () => Date.now() - watchState.healthLastAt < 10000,
      check: (ids, canContinue) => {
        const ctx = agentContext("availability", {
          checkAvailability: () => checkJobAvailability({ ids, confirm: true }, { scheduled: true, canContinue }),
        });
        return ctx.call("checkAvailability");
      },
    });
  }
  return {
    watchState,
    providerPauses: healthProviderPause,
    sourcePauses,
    reopenSource,
    browsers,
    watcher,
    firms,
    publications,
    collectPublications,
    companies,
    publicationsDue,
    availabilityMonitor,
    availabilityConfig,
    franceTravail,
    browserWatch,
    watchConfigured,
    publicWatch,
    runWatch,
    checkJobAvailability,
    runAvailabilityCycle,
  };
}
