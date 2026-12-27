// Arrêt d'urgence (JP-122) : bloque tout nouvel envoi et retire ce qui n'est pas encore parti.
// Un message déjà remis au fournisseur ne peut pas être rappelé : il est compté, jamais effacé.
import { cutOutgoing } from "./agent-runtime.mjs";

const fail = (message, status = 400) => {
  throw Object.assign(Error(message), { status });
};
// Autorisations en attente de chaque chemin d'envoi : [table, colonne date facultative].
const PENDING = [
  ["career_application_authorizations", null],
  ["career_reply_approvals", null],
  ["mailbox_send_intents", "updated"],
  ["recruiter_outreach", "updated"],
];
const SENDING = [
  ["career_applications", "state"],
  ["career_reply_drafts", "state"],
  ["mailbox_send_intents", "state"],
  ["sends", "status"],
];

export function emergencyStop(db, { queue, activity = null, get, set, clock = () => Date.now() }) {
  const exists = (table) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table);
  const status = () => ({ active: false, at: null, ...get("emergencyStop", {}) });
  function assertReleased() {
    if (status().active) fail("Arrêt d’urgence actif : aucun envoi ni aucune sortie réseau n’est possible.", 423);
  }
  function engage(b) {
    if (!b || b.confirm !== true || Object.keys(b).some((k) => k !== "confirm")) fail("Confirme l’arrêt d’urgence.");
    const at = new Date(clock()).toISOString();
    db.exec("SAVEPOINT emergency_stop");
    try {
      set("emergencyStop", { active: true, at });
      if (!queue.paused()) queue.setPaused(true);
      const canceled = queue.status().tasks.filter((t) => t.state === "queued");
      for (const task of canceled) queue.cancel(task.id);
      let expired = 0;
      for (const [table, date] of PENDING)
        if (exists(table))
          expired += Number(
            date
              ? db.prepare("UPDATE " + table + " SET state='expired'," + date + "=? WHERE state='pending'").run(at)
                  .changes
              : db.prepare("UPDATE " + table + " SET state='expired' WHERE state='pending'").run().changes,
          );
      const inFlight = SENDING.filter(([table]) => exists(table)).reduce(
        (n, [table, column]) =>
          n +
          db
            .prepare(
              "SELECT COUNT(*) AS n FROM " + table + " WHERE " + column + " IN ('sending','en cours','tentative')",
            )
            .get().n,
        0,
      );
      activity?.emit("emergency.engaged", {
        actor: "candidate",
        entityKind: "alert",
        entityId: "emergency",
        dedup: at,
      });
      db.exec("RELEASE emergency_stop");
      // L'état est écrit : à partir d'ici, plus rien ne sort. La tâche en cours et les lectures ouvertes sont coupées.
      const stopped = queue.stopAll?.("emergency") ? 1 : 0,
        { cut } = cutOutgoing();
      return {
        ...status(),
        stoppedTasks: stopped,
        cutConnections: cut,
        canceledTasks: canceled.length,
        expiredAuthorizations: expired,
        inFlight,
        notice: inFlight
          ? "Des envois étaient déjà en cours : vérifie ta messagerie, ils ne peuvent pas être rappelés."
          : "Aucun envoi en cours. Plus rien ne peut partir.",
      };
    } catch (e) {
      db.exec("ROLLBACK TO emergency_stop; RELEASE emergency_stop");
      throw e;
    }
  }
  // Lever l'arrêt ne relance rien : la file reste suspendue et les autorisations sont à refaire.
  function release(b) {
    if (!b || b.confirm !== true || Object.keys(b).some((k) => k !== "confirm")) fail("Confirme la fin de l’arrêt.");
    if (!status().active) fail("Aucun arrêt d’urgence actif.", 409);
    const at = new Date(clock()).toISOString();
    set("emergencyStop", { active: false, at });
    activity?.emit("emergency.released", { actor: "candidate", entityKind: "alert", entityId: "emergency", dedup: at });
    return {
      ...status(),
      notice: "Les envois sont de nouveau possibles après une nouvelle validation. La file reste suspendue.",
    };
  }
  return { status, engage, release, assertReleased };
}
