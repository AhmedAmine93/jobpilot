import "./lib/crash-guard.mjs";
import { BIND, DEMO, ORIGIN, PORT } from "./server/config.mjs";
import { compose } from "./server/composition.mjs";
import { createHttpServer } from "./server/http/app.mjs";
import { createLifecycle } from "./server/modules/system/lifecycle.mjs";

let server;
const app = await compose({ isListening: () => Boolean(server?.listening) });
server = createHttpServer(app);
server.maxConnections = 64;
app.lifecycle = createLifecycle(app, server);
server.listen(PORT, BIND, () => {
  console.log((DEMO ? "JobPilot DÉMONSTRATION (données fictives, temporaires) : " : "JobPilot : ") + ORIGIN);
  app.health.announce();
});
