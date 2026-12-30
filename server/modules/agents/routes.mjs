import { onlyKeys } from "../../http/validate.mjs";
import { body, fail, response } from "../../http/respond.mjs";
import { dispatchScopedMessage, validateAgentRequest } from "../../../lib/agent-scope.mjs";

// Agents, file de tâches et salle.
export function createAgentsRoutes(deps) {
  const {
    agents,
    aiText,
    db,
    event,
    inference,
    mailReport,
    profiles,
    queue,
    requiredJob,
    room,
    set,
    team,
    executions,
  } = deps;
  return async function agentsRoutes({ p, req, res, u }) {
    if (p === "/api/room" && req.method === "GET") return response(res, 200, room.snapshot(profiles.active().id));
    if (p.startsWith("/api/room/") && req.method === "POST") {
      const b = await body(req),
        id = profiles.active().id;
      const op = p.slice("/api/room/".length);
      if (op === "goals") return response(res, 200, room.saveGoals(id, b));
      if (op === "ask") return response(res, 200, room.ask(id, b));
      if (op === "convene") return response(res, 201, room.convene(id, b));
      if (op === "close") return response(res, 200, room.close(id, b));
      if (op === "note") return response(res, 200, room.note(id, b));
    }
    if (p === "/api/executions" && req.method === "GET") {
      const role = u.searchParams.get("role"),
        limit = Number(u.searchParams.get("limit") ?? 60);
      if (!Number.isInteger(limit) || limit < 1 || limit > 200) fail("Limite de 1 à 200.");
      return response(
        res,
        200,
        executions.list(profiles.active().id, { role, state: u.searchParams.get("state"), limit }),
      );
    }
    if (p.startsWith("/api/executions/") && req.method === "GET")
      return response(res, 200, executions.detail(profiles.active().id, p.slice("/api/executions/".length)));
    if (p === "/api/team" && req.method === "GET") return response(res, 200, team.view(profiles.active().id));
    if (p === "/api/team/start" && req.method === "POST")
      return response(res, 202, team.start(profiles.active().id, onlyKeys(await body(req), "confirm")));
    if (p === "/api/team/stop" && req.method === "POST")
      return response(res, 200, team.stop(profiles.active().id, onlyKeys(await body(req), "confirm", "cancel")));
    if (p.startsWith("/api/team/agents/") && req.method === "PATCH") {
      const role = p.slice("/api/team/agents/".length);
      return response(res, 200, team.configure(profiles.active().id, role, await body(req)));
    }
    if (p.startsWith("/api/team/agents/") && req.method === "POST") {
      const [role, op] = p.slice("/api/team/agents/".length).split("/");
      const b = onlyKeys(await body(req), "confirm");
      if (op === "run") return response(res, 202, team.runOne(profiles.active().id, role, b));
    }
    if (p === "/api/queue" && req.method === "GET") return response(res, 200, queue.status(profiles.active().id));
    if (p === "/api/queue/config" && req.method === "PATCH") {
      const b = onlyKeys(await body(req), "paused", "profilePaused"),
        id = profiles.active().id;
      if ("profilePaused" in b) queue.setProfilePaused(id, b.profilePaused);
      else queue.setPaused(b.paused);
      return response(res, 200, queue.status(id));
    }
    if (p === "/api/queue/tasks" && req.method === "POST") {
      const b = validateAgentRequest(await body(req));
      if (b.agent === "availability")
        fail("Configure la surveillance dans Veille ; vérification manuelle dans Offres.", 403);
      if (b.agent === "hunter" && b.confirm !== true) fail("Confirme la collecte via les sources configurées.");
      return response(res, 202, queue.enqueue(b.agent, b.agent === "hunter" ? { presetId: b.presetId } : {}));
    }
    if (p.startsWith("/api/queue/tasks/") && req.method === "POST") {
      const [id, op] = p.slice("/api/queue/tasks/".length).split("/");
      const b = await body(req);
      if (op === "cancel") return response(res, 200, queue.cancel(id, profiles.active().id));
      if (op === "retry") return response(res, 202, queue.retry(id, b.confirm, profiles.active().id));
    }
    if (p === "/api/agents/message" && req.method === "POST") {
      const b = await body(req);
      if (!b || Object.keys(b).some((k) => !["role", "message"].includes(k))) fail("Requête hors périmètre.", 400);
      const count = (type) =>
        Number(
          db
            .prepare("SELECT COUNT(*) AS n FROM career_activity WHERE profile_id=? AND event_type=?")
            .get(profiles.active().id, type).n,
        );
      const dossier = () =>
        Number(
          db.prepare("SELECT COUNT(*) AS n FROM career_applications WHERE profile_id=?").get(profiles.active().id).n,
        );
      const offers = () => ({ offers: count("offer.discovered") }),
        applications = () => ({
          dossiers: dossier(),
          accepted: count("application.dossier.accepted"),
          declared: count("application.dossier.recorded"),
        }),
        interviews = () => ({ detected: count("interview.detected") }),
        mail = () => mailReport(),
        agentsReport = () => ({ completed: count("agent.completed"), failed: count("agent.failed") });
      const handlers =
        b.role === "reporting"
          ? {
              summary: () => ({ ...offers(), ...applications(), ...interviews(), ...mail(), ...agentsReport() }),
              offers,
              applications,
              interviews,
              mail,
              agents: agentsReport,
            }
          : {
              status: () => ({
                events: Number(
                  db
                    .prepare("SELECT COUNT(*) AS n FROM career_activity WHERE profile_id=? AND actor=?")
                    .get(profiles.active().id, b.role).n,
                ),
              }),
            };
      return response(res, 200, dispatchScopedMessage(b.role, b.message, handlers));
    }
    if (p === "/api/agents/status" && req.method === "GET") return response(res, 200, agents.status());
    if (p === "/api/agents/config" && req.method === "POST") {
      const b = onlyKeys(
        await body(req),
        ..."auto intervalHours maxDrafts minScore targetCoverage cloudReview cloudDailyLimit cloudConsent".split(" "),
      );
      const settings = agents.configure(b);
      set("hardwarePreset", "custom");
      return response(res, 200, { settings });
    }
    if (p === "/api/agents/run" && req.method === "POST") {
      const b = validateAgentRequest(await body(req));
      if (b.agent === "availability")
        fail("Configure la surveillance dans Veille ; vérification manuelle dans Offres.", 403);
      if (b.agent === "hunter" && b.confirm !== true)
        fail("Confirme la collecte et l'import d'offres via les sources configurées.");
      return response(res, 200, await queue.runNow(b.agent, b.agent === "hunter" ? { presetId: b.presetId } : {}));
    }
    if (p.startsWith("/api/agents/drafts/")) {
      const [id, operation] = p.slice("/api/agents/drafts/".length).split("/");
      if (req.method === "GET" && !operation) return response(res, 200, agents.draftDetail(id));
      if (req.method === "POST" && operation === "approve")
        return response(res, 201, agents.approve(id, await body(req)));
      if (req.method === "POST" && operation === "dismiss") {
        const b = await body(req);
        if (b.confirm !== true) fail("Confirme l'écartement du brouillon.");
        return response(res, 200, agents.dismiss(id));
      }
      if (req.method === "POST" && operation === "rewrite") {
        const b = await body(req);
        if (b.confirm !== true) fail("Consentement requis pour la reformulation sélectionnée.");
        const d = agents.draftDetail(id);
        if (d.status !== "à vérifier" || d.stale)
          fail("Brouillon déjà traité ou source modifiée : génère un nouveau brouillon.", 409);
        const profile = profiles.requireProfile(d.profileId),
          job = requiredJob(d.jobId);
        const local = inference.settings().mode !== "rules",
          proposal = local
            ? await inference.refineOrRules(job, profile)
            : { text: await aiText(job, "cv", profile), provider: "OpenAI" },
          text = proposal.text;
        event(job.id, "ai", "Proposition de reformulation IA demandée pour un brouillon ; non validée");
        return response(res, 200, {
          text,
          provider: proposal.provider,
          warning: proposal.fallback
            ? proposal.fallback + " Les règles ont préparé ce texte."
            : "Brouillon IA : compare au CV source et vérifie chaque fait, date et compétence avant validation.",
        });
      }
    }
  };
}
