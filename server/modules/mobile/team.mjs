// L'équipe, son navigateur et Reporting vus du téléphone. Mêmes services que sur le PC, avec deux droits à part :
// `team` pour piloter les agents, `assistant` pour parler à Reporting et lui faire lancer des agents.
import { fail } from "../../http/respond.mjs";
import { onlyKeys } from "../../http/validate.mjs";
import { converse } from "../../http/converse.mjs";

const AUDIO_LIMIT = 1_400_000;
const cut = (p, prefix) => (p.startsWith(prefix + "/") ? p.slice(prefix.length + 1).split("/") : null);

/** Rend une fonction qui traite la demande et répond vrai, ou répond faux si l'adresse n'est pas la sienne. */
export function phoneTeam({ profiles, team, browsers, executions, assistant, voice, steerBrowser }) {
  const { repo, turns, overview } = assistant;
  return async function teamRoutes({ p, m, u, req, res, allow, read, json, headers }) {
    /** Droit vérifié avant, puis après la lecture du corps : un appareil révoqué entre-temps n'agit pas. */
    const open = (scope) => {
      const device = allow(scope);
      if (profiles.active().id !== device.profileId)
        fail("Le profil actif du PC est différent. Active ton profil sur le PC.", 409);
      return device.profileId;
    };
    const change = async (scope, limit) => {
      open(scope);
      const b = await read(limit);
      return { id: open(scope), b };
    };
    const ok = (data, status = 200) => (json(status, data), true);

    if (p === "/api/v1/team" && m === "GET") return ok(team.view(open("team")));
    if (p === "/api/v1/team/start" && m === "POST") {
      const { id, b } = await change("team");
      return ok(team.start(id, onlyKeys(b, "confirm")), 202);
    }
    if (p === "/api/v1/team/stop" && m === "POST") {
      const { id, b } = await change("team");
      return ok(team.stop(id, onlyKeys(b, "confirm", "cancel")));
    }
    const agent = cut(p, "/api/v1/team/agents");
    if (agent?.length === 1 && m === "PATCH") {
      const { id, b } = await change("team");
      return ok(team.configure(id, agent[0], b));
    }
    if (agent?.length === 2 && agent[1] === "run" && m === "POST") {
      const { id, b } = await change("team");
      return ok(team.runOne(id, agent[0], onlyKeys(b, "confirm")), 202);
    }
    if (p === "/api/v1/browser" && m === "GET") return ok(await browsers.overview(open("team")));
    const session = cut(p, "/api/v1/browser/sessions");
    if (session?.length === 2 && ["pause", "resume", "close"].includes(session[1]) && m === "POST") {
      const { id } = await change("team");
      return ok(await steerBrowser(id, session[0], session[1]));
    }
    if (p === "/api/v1/executions" && m === "GET")
      return ok(executions.list(open("team"), { role: u.searchParams.get("role"), limit: 30 }));
    const execution = cut(p, "/api/v1/executions");
    if (execution?.length === 1 && m === "GET") return ok(executions.detail(open("team"), execution[0]));

    if (p === "/api/v1/assistant" && m === "GET") return ok(await overview(open("assistant")));
    if (p === "/api/v1/assistant/conversations" && m === "POST") {
      const { id } = await change("assistant");
      return ok(repo.create(id), 201);
    }
    const talk = cut(p, "/api/v1/assistant/conversations");
    if (talk?.length === 1 && m === "GET") {
      const id = open("assistant");
      return ok({ ...repo.view(repo.row(id, talk[0])), messages: repo.messages(talk[0]) });
    }
    if (talk?.length === 1 && m === "DELETE") {
      const { id, b } = await change("assistant");
      return ok(repo.remove(id, talk[0], b));
    }
    if (talk?.[1] === "messages" && m === "POST") {
      const { id, b } = await change("assistant");
      await converse(req, res, turns, id, talk[0], b, headers);
      return true;
    }
    if (talk?.[1] === "call" && m === "POST") {
      const { id, b } = await change("assistant");
      return ok(repo.closeCall(id, talk[0], onlyKeys(b, "seconds").seconds));
    }
    const said = cut(p, "/api/v1/assistant/messages");
    if (said?.[1] === "accept" && m === "POST") {
      const { id, b } = await change("assistant");
      return ok(await turns.accept(id, said[0], onlyKeys(b, "confirm", "index")));
    }
    if (p === "/api/v1/voice" && m === "GET") return (open("assistant"), ok(voice.status()));
    if (p === "/api/v1/voice/warm" && m === "POST") {
      await change("assistant");
      return ok(await voice.warm());
    }
    if (p === "/api/v1/voice/hear" && m === "POST") {
      const { b } = await change("assistant", AUDIO_LIMIT);
      return ok(await voice.hear(onlyKeys(b, "audio").audio));
    }
    if (p === "/api/v1/voice/say" && m === "POST") {
      const { b } = await change("assistant");
      return ok(await voice.say(onlyKeys(b, "text").text));
    }
    return false;
  };
}
