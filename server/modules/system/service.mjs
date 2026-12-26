import { DATA, PORT } from "../../config.mjs";
import { collectDiagnostics } from "../../../lib/diagnostics.mjs";
import { configurationCenter } from "./configuration.mjs";
import { opsRuntime } from "../../../lib/ops-runtime.mjs";

// Exploitation et diagnostic.
export function createSystemService(deps) {
  const { db, isListening, mobileAdminStatus } = deps;
  const opsRuntimeService = opsRuntime(db, { dataDir: DATA });
  const stopOps = opsRuntimeService.start();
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
  return { opsRuntimeService, diagnostics, stopOps, configuration: configurationCenter(deps) };
}
