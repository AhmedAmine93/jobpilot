// Journaux structurés (une ligne JSON par événement). Liste fermée de champs et de formats :
// aucun texte libre (message d'erreur, CV, mail, URL complète, jeton) ne peut être écrit.
import { AsyncLocalStorage } from "node:async_hooks";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ROUTE_TEMPLATES } from "./route-templates.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..") + path.sep;
const LEVELS = { info: 1, warn: 2, error: 3, off: 4 };
const TOKEN = /^[A-Za-z0-9_.:-]{1,64}$/;
const FIELDS = {
  requestId: TOKEN,
  taskId: TOKEN,
  role: TOKEN,
  method: /^[A-Z]{3,7}$/,
  route: /^(static|(\/(:id|[a-z][a-z-]{0,30}))+\/?)$/,
  code: TOKEN,
  control: /^(input|access|business|rate)$/,
  errorName: /^[A-Za-z]{1,40}$/,
  at: /^(lib|server|public|scripts)\/[A-Za-z0-9_./-]{1,80}:\d{1,6}$|^server\.mjs:\d{1,6}$/,
  status: "number",
  durationMs: "number",
  attempt: "number",
};
const context = new AsyncLocalStorage();

// Position par position : un identifiant égal à un mot connu reste masqué.
const TEMPLATES = ROUTE_TEMPLATES.map((template) => template.split("/")).sort(
  (a, b) => a.filter((part) => part === ":id").length - b.filter((part) => part === ":id").length,
);
export function routeOf(pathname) {
  const root = /^\/(api|oauth)(\/|$)/.exec(pathname)?.[1];
  if (!root) return "static";
  const parts = pathname.replace(/\/$/, "").split("/");
  const found = TEMPLATES.find(
    (template) => template.length === parts.length && template.every((part, i) => part === ":id" || part === parts[i]),
  );
  return found ? found.join("/") : "/" + root + "/unknown";
}

// Catégories fermées : un nom ou un code d'erreur arbitraire n'est jamais recopié.
const ERROR_NAMES = new Set(
  "Error TypeError RangeError SyntaxError ReferenceError AbortError TimeoutError AssertionError".split(" "),
);
const ERROR_CODES = new Set(
  "EADDRINUSE EACCES EPERM ENOENT ENOSPC ECONNREFUSED ECONNRESET ETIMEDOUT EPIPE ERR_SQLITE_ERROR EEXIST EISDIR ERR_FS_EISDIR SCHEMA_NEWER internal day minute destination".split(" "),
);
export const errorName = (error) => (ERROR_NAMES.has(error?.name) ? error.name : "Error");

// Nom et emplacement d'une erreur, jamais son message.
export function errorFields(error) {
  const frame = String(error?.stack || "")
    .split("\n")
    .filter((line) => /^\s+at /.test(line))
    .map((line) => line.match(/(?:file:\/\/)?([^\s()]+):(\d+):\d+\)?$/))
    .find((match) => match && path.resolve(match[1]).startsWith(ROOT) && !match[1].includes("node_modules"));
  return {
    errorName: errorName(error),
    at: frame ? path.resolve(frame[1]).slice(ROOT.length).replaceAll("\\", "/") + ":" + frame[2] : undefined,
  };
}

// `who` est complété par le serveur une fois l’appelant authentifié.
export function withRequest(requestId, run, who) {
  return context.run({ requestId, who }, run);
}

export function requestContext() {
  return context.getStore() || {};
}

export function createLogger({
  level = process.env.JOBPILOT_LOG || "info",
  write = (line) => process.stdout.write(line),
  clock = () => new Date(),
} = {}) {
  const threshold = LEVELS[level] ?? LEVELS.info;
  const log = (severity, event, fields = {}) => {
    if (LEVELS[severity] < threshold || !TOKEN.test(event)) return;
    const entry = { ts: clock().toISOString(), level: severity, event };
    for (const [key, value] of Object.entries({ requestId: context.getStore()?.requestId, ...fields })) {
      const rule = Object.hasOwn(FIELDS, key) ? FIELDS[key] : null;
      if (!rule) continue;
      if (key === "errorName" && !ERROR_NAMES.has(value)) continue;
      if (key === "code" && !ERROR_CODES.has(value) && !/^[1-5]\d\d$/.test(value)) continue;
      if (rule === "number" ? Number.isFinite(value) : typeof value === "string" && rule.test(value))
        entry[key] = value;
    }
    try {
      write(JSON.stringify(entry) + "\n");
    } catch {
      // Un journal indisponible ne doit jamais interrompre l'application.
    }
  };
  return {
    info: (event, fields) => log("info", event, fields),
    warn: (event, fields) => log("warn", event, fields),
    error: (event, fields) => log("error", event, fields),
  };
}
