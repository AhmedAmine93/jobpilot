import { errorFields } from "../../../lib/logger.mjs";

// PM2 confond un processus tué et une sortie normale (code 0). Il donne donc son propre code à l'arrêt demandé.
const STOP_CODE = Number(process.env.JOBPILOT_STOP_CODE) || 0;

/**
 * Arrêt contrôlé : plus aucune tâche nouvelle, la tâche en cours finit ou sera marquée interrompue, tout est écrit.
 * Un second signal pendant l'attente force l'arrêt.
 */
export function createLifecycle(app, server) {
  let running = null;
  function close(code) {
    const end = () => {
      try {
        app.db.close();
      } finally {
        app.unlockRuntime();
        process.exit(code);
      }
    };
    server.close(end);
    server.closeIdleConnections();
    // Une connexion qui ne se ferme pas ne retient pas l'arrêt.
    setTimeout(end, 3000).unref();
  }
  async function stop(reason) {
    app.log.info("server.stopping");
    try {
      const finished = await app.health.drain(() => app.queue.busy());
      app.stopOps();
      app.egress.flush();
      app.health.stopped(finished ? reason : reason + "-timeout");
    } catch (e) {
      app.log.error("server.stop_failed", errorFields(e));
    }
    close(reason === "user" ? STOP_CODE : 0);
  }
  const shutdown = (reason) => (running ??= stop(reason));
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, () => (app.health.stopping() ? process.exit(1) : shutdown("signal")));
  return { shutdown };
}
