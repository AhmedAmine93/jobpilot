// Candidature inadaptée ou risquée : signalement, confinement, réunion, plan correctif, reprise (JP-191 à 196).
// Aucune action externe, aucune modification d'une candidature déjà transmise, aucun privilège accordé.
import { randomUUID } from "node:crypto";
import { filterOffer } from "./criteria.mjs";
import { ROOM_ROLES } from "./control-room.mjs";

export const INCIDENT_KINDS = Object.freeze({
  mismatch: "Candidature inadaptée au profil",
  fraud: "Annonce ou interlocuteur suspect",
  duplicate: "Candidature en double",
  other: "Autre anomalie",
});
const SENT = ["accepted", "recorded", "uncertain", "sending"];
const CRITERIA = ["maxExperience", "minSalary", "contract", "remote", "strictUnknown", "seniority", "maxDistance"];
const DAY = 86400000;
const fail = (message, status = 400) => {
  throw Object.assign(Error(message), { status });
};
const text = (value, max, label, min = 1) => {
  if (typeof value !== "string" || value.trim().length < min || value.length > max || /\u0000/.test(value))
    fail(label + " : " + min + " à " + max + " caractères requis.");
  return value.trim();
};
const only = (b, ...keys) => {
  if (!b || typeof b !== "object" || Array.isArray(b) || Object.keys(b).some((k) => !keys.includes(k)))
    fail("Champ non prévu.");
};

export function incidentRepository(
  db,
  { profiles, jobById, dossiers, suspend, inspect, room, calendar, updateTarget, activity, clock = () => Date.now() },
) {
  db.exec(`CREATE TABLE IF NOT EXISTS career_incidents(id TEXT PRIMARY KEY, profile_id TEXT NOT NULL, job_id TEXT NOT NULL,
    dossier_id TEXT, kind TEXT NOT NULL, state TEXT NOT NULL, hold TEXT NOT NULL, version INTEGER NOT NULL,
    reason TEXT NOT NULL, evidence TEXT NOT NULL, opened_at TEXT NOT NULL, updated_at TEXT NOT NULL,
    closed_at TEXT, resolution TEXT);
  CREATE UNIQUE INDEX IF NOT EXISTS career_incidents_open ON career_incidents(profile_id, job_id, kind) WHERE state='open';
  CREATE TABLE IF NOT EXISTS career_incident_entries(seq INTEGER PRIMARY KEY AUTOINCREMENT, profile_id TEXT NOT NULL,
    incident_id TEXT NOT NULL, kind TEXT NOT NULL, author TEXT NOT NULL, payload TEXT NOT NULL, at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS career_incident_actions(id TEXT PRIMARY KEY, profile_id TEXT NOT NULL, incident_id TEXT NOT NULL,
    title TEXT NOT NULL, owner TEXT NOT NULL, due TEXT NOT NULL, criterion TEXT NOT NULL, state TEXT NOT NULL,
    change TEXT, previous TEXT, proof TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);`);
  const now = () => new Date(clock()).toISOString();
  const tx = (run) => {
    db.exec("SAVEPOINT incident_change");
    try {
      const result = run();
      db.exec("RELEASE incident_change");
      return result;
    } catch (e) {
      db.exec("ROLLBACK TO incident_change; RELEASE incident_change");
      throw e;
    }
  };
  const raw = (p, id) => {
    const row = db.prepare("SELECT * FROM career_incidents WHERE id=? AND profile_id=?").get(String(id), p);
    if (!row) fail("Incident introuvable.", 404);
    return row;
  };
  const opened = (p, id, b) => {
    const row = raw(p, id);
    if (row.state !== "open") fail("Incident déjà clos.", 409);
    if (b.expectedVersion !== row.version) fail("Incident modifié : recharge-le.", 409);
    return row;
  };
  const entry = (row, kind, author, payload) =>
    db
      .prepare("INSERT INTO career_incident_entries(profile_id,incident_id,kind,author,payload,at) VALUES(?,?,?,?,?,?)")
      .run(row.profile_id, row.id, kind, author, JSON.stringify(payload), now());
  const touch = (row) =>
    db.prepare("UPDATE career_incidents SET version=version+1,updated_at=? WHERE id=?").run(now(), row.id);
  const entries = (row, kind = null) =>
    db
      .prepare("SELECT seq,kind,author,payload,at FROM career_incident_entries WHERE incident_id=? ORDER BY seq")
      .all(row.id)
      .filter((e) => !kind || e.kind === kind)
      .map((e) => ({ ...e, payload: JSON.parse(e.payload) }));
  const actions = (row) =>
    db
      .prepare("SELECT * FROM career_incident_actions WHERE incident_id=? ORDER BY created_at,id")
      .all(row.id)
      .map(({ change, previous, ...a }) => ({
        ...a,
        change: change ? JSON.parse(change) : null,
        previous: previous ? JSON.parse(previous) : null,
      }));
  const emit = (type, row, dedup, actor = "candidate") =>
    activity?.emit(type, {
      actor,
      profileId: row.profile_id,
      entityKind: "incident",
      entityId: row.id,
      dedup,
      version: row.version,
    });
  const summary = (row) => ({
    id: row.id,
    jobId: row.job_id,
    dossierId: row.dossier_id,
    kind: row.kind,
    label: INCIDENT_KINDS[row.kind],
    state: row.state,
    hold: row.hold,
    version: row.version,
    reason: row.reason,
    title: JSON.parse(row.evidence).job.title,
    company: JSON.parse(row.evidence).job.company,
    openedAt: row.opened_at,
    closedAt: row.closed_at,
  });
  const detail = (p, id) => {
    const row = raw(p, id);
    return {
      ...summary(row),
      evidence: JSON.parse(row.evidence),
      resolution: row.resolution,
      recurrence: recurrence(row),
      entries: entries(row),
      actions: actions(row),
      slot: entries(row, "slot").at(-1)?.payload || null,
      minutes: minutes(row),
    };
  };
  // Récidives : même type d'incident, même profil, dans les 90 jours précédents.
  const recurrence = (row) =>
    db
      .prepare(
        "SELECT COUNT(*) AS n FROM career_incidents WHERE profile_id=? AND kind=? AND id<>? AND opened_at>=? AND opened_at<=?",
      )
      .get(
        row.profile_id,
        row.kind,
        row.id,
        new Date(Date.parse(row.opened_at) - 90 * DAY).toISOString(),
        row.opened_at,
      ).n;
  const dossierOf = (p, jobId) => dossiers(p).find((d) => d.jobId === jobId) || null;

  function open(p, b) {
    only(b, "jobId", "kind", "reason", "hold", "confirm");
    if (b.confirm !== true) fail("Confirme l’ouverture de l’incident.");
    if (!Object.hasOwn(INCIDENT_KINDS, b.kind)) fail("Type d’incident inconnu.");
    if (b.hold !== undefined && !["job", "profile"].includes(b.hold)) fail("Périmètre de suspension inconnu.");
    const reason = text(b.reason, 1000, "Motif", 10);
    const job = typeof b.jobId === "string" ? jobById(b.jobId) : null;
    if (!job) fail("Offre introuvable.", 404);
    const same = db
      .prepare("SELECT id FROM career_incidents WHERE profile_id=? AND job_id=? AND kind=? AND state='open'")
      .get(p, job.id, b.kind);
    if (same) return { ...detail(p, same.id), duplicate: true };
    const profile = profiles.requireProfile(p);
    const dossier = dossierOf(p, job.id);
    const target = profile.candidate?.target || {};
    const evidence = {
      job: { id: job.id, title: job.title, company: job.company, url: job.url || "", source: job.source || "" },
      profile: { id: p, version: profile.version, target },
      criteria: filterOffer(job, target, clock()),
      dossier: dossier && {
        id: dossier.id,
        revision: dossier.revision,
        state: dossier.state,
        cvVersionId: dossier.approvedVersionId || null,
      },
      quality: dossier
        ? inspect(dossier.id).findings.map((f) => ({ code: f.code, severity: f.severity, evidence: f.evidence }))
        : null,
      observedAt: now(),
    };
    // Une candidature déjà transmise ne peut plus être corrigée : on suspend les suivantes du profil.
    const hold = b.hold || (dossier && SENT.includes(dossier.state) ? "profile" : "job");
    return tx(() => {
      const id = randomUUID();
      db.prepare("INSERT INTO career_incidents VALUES(?,?,?,?,?,?,?,?,?,?,?,?,NULL,NULL)").run(
        id,
        p,
        job.id,
        dossier?.id || null,
        b.kind,
        "open",
        hold,
        1,
        reason,
        JSON.stringify(evidence),
        now(),
        now(),
      );
      const row = raw(p, id);
      const expired = suspend(p, hold === "job" ? job.id : null);
      entry(row, "hold", "system", { scope: hold, expiredAuthorizations: expired });
      emit("incident.opened", row, "opened");
      return detail(p, id);
    });
  }
  // Consulté par les dossiers avant chaque acte externe.
  function assertClear(p, jobId) {
    const row = db
      .prepare(
        "SELECT * FROM career_incidents WHERE profile_id=? AND state='open' AND (hold='profile' OR job_id=?) LIMIT 1",
      )
      .get(p, jobId);
    if (row)
      fail("Incident ouvert (" + INCIDENT_KINDS[row.kind] + ") : les envois de ce périmètre sont suspendus.", 409);
  }
  // Candidatures déjà transmises qui ne respectent pas les critères actuels : simple signalement au candidat.
  function suspects(p) {
    const target = profiles.requireProfile(p).candidate?.target || {};
    const known = new Set(
      db
        .prepare("SELECT job_id FROM career_incidents WHERE profile_id=?")
        .all(p)
        .map((r) => r.job_id),
    );
    return dossiers(p)
      .filter((d) => SENT.includes(d.state) && !known.has(d.jobId))
      .flatMap((d) => {
        const job = jobById(d.jobId);
        const excluded = job ? filterOffer(job, target, clock()).excluded : [];
        return excluded.length
          ? [{ jobId: d.jobId, dossierId: d.id, title: d.title, company: d.company, excluded }]
          : [];
      })
      .slice(0, 50);
  }
  const list = (p) => ({
    kinds: INCIDENT_KINDS,
    incidents: db
      .prepare("SELECT * FROM career_incidents WHERE profile_id=? ORDER BY state='open' DESC,updated_at DESC LIMIT 100")
      .all(p)
      .map(summary),
    suspects: suspects(p),
  });

  // --- Réunion (JP-193, JP-194) : l'agenda ne donne que des créneaux occupés, jamais leur contenu.
  function slots(p, id) {
    const row = raw(p, id);
    if (row.state !== "open") fail("Incident déjà clos.", 409);
    const status = calendar.status();
    const required = status.sources.filter((s) => s.enabled);
    const covers = (snapshot, start, end) =>
      snapshot &&
      clock() - Date.parse(snapshot.synced_at) <= 15 * 60000 &&
      snapshot.start <= start &&
      snapshot.end >= end;
    const busy = [
      ...status.blocks.map((b) => [b.start, b.end]),
      ...status.snapshots.flatMap((s) => s.intervals.map((i) => [i.start, i.end])),
    ].map(([start, end]) => [Date.parse(start), Date.parse(end)]);
    const local = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Paris",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    const found = [];
    const step = 30 * 60000;
    for (
      let t = Math.ceil((clock() + 30 * 60000) / step) * step;
      t < clock() + 7 * DAY && found.length < 3;
      t += step
    ) {
      const parts = Object.fromEntries(local.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
      if (["Sat", "Sun"].includes(parts.weekday) || Number(parts.hour) < 9 || Number(parts.hour) >= 18) continue;
      if (busy.some(([start, end]) => start < t + step && end > t)) continue;
      const start = new Date(t).toISOString();
      const end = new Date(t + step).toISOString();
      const missing = required.filter(
        (s) =>
          !s.connected ||
          !covers(
            status.snapshots.find((x) => x.provider === s.id),
            start,
            end,
          ),
      );
      found.push({ start, end, coverage: required.length && !missing.length ? "synced" : "local-only" });
    }
    return {
      slots: found,
      notice: found.some((s) => s.coverage === "local-only")
        ? "Agenda externe absent ou non synchronisé : seuls les créneaux saisis dans JobPilot sont pris en compte."
        : "Créneaux libres dans les agendas synchronisés.",
    };
  }
  function reserve(p, id, b) {
    only(b, "expectedVersion", "start", "end", "confirm");
    const row = opened(p, id, b);
    if (b.confirm !== true) fail("Confirme la réservation du créneau.");
    if (entries(row, "slot").length) fail("Un créneau est déjà réservé pour cet incident.", 409);
    if (Date.parse(b.start) <= clock()) fail("Choisis un créneau à venir.");
    const check = calendar.check({ start: b.start, end: b.end });
    if (check.state === "conflict") fail("Ce créneau n’est plus libre : demande d’autres propositions.", 409);
    return tx(() => {
      const block = calendar.add({ kind: "busy", start: b.start, end: b.end, label: "Réunion interne JobPilot" });
      entry(row, "slot", "candidate", { blockId: block.id, start: block.start, end: block.end, coverage: check.state });
      touch(row);
      emit("incident.meeting.reserved", row, block.id);
      return detail(p, id);
    });
  }
  const AGENDA = [
    "Faits constatés",
    "Écart entre l’offre et tes critères",
    "Tes remarques",
    "Plan correctif",
    "Conditions de reprise",
  ];
  // Chaque agent parle de son seul domaine, à partir des preuves figées ; l'absence de donnée est dite.
  function statements(row) {
    const e = JSON.parse(row.evidence);
    const frozen = row.dossier_id ? inspect(row.dossier_id) : null;
    const prediction = frozen?.positions.rows.find((r) => r.role === "predictive");
    const none = (what) => "Indisponible : " + what;
    const states = {
      accepted: "acceptée par le fournisseur (livraison non vérifiée)",
      recorded: "déclarée déposée par le candidat",
      uncertain: "incertaine, à vérifier",
      draft: "en brouillon",
      approved: "validée, non envoyée",
      sending: "en cours d’envoi",
    };
    return {
      reporting:
        "Incident « " +
        INCIDENT_KINDS[row.kind] +
        " » sur « " +
        e.job.title +
        " » chez " +
        e.job.company +
        ". Motif du candidat : " +
        row.reason,
      analyst: e.criteria.trace.length
        ? "Critères au moment du signalement (profil v" +
          e.profile.version +
          ") : " +
          e.criteria.trace
            .map((t) => t.label + " " + { matched: "respecté", excluded: "non respecté", unknown: "inconnu" }[t.status])
            .join(", ") +
          "."
        : none("aucun critère n’est défini dans le profil, l’écart ne peut pas être calculé."),
      application: e.dossier
        ? "Dossier révision " +
          e.dossier.revision +
          ", candidature " +
          (states[e.dossier.state] || e.dossier.state) +
          ". Aucune modification d’un envoi passé n’est possible."
        : none("aucun dossier JobPilot pour cette offre."),
      quality: e.quality
        ? "Anomalies relevées : " +
          (e.quality
            .filter((f) => f.severity !== "info")
            .map((f) => f.code + " (" + f.evidence + ")")
            .join(" ; ") || "aucune") +
          "."
        : none("pas de dossier à contrôler."),
      predictive:
        prediction && prediction.stance !== "sans avis"
          ? "Avis figé lors de la préparation : " + prediction.stance + ". Un score n’autorise jamais un envoi."
          : none("aucune estimation figée pour ce dossier."),
    };
  }
  function meeting(p, id, b) {
    only(b, "expectedVersion", "confirm");
    const row = opened(p, id, b);
    if (b.confirm !== true) fail("Confirme l’ouverture de la réunion.");
    const facts = statements(row);
    return tx(() => {
      const held = room.convene(p, { roles: Object.keys(facts) });
      for (const [role, value] of Object.entries(facts)) room.statement(p, held.id, role, value);
      entry(row, "meeting", "system", { meetingId: held.id, agenda: AGENDA, statements: facts });
      touch(row);
      emit("incident.meeting.opened", row, held.id);
      return detail(p, id);
    });
  }
  // Le candidat questionne un rôle ou conteste ; son texte est consigné, jamais exécuté.
  function say(p, id, b) {
    only(b, "expectedVersion", "text", "role");
    const row = opened(p, id, b);
    const value = text(b.text, 1000, "Message");
    if (b.role !== undefined && !Object.hasOwn(ROOM_ROLES, b.role)) fail("Agent inconnu.");
    return tx(() => {
      entry(row, "note", "candidate", { text: value, to: b.role || null });
      if (b.role) {
        const answer = statements(row)[b.role];
        entry(row, "answer", b.role, {
          text: answer || "Indisponible : cet agent n’a pas de donnée sur cet incident.",
          available: !!answer && !answer.startsWith("Indisponible"),
        });
      }
      touch(row);
      return detail(p, id);
    });
  }

  // --- Plan correctif (JP-195) : proposition, accord du candidat, preuve, retour arrière.
  function plan(p, id, b) {
    only(b, "expectedVersion", "title", "owner", "due", "criterion", "change");
    const row = opened(p, id, b);
    if (actions(row).length >= 20) fail("Maximum de 20 actions par incident.", 429);
    if (b.owner !== "candidate" && !Object.hasOwn(ROOM_ROLES, b.owner)) fail("Responsable inconnu.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.due || "") || new Date(b.due + "T00:00:00Z").toISOString().slice(0, 10) !== b.due)
      fail("Échéance invalide.");
    let change = null;
    if (b.change != null) {
      // Seuls les critères de recherche peuvent changer ici : jamais une permission ou un outil.
      only(b.change, "criteria");
      only(b.change.criteria, ...CRITERIA);
      if (!Object.keys(b.change.criteria).length) fail("Aucun critère à modifier.");
      change = JSON.stringify(b.change.criteria);
    }
    const action = [
      randomUUID(),
      p,
      row.id,
      text(b.title, 200, "Décision", 3),
      b.owner,
      b.due,
      text(b.criterion, 300, "Critère de réussite", 3),
    ];
    return tx(() => {
      db.prepare(
        "INSERT INTO career_incident_actions(id,profile_id,incident_id,title,owner,due,criterion,state,change,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'proposed',?,?,?)",
      ).run(...action, change, now(), now());
      touch(row);
      emit("incident.plan.updated", row, action[0] + ":proposed");
      return detail(p, id);
    });
  }
  const setAction = (id, state, fields = {}) => {
    const names = Object.keys(fields);
    db.prepare(
      "UPDATE career_incident_actions SET state=?,updated_at=?" +
        names.map((n) => "," + n + "=?").join("") +
        " WHERE id=?",
    ).run(state, now(), ...Object.values(fields), id);
  };
  const applyTarget = (p, patch) => {
    const profile = profiles.requireProfile(p);
    const target = profile.candidate?.target || {};
    const previous = Object.fromEntries(Object.keys(patch).map((k) => [k, target[k] ?? null]));
    updateTarget(p, profile, { ...target, ...patch });
    return previous;
  };
  function decide(p, id, actionId, b) {
    only(b, "expectedVersion", "decision", "proof", "confirm");
    const row = opened(p, id, b);
    if (b.confirm !== true) fail("Confirme ta décision.");
    const action = actions(row).find((a) => a.id === actionId);
    if (!action) fail("Action introuvable.", 404);
    const allowed = {
      approve: ["proposed"],
      reject: ["proposed", "approved"],
      done: ["approved"],
      rollback: ["approved", "done"],
    };
    if (!Object.hasOwn(allowed, b.decision)) fail("Décision inconnue.");
    if (!allowed[b.decision].includes(action.state)) fail("Décision impossible dans cet état.", 409);
    return tx(() => {
      if (b.decision === "approve") {
        const previous = action.change ? applyTarget(p, action.change) : null;
        setAction(action.id, "approved", { previous: previous && JSON.stringify(previous) });
        if (action.change) emit("incident.rule.applied", row, action.id);
      } else if (b.decision === "done") {
        setAction(action.id, "done", { proof: text(b.proof, 500, "Preuve", 3) });
      } else {
        // Refuser ou annuler une action déjà appliquée restaure les critères précédents.
        if (b.decision === "rollback" && !action.previous) fail("Rien à restaurer pour cette action.", 409);
        if (action.previous) {
          applyTarget(p, action.previous);
          emit("incident.rule.rolled_back", row, action.id);
        }
        setAction(action.id, "rejected", { previous: null });
      }
      touch(row);
      emit("incident.plan.updated", row, action.id + ":" + b.decision);
      return detail(p, id);
    });
  }

  // --- Reprise (JP-196) : simulation sur l'incident et les dossiers en attente, puis accord explicite.
  function simulate(p, id, b) {
    only(b, "expectedVersion");
    const row = opened(p, id, b);
    const profile = profiles.requireProfile(p);
    const job = jobById(row.job_id);
    const review = row.dossier_id ? inspect(row.dossier_id) : null;
    const excluded = job ? filterOffer(job, profile.candidate?.target || {}, clock()).excluded : [];
    const blocking = (review?.findings || []).filter(
      (f) => f.severity === "critical" && f.code !== "stale" && !f.resolution,
    );
    const pending = dossiers(p)
      .filter((d) => ["draft", "approved"].includes(d.state) && d.id !== row.dossier_id)
      .map((d) => {
        const q = inspect(d.id);
        return {
          id: d.id,
          title: d.title,
          company: d.company,
          state: d.state,
          stale: d.stale,
          verdict: q.verdict,
          codes: q.findings.filter((f) => f.severity === "critical" && !f.resolution).map((f) => f.code),
        };
      });
    const result = {
      profileVersion: profile.version,
      caught: excluded.length > 0 || blocking.length > 0,
      reasons: [...new Set([...excluded, ...blocking.map((f) => f.code)])],
      pending,
      toRevalidate: pending.filter((d) => d.state === "approved" && (d.stale || d.verdict === "blocked")).length,
    };
    return tx(() => {
      entry(row, "simulation", "system", result);
      touch(row);
      return detail(p, id);
    });
  }
  function resolve(p, id, b) {
    only(b, "expectedVersion", "resolution", "acceptUncaught", "confirm");
    const row = opened(p, id, b);
    if (b.confirm !== true) fail("Confirme la clôture et la reprise.");
    const resolution = text(b.resolution, 1000, "Conclusion", 10);
    if (actions(row).some((a) => ["proposed", "approved"].includes(a.state)))
      fail("Termine ou refuse chaque action du plan avant de clôturer.", 409);
    const last = entries(row, "simulation").at(-1)?.payload;
    if (!last || last.profileVersion !== profiles.requireProfile(p).version)
      fail("Lance une simulation avec les critères actuels avant de reprendre.", 409);
    if (!last.caught && b.acceptUncaught !== true)
      fail(
        "Avec les règles actuelles, le même cas passerait encore. Corrige le plan ou accepte explicitement ce risque.",
        409,
      );
    return tx(() => {
      db.prepare(
        "UPDATE career_incidents SET state='resolved',version=version+1,updated_at=?,closed_at=?,resolution=? WHERE id=?",
      ).run(now(), now(), resolution, row.id);
      entry(row, "resolution", "candidate", { text: resolution, uncaughtAccepted: !last.caught });
      emit("incident.resolved", row, "resolved");
      return detail(p, id);
    });
  }
  function minutes(row) {
    const e = JSON.parse(row.evidence);
    const line = (x) => "- " + x;
    const rows = entries(row);
    return [
      "# Compte rendu — " + INCIDENT_KINDS[row.kind],
      e.job.title + " · " + e.job.company + " · ouvert le " + row.opened_at,
      "## Faits constatés",
      ...Object.values(rows.findLast((x) => x.kind === "meeting")?.payload.statements || statements(row)).map(line),
      "## Remarques du candidat",
      ...(rows
        .filter((x) => x.kind === "note")
        .map((x) => line(x.payload.text))
        .concat("")
        .filter(Boolean)
        .slice(0, 50) || []),
      "## Plan",
      ...actions(row).map((a) =>
        line(
          a.title +
            " — " +
            a.owner +
            " — pour le " +
            a.due +
            " — " +
            a.state +
            " — réussite : " +
            a.criterion +
            (a.proof ? " — preuve : " + a.proof : ""),
        ),
      ),
      "## Reprise",
      ...rows
        .filter((x) => x.kind === "simulation")
        .slice(-1)
        .map((x) =>
          line(
            "Cas " +
              (x.payload.caught
                ? "désormais bloqué (" + x.payload.reasons.join(", ") + ")"
                : "non bloqué par les règles actuelles") +
              " ; " +
              x.payload.toRevalidate +
              " dossier(s) à revalider.",
          ),
        ),
      ...(row.resolution ? [line("Conclusion : " + row.resolution)] : []),
    ].join("\n");
  }
  return { open, list, detail, assertClear, slots, reserve, meeting, say, plan, decide, simulate, resolve };
}
