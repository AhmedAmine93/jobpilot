import { BIND, DEMO, ORIGIN, PORT } from "./server/config.mjs";
import { compose } from "./server/composition.mjs";
import { createHttpServer } from "./server/http/app.mjs";
import { errorFields } from "./lib/logger.mjs";

let server;
const app = await compose({ isListening: () => Boolean(server?.listening) });
server = createHttpServer(app);
server.maxConnections = 64;
// Observe sans modifier le comportement de Node en cas d’erreur fatale.
process.on("uncaughtExceptionMonitor", (error) => app.log.error("process.crash", errorFields(error)));
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => {
    app.log.info("server.stopping");
    app.stopOps();
    server.close(() => {
      try {
        app.db.close();
      } finally {
        app.unlockRuntime();
        process.exit(0);
      }
    });
  });
server.listen(PORT, BIND, () =>
  console.log((DEMO ? "JobPilot DÉMONSTRATION (données fictives, temporaires) : " : "JobPilot : ") + ORIGIN),
);
