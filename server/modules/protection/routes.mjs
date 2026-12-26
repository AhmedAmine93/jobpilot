import { body, response } from "../../http/respond.mjs";
import { onlyKeys } from "../../http/validate.mjs";

export function createProtectionRoutes({ protection, reauth, closeOtherSessions }) {
  return async function protectionRoutes({ p, req, res }) {
    if (p === "/api/protection" && req.method === "GET") return response(res, 200, protection.status());
    if (req.method !== "POST") return;
    if (p === "/api/protection/password") {
      const b = onlyKeys(await body(req), "current", "password", "remove", "closeSessions");
      if (b.remove === true) reauth.removePassword(b);
      else reauth.setPassword(b);
      if (b.closeSessions === true) closeOtherSessions();
      return response(res, 200, protection.status());
    }
    if (p === "/api/protection/unlock") return response(res, 200, reauth.unlock(onlyKeys(await body(req), "password")));
    if (p === "/api/protection/lock") {
      onlyKeys(await body(req));
      reauth.lock();
      return response(res, 200, { locked: true });
    }
    if (p === "/api/protection/encryption")
      return response(res, 200, protection.encryption(onlyKeys(await body(req), "wanted", "confirm")));
    if (p === "/api/protection/key")
      return response(res, 200, protection.key(onlyKeys(await body(req), "mode", "confirm")));
    if (p === "/api/protection/documents")
      return response(res, 200, protection.documents(onlyKeys(await body(req), "strict")));
  };
}
