// Chronologie des agents : des codes, des durées et des compteurs. Aucun texte libre ne peut y entrer.
// Chaque profil a sa propre suite de numéros, sans trou : un numéro manquant se voit chez le lecteur.
import { createHash } from "node:crypto";
import { CONTRACTS } from "./agent-contracts.mjs";
import { TOOLS } from "./agent-permissions.mjs";

export const TASK_STATES = Object.freeze([
  "queued",
  "running",
  "waiting",
  "refused",
  "suspended",
  "succeeded",
  "failed",
  "canceled",
  "uncertain",
  "interrupted",
  "stopping",
  "deferred",
  "declared",
  "resumed",
]);
const KINDS = ["task", "step", "act", "control"];
const ACTORS = new Set([...Object.keys(CONTRACTS), "reporting", "candidate", "connector", "system"]);
const TOOL_NAMES = new Set(Object.keys(TOOLS).flatMap((name) => [name, name.split(".").at(-1)]));
const TARGETS = new Set(Object.values(TOOLS).flatMap((rule) => rule.network));
for (const more of ["Messagerie", "Portail", "Téléphone", "Expo", "Autre", "Messagerie IMAP", "Notifications web"])
  TARGETS.add(more);
const CODE = /^[a-z0-9_]{1,24}$/;
const ID = /^[A-Za-z0-9-]{1,64}$/;

// Actes et décisions déjà journalisés ailleurs : ils prennent leur place dans la même chronologie.
const EVENTS = Object.freeze({
  "application.dossier.prepared": ["act", "application", "waiting"],
  "application.dossier.sending": ["act", "application", "running", "Messagerie"],
  "application.dossier.accepted": ["act", "application", "succeeded", "Messagerie"],
  "application.dossier.uncertain": ["act", "application", "uncertain", "Messagerie"],
  "application.dossier.recorded": ["act", "application", "declared", "Portail"],
  "mail.reply.sent": ["act", "reply", "succeeded", "Messagerie"],
  "mail.reply.uncertain": ["act", "reply", "uncertain", "Messagerie"],
  "mail.account.accepted": ["act", "reply", "succeeded", "Messagerie"],
  "watcher.outreach.accepted": ["act", "watcher", "succeeded", "Messagerie"],
  "watcher.outreach.uncertain": ["act", "watcher", "uncertain", "Messagerie"],
  "watcher.outreach.declared": ["act", "watcher", "declared"],
  "cv.review.requested": ["act", "cv", "waiting"],
  "quality.dossier.blocked": ["act", "quality", "refused"],
  "emergency.engaged": ["control", "candidate", "stopping"],
  "emergency.released": ["control", "candidate", "resumed"],
  "queue.paused": ["control", "candidate", "suspended"],
  "queue.resumed": ["control", "candidate", "resumed"],
});

export function agentTrace(db, { active = () => null, clock = () => Date.now(), keep = 5000, days = 30 } = {}) {
  db.exec(`CREATE TABLE IF NOT EXISTS agent_trace(profile_id TEXT NOT NULL,seq INTEGER NOT NULL,at TEXT NOT NULL,
    kind TEXT NOT NULL,role TEXT NOT NULL,task_id TEXT,tool TEXT,state TEXT,decision TEXT,reason TEXT,engine TEXT,
    target TEXT,duration_ms INTEGER,tokens INTEGER,PRIMARY KEY(profile_id,seq));`);
  const insert = db.prepare(`INSERT INTO agent_trace SELECT ?,COALESCE(MAX(seq),0)+1,?,?,?,?,?,?,?,?,?,?,?,?
    FROM agent_trace WHERE profile_id=?`);
  let written = 0;
  const count = (value) => (Number.isSafeInteger(value) && value >= 0 ? value : null);
  /** Une valeur hors liste est remplacée par rien : mieux vaut une case vide qu'un contenu échappé. */
  function record(row) {
    const profileId = row.profileId ?? active();
    if (!profileId || !KINDS.includes(row.kind) || !ACTORS.has(row.role)) return;
    const among = (value, known) => (known.has?.(value) || known.includes?.(value) ? value : null);
    insert.run(
      profileId,
      new Date(clock()).toISOString(),
      row.kind,
      row.role,
      ID.test(row.taskId ?? "") ? row.taskId : null,
      among(row.tool, TOOL_NAMES),
      among(
        row.state ??
          (row.outcome === "done"
            ? "succeeded"
            : row.outcome === "failed"
              ? "failed"
              : row.outcome === "stopped"
                ? "canceled"
                : row.decision === "refused"
                  ? "refused"
                  : null),
        TASK_STATES,
      ),
      among(row.decision, ["allowed", "refused"]),
      CODE.test(row.reason ?? "") ? row.reason : null,
      among(row.engine, ["rules", "local", "cloud"]),
      among(row.target, TARGETS),
      count(row.durationMs),
      count(row.tokens),
      profileId,
    );
    if (++written % 200 === 0) prune();
  }
  function event(type, { profileId } = {}) {
    if (!Object.hasOwn(EVENTS, type)) return;
    const [kind, role, state, target] = EVENTS[type];
    record({ profileId, kind, role, state, target });
  }
  function prune() {
    db.prepare("DELETE FROM agent_trace WHERE at<?").run(new Date(clock() - days * 86400000).toISOString());
    for (const { profile_id: id, last } of db
      .prepare("SELECT profile_id,MAX(seq) AS last FROM agent_trace GROUP BY profile_id")
      .all())
      db.prepare("DELETE FROM agent_trace WHERE profile_id=? AND seq<=?").run(id, last - keep);
  }
  const mark = (profileId, seq) => createHash("sha256").update(profileId).digest("hex").slice(0, 8) + "." + seq;
  /**
   * Lecture d'un seul profil, imposé par l'appelant. `cursor` vient de la réponse précédente et porte la marque du
   * profil : après un changement de profil il est refusé (409), au lieu de sauter des événements en silence.
   */
  function list({ profileId, cursor = null, limit = 100, role = null }) {
    const bad = (message, status = 400) => {
      throw Object.assign(Error(message), { status });
    };
    if (cursor !== null && !/^[0-9a-f]{8}\.\d{1,15}$/.test(cursor)) bad("Curseur invalide.");
    const after = cursor === null ? null : Number(cursor.slice(9));
    if (cursor !== null && cursor !== mark(profileId, after)) bad("Le profil a changé : relis depuis le début.", 409);
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 200) bad("Limite invalide.");
    if (role !== null && !ACTORS.has(role)) bad("Rôle inconnu.");
    const { first, latest } = db
      .prepare(
        "SELECT COALESCE(MIN(seq),1) AS first,COALESCE(MAX(seq),0) AS latest FROM agent_trace WHERE profile_id=?",
      )
      .get(profileId);
    if (after !== null && after > latest) bad("Curseur inconnu : relis depuis le début.", 409);
    const where = "profile_id=? AND seq>?" + (role ? " AND role=?" : ""),
      args = [profileId, after ?? 0, ...(role ? [role] : [])];
    const rows =
      after === null
        ? db
            .prepare("SELECT * FROM agent_trace WHERE " + where + " ORDER BY seq DESC LIMIT ?")
            .all(...args, limit)
            .reverse()
        : db.prepare("SELECT * FROM agent_trace WHERE " + where + " ORDER BY seq LIMIT ?").all(...args, limit);
    const full = rows.length === limit && after !== null;
    return {
      events: rows.map((r) => ({
        seq: r.seq,
        at: r.at,
        kind: r.kind,
        role: r.role,
        task: r.task_id?.slice(0, 8) ?? null,
        tool: r.tool,
        state: r.state,
        decision: r.decision,
        reason: r.reason,
        engine: r.engine,
        target: r.target,
        durationMs: r.duration_ms,
        tokens: r.tokens,
      })),
      cursor: mark(profileId, full ? rows.at(-1).seq : latest),
      more: full && rows.at(-1).seq < latest,
      // Numéros déjà effacés par la rétention : le lecteur sait combien il en a manqué.
      missed: after === null ? 0 : Math.max(0, first - after - 1),
    };
  }
  /** Dernier passage par destination, pour ce profil : succès, échec ou refus, et quand. */
  const targets = (profileId) =>
    db
      .prepare(
        `SELECT target,state,reason,at FROM agent_trace WHERE profile_id=? AND seq IN
          (SELECT MAX(seq) FROM agent_trace WHERE profile_id=? AND target IS NOT NULL GROUP BY target) ORDER BY target`,
      )
      .all(profileId, profileId)
      .map((row) => ({ ...row }));
  return { record, event, list, targets, prune };
}
