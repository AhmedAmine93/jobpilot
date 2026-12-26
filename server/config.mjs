import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Configuration lue au démarrage.
export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
export const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
export const DEMO = process.argv.includes("--demo");
export const DATA = DEMO
  ? fs.mkdtempSync(path.join(os.tmpdir(), "jobpilot-demo-"))
  : process.env.JOBPILOT_DATA || path.join(ROOT, "runtime");
export const PORT = Number(process.env.PORT || (DEMO ? 4380 : 4375));
export const BIND = process.env.JOBPILOT_BIND || "localhost";
if (
  !["localhost", "127.0.0.1", "0.0.0.0"].includes(BIND) ||
  (BIND === "0.0.0.0" && process.env.JOBPILOT_CONTAINER !== "1")
)
  throw Error("Écoute locale ou conteneur privé explicite requise.");
export const demoHandle = { db: null };
if (DEMO) {
  // Never inherit a mobile listener or push configuration from the normal instance.
  delete process.env.JOBPILOT_MOBILE;
  delete process.env.JOBPILOT_PUSH;
  process.once("exit", () => {
    try {
      demoHandle.db?.close();
    } catch {}
    try {
      fs.rmSync(DATA, { recursive: true, force: true });
    } catch {}
  });
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => process.exit(0));
}
export const ORIGIN = "http://localhost:" + PORT;
