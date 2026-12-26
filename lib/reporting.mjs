// Reporting (JP-184 à 187) : indicateurs filtrables, dialogue à plusieurs tours, explications et rapports.
// Lecture seule sur les données du profil. Aucun modèle, aucun réseau. Chaque chiffre renvoie à ses événements.
import { CATEGORIES, analyze, normalize } from "../public/core.mjs";
import { filterOffer } from "./criteria.mjs";
import { METRICS } from "./reporting-projection.mjs";

const fail = (message, status = 400) => {
  throw Object.assign(Error(message), { status });
};
const DAY = 86400000;
const isDay = (v) =>
  typeof v === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v;
const shift = (day, n) => new Date(Date.parse(day + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
const french = (day) => day.split("-").reverse().join("/");
const TRANSMITTED = ["accepted", "recorded"];

// Libellés et vocabulaire reconnu. `events` : mesures tirées du journal ; sinon calculées.
const MEASURES = Object.freeze({
  offers: { label: "offre(s) enregistrée(s)", words: "offre offres annonce annonces", events: ["offers"] },
  analyzed: {
    label: "offre(s) analysée(s)",
    words: "analysee analysees analyse analyses",
    events: ["analyzedOffers", "analyses"],
  },
  compatible: { label: "offre(s) compatible(s) avec tes critères actuels", words: "compatible compatibles" },
  excluded: {
    label: "offre(s) écartée(s) par tes critères actuels",
    words: "ecartee ecartees exclue exclues rejetee rejetees",
  },
  prepared: {
    label: "CV ou dossier(s) préparé(s)",
    words: "prepare prepares preparee preparees cv dossier dossiers",
    events: ["prepared", "preparedApplications"],
  },
  submissions: {
    label: "candidature(s) transmise(s) ou déclarée(s)",
    words: "candidature candidatures postule postulees envoyee envoyees transmise transmises",
    events: ["submissions"],
  },
  uncertain: {
    label: "envoi(s) incertain(s)",
    words: "incertain incertains incertaine incertaines tentee tentees",
    events: ["uncertainApplications"],
  },
  interviews: { label: "entretien(s) potentiel(s) détecté(s)", words: "entretien entretiens", events: ["interviews"] },
  refusals: { label: "refus potentiel(s) détecté(s)", words: "refus", events: ["potentialRejections"] },
  proposals: {
    label: "proposition(s) potentielle(s) détectée(s)",
    words: "proposition propositions",
    events: ["potentialOffers"],
  },
  errors: {
    label: "échec(s) d'agent ou de tâche",
    words: "erreur erreurs echec echecs panne pannes",
    events: ["failedRuns", "failedTasks"],
  },
  tasks: { label: "tâche(s) terminée(s)", words: "tache taches", events: ["completedTasks"] },
  mails: { label: "message(s) de recruteur potentiel(s)", words: "mail mails message messages", events: ["mails"] },
});
const JOB_MEASURES = ["offers", "analyzed", "compatible", "excluded", "prepared", "submissions", "uncertain"];
const SUMMARY = new Set("rapport bilan resume synthese point".split(" "));
const EXPLAIN = new Set("pourquoi explique expliquer raison raisons".split(" "));
const LIST = new Set(
  "lesquelles lesquels laquelle lequel quelles quels liste detaille detail details montre".split(" "),
);
const FILLER = new Set(
  "a ai ait as au aux avec avons ce ces cette combien d dans de des donc du elle en es est et eu fais fait il j je l la le les m ma me mes moi mon n nombre nous on ont ou par pas pour qu que quel quelle qui s sa ses si sont sur t ta te tes ton tu un une y as moi detecte detectes detectee detectees trouve trouvees trouvee trouves nouvelle nouvelles recu recus recue recues enregistree enregistrees faite faites moi donne donner stp svp merci jour jours dernier derniers derniere dernieres depuis debut sommes".split(
    " ",
  ),
);
const CATEGORY_WORDS = {
  "Support / SI": "support si",
  "QA / Test / DevOps": "qa test tests devops",
  "Bases de données": "dba bdd base bases donnees sql",
  Développement: "developpement dev developpeur",
  "Data / BI": "data bi",
};

export function reportingRepository(
  db,
  {
    requireProfile,
    allJobs,
    dossiers,
    inspect = null,
    health = () => ({}),
    activity = null,
    get,
    set,
    timezone = "Europe/Paris",
    clock = () => Date.now(),
  },
) {
  db.exec(`CREATE TABLE IF NOT EXISTS reporting_turns(seq INTEGER PRIMARY KEY AUTOINCREMENT, profile_id TEXT NOT NULL,
    at TEXT NOT NULL, message TEXT NOT NULL, answer TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS reporting_turns_profile ON reporting_turns(profile_id, seq);`);
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const localDay = (at) => formatter.format(new Date(at));
  const today = () => localDay(clock());
  const settingsKey = (p) => "reporting:" + p;
  const settings = (p) => ({ retentionDays: 30, digest: "off", ...get(settingsKey(p), {}) });

  function filters(p, { from = today(), to = today(), category = null, agent = null } = {}) {
    requireProfile(p);
    if (!isDay(from) || !isDay(to) || from > to || Date.parse(to) - Date.parse(from) > 731 * DAY)
      fail("Période invalide (731 jours maximum).");
    if (category !== null && !CATEGORIES.includes(category)) fail("Métier inconnu.");
    if (agent !== null && !/^[a-z]{2,20}$/.test(agent)) fail("Agent inconnu.");
    return { from, to, category, agent };
  }
  // --- Indicateurs : entités distinctes, jamais le nombre de lignes du journal.
  function measure(p, raw) {
    const f = filters(p, raw);
    const jobs = new Map(allJobs().map((j) => [j.id, j]));
    const target = requireProfile(p).candidate?.target || {};
    const found = Object.fromEntries(Object.keys(MEASURES).map((k) => [k, new Map()]));
    let omitted = 0;
    let lastEventAt = null;
    const query =
      "SELECT event_id,event_type,schema_version,entity_kind,entity_id,occurred_at FROM career_activity WHERE profile_id=? AND occurred_at>=? AND occurred_at<?" +
      (f.agent ? " AND actor=?" : "") +
      " ORDER BY sequence";
    const args = [p, shift(f.from, -1) + "T00:00:00", shift(f.to, 2) + "T00:00:00", ...(f.agent ? [f.agent] : [])];
    for (const row of db.prepare(query).iterate(...args)) {
      const metric = METRICS[row.event_type];
      if (!metric) continue;
      if (row.schema_version !== 1 || !row.entity_id || !row.entity_kind || Number.isNaN(Date.parse(row.occurred_at))) {
        omitted++;
        continue;
      }
      const day = localDay(row.occurred_at);
      if (day < f.from || day > f.to) continue;
      const names = metric === "accepted" || metric === "declared" ? [metric, "submissions"] : [metric];
      for (const [key, spec] of Object.entries(MEASURES)) {
        if (!spec.events?.some((e) => names.includes(e))) continue;
        if (f.category && (row.entity_kind !== "job" || jobs.get(row.entity_id)?.category !== f.category)) continue;
        lastEventAt = row.occurred_at;
        found[key].set(row.entity_kind + ":" + row.entity_id, {
          eventId: row.event_id,
          at: row.occurred_at,
          type: row.event_type,
          entityId: row.entity_id,
        });
      }
    }
    // Compatibilité : calculée sur les offres de la période avec les critères d'aujourd'hui.
    let unknown = 0;
    for (const [key, source] of found.offers) {
      const job = jobs.get(source.entityId);
      if (!job) continue;
      const criteria = filterOffer(job, target, clock());
      if (criteria.excluded.length) found.excluded.set(key, source);
      else if (criteria.unknown.length) unknown++;
      else found.compatible.set(key, source);
    }
    const metrics = Object.fromEntries(
      Object.entries(MEASURES).map(([key, spec]) => [
        key,
        {
          label: spec.label,
          // Un métier ne peut filtrer que des mesures rattachées à une offre.
          count: f.category && !JOB_MEASURES.includes(key) ? null : found[key].size,
          sources: [...found[key].values()].slice(-20).reverse(),
        },
      ]),
    );
    return {
      filters: f,
      metrics,
      unknownCompatibility: unknown,
      omittedEvents: omitted,
      lastEventAt,
      asOf: new Date(clock()).toISOString(),
      reconciliation: reconcile(p, f, found.submissions, jobs),
    };
  }
  // Rapprochement : le journal et les dossiers doivent dire la même chose.
  function reconcile(p, f, submissions, jobs) {
    if (f.agent) return { checked: false, missingEvents: [], missingDossiers: [] };
    const sent = dossiers(p).filter((d) => {
      const day = localDay(d.updatedAt);
      return (
        TRANSMITTED.includes(d.state) &&
        day >= f.from &&
        day <= f.to &&
        (!f.category || jobs.get(d.jobId)?.category === f.category)
      );
    });
    const events = new Set([...submissions.values()].map((s) => s.entityId));
    const known = new Set(
      dossiers(p)
        .filter((d) => TRANSMITTED.includes(d.state))
        .map((d) => d.jobId),
    );
    return {
      checked: true,
      missingEvents: sent.filter((d) => !events.has(d.jobId)).map((d) => d.id),
      missingDossiers: [...events].filter((id) => !known.has(id)),
    };
  }

  // --- Dialogue : vocabulaire fermé ; un mot inconnu ne peut désigner qu'une offre déjà enregistrée.
  function period(message, words) {
    const now = today();
    const monday = shift(now, -((new Date(now + "T00:00:00Z").getUTCDay() + 6) % 7));
    const month = now.slice(0, 8) + "01";
    const take = (...used) => used.forEach((w) => words.delete(w));
    const last = message.match(/\b(\d{1,3}) (?:derniers )?jours\b/);
    if (last) {
      const n = Number(last[1]);
      take(last[1]);
      if (n < 1 || n > 365) fail("Période de 1 à 365 jours.");
      return { from: shift(now, 1 - n), to: now, label: "sur les " + n + " derniers jours" };
    }
    if (/\bhier\b/.test(message)) return (take("hier"), { from: shift(now, -1), to: shift(now, -1), label: "hier" });
    if (/\baujourd hui\b/.test(message)) return (take("aujourd", "hui"), { from: now, to: now, label: "aujourd'hui" });
    if (/\bsemaine derniere\b/.test(message))
      return (take("semaine"), { from: shift(monday, -7), to: shift(monday, -1), label: "la semaine dernière" });
    if (/\bsemaine\b/.test(message)) return (take("semaine"), { from: monday, to: now, label: "cette semaine" });
    if (/\bmois dernier\b/.test(message))
      return (
        take("mois"),
        { from: shift(month, -1).slice(0, 8) + "01", to: shift(month, -1), label: "le mois dernier" }
      );
    if (/\bmois\b/.test(message)) return (take("mois"), { from: month, to: now, label: "ce mois-ci" });
    if (/\bdepuis le debut\b/.test(message))
      return { from: shift(now, -730), to: now, label: "sur les deux dernières années" };
    return null;
  }
  function understand(p, message, previous) {
    const plain = normalize(message);
    const words = new Set(plain.split(" ").filter(Boolean));
    const span = period(plain, words);
    const has = (set) => [...words].some((w) => set.has(w));
    const intent = has(EXPLAIN) ? "explain" : has(SUMMARY) ? "summary" : has(LIST) ? "list" : "count";
    let category = null;
    for (const [name, terms] of Object.entries(CATEGORY_WORDS)) {
      const hits = terms.split(" ").filter((w) => words.has(w));
      if (hits.length && !(hits.length === 1 && hits[0] === "si" && plain !== "et si")) {
        category = name;
        hits.forEach((w) => words.delete(w));
        break;
      }
    }
    const metrics = Object.entries(MEASURES).filter(([, spec]) => spec.words.split(" ").some((w) => words.has(w)));
    for (const [, spec] of metrics) spec.words.split(" ").forEach((w) => words.delete(w));
    for (const set of [EXPLAIN, SUMMARY, LIST, FILLER]) for (const w of set) words.delete(w);
    // « offres compatibles » : le qualificatif l'emporte sur le mot générique.
    const specific = metrics.length > 1 ? metrics.filter(([k]) => k !== "offers") : metrics;
    let jobs = [];
    if (words.size) {
      const mine = new Set(dossiers(p).map((d) => d.jobId));
      jobs = allJobs().filter((j) => {
        const known = new Set(normalize(j.title + " " + j.company).split(" "));
        return [...words].every((w) => known.has(w));
      });
      if (jobs.length > 1 && jobs.some((j) => mine.has(j.id))) jobs = jobs.filter((j) => mine.has(j.id));
      if (!jobs.length) return { refused: true };
    }
    return {
      intent,
      span: span || previous?.span || null,
      category: category ?? (metrics.length || jobs.length ? null : (previous?.category ?? null)),
      metrics: specific.map(([k]) => k),
      jobs,
      followUp: !metrics.length && !jobs.length && !!previous,
    };
  }
  const reply = (kind, text, extra = {}) => ({
    accepted: kind !== "refusal",
    kind,
    text,
    facts: [],
    sources: [],
    options: [],
    frame: null,
    modelCalls: 0,
    ...extra,
  });
  const where = (frame) => frame.span.label + (frame.category ? ", métier « " + frame.category + " »" : "");
  function answer(p, message, previous) {
    const q = understand(p, message, previous);
    if (q.refused)
      return reply(
        "refusal",
        "Je réponds uniquement sur ton suivi JobPilot : offres, candidatures, CV, entretiens, mails, erreurs. Aucun mot de ta demande hors de ce cadre n’a été utilisé.",
      );
    if (q.jobs.length > 1)
      return reply("clarification", "Plusieurs offres correspondent. Laquelle ?", {
        options: q.jobs.slice(0, 6).map((j) => "Pourquoi " + j.title + " " + j.company),
        frame: previous,
      });
    const span = q.span || { from: today(), to: today(), label: "aujourd'hui" };
    if (q.jobs.length || (q.intent === "explain" && previous?.jobId && !q.metrics.length)) {
      const jobId = q.jobs[0]?.id || previous.jobId;
      return { ...explain(p, jobId), frame: { intent: "explain", jobId, span, category: null, metrics: [] } };
    }
    const metrics = q.metrics.length ? q.metrics : q.followUp ? previous.metrics || [] : [];
    const intent = q.intent === "count" && q.followUp && previous.intent === "summary" ? "summary" : q.intent;
    const frame = { intent, span, category: q.category, metrics, jobId: null };
    if (intent === "summary") {
      const m = measure(p, { ...span, label: undefined, category: q.category });
      const rows = Object.values(m.metrics).filter((x) => x.count);
      return reply(
        "answer",
        "Bilan " +
          where(frame) +
          " : " +
          (rows.map((x) => x.count + " " + x.label).join(", ") || "aucune activité enregistrée") +
          "." +
          anomalyText(m),
        {
          sources: rows.flatMap((x) => x.sources.slice(0, 2)).slice(0, 20),
          facts: anomalies(p),
          frame,
        },
      );
    }
    if (!metrics.length)
      return reply(
        "clarification",
        intent === "explain" ? "De quelle offre parles-tu ? Donne l’entreprise ou l’intitulé." : "Que veux-tu savoir ?",
        {
          options:
            intent === "explain"
              ? []
              : ["Bilan", "Candidatures cette semaine", "Offres compatibles ce mois", "Erreurs"],
          frame: previous,
        },
      );
    const m = measure(p, { from: span.from, to: span.to, category: q.category });
    const picked = metrics.map((k) => m.metrics[k]);
    if (picked.some((x) => x.count === null))
      return reply(
        "answer",
        "Cette mesure n’est pas rattachée à un métier : je ne peux pas la filtrer sans l’inventer.",
        { frame, facts: [{ type: "inconnu", text: "Filtre par métier indisponible pour cette mesure." }] },
      );
    const jobs = new Map(allJobs().map((j) => [j.id, j]));
    const names =
      intent === "list"
        ? picked
            .flatMap((x) => x.sources)
            .map((s) => jobs.get(s.entityId))
            .filter(Boolean)
        : [];
    return reply(
      "answer",
      picked.map((x) => x.count + " " + x.label).join(", ") +
        " " +
        where(frame) +
        "." +
        (names.length
          ? " " + [...new Set(names.map((j) => j.title + " — " + j.company))].slice(0, 10).join(" ; ") + "."
          : intent === "list" && picked.some((x) => x.count)
            ? " Le journal ne contient pas de titre pour ces éléments."
            : "") +
        anomalyText(m),
      { sources: picked.flatMap((x) => x.sources).slice(0, 20), frame },
    );
  }
  const anomalyText = (m) =>
    m.reconciliation.missingEvents.length || m.reconciliation.missingDossiers.length
      ? " Attention : le journal et les dossiers ne concordent pas, à vérifier."
      : "";

  // --- Explications (JP-186) : règles appliquées et faits, jamais les « pensées » d'un modèle.
  function explain(p, jobId) {
    const job = allJobs().find((j) => j.id === jobId);
    if (!job) fail("Offre introuvable.", 404);
    const profile = requireProfile(p);
    const criteria = filterOffer(job, profile.candidate?.target || {}, clock());
    const a = analyze(job, profile.cv || "");
    const dossier = dossiers(p).find((d) => d.jobId === job.id) || null;
    const quality = dossier && inspect ? inspect(dossier.id) : null;
    const facts = [];
    const fact = (type, text) => facts.push({ type, text });
    fact(
      "constat",
      "Critères du profil (version " +
        profile.version +
        ") : " +
        (criteria.trace
          .map((t) => t.label + " " + { matched: "respecté", excluded: "non respecté", unknown: "inconnu" }[t.status])
          .join(", ") || "aucun critère défini") +
        ".",
    );
    fact(
      "constat",
      "Indice CV " +
        a.index +
        "/100 : " +
        a.matched.length +
        " compétence(s) reconnue(s) sur " +
        a.wanted.length +
        (a.gaps.length ? " ; manquantes : " + a.gaps.slice(0, 6).join(", ") : "") +
        ".",
    );
    if (dossier) {
      fact(
        "constat",
        "Dossier révision " +
          dossier.revision +
          ", état « " +
          dossier.state +
          " »" +
          (dossier.approvedAt ? ", validé par toi le " + french(localDay(dossier.approvedAt)) : ", non validé") +
          ".",
      );
      for (const f of quality?.findings || [])
        if (f.severity !== "info")
          fact(
            "constat",
            "Contrôle Qualité — " +
              f.label +
              " : " +
              f.evidence +
              (f.resolution ? " (levé par toi : " + f.resolution.reason + ")" : "") +
              ".",
          );
      const row = quality?.positions.rows.find((r) => r.role === "predictive");
      if (row && row.stance !== "sans avis")
        fact(
          "hypothèse",
          "Estimation de priorité figée à la préparation : " +
            row.stance +
            ". C’est un indicateur, pas une probabilité d’embauche.",
        );
      if (["accepted", "recorded"].includes(dossier.state))
        fact("inconnu", "Livraison et lecture par le recruteur : non vérifiables.");
    } else fact("inconnu", "Aucun dossier préparé pour cette offre.");
    if (quality?.risk.signals.length)
      fact(
        "hypothèse",
        "Signaux à vérifier dans l’annonce : " + quality.risk.signals.map((s) => s.label).join(", ") + ".",
      );
    if (criteria.unknown.length) fact("inconnu", "Non précisé dans l’annonce : " + criteria.unknown.join(", ") + ".");
    if (!job.description) fact("inconnu", "Descriptif absent : analyse limitée au titre.");
    const rows = db
      .prepare(
        "SELECT event_id,event_type,occurred_at FROM career_activity WHERE profile_id=? AND entity_id IN (?,?) ORDER BY sequence DESC LIMIT 10",
      )
      .all(p, job.id, dossier?.id || job.id);
    const verdict = criteria.excluded.length
      ? "écartée par tes critères (" + criteria.excluded.join(", ") + ")"
      : quality?.verdict === "blocked"
        ? "bloquée par le contrôle Qualité"
        : criteria.pass
          ? "conforme aux critères vérifiables"
          : "à vérifier";
    return reply("answer", job.title + " — " + job.company + " : " + verdict + ".", {
      facts,
      sources: rows.map((r) => ({ eventId: r.event_id, at: r.occurred_at, type: r.event_type, entityId: job.id })),
    });
  }
  function anomalies(p) {
    const list = [];
    const state = health(p);
    const rows = dossiers(p);
    const n = (test) => rows.filter(test).length;
    const waiting = n((d) => d.state === "draft" && clock() - Date.parse(d.updatedAt) > 3 * DAY);
    if (state.paused) list.push("La file des agents est suspendue.");
    if (state.incidents) list.push(state.incidents + " incident(s) ouvert(s) suspendent des envois.");
    if (n((d) => d.state === "uncertain"))
      list.push(n((d) => d.state === "uncertain") + " envoi(s) incertain(s) à vérifier.");
    if (waiting) list.push(waiting + " dossier(s) attendent ta validation depuis plus de trois jours.");
    if (n((d) => d.stale && ["draft", "approved"].includes(d.state)))
      list.push(n((d) => d.stale && ["draft", "approved"].includes(d.state)) + " dossier(s) à régénérer.");
    return list.map((text) => ({ type: "constat", text }));
  }

  // --- Conversation enregistrée par profil, durée réglable.
  function purge(p) {
    const limit = new Date(clock() - settings(p).retentionDays * DAY).toISOString();
    db.prepare(
      "DELETE FROM reporting_turns WHERE profile_id=? AND (at<? OR seq NOT IN (SELECT seq FROM reporting_turns WHERE profile_id=? ORDER BY seq DESC LIMIT 500))",
    ).run(p, limit, p);
  }
  function conversation(p) {
    requireProfile(p);
    purge(p);
    return {
      settings: settings(p),
      turns: db
        .prepare("SELECT seq,at,message,answer FROM reporting_turns WHERE profile_id=? ORDER BY seq DESC LIMIT 100")
        .all(p)
        .reverse()
        .map((t) => ({ ...t, answer: JSON.parse(t.answer) })),
    };
  }
  function ask(p, b) {
    if (
      !b ||
      Object.keys(b).some((k) => k !== "message") ||
      typeof b.message !== "string" ||
      !b.message.trim() ||
      b.message.length > 240 ||
      /[\p{Cf}\u0000-\u001f]/u.test(b.message)
    )
      fail("Question de 1 à 240 caractères requise.");
    requireProfile(p);
    const recent = db
      .prepare("SELECT COUNT(*) AS n FROM reporting_turns WHERE profile_id=? AND at>=?")
      .get(p, new Date(clock() - 60000).toISOString()).n;
    if (recent >= 20) fail("Limite de 20 questions par minute.", 429);
    const last = db.prepare("SELECT answer FROM reporting_turns WHERE profile_id=? ORDER BY seq DESC LIMIT 1").get(p);
    const result = answer(p, b.message, last ? JSON.parse(last.answer).frame : null);
    // Une demande refusée n'est ni recopiée ni utilisée comme contexte.
    const kept = result.kind === "refusal" ? "(demande hors périmètre)" : b.message.trim();
    if (result.kind === "refusal" && last) result.frame = JSON.parse(last.answer).frame;
    const at = new Date(clock()).toISOString();
    const { lastInsertRowid } = db
      .prepare("INSERT INTO reporting_turns(profile_id,at,message,answer) VALUES(?,?,?,?)")
      .run(p, at, kept, JSON.stringify(result));
    purge(p);
    return { seq: Number(lastInsertRowid), at, message: kept, answer: result };
  }
  function clear(p, b) {
    if (b?.confirm !== true) fail("Confirme l’effacement de la conversation.");
    return { deleted: Number(db.prepare("DELETE FROM reporting_turns WHERE profile_id=?").run(p).changes) };
  }
  function configure(p, b) {
    if (!b || Object.keys(b).some((k) => !["retentionDays", "digest", "confirm"].includes(k))) fail("Réglage inconnu.");
    const next = {
      ...settings(p),
      ...("retentionDays" in b ? { retentionDays: b.retentionDays } : {}),
      ...("digest" in b ? { digest: b.digest } : {}),
    };
    if (!Number.isInteger(next.retentionDays) || next.retentionDays < 1 || next.retentionDays > 365)
      fail("Conservation : 1 à 365 jours.");
    if (!["off", "daily", "weekly"].includes(next.digest)) fail("Synthèse inconnue.");
    if (next.digest !== "off" && settings(p).digest !== next.digest && b.confirm !== true)
      fail("Confirme l’activation des synthèses périodiques.");
    set(settingsKey(p), next);
    purge(p);
    return next;
  }

  // --- Rapport à la demande (JP-187).
  function report(p, raw = {}, format = "json") {
    if (!["json", "markdown"].includes(format)) fail("Format inconnu.");
    const m = measure(p, raw);
    const data = {
      title: "Rapport JobPilot",
      profile: requireProfile(p).label,
      ...m,
      alerts: anomalies(p).map((a) => a.text),
      notice:
        "Comptage d’entités distinctes du journal local. Accepté par le fournisseur ne veut pas dire livré ; les entretiens et refus sont des détections à confirmer.",
    };
    if (format === "json") return data;
    const cell = (v) => String(v).replace(/[|\n]/g, " ");
    return [
      "# Rapport JobPilot — " + cell(data.profile),
      "Du " +
        french(m.filters.from) +
        " au " +
        french(m.filters.to) +
        (m.filters.category ? " · " + m.filters.category : "") +
        (m.filters.agent ? " · agent " + m.filters.agent : ""),
      "",
      "| Indicateur | Nombre | Dernière source |",
      "|---|---|---|",
      ...Object.values(m.metrics).map(
        (x) =>
          "| " + cell(x.label) + " | " + (x.count ?? "non filtrable") + " | " + (x.sources[0]?.eventId || "—") + " |",
      ),
      "",
      "Compatibilité inconnue : " +
        m.unknownCompatibility +
        ". Événements illisibles ignorés : " +
        m.omittedEvents +
        ".",
      "",
      "## À traiter",
      ...(data.alerts.length ? data.alerts.map((x) => "- " + x) : ["- Rien à signaler."]),
      "",
      data.notice,
    ].join("\n");
  }
  // Une seule annonce par jour ou par semaine, uniquement si le candidat l'a activée.
  function digest(p) {
    const mode = settings(p).digest;
    if (mode === "off") return false;
    const day = today();
    const key = mode === "daily" ? day : shift(day, -((new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7));
    return !!activity?.emit("reporting.digest.ready", {
      actor: "reporting",
      profileId: p,
      entityKind: "profile",
      entityId: p,
      dedup: mode + ":" + key,
    });
  }
  return { measure, explain, ask, conversation, clear, configure, settings, report, digest };
}
