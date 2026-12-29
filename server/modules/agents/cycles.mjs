// Le travail propre des agents qui n'agissaient que depuis un écran. Chacun lit le vrai état du profil, prépare, et
// rend des compteurs. Aucun n'envoie, ne dépose, ne supprime : l'acte reste au candidat, par l'écran prévu.
import { assessOffer } from "../../../lib/offer-risk.mjs";
import { memberOf, TEAM } from "../../../lib/team.mjs";

const OPEN = ["À étudier", "À préparer", "À reprendre"];
const REPLYABLE = ["Entretien", "Offre reçue", "Réponse potentielle"];
const BATCH = 250;
const breathe = () => new Promise(setImmediate);

/** `deps` est lu au moment du travail : certains services sont créés après les agents. */
export function createCycles(deps) {
  const { db, profiles, allJobs, jobById, activity } = deps;
  const open = () => allJobs().filter((j) => OPEN.includes(j.status) && !j.appliedAt);
  const risky = (job) => assessOffer(job).level === "high";
  const drafts = (profileId) =>
    db
      .prepare(
        "SELECT job_id,status,payload FROM agent_drafts WHERE profile_id=? AND status IN ('à vérifier','validé') ORDER BY created DESC LIMIT 200",
      )
      .all(profileId)
      .map((r) => ({ ...JSON.parse(r.payload), jobId: r.job_id, status: r.status }));
  const mails = (profileId) =>
    profileId === "principal"
      ? db
          .prepare("SELECT payload FROM mails")
          .all()
          .map((r) => JSON.parse(r.payload))
      : [];
  const cycle = (role, run) => ({ name: memberOf(role).name, mission: memberOf(role).mission, run });
  /** Une étape contrôlée : même vérification de droits que pour les autres outils. */
  const step = (role, capability, work) => {
    const c = cycle(role, ({ ctx, ...context }) => ctx.call(capability, context));
    return { ...c, tools: { [capability]: work } };
  };

  const cycles = {
    antifraud: step("antifraud", "assessOffer", async ({ runId, profile }) => {
      const jobs = open(),
        flagged = [];
      let review = 0;
      for (const [i, job] of jobs.entries()) {
        if (i && i % BATCH === 0) await breathe();
        const { level } = assessOffer(job);
        if (level === "review") review++;
        if (level !== "high") continue;
        flagged.push(job.id);
        activity.emit("offer.risk.flagged", {
          actor: "antifraud",
          profileId: profile.id,
          runId,
          entityKind: "job",
          entityId: job.id,
          dedup: job.id,
        });
      }
      return { checked: jobs.length, flagged: flagged.length, review, jobIds: flagged.slice(0, 50) };
    }),
    predictive: step("predictive", "score", async ({ profile }) => {
      const model = deps.predictive.context(profile.id),
        jobs = open(),
        rows = [];
      for (const [i, job] of jobs.entries()) {
        if (i && i % BATCH === 0) await breathe();
        const { score, decision, confidence } = deps.predictive.score(job, profile, model);
        rows.push({ jobId: job.id, score, decision, confidence });
      }
      rows.sort((a, b) => b.score - a.score);
      const count = (decision) => rows.filter((r) => r.decision === decision).length;
      return {
        scored: rows.length,
        prepare: count("prepare"),
        review: count("review"),
        skip: count("skip"),
        top: rows.slice(0, 20),
        method: "Indice de priorité calculé, pas une probabilité d’embauche.",
      };
    }),
    application: step("application", "prepare", async ({ profile }) => {
      // Un dossier par brouillon de CV, dans l'ordre de priorité. Il naît « à valider » et n'autorise aucun envoi.
      const limit = deps.agents.settings().maxDrafts,
        waiting = deps.applications.list(profile.id).filter((d) => d.state === "draft").length,
        room = Math.max(0, Math.min(limit, 20 - waiting)),
        created = [],
        skipped = [];
      for (const draft of drafts(profile.id).sort((a, b) => (b.index ?? 0) - (a.index ?? 0))) {
        if (created.length >= room) break;
        const job = jobById(draft.jobId);
        if (!job || !OPEN.includes(job.status) || deps.applications.findJob(draft.jobId)) continue;
        if (risky(job)) {
          skipped.push({ jobId: job.id, reason: "Signaux d’arnaque : à examiner avant tout dossier." });
          continue;
        }
        try {
          const dossier = deps.applications.create({
            jobId: job.id,
            profileId: profile.id,
            expectedProfileVersion: profile.version,
            ...(draft.versionId ? { versionId: draft.versionId } : {}),
          });
          created.push(dossier.id);
        } catch (e) {
          if (!e.status) throw e;
          skipped.push({ jobId: job.id, reason: e.message });
        }
        await breathe();
      }
      return {
        created: created.length,
        ids: created,
        skipped: skipped.slice(0, 20),
        waiting: waiting + created.length,
      };
    }),
    quality: step("quality", "inspectDossier", async ({ profile }) => {
      const list = deps.applications.list(profile.id).filter((d) => ["draft", "approved"].includes(d.state)),
        verdicts = { pass: 0, review: 0, blocked: 0 },
        blocked = [];
      for (const d of list.slice(0, 100)) {
        const { verdict } = deps.quality.inspect(deps.applications.context(d.id, profile.id));
        verdicts[verdict]++;
        if (verdict === "blocked") blocked.push(d.id);
        await breathe();
      }
      return { inspected: Math.min(100, list.length), ...verdicts, blockedIds: blocked.slice(0, 20) };
    }),
    reply: step("reply", "prepare", async ({ profile }) => {
      const answered = new Set(deps.replies.list().map((r) => r.mail_id)),
        created = [],
        skipped = [];
      for (const mail of mails(profile.id)) {
        if (created.length >= 10) break;
        if (!REPLYABLE.includes(mail.category) || answered.has(mail.id)) continue;
        try {
          created.push(deps.replies.create(mail.id).id);
        } catch (e) {
          // Message en quarantaine ou adresse illisible : signalé, jamais contourné.
          if (!e.status) throw e;
          skipped.push(e.message);
        }
      }
      return {
        created: created.length,
        waiting: deps.replies.list().filter((r) => r.state === "draft").length,
        skipped: skipped.length,
      };
    }),
    calendar: {
      ...cycle("calendar", async ({ ctx }) => {
        const sources = deps.calendar.status().sources.filter((s) => s.enabled && s.connected),
          synced = [];
        for (const source of sources)
          try {
            await ctx.call("sync", source.id);
            synced.push({ name: source.id, state: "ok" });
          } catch (e) {
            if (!e.status || e.code === "stopped" || e.code === "emergency") throw e;
            synced.push({ name: source.id, state: "failed", reason: String(e.message).slice(0, 200) });
          }
        return { sources: synced, ...ctx.call("check") };
      }),
      tools: {
        sync: (provider) => deps.syncCalendar(provider),
        check: () => {
          const now = Date.now(),
            { blocks, snapshots } = deps.calendar.status(),
            busy = [...blocks, ...snapshots.flatMap((s) => s.intervals)],
            next = blocks.filter((b) => b.kind === "interview" && Date.parse(b.end) > now),
            overlap = (a, b) =>
              a !== b && Date.parse(a.start) < Date.parse(b.end) && Date.parse(a.end) > Date.parse(b.start);
          return {
            interviews: next.length,
            conflicts: next.filter((a) => busy.some((b) => overlap(a, b))).length,
            blocks: blocks.length,
          };
        },
      },
    },
    interview: step("interview", "prepareInterview", async ({ profile }) => {
      const sessions = deps.interviews.list(profile.id).sessions,
        prepared = new Set(sessions.map((s) => s.job?.id).filter(Boolean)),
        expected = allJobs().filter((j) => j.status === "Entretien" && !prepared.has(j.id)),
        created = [];
      for (const job of expected.slice(0, 3))
        created.push(
          deps.interviews.create(profile.id, { expectedProfileVersion: profile.version, jobId: job.id, mode: "mixte" })
            .id,
        );
      const today = new Date().toISOString();
      return {
        created: created.length,
        active: sessions.filter((s) => s.status === "active").length + created.length,
        toReview: sessions.filter((s) => s.status === "completed" && s.reviewAt && s.reviewAt <= today).length,
      };
    }),
    negotiation: step("negotiation", "compareOffers", async ({ profile }) => {
      const { offers = [] } = deps.negotiation.list(profile.id),
        live = offers.filter((o) => o.terms?.status !== "Archivée");
      return { proposals: live.length, late: live.filter((o) => o.deadlinePassed).length };
    }),
    maintenance: step("maintenance", "inspectServices", async () => {
      const { ready, services } = await deps.support.maintenance();
      const by = (state) => services.filter((s) => s.state === state);
      return {
        ready,
        checked: services.length,
        errors: by("error").length,
        warnings: by("warning").length,
        toFix: [...by("error"), ...by("warning")].map((s) => ({ name: s.id, detail: s.detail })).slice(0, 10),
      };
    }),
    diagnostic: step("diagnostic", "explainFailures", async () => {
      const { groups, causes } = deps.support.diagnostic(7);
      return {
        groups: groups.length,
        failures: groups.reduce((n, g) => n + g.count, 0),
        top: groups
          .slice(0, 5)
          .map((g) => ({
            label: g.label,
            count: g.count,
            cause: causes[g.cause]?.label ?? null,
            next: causes[g.cause]?.procedure[0] ?? null,
          })),
      };
    }),
    documentation: step("documentation", "searchDocs", async () => {
      // Une recherche par cause rencontrée cette semaine : le guide est prêt avant la question.
      const { groups, causes } = deps.support.diagnostic(7),
        questions = [...new Set(groups.map((g) => causes[g.cause]?.label).filter(Boolean))].slice(0, 5);
      const found = questions.flatMap((question) => {
        const answer = deps.support.documentation.ask(question);
        return answer.accepted
          ? [{ question, guide: answer.results[0]?.file ?? null, title: answer.results[0]?.title ?? null }]
          : [];
      });
      return { questions: questions.length, found: found.length, guides: found };
    }),
    security: step("security", "watchAudit", async () => {
      deps.support.security.scan();
      const { alerts } = deps.support.security.status(),
        live = alerts.filter((a) => a.state === "open");
      return { alerts: live.length, codes: live.map((a) => a.code).slice(0, 10) };
    }),
    reporting: step("reporting", "brief", async ({ profile }) => brief(profile)),
    daily: {
      coordinate: () => {
        const profileId = profiles.active().id,
          states = TEAM.filter((a) => a.role !== "daily").map((a) => ({ role: a.role, ...readiness(a.role) })),
          pauses = deps.providerPauses?.list() ?? [];
        return {
          ready: states.filter((s) => s.ready).length,
          missing: states.filter((s) => !s.ready).map(({ role, reason }) => ({ role, reason })),
          pauses: pauses.map(({ provider, until, label }) => ({ provider, until, label })),
          emergency: deps.emergencyActive(),
          paused: deps.queue.profilePaused(profileId),
        };
      },
    },
  };

  /** Le point de Reporting : des faits comptés, et ce qui attend une décision. */
  function brief(profile) {
    const { metrics } = deps.reporting.measure(profile.id, {}),
      dossiers = deps.applications.list(profile.id),
      tasks = deps.queue.status(profile.id).tasks,
      decide = [];
    const say = (n, one, many, route) =>
      n && decide.push({ count: n, text: n > 1 ? n + " " + many : "1 " + one, route });
    say(dossiers.filter((d) => d.state === "draft").length, "dossier à valider", "dossiers à valider", "pipeline");
    say(
      drafts(profile.id).filter((d) => d.status === "à vérifier").length,
      "brouillon de CV à relire",
      "brouillons de CV à relire",
      "agents",
    );
    say(
      tasks.filter((t) => t.view.state === "waiting").length,
      "agent attend une action",
      "agents attendent une action",
      "queue",
    );
    return {
      today: Object.fromEntries(
        Object.entries(metrics)
          .filter(([, m]) => m.count)
          .map(([k, m]) => [k, m.count]),
      ),
      decide,
      deferred: tasks
        .filter((t) => t.view.state === "deferred")
        .map((t) => ({ role: t.role, source: t.view.source, resumeAt: t.view.resumeAt })),
      failed: tasks.filter((t) => t.view.state === "failed").length,
    };
  }

  /** Un agent sans matière n'est pas lancé à vide : on dit ce qui lui manque et où l'ajouter. */
  function readiness(role) {
    const yes = { ready: true },
      no = (reason, action) => ({ ready: false, reason, action });
    const cv = () => !!profiles.active().cv?.trim() || !!profiles.active().candidate?.skills.some((s) => s.level > 0);
    if (role === "hunter") {
      if (!deps.watchConfigured())
        return no("Aucune source de recherche activée.", { label: "Choisir mes sources", route: "watch" });
      if (!deps.watches.all().some((p) => p.keywords))
        return no("Aucun mot-clé de recherche.", { label: "Écrire ma recherche", route: "watch" });
    }
    if (["analyst", "cv", "application", "predictive"].includes(role) && !cv())
      return no("Ton CV n’est pas renseigné.", { label: "Ajouter mon CV", route: "cv" });
    if (
      role === "calendar" &&
      !deps.calendar.status().sources.some((s) => s.connected) &&
      !deps.calendar.status().blocks.length
    )
      return no("Aucun agenda connecté et aucun créneau enregistré.", {
        label: "Ajouter un créneau",
        route: "calendar",
      });
    return yes;
  }
  return { cycles, readiness, risky };
}
