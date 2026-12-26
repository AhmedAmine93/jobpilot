// Coffre du système : DPAPI (Windows), trousseau (macOS), Secret Service (Linux).
// La clé passe par l'entrée standard, jamais par la ligne de commande, lisible des autres programmes.
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";

const SERVICE = "JobPilot";
function call(command, args, input) {
  const r = spawnSync(command, args, {
    input,
    encoding: "utf8",
    timeout: 20000,
    windowsHide: true,
    maxBuffer: 64 * 1024,
  });
  // Le détail de l'erreur peut contenir la clé : il n'est jamais repris.
  if (r.error || r.status !== 0) throw Error("Le coffre du système n’a pas répondu.");
  return r.stdout.trim();
}
const powershell = (script, input) =>
  call("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script], input);
const dpapi = (method) =>
  "$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Security;" +
  "$b=[Convert]::FromBase64String([Console]::In.ReadToEnd().Trim());" +
  "$e=[Text.Encoding]::UTF8.GetBytes('" +
  SERVICE +
  "');[Convert]::ToBase64String([Security.Cryptography.ProtectedData]::" +
  method +
  "($b,$e,'CurrentUser'))";

export const PROVIDERS = {
  win32: {
    name: "Windows (DPAPI, lié à ta session)",
    // Windows chiffre et rend un bloc : c'est lui qui est gardé dans le dossier.
    store: (_id, secret) => powershell(dpapi("Protect"), secret),
    read: (_id, blob) => powershell(dpapi("Unprotect"), blob),
    remove() {},
  },
  darwin: {
    name: "Trousseau macOS",
    store(id, secret) {
      call("security", ["-i"], `add-generic-password -a ${id} -s ${SERVICE} -w ${secret} -U\n`);
      return null;
    },
    read: (id) => call("security", ["find-generic-password", "-a", id, "-s", SERVICE, "-w"]),
    remove: (id) => void call("security", ["delete-generic-password", "-a", id, "-s", SERVICE]),
  },
  linux: {
    name: "Secret Service (GNOME, KDE)",
    store(id, secret) {
      call("secret-tool", ["store", "--label=JobPilot", "application", SERVICE, "id", id], secret);
      return null;
    },
    read: (id) => call("secret-tool", ["lookup", "application", SERVICE, "id", id]),
    remove: (id) => void call("secret-tool", ["clear", "application", SERVICE, "id", id]),
  },
};
export const osVault = (platform = process.platform) => PROVIDERS[platform] || null;

/** Dépose la clé et la relit aussitôt : un coffre muet ou verrouillé est refusé avant tout changement. */
export function storeInOs(key, vault = osVault()) {
  if (!vault) throw Error("Aucun coffre système pris en charge ici.");
  const id = randomUUID(),
    secret = key.toString("base64");
  const blob = vault.store(id, secret);
  if (vault.read(id, blob) !== secret) throw Error("Le coffre du système n’a pas rendu la clé.");
  return { version: 1, id, ...(blob ? { blob } : {}) };
}
export function readFromOs(entry, vault = osVault()) {
  if (!vault || entry?.version !== 1 || typeof entry.id !== "string") throw Error("Coffre du système indisponible.");
  let secret;
  try {
    secret = vault.read(entry.id, entry.blob);
  } catch {
    secret = "";
  }
  const key = Buffer.from(secret, "base64");
  if (key.length !== 32)
    throw Error("Clé absente du coffre du système. Ouvre ta session habituelle ou restaure une sauvegarde.");
  return key;
}
/** Vrai si le coffre accepte, rend et oublie un secret d'essai. */
export function osVaultWorks(vault = osVault()) {
  if (!vault) return false;
  try {
    const entry = storeInOs(Buffer.alloc(32, 1), vault);
    vault.remove(entry.id);
    return true;
  } catch {
    return false;
  }
}
