import { DATA, DEMO } from "../../config.mjs";
import { antivirus } from "../../../lib/antivirus.mjs";
import { fail } from "../../http/respond.mjs";
import { keyMode, moveKey } from "../../../lib/keys.mjs";
import { osVault, osVaultWorks } from "../../../lib/os-vault.mjs";
import { isolationStatus, sweepWorkspaces } from "../../../lib/sandbox.mjs";
import { reauthentication } from "./reauth.mjs";

// Protection des données sur ce PC : mot de passe local, chiffrement, garde de la clé, isolation des documents.
export function createProtectionService(deps) {
  const { audit, get, set, storage } = deps;
  const swept = sweepWorkspaces();
  if (swept) deps.log?.info("documents.workspaces_swept", { count: swept });
  // Les profils sont créés après ce module : leurs noms sont lus au moment de choisir le mot de passe.
  const words = () =>
    (deps.profiles?.all() || []).flatMap((p) => p.name.split(/\s+/)).filter((w) => w.length > 2 && w.length < 30);
  const reauth = reauthentication({ get, set, audit, words, required: !DEMO });
  let vaultReady = null;
  function status() {
    vaultReady ??= !DEMO && osVaultWorks();
    const wanted = get("databaseEncryption")?.wanted;
    return {
      password: reauth.enabled(),
      passwordRequired: reauth.required,
      encryption: {
        active: storage.sealed,
        pending: typeof wanted === "boolean" && wanted !== storage.sealed,
        failed: storage.failed,
      },
      key: { mode: keyMode(DATA), system: osVault()?.name || null, systemReady: vaultReady },
      documents: { ...isolationStatus(), strict: strictDocuments(), antivirus: antivirus()?.name ?? null },
    };
  }
  // Windows, ou Linux sans bubblewrap, n'isole pas Poppler ni Tesseract : refusés tant que l'utilisateur ne les autorise pas.
  const strictDocuments = () => get("documentIsolation", {}).strict ?? true;
  function encryption(b) {
    if (typeof b.wanted !== "boolean" || b.confirm !== true) fail("Confirme le changement de chiffrement.");
    set("databaseEncryption", { wanted: b.wanted });
    audit?.act(b.wanted ? "protection.encryption.requested" : "protection.encryption.removal_requested");
    return status();
  }
  function key(b) {
    if (!["file", "system"].includes(b.mode) || b.confirm !== true) fail("Confirme la façon de garder la clé.");
    if (keyMode(DATA) === "password")
      fail("La clé est gardée par ton mot de passe maître : change-la en maintenance.", 409);
    try {
      moveKey(DATA, b.mode);
    } catch (error) {
      fail(error.message, 409);
    }
    audit?.act("protection.key.moved");
    return status();
  }
  function documents(b) {
    if (typeof b.strict !== "boolean") fail("Choix invalide.");
    set("documentIsolation", { strict: b.strict });
    return status();
  }
  return { reauth, strictDocuments, protection: { status, encryption, key, documents } };
}
