// Journal d'audit : qui a demandé quoi, sur quel profil, avec quel résultat. Aucun contenu privé.
// Les actes métier (AUDIT_ACTS) sont écrits dans la même transaction que la modification.
// Les lignes sont chaînées par empreinte et protégées par des triggers contre la modification.
import { createHash } from "node:crypto";
import { requestContext } from "./logger.mjs";

const ACTORS = ["local", "mobile", "worker", "agent", "anonymous", "support"];
const STATES = ["accepted", "refused", "failed", "uncertain", "queued", "started", "completed", "canceled", "deferred"];
const COLUMNS = ["ts", "actor", "actor_id", "profile_id", "action", "target", "target_version", "app_version"];
COLUMNS.push("state", "request_id");
export const AUDIT_ACTS = {
  "application.dossier.approved": "completed",
  "application.dossier.sending": "started",
  "application.dossier.accepted": "accepted",
  "application.dossier.recorded": "completed",
  "application.dossier.uncertain": "uncertain",
  "application.prefill.filled": "completed",
  "application.prefill.released": "started",
  "mail.reply.sent": "accepted",
  "mail.reply.uncertain": "uncertain",
  "mail.account.accepted": "accepted",
  "watcher.outreach.accepted": "accepted",
  "watcher.outreach.uncertain": "uncertain",
  "watcher.outreach.declared": "completed",
  "cv.review.resolved": "completed",
  "quality.finding.resolved": "completed",
  "incident.opened": "completed",
  "incident.resolved": "completed",
  "incident.rule.applied": "completed",
  "incident.rule.rolled_back": "completed",
  "security.alert.raised": "completed",
  "emergency.engaged": "completed",
  "emergency.released": "completed",
  "privacy.pruned": "completed",
  "profile.created": "completed",
  "profile.updated": "completed",
  "profile.deleted": "completed",
  "mail.pruned": "completed",
  "mobile.device.paired": "completed",
  "mobile.device.revoked": "completed",
  "mobile.certificate.created": "completed",
  "mobile.channel.opened": "completed",
  "mobile.channel.closed": "completed",
  "mobile.certificate.renewed": "completed",
  "schema.migrated": "completed",
  "service.unclean_stop": "uncertain",
  "service.restart_loop": "failed",
  "service.stopped": "completed",
  "service.configured": "completed",
  "protection.unlocked": "accepted",
  "protection.password.changed": "completed",
  "protection.password.removed": "completed",
  "protection.password.refused": "refused",
  "protection.encryption.requested": "started",
  "protection.encryption.removal_requested": "started",
  "protection.key.moved": "completed",
  "support.opened": "started",
  "support.closed": "completed",
  "support.logs.read": "completed",
  "support.audit.read": "completed",
};
const ID = /^[A-Za-z0-9_.:-]{1,64}$/;
const ACTION = /^[A-Za-z0-9 /:._-]{1,200}$/;
const digest = (previous, row) =>
  createHash("sha256")
    .update(previous + JSON.stringify(COLUMNS.map((column) => row[column])))
    .digest("hex");

// Regroupe un changement d’état et sa trace ; utilisable dans une transaction déjà ouverte.
export function atomically(db, run) {
  db.exec("SAVEPOINT audited_change");
  try {
    const result = run();
    db.exec("RELEASE audited_change");
    return result;
  } catch (e) {
    db.exec("ROLLBACK TO audited_change; RELEASE audited_change");
    throw e;
  }
}

export function auditLog(db, { version = "", clock = () => new Date(), readOnly = false } = {}) {
  if (!readOnly)
    db.exec(`CREATE TABLE IF NOT EXISTS audit_log(seq INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL,
      actor TEXT NOT NULL, actor_id TEXT, profile_id TEXT, action TEXT NOT NULL, target TEXT, target_version TEXT, app_version TEXT,
      state TEXT NOT NULL, request_id TEXT, prev_hash TEXT NOT NULL, hash TEXT NOT NULL);
    CREATE TRIGGER IF NOT EXISTS audit_log_no_update BEFORE UPDATE ON audit_log
      BEGIN SELECT RAISE(ABORT, 'audit_log en ajout seul'); END;
    CREATE TRIGGER IF NOT EXISTS audit_log_no_delete BEFORE DELETE ON audit_log
      BEGIN SELECT RAISE(ABORT, 'audit_log en ajout seul'); END;`);
  const id = (value) => (typeof value === "string" && ID.test(value) ? value : null);
  const rows = () => db.prepare("SELECT * FROM audit_log ORDER BY seq").all();
  function record({ actor, actorId, profileId, action, target, targetVersion, state }) {
    if (!ACTORS.includes(actor) || !STATES.includes(state) || !ACTION.test(action || ""))
      throw Error("Entrée d’audit invalide.");
    const row = {
      ts: clock().toISOString(),
      actor,
      actor_id: id(actorId),
      profile_id: id(profileId),
      action,
      target: id(target),
      target_version: targetVersion == null ? null : id(String(targetVersion)),
      app_version: version,
      state,
      request_id: id(requestContext().requestId),
    };
    const previous = db.prepare("SELECT hash FROM audit_log ORDER BY seq DESC LIMIT 1").get()?.hash || "";
    db.prepare(
      "INSERT INTO audit_log(" + COLUMNS.join(",") + ",prev_hash,hash) VALUES(" + "?,".repeat(COLUMNS.length) + "?,?)",
    ).run(...COLUMNS.map((column) => row[column]), previous, digest(previous, row));
  }
  // Appelé dans la transaction métier : si l'écriture échoue, la modification est annulée.
  function act(action, { profileId, target, targetVersion } = {}) {
    if (!Object.hasOwn(AUDIT_ACTS, action)) return;
    const who = requestContext().who || { actor: "local" };
    record({
      ...who,
      profileId: profileId || who.profileId,
      action,
      target,
      targetVersion,
      state: AUDIT_ACTS[action],
    });
  }
  // Détecte une ligne modifiée ou retirée au milieu ; pas une troncature de la fin.
  function verify(entries = rows()) {
    let previous = "",
      count = 0;
    for (const row of entries) {
      if (row.prev_hash !== previous || row.hash !== digest(previous, row))
        return { ok: false, count, brokenAt: row.seq };
      previous = row.hash;
      count++;
    }
    return { ok: true, count, head: previous };
  }
  return { record, act, verify, rows };
}
