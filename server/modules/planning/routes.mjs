import { agentContext } from "../../../lib/agent-contracts.mjs";
import { body, fail, response } from "../../http/respond.mjs";

// Activité, notifications et agenda.
export function createPlanningRoutes(deps) {
  const { activity, calendar, notifications, profiles, syncCalendar } = deps;
  return async function planningRoutes({ p, req, res, u }) {
    if (p === "/api/activity/health" && req.method === "GET") return response(res, 200, activity.health());
    if (p === "/api/activity" && req.method === "GET") {
      const profileId = u.searchParams.get("profileId");
      if (profileId) profiles.requireProfile(profileId);
      const after = u.searchParams.has("after") ? Number(u.searchParams.get("after")) : null,
        limit = u.searchParams.has("limit") ? Number(u.searchParams.get("limit")) : 60;
      return response(
        res,
        200,
        activity.list({
          profileId,
          after,
          limit,
          actor: u.searchParams.get("actor"),
          eventType: u.searchParams.get("type"),
          entityId: u.searchParams.get("entityId"),
        }),
      );
    }
    if (p === "/api/activity/read" && req.method === "POST") {
      const b = await body(req);
      if (b.profileId) profiles.requireProfile(b.profileId);
      return response(res, 200, activity.markRead(b.profileId || null, b.through));
    }
    if (p === "/api/notifications" && req.method === "GET") return response(res, 200, notifications.status());
    if (p === "/api/notifications/preferences" && req.method === "PATCH") {
      notifications.configure(await body(req));
      return response(res, 200, notifications.status());
    }
    if (p === "/api/notifications/read" && req.method === "POST") {
      const b = await body(req);
      return response(res, 200, notifications.read(b.ids));
    }
    if (p === "/api/calendar" && req.method === "GET") return response(res, 200, calendar.status());
    if (p === "/api/calendar/blocks" && req.method === "POST") return response(res, 201, calendar.add(await body(req)));
    if (p.startsWith("/api/calendar/blocks/") && req.method === "DELETE")
      return response(res, 200, calendar.remove(p.slice("/api/calendar/blocks/".length)));
    if (p === "/api/calendar/check" && req.method === "POST") {
      const b = await body(req);
      const ctx = agentContext("calendar", { check: () => calendar.check(b) });
      return response(res, 200, ctx.call("check"));
    }
    if (p === "/api/calendar/sync" && req.method === "POST") {
      const b = await body(req);
      if (b.confirm !== true) fail("Confirme la lecture des disponibilités de ton agenda principal.");
      const ctx = agentContext("calendar", { sync: () => syncCalendar(b.provider) });
      return response(res, 200, await ctx.call("sync"));
    }
  };
}
