import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { errorFields, routeOf, withRequest } from "../../lib/logger.mjs";
import { demoForbidden } from "../../lib/demo.mjs";
import { DEMO, ORIGIN, PORT, ROOT } from "../config.mjs";
import { fail, redactError, response } from "./respond.mjs";

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
};

// Contrôles de sécurité communs, routes des modules, puis fichiers statiques.
export function createHttpServer({ routes, csrf, log }) {
  // Une ligne par appel API et par échec ; les fichiers statiques servis ne sont pas journalisés.
  function observe(req, res, requestId) {
    const started = process.hrtime.bigint();
    res.setHeader("X-Request-Id", requestId);
    res.once("close", () => {
      const route = routeOf(String(req.url).split("?")[0]);
      const status = res.writableFinished ? res.statusCode : 499;
      if (status < 400 && route === "static") return;
      const level = status >= 500 ? "error" : status >= 400 ? "warn" : "info";
      log[level]("http.request", {
        requestId,
        method: req.method,
        route,
        status,
        durationMs: Number((process.hrtime.bigint() - started) / 1000000n),
        ...res.failure,
      });
    });
  }
  return http.createServer(
    { maxHeaderSize: 8192, requestTimeout: 30000, headersTimeout: 10000, keepAliveTimeout: 5000 },
    (req, res) => {
      const requestId = randomUUID();
      observe(req, res, requestId);
      return withRequest(requestId, () => handle(req, res));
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
      if (DEMO && demoForbidden(p, req.method))
        fail("Fonction externe désactivée en démonstration. Utilise uniquement les exemples fictifs.", 403);
      for (const route of routes) {
        await route({ p, req, res, u });
        if (res.headersSent) return;
      }
      if (p.startsWith("/api/")) return response(res, 404, { error: "Route introuvable" });
      const relative = p === "/" ? "index.html" : p.slice(1);
      const target = path.resolve(ROOT, "public", relative);
      const base = path.resolve(ROOT, "public") + path.sep;
      if (
        !["GET", "HEAD"].includes(req.method) ||
        !Object.hasOwn(mime, path.extname(target)) ||
        !target.startsWith(base) ||
        !fs.existsSync(target) ||
        !fs.statSync(target).isFile() ||
        !fs.realpathSync(target).startsWith(base)
      )
        return response(res, 404, { error: "Fichier introuvable" });
      res.writeHead(200, {
        "Content-Type": mime[path.extname(target)] || "application/octet-stream",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
        "X-Frame-Options": "DENY",
        "Permissions-Policy": "camera=(self), microphone=(self), geolocation=(), on-device-speech-recognition=(self)",
        "Content-Security-Policy":
          "default-src 'self'; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      });
      fs.createReadStream(target).pipe(res);
    } catch (e) {
      const status =
        e instanceof URIError ? 400 : Number.isInteger(e.status) && e.status >= 400 && e.status <= 599 ? e.status : 500;
      if (status >= 500) res.failure = errorFields(e);
      response(res, status, {
        error:
          e instanceof URIError
            ? "Adresse mal encodée."
            : status >= 500
              ? "Service indisponible ou erreur interne. Consulte le diagnostic local."
              : redactError(e.message),
      });
    }
  }
}
