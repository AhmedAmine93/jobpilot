import fs from "node:fs";
import path from "node:path";
import { DATA, PORT } from "../../config.mjs";
import { errorFields } from "../../../lib/logger.mjs";
import { collectDiagnostics } from "../../../lib/diagnostics.mjs";
import { configurationCenter } from "./configuration.mjs";
import { opsRuntime } from "../../../lib/ops-runtime.mjs";

// Exploitation et diagnostic.
export function createSystemService(deps) {
  const { activity, db, egress, emergency, health, isListening, mobileAdminStatus, queue, resources } = deps;
  const secondsSince = (iso) => (iso ? Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000)) : undefined);
  const oldest = (sql, ...params) => secondsSince(db.prepare(sql).get(...params)?.at) ?? 0;
  function backupAgeSeconds() {
    try {
      return secondsSince(JSON.parse(fs.readFileSync(path.join(DATA, "last-backup.json"), "utf8")).date);
    } catch {
      return undefined;
    }
  }
  // Tout ce que la supervision voit : des nombres et des états, jamais un contenu.
  const extras = () => ({
    health: health.status(),
    disk: resources.pressure().disk,
    diskReserveMiB: resources.settings().minFreeDiskMiB,
    runningSeconds: queue.runningSeconds(),
    oldestSeconds: oldest(
      "SELECT MIN(created_at) AS at FROM career_tasks WHERE state='queued' AND (not_before IS NULL OR not_before<=?)",
      new Date().toISOString(),
    ),
    backupAgeSeconds: backupAgeSeconds(),
    outbox: {
      pending: activity.health().pending,
      oldestSeconds: oldest("SELECT MIN(created_at) AS at FROM career_activity_outbox WHERE state='pending'"),
    },
    emergency: emergency.status().active,
    egress: egress.usage(),
    ai: resources.status().stats,
    http: deps.counters.read(),
  });
  const opsRuntimeService = opsRuntime(db, { dataDir: DATA, extras, alive: () => health.status().alive });
  const stopTelemetry = opsRuntimeService.start();
  if (health.looping) opsRuntimeService.incident("restart_loop");
  // Surveillance interne, utile même sans Prometheus : mêmes seuils que infra/prometheus/alerts.yml.
  const watchdog = setInterval(() => {
    try {
      egress.flush();
      if (resources.pressure().diskBlocked) opsRuntimeService.incident("disk_low");
      if (queue.runningSeconds() > health.settings().taskMinutes * 60) opsRuntimeService.incident("agent_issue");
    } catch (e) {
      deps.log?.error("ops.watchdog_failed", errorFields(e));
    }
  }, 30000);
  watchdog.unref();
  const stopOps = () => {
    clearInterval(watchdog);
    stopTelemetry();
  };
  /** Ce que l'écran Support & exploitation affiche. */
  const service = () => {
    const { settings, stats, pressure } = resources.status();
    return {
      ...opsRuntimeService.summary(),
      health: health.status(),
      limits: {
        disk: pressure.disk,
        reasons: pressure.reasons,
        settings,
        ai: stats,
        egress: egress.usage(),
        connections: egress.load(),
        sendsToday: deps.sends.count(deps.profiles.active().id),
        runningSeconds: queue.runningSeconds(),
      },
    };
  };
  let diagnosticCache = null,
    diagnosticPending = null;
  async function diagnostics() {
    if (diagnosticCache && Date.now() - Date.parse(diagnosticCache.checkedAt) < 30000) return diagnosticCache;
    if (!diagnosticPending)
      diagnosticPending = collectDiagnostics({
        portText: String(PORT),
        dataDir: DATA,
        listening: isListening(),
        mobileStatus: mobileAdminStatus(),
      })
        .then((v) => (diagnosticCache = v))
        .finally(() => {
          diagnosticPending = null;
        });
    return diagnosticPending;
  }
  return { opsRuntimeService, service, diagnostics, stopOps, configuration: configurationCenter(deps) };
}
