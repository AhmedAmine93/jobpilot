import { rejectForbiddenKeys } from "./validate.mjs";
// Réponses JSON, erreurs et lecture du corps des requêtes.
export function response(res, status, payload, headers = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    ...headers,
  });
  res.end(JSON.stringify(payload));
}
export function fail(message, status = 400) {
  const e = new Error(message);
  e.status = status;
  throw e;
}
export function redactError(v) {
  return String(v ?? "Erreur")
    .replace(/(?:Bearer\s+)[^\s]+/gi, "Bearer [masqué]")
    .replace(/(?:sk-|gh[pousr]_)[A-Za-z0-9_-]{10,}/g, "[masqué]")
    .replace(/(token|code|secret|password|key)=([^&\s]+)/gi, "$1=[masqué]")
    .slice(0, 400);
}
export function clean(v, max = 10000) {
  return String(v ?? "")
    .trim()
    .slice(0, max);
}
const parsed = new WeakMap();

// Le corps n’est lu qu’une fois : le serveur le valide, puis la route le relit.
export async function body(req) {
  if (parsed.has(req)) return parsed.get(req);
  if ((req.headers["content-type"] || "").split(";")[0] !== "application/json") fail("JSON requis.", 415);
  if (Number(req.headers["content-length"] || 0) > 6_000_000) fail("Requête trop volumineuse", 413);
  let size = 0,
    buf = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 6_000_000) fail("Requête trop volumineuse", 413);
    buf.push(chunk);
  }
  let v;
  try {
    v = JSON.parse(Buffer.concat(buf).toString("utf8") || "{}");
  } catch {
    fail("JSON invalide");
  }
  if (!v || typeof v !== "object" || Array.isArray(v)) fail("Objet JSON requis.");
  rejectForbiddenKeys(v);
  parsed.set(req, v);
  return v;
}
