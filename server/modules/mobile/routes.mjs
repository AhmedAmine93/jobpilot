import { DEMO } from "../../config.mjs";
import { body, fail, response } from "../../http/respond.mjs";

import { networks } from "./networks.mjs";
import { requireText } from "../../http/validate.mjs";
// Mobile et workers.
export function createMobileRoutes(deps) {
  const { companion, mobileAdminStatus, mobilePush, mobileTls, nativePush, pairing, profiles, setChannel, workers } =
    deps;
  return async function mobileRoutes({ p, req, res }) {
    if (p === "/api/workers" && req.method === "GET")
      return response(res, 200, {
        ...workers.status(profiles.active().id),
        origin: companion.status().origin,
      });
    if (p === "/api/workers/enroll" && req.method === "POST") {
      if (DEMO || !companion.status().enabled) fail("Active d’abord le canal HTTPS privé sur le PC hôte.", 403);
      const b = await body(req),
        p = profiles.active();
      if (b.profileId !== p.id) fail("Le profil actif a changé : actualise les workers.", 409);
      return response(res, 201, workers.enroll(p.id, b));
    }
    if (p === "/api/workers/revoke" && req.method === "POST") {
      const b = await body(req);
      requireText(b, "id");
      return response(res, 200, workers.revoke(profiles.active().id, b.id, b));
    }
    if (p === "/api/workers/tasks" && req.method === "POST") {
      if (DEMO || !companion.status().enabled) fail("Active d’abord le canal HTTPS privé sur le PC hôte.", 403);
      const b = await body(req),
        p = profiles.active();
      if (b.profileId !== p.id) fail("Le profil actif a changé : actualise les workers.", 409);
      return response(res, 201, workers.enqueue(p.id, b));
    }
    if (p === "/api/workers/cancel" && req.method === "POST") {
      const b = await body(req);
      requireText(b, "id");
      return response(res, 200, workers.cancel(profiles.active().id, b.id, b));
    }
    if (p === "/api/mobile/status" && req.method === "GET")
      return response(res, 200, { ...mobileAdminStatus(), networks: await networks() });
    if (p === "/api/mobile/channel" && req.method === "POST") {
      deps.privacy.assertAllowed("mobile");
      setChannel(await body(req));
      return response(res, 200, { ...mobileAdminStatus(), networks: await networks() });
    }
    if (p === "/api/mobile/certificate" && req.method === "POST") {
      const b = await body(req);
      deps.privacy.assertAllowed("mobile");
      return response(res, 201, mobileTls.create(b));
    }
    if (p === "/api/mobile/authority" && req.method === "GET") {
      const cert = mobileTls.authority();
      if (!cert) fail("Crée d’abord le certificat.", 404);
      // Certificat public seulement : c'est lui que le téléphone doit approuver.
      res.writeHead(200, {
        "Content-Type": "application/x-x509-ca-cert",
        "Content-Disposition": "attachment; filename=jobpilot-autorite.crt",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      return res.end(cert);
    }
    if (p === "/api/mobile/invite" && req.method === "POST") {
      deps.privacy.assertAllowed("mobile");
      if (!companion.status().enabled) fail("Active d’abord le canal HTTPS mobile.", 409);
      const b = await body(req);
      const invite = pairing.invite(b);
      try {
        const qr = (await import("qrcode")).default;
        invite.qr = await qr.toDataURL(companion.status().origin + "/#pair=" + encodeURIComponent(invite.secret), {
          errorCorrectionLevel: "M",
          width: 240,
          margin: 4,
        });
      } catch {}
      return response(res, 201, invite);
    }
    if (p === "/api/mobile/confirm" && req.method === "POST") {
      if (!companion.status().enabled) fail("Canal HTTPS mobile indisponible.", 409);
      return response(res, 200, pairing.confirm(await body(req)));
    }
    if (p === "/api/mobile/cancel" && req.method === "POST") {
      const b = await body(req);
      if (b.confirm !== true) fail("Confirme l’annulation de l’invitation.");
      return response(res, 200, pairing.cancel());
    }
    if (p.startsWith("/api/mobile/push/") && req.method === "DELETE") {
      const b = await body(req);
      if (b.confirm !== true) fail("Confirme la désactivation du push.");
      const id = p.slice("/api/mobile/push/".length);
      if (!pairing.devices().some((d) => d.id === id)) fail("Appareil inconnu.", 404);
      mobilePush.remove(id);
      nativePush.remove(id);
      return response(res, 200, { ok: true });
    }
    if (p.startsWith("/api/mobile/devices/") && req.method === "DELETE") {
      const b = await body(req);
      if (b.confirm !== true) fail("Confirme la révocation de cet appareil.");
      const id = p.slice("/api/mobile/devices/".length);
      const r = pairing.revoke(id);
      mobilePush.remove(id);
      nativePush.remove(id);
      return response(res, 200, r);
    }
  };
}
