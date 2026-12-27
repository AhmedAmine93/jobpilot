import {
  diagnosticReport,
  documentationAgent,
  maintenanceReport,
  securityAgent,
} from "../../../lib/support-agents.mjs";
import { errorFields } from "../../../lib/logger.mjs";
import { DATA, ROOT, VERSION } from "../../config.mjs";
import { supportSession } from "./session.mjs";

// Agents de support : constats et propositions, jamais d'exécution système.
export function createSupportService(deps) {
  const { activity, audit, db, diagnostics, get, profiles, queue, set } = deps;
  const session = supportSession(deps);
  const documentation = documentationAgent({ root: ROOT, version: VERSION });
  const security = securityAgent(db, {
    audit,
    activity,
    get,
    set,
    profileId: () => profiles.active().id,
    pause: () => queue.setPaused(true),
  });
  const maintenance = async () =>
    maintenanceReport({
      db,
      dataDir: DATA,
      // La maintenance sert quand quelque chose ne va pas : un contrôle en panne n'enlève pas les autres.
      diagnostics: await diagnostics().catch((e) => {
        deps.log.warn("support.diagnostics_failed", errorFields(e));
        return null;
      }),
      queue: queue.status(),
      outbox: activity.health(),
    });
  const diagnostic = (days) => diagnosticReport(db, { profileId: profiles.active().id, days });
  // Export volontaire : états et compteurs, sans identifiant, contenu ni chemin personnel.
  const bundle = async () => {
    const report = await maintenance();
    const failures = diagnostic(30);
    const chain = audit.verify();
    return {
      format: "jobpilot-diagnostic-v1",
      version: VERSION,
      node: process.versions.node,
      platform: process.platform,
      createdAt: report.checkedAt,
      services: report.services.map(({ id, state }) => ({ id, state })),
      failures: failures.groups.map(({ label, cause, count }) => ({ label, cause, count })),
      queue: queue.status().counts,
      audit: { ok: chain.ok, count: chain.count },
      alerts: security.status().alerts.map(({ code, state, count }) => ({ code, state, count })),
    };
  };
  // Sans référence de dossier ni de profil : ce qui s'est passé et avec quel résultat, pas sur quoi.
  const auditTrail = ({ state = "", action = "" }) => {
    const entries = audit
      .rows()
      .filter((row) => (!state || row.state === state) && row.action.toLowerCase().includes(action.toLowerCase()))
      .slice(-200)
      .reverse();
    const { ok, count } = audit.verify();
    return {
      ok,
      count,
      entries: entries.map((row) => ({
        at: row.ts,
        actor: row.actor,
        action: row.action,
        state: row.state,
        requestId: row.request_id,
      })),
    };
  };
  // Seulement l'état : le détail des tâches cite des offres.
  const pause = (paused) => ({ paused: queue.setPaused(paused).paused });
  const timer = setInterval(() => {
    try {
      security.scan();
    } catch {
      deps.log.warn("security.scan_failed");
    }
  }, 5 * 60000);
  timer.unref();
  return { support: { maintenance, diagnostic, documentation, security, bundle, session, auditTrail, pause } };
}
