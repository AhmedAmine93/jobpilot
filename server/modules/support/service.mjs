import {
  diagnosticReport,
  documentationAgent,
  maintenanceReport,
  securityAgent,
} from "../../../lib/support-agents.mjs";
import { DATA, ROOT, VERSION } from "../../config.mjs";

// Agents de support : constats et propositions, jamais d'exécution système.
export function createSupportService(deps) {
  const { activity, audit, db, diagnostics, get, profiles, queue, set } = deps;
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
      diagnostics: await diagnostics(),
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
  const timer = setInterval(() => {
    try {
      security.scan();
    } catch {
      deps.log.warn("security.scan_failed");
    }
  }, 5 * 60000);
  timer.unref();
  return { support: { maintenance, diagnostic, documentation, security, bundle } };
}
