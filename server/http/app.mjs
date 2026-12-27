import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { errorFields } from "../../lib/logger.mjs";
import { observeRequest } from "../../lib/http-observe.mjs";
import { rateLimiter } from "../../lib/limits.mjs";
import { demoForbidden } from "../../lib/demo.mjs";
import { API_PER_MINUTE, DEMO, ORIGIN, PORT, ROOT } from "../config.mjs";
import { body, fail, redactError, response } from "./respond.mjs";

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
};

// L'interface historique est à la racine, l'interface Angular (une fois construite) sous /app/.
const SITES = [
  { prefix: "/app/", folder: path.resolve(ROOT, "desktop-ui", "dist", "browser") },
  { prefix: "/", folder: path.resolve(ROOT, "public") },
];
function staticFile(p) {
  const { prefix, folder } = SITES.find((site) => p.startsWith(site.prefix));
  const target = path.resolve(folder, p === prefix ? "index.html" : p.slice(prefix.length));
  const inside = (file) => file.startsWith(folder + path.sep);
  const served = Object.hasOwn(mime, path.extname(target)) && inside(target) && fs.existsSync(target);
  return served && fs.statSync(target).isFile() && inside(fs.realpathSync(target)) ? target : null;
}

// Une requête ne travaille que sur le profil actif, même si elle en nomme un autre. Seules exceptions, revérifiées par
// leur route : comparer le CV d'un autre profil à une offre, et supprimer un profil.
const NAMES_ANOTHER = [
  ["GET", /^\/api\/analysis\/[^/]+$/],
  ["DELETE", /^\/api\/privacy\/profile$/],
];

// Contrôles de sécurité communs, routes des modules, puis fichiers statiques.
const MAX_ACTIVE = 48;
export function createHttpServer({ routes, csrf, log, audit, profiles, reauth, counters, health, support }) {
  // Bien au-dessus de l'usage de l'interface : arrête une page ou un script qui s'emballe.
  const limited = rateLimiter({ perMinute: API_PER_MINUTE, burst: API_PER_MINUTE / 2 });
  // Le journal d'audit ne s'efface pas : il garde une rafale de refus, puis un par seconde.
  const refusals = rateLimiter({ perMinute: 60, burst: 200 });
  let active = 0;
  return http.createServer(
    { maxHeaderSize: 8192, requestTimeout: 30000, headersTimeout: 10000, keepAliveTimeout: 5000 },
    (req, res) => {
      const actor = support?.session.role() ?? "local";
      const context = { log, audit, counters, refusals, actor, profileId: audit && profiles.active().id };
      return observeRequest(req, res, context, async () => {
        active++;
        try {
          await handle(req, res);
        } finally {
          active--;
        }
      });
    },
  );
  async function handle(req, res) {
    try {
      if (!["localhost:" + PORT, "127.0.0.1:" + PORT].includes(req.headers.host))
        return response(res, 403, { error: "Hôte non autorisé" });
      const u = new URL(req.url, ORIGIN),
        p = u.pathname;
      if (![ORIGIN, "http://127.0.0.1:" + PORT].includes(u.origin))
        return response(res, 403, { error: "Origine URL refusée." });
      const oauthCallback =
        req.method === "GET" && ["/oauth/callback", "/oauth/gmail/callback", "/oauth/accounts/callback"].includes(p);
      if (req.headers.origin && ![ORIGIN, "http://127.0.0.1:" + PORT].includes(req.headers.origin))
        return response(res, 403, { error: "Origine refusée." });
      if (["cross-site", "same-site"].includes(req.headers["sec-fetch-site"]) && !oauthCallback)
        return response(res, 403, { error: "Requête intersite refusée." });
      if (!["GET", "HEAD", "POST", "PATCH", "DELETE"].includes(req.method))
        return response(res, 405, { error: "Méthode refusée." });
      if (req.method !== "GET" && req.method !== "HEAD") {
        if (
          ![ORIGIN, "http://127.0.0.1:" + PORT].includes(req.headers.origin) ||
          req.headers["x-jobpilot-csrf"] !== csrf
        )
          return response(res, 403, { error: "Origine ou session non autorisée" });
      }
      // Après les contrôles d'origine : une page étrangère ne peut pas épuiser le quota de l'interface.
      if (p.startsWith("/api/")) {
        const wait = active > MAX_ACTIVE ? 1 : limited();
        if (wait)
          return response(
            res,
            429,
            { error: "Trop de requêtes. Réessaie dans " + wait + " s." },
            { "Retry-After": wait },
          );
        if (health?.stopping() && req.method !== "GET")
          return response(res, 503, { error: "JobPilot s’arrête : rien de nouveau n’est accepté." });
      }
      const closed = /^\/(?:api|oauth)(?:\/|$)/.test(p) && support?.session.refusal(req.method, p);
      if (closed) return response(res, 403, { code: "support-mode", error: closed });
      if (DEMO && demoForbidden(p, req.method))
        fail("Fonction externe désactivée en démonstration. Utilise uniquement les exemples fictifs.", 403);
      // Un corps invalide est refusé avant toute route, même si celle-ci ne le lit pas.
      const hasBody = Number(req.headers["content-length"]) > 0 || req.headers["transfer-encoding"];
      if (hasBody && !["GET", "HEAD"].includes(req.method)) await body(req);
      // Le profil a pu changer pendant que le corps arrivait : l'audit nomme celui qui est vraiment concerné.
      if (res.auditActor?.profileId) res.auditActor.profileId = profiles.active().id;
      // Un onglet resté sur un autre profil ne lit ni n'écrit plus rien tant que l'utilisateur n'a pas choisi.
      const expected = req.headers["x-jobpilot-profile"];
      if (expected && p.startsWith("/api/") && !["/api/bootstrap", "/api/profiles/activate"].includes(p)) {
        const { id, label } = profiles.active();
        if (expected !== id)
          return response(res, 409, {
            code: "profile-changed",
            activeLabel: label,
            error: "Le profil actif a changé dans un autre onglet. Rien n’a été modifié.",
          });
      }
      if (p.startsWith("/api/") && !NAMES_ANOTHER.some(([method, path]) => method === req.method && path.test(p))) {
        for (const id of u.searchParams.getAll("profileId")) profiles.refuseOther(id);
        if (hasBody && !["GET", "HEAD"].includes(req.method)) profiles.refuseOther((await body(req)).profileId);
      }
      const locked = reauth?.missing(req.method, p, req.headers["x-jobpilot-unlock"]);
      if (locked)
        return response(res, 403, {
          code: reauth.enabled() ? "password-required" : "password-to-create",
          action: locked,
          error: reauth.enabled()
            ? "Ton mot de passe local est demandé pour " + locked + "."
            : "Choisis d’abord un mot de passe local : il est demandé pour " + locked + ".",
        });
      for (const route of routes) {
        await route({ p, req, res, u });
        if (res.headersSent) return;
      }
      if (p.startsWith("/api/")) return response(res, 404, { error: "Route introuvable" });
      if (p === "/app") return res.writeHead(302, { Location: "/app/" }).end();
      const target = ["GET", "HEAD"].includes(req.method) && staticFile(p);
      if (!target)
        return response(res, 404, {
          error:
            p === "/app/" ? "Interface Angular non construite : lance npm run desktop:build." : "Fichier introuvable",
        });
      res.writeHead(200, {
        "Content-Type": mime[path.extname(target)],
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
        "X-Frame-Options": "DENY",
        "Permissions-Policy": "camera=(self), microphone=(self), geolocation=(), on-device-speech-recognition=(self)",
        "Content-Security-Policy":
          "default-src 'self'; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; require-trusted-types-for 'script'; trusted-types jobpilot angular angular#bundler",
      });
      fs.createReadStream(target).pipe(res);
    } catch (e) {
      const status =
        e instanceof URIError ? 400 : Number.isInteger(e.status) && e.status >= 400 && e.status <= 599 ? e.status : 500;
      if (status >= 500) res.failure = errorFields(e);
      // 502 à 504 : message écrit par nous pour un service absent. 500 : cause imprévue, jamais montrée.
      const internal = status >= 500 && !(e.status >= 502 && e.status <= 504);
      response(res, status, {
        error:
          e instanceof URIError
            ? "Adresse mal encodée."
            : internal
              ? "Service indisponible ou erreur interne. Consulte le diagnostic local."
              : redactError(e.message),
      });
    }
  }
}
