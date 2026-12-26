// Résultats du contrôle Qualité et décisions du candidat, liées à une révision exacte du dossier.
import { inspectDossier } from "./quality-gate.mjs";

const fail = (message, status = 400) => {
  throw Object.assign(Error(message), { status });
};
const SENT = ["accepted", "recorded", "uncertain", "sending"];

export function qualityRepository(db, { jobById, requireProfile, transmitted, activity, clock = () => Date.now() }) {
  db.exec(`CREATE TABLE IF NOT EXISTS quality_resolutions(profile_id TEXT NOT NULL, dossier_id TEXT NOT NULL,
    revision INTEGER NOT NULL, finding TEXT NOT NULL, reason TEXT NOT NULL, at TEXT NOT NULL,
    PRIMARY KEY(dossier_id, revision, finding))`);
  const resolutions = (d) =>
    new Map(
      db
        .prepare("SELECT finding,reason,at FROM quality_resolutions WHERE dossier_id=? AND revision=?")
        .all(d.id, d.revision)
        .map((r) => [r.finding, { reason: r.reason, at: r.at }]),
    );
  function inspect({ dossier, snapshot }) {
    const profile = requireProfile(dossier.profileId);
    const others = transmitted().filter((o) => SENT.includes(o.state));
    const result = inspectDossier({
      dossier,
      snapshot,
      job: jobById(dossier.jobId),
      profile,
      others,
      clock: clock(),
    });
    const done = resolutions(dossier);
    const findings = result.findings.map((f) => ({ ...f, resolution: (f.resolvable && done.get(f.key)) || null }));
    const blocking = findings.filter((f) => f.severity === "critical" && !f.resolution);
    return {
      dossierId: dossier.id,
      revision: dossier.revision,
      verdict: blocking.length ? "blocked" : findings.some((f) => f.severity === "warning") ? "review" : "pass",
      findings,
      blocking: blocking.length,
      risk: result.risk,
      positions: positions(snapshot, blocking.length ? "blocked" : result.verdict, result.risk),
    };
  }
  // Avis séparés de chaque rôle (JP-217). Un désaccord est montré, jamais tranché par un agent.
  function positions(snapshot, verdict, risk) {
    const decision = snapshot.prediction?.decision;
    const rows = [
      {
        role: "predictive",
        stance: { prepare: "favorable", review: "à vérifier", skip: "défavorable" }[decision] || "sans avis",
        evidence: (snapshot.prediction?.reasons || []).slice(0, 3),
      },
      {
        role: "quality",
        stance: { pass: "favorable", review: "à vérifier", blocked: "défavorable" }[verdict],
        evidence: [],
      },
      {
        role: "antifraud",
        stance: { none: "favorable", review: "à vérifier", high: "défavorable" }[risk.level],
        evidence: risk.signals.map((s) => s.label),
      },
    ];
    const given = new Set(rows.map((r) => r.stance).filter((s) => s !== "sans avis"));
    return { rows, disagreement: given.has("favorable") && given.has("défavorable"), arbiter: "candidate" };
  }
  // Appelé avant chaque acte externe : un refus n'altère ni le dossier ni les preuves.
  function assertClear(context) {
    const review = inspect(context);
    if (review.verdict !== "blocked") return review;
    const { dossier } = context;
    activity?.emit("quality.dossier.blocked", {
      actor: "quality",
      profileId: dossier.profileId,
      entityKind: "dossier",
      entityId: dossier.id,
      dedup: dossier.revision,
    });
    const first = review.findings.find((f) => f.severity === "critical" && !f.resolution);
    fail("Contrôle Qualité : " + first.label + " (" + first.evidence + "). Corrige ou lève l’anomalie.", 409);
  }
  function resolve(context, b) {
    const { dossier } = context;
    if (b?.confirm !== true || b.expectedRevision !== dossier.revision)
      fail("Confirme la levée pour la révision affichée.", 409);
    if (typeof b.reason !== "string" || b.reason.trim().length < 10 || b.reason.length > 500)
      fail("Motif de 10 à 500 caractères requis.");
    const finding = inspect(context).findings.find((f) => f.key === b.finding);
    if (!finding) fail("Anomalie introuvable pour cette révision.", 404);
    if (!finding.resolvable) fail("Cette anomalie doit être corrigée, elle ne peut pas être levée.", 409);
    db.prepare("INSERT OR IGNORE INTO quality_resolutions VALUES(?,?,?,?,?,?)").run(
      dossier.profileId,
      dossier.id,
      dossier.revision,
      finding.key,
      b.reason.trim(),
      new Date(clock()).toISOString(),
    );
    activity?.emit("quality.finding.resolved", {
      actor: "candidate",
      profileId: dossier.profileId,
      entityKind: "dossier",
      entityId: dossier.id,
      dedup: dossier.revision + ":" + finding.key,
      version: dossier.revision,
    });
    return inspect(context);
  }
  return { inspect, assertClear, resolve };
}
