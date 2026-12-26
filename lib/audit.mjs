// Journal d'audit : qui a demandé quoi, sur quel profil, avec quel résultat. Aucun contenu privé.
// Les lignes sont chaînées par empreinte et protégées par des triggers contre la modification.
import { createHash } from "node:crypto";
import { requestIdOf } from "./logger.mjs";

const ACTORS = ["local", "mobile", "worker", "agent", "anonymous"];
const STATES = ["accepted", "refused", "failed", "uncertain", "queued", "started", "completed", "canceled", "deferred"];
const COLUMNS = ["ts", "actor", "actor_id", "profile_id", "action", "target", "app_version", "state", "request_id"];
const ID = /^[A-Za-z0-9_.:-]{1,64}$/;
const ACTION = /^[A-Za-z0-9 /:._-]{1,200}$/;
const digest = (previous, row) =>
  createHash("sha256")
    .update(previous + JSON.stringify(COLUMNS.map((column) => row[column])))
    .digest("hex");

export function auditLog(db, { version = "", clock = () => new Date(), readOnly = false } = {}) {
  if (!readOnly)
    db.exec(`CREATE TABLE IF NOT EXISTS audit_log(seq INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT NOT NULL,
      actor TEXT NOT NULL, actor_id TEXT, profile_id TEXT, action TEXT NOT NULL, target TEXT, app_version TEXT,
      state TEXT NOT NULL, request_id TEXT, prev_hash TEXT NOT NULL, hash TEXT NOT NULL);
    CREATE TRIGGER IF NOT EXISTS audit_log_no_update BEFORE UPDATE ON audit_log
      BEGIN SELECT RAISE(ABORT, 'audit_log en ajout seul'); END;
    CREATE TRIGGER IF NOT EXISTS audit_log_no_delete BEFORE DELETE ON audit_log
      BEGIN SELECT RAISE(ABORT, 'audit_log en ajout seul'); END;`);
  const id = (value) => (typeof value === "string" && ID.test(value) ? value : null);
  const rows = () => db.prepare("SELECT * FROM audit_log ORDER BY seq").all();
  function record({ actor, actorId, profileId, action, target, state }) {
    if (!ACTORS.includes(actor) || !STATES.includes(state) || !ACTION.test(action || ""))
      throw Error("Entrée d’audit invalide.");
    const row = {
      ts: clock().toISOString(),
      actor,
      actor_id: id(actorId),
      profile_id: id(profileId),
      action,
      target: id(target),
      app_version: version,
      state,
      request_id: id(requestIdOf()),
    };
    const previous = db.prepare("SELECT hash FROM audit_log ORDER BY seq DESC LIMIT 1").get()?.hash || "";
    db.prepare(
      "INSERT INTO audit_log(" + COLUMNS.join(",") + ",prev_hash,hash) VALUES(" + "?,".repeat(COLUMNS.length) + "?,?)",
    ).run(...COLUMNS.map((column) => row[column]), previous, digest(previous, row));
  }
  // Détecte une ligne modifiée ou retirée au milieu ; pas une troncature de la fin.
  function verify() {
    let previous = "",
      count = 0;
    for (const row of rows()) {
      if (row.prev_hash !== previous || row.hash !== digest(previous, row))
        return { ok: false, count, brokenAt: row.seq };
      previous = row.hash;
      count++;
    }
    return { ok: true, count, head: previous };
  }
  return { record, verify, rows };
}
