import { privacyRepository } from "../../../lib/privacy.mjs";
import { workspaceTools } from "../../../lib/workspace-tools.mjs";

// Atelier carrière et confidentialité.
export function createWorkshopService(deps) {
  const { activity, allJobs, db, get, jobById, mailById, profiles, set, unseal } = deps;
  const workspace = workspaceTools(db, { profiles, activity, allJobs, mailById, jobById });
  const privacy = privacyRepository(db, {
    onDeleted: () => deps.inference.forget(),
    profiles,
    get,
    set,
    activity,
    audit: deps.audit,
    log: deps.log,
    readFile: deps.files.read,
    unseal,
    onRevoked: (kind) => deps.consentRevoked?.(kind),
  });
  const workspaceTimer = setInterval(() => {
    try {
      workspace.reminders();
    } catch {}
  }, 60000);
  workspaceTimer.unref();
  return { workspace, privacy };
}
