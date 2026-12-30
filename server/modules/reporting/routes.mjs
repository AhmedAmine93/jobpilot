import { body, response } from "../../http/respond.mjs";
import { onlyKeys } from "../../http/validate.mjs";
import { converse } from "../../http/converse.mjs";

// Dialogue, indicateurs, explications et rapports du profil actif.
export function createReportingRoutes(deps) {
  const { assistant, profiles, reporting, voice } = deps;
  const { repo, turns, overview } = assistant;
  async function assistantRoutes({ p, req, res }) {
    const profileId = profiles.active().id;
    if (p === "/api/assistant" && req.method === "GET") return response(res, 200, await overview(profileId));
    if (p === "/api/assistant/conversations" && req.method === "POST") {
      onlyKeys(await body(req));
      return response(res, 201, repo.create(profileId));
    }
    if (p === "/api/assistant/memories" && req.method === "POST")
      return response(res, 201, { memories: repo.remember(profileId, onlyKeys(await body(req), "text").text) });
    if (p.startsWith("/api/assistant/memories/") && req.method === "DELETE") {
      repo.forget(profileId, { id: p.slice("/api/assistant/memories/".length) });
      return response(res, 200, { memories: repo.memories(profileId) });
    }
    if (p.startsWith("/api/assistant/messages/") && req.method === "POST") {
      const [id, op] = p.slice("/api/assistant/messages/".length).split("/");
      if (op === "accept")
        return response(res, 200, await turns.accept(profileId, id, onlyKeys(await body(req), "confirm", "index")));
    }
    if (p.startsWith("/api/assistant/conversations/")) {
      const [id, op] = p.slice("/api/assistant/conversations/".length).split("/");
      if (!op && req.method === "GET")
        return response(res, 200, { ...repo.view(repo.row(profileId, id)), messages: repo.messages(id) });
      if (!op && req.method === "PATCH")
        return response(res, 200, repo.rename(profileId, id, onlyKeys(await body(req), "title").title));
      if (!op && req.method === "DELETE") return response(res, 200, repo.remove(profileId, id, await body(req)));
      if (op === "call" && req.method === "POST")
        return response(res, 200, repo.closeCall(profileId, id, onlyKeys(await body(req), "seconds").seconds));
      if (op === "messages" && req.method === "POST") return converse(req, res, turns, profileId, id, await body(req));
    }
  }
  async function voiceRoutes({ p, req, res }) {
    if (p === "/api/voice" && req.method === "GET") return response(res, 200, voice.status());
    if (p === "/api/voice" && req.method === "PATCH") return response(res, 200, voice.configure(await body(req)));
    if (p === "/api/voice/warm" && req.method === "POST") {
      onlyKeys(await body(req));
      return response(res, 200, await voice.warm());
    }
    if (p === "/api/voice/hear" && req.method === "POST")
      return response(res, 200, await voice.hear(onlyKeys(await body(req), "audio").audio));
    if (p === "/api/voice/say" && req.method === "POST")
      return response(res, 200, await voice.say(onlyKeys(await body(req), "text").text));
  }
  return async function reportingRoutes({ p, req, res, u }) {
    if (p.startsWith("/api/assistant")) return assistantRoutes({ p, req, res });
    if (p.startsWith("/api/voice")) return voiceRoutes({ p, req, res });
    if (!p.startsWith("/api/reporting")) return;
    const id = profiles.active().id;
    const filters = () =>
      Object.fromEntries(
        ["from", "to", "category", "agent"].filter((k) => u.searchParams.get(k)).map((k) => [k, u.searchParams.get(k)]),
      );
    if (p === "/api/reporting" && req.method === "GET") return response(res, 200, reporting.conversation(id));
    if (p === "/api/reporting/ask" && req.method === "POST")
      return response(res, 200, reporting.ask(id, await body(req)));
    if (p === "/api/reporting/clear" && req.method === "POST") {
      const cleared = reporting.clear(id, await body(req));
      repo.clear(id);
      return response(res, 200, cleared);
    }
    if (p === "/api/reporting/settings" && req.method === "PATCH")
      return response(res, 200, reporting.configure(id, await body(req)));
    if (p === "/api/reporting/metrics" && req.method === "GET")
      return response(res, 200, reporting.measure(id, filters()));
    if (p === "/api/reporting/explain" && req.method === "GET")
      return response(res, 200, reporting.explain(id, u.searchParams.get("jobId")));
    if (p === "/api/reporting/report" && req.method === "GET") {
      const format = u.searchParams.get("format") || "json";
      const report = reporting.report(id, filters(), format);
      return response(res, 200, format === "markdown" ? { format, content: report } : report);
    }
  };
}
