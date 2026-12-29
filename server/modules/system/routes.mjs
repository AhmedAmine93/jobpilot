import { onlyKeys } from "../../http/validate.mjs";
import { DATA } from "../../config.mjs";
import { body, fail, response } from "../../http/respond.mjs";
import { hardwareInfo } from "../../../lib/hardware.mjs";
import { MODEL_AGENTS } from "../../../lib/inference.mjs";
import { placement, tierTable } from "../../../lib/resource-plan.mjs";

const ENGINE_KEYS = "mode model localLimit minutesPerDay context keepMinutes agents strategy confirm".split(" ");

// Santé, exploitation, matériel et inférence.
export function createSystemRoutes(deps) {
  const { agents, applyHostPreset, benchmark, components, db, diagnostics, get, inference, inferencePlan } = deps;
  const { configuration, opsRuntimeService, profiles, set, totalGiB, workers } = deps;
  async function engine() {
    const installed = await inference.models().catch(() => null),
      { settings } = inference.status(),
      model = installed?.find((m) => m.name === settings.model || m.name === settings.model + ":latest") || null,
      plan = inferencePlan({ model, context: settings.context }),
      online = workers.status(profiles.active().id).workers;
    return {
      reachable: !!installed,
      settings,
      state: await deps.engineState(),
      gpus: deps.gpus.cards(),
      loaded: installed ? await inference.loaded().catch(() => []) : [],
      usage: inference.usage(),
      agents: MODEL_AGENTS,
      plan,
      tiers: tierTable(installed || [], {
        totalGiB,
        measures: inference.measures(),
        vramMiB: deps.gpus.best()?.vramMiB ?? 0,
      }),
      placement: placement(settings.mode === "rules" ? { ...plan, engine: "rules" } : plan, online),
      pool: inference.status().pool,
      measures: inference.measures().slice(0, 10),
      components: await components.list(),
    };
  }
  return async function systemRoutes({ p, req, res }) {
    if (p === "/healthz" && req.method === "GET") {
      db.prepare("SELECT 1").get();
      // Une réponse ne suffit pas : le battement prouve que les tâches de fond et la base avancent encore.
      const { alive } = deps.health.status();
      return response(res, alive ? 200 : 503, { ok: alive });
    }
    if (p === "/api/ops" && req.method === "GET") return response(res, 200, deps.service());
    if (p === "/api/ops/service" && req.method === "PATCH")
      return response(res, 200, deps.health.configure(await body(req)));
    if (p === "/api/ops/service/stop" && req.method === "POST") {
      const b = await body(req);
      if (b.confirm !== true) fail("Confirme l’arrêt de JobPilot.");
      response(res, 202, { stopping: true, drainSeconds: deps.health.settings().drainSeconds });
      deps.lifecycle.shutdown("user");
      return;
    }
    if (p === "/api/ops/incidents" && req.method === "POST")
      return response(res, 200, opsRuntimeService.action(await body(req)));
    if (p === "/api/diagnostics" && req.method === "GET") return response(res, 200, await diagnostics());
    if (p === "/api/workshop/runtime" && req.method === "GET") return response(res, 200, await diagnostics());
    if (p === "/api/hardware/benchmark" && req.method === "POST") {
      if (agents.busy() || inference.status().busy) fail("Attends la fin du cycle.", 409);
      return response(res, 202, benchmark.start(await body(req)));
    }
    if (p === "/api/hardware/benchmark" && req.method === "DELETE") {
      if (req.headers["content-length"] > 0) onlyKeys(await body(req));
      return response(res, 200, benchmark.stop());
    }
    if (p === "/api/hardware" && req.method === "GET")
      return response(res, 200, { ...hardwareInfo({ dataDir: DATA }), selected: get("hardwarePreset", "custom") });
    if (p === "/api/hardware/preset" && req.method === "POST") {
      const b = await body(req);
      return response(res, 200, applyHostPreset(b.preset));
    }
    if (p === "/api/configuration" && req.method === "GET") return response(res, 200, await configuration.view());
    if (p === "/api/configuration/restore" && req.method === "POST")
      return response(res, 200, await configuration.restore(onlyKeys(await body(req), "id", "confirm", "paidConsent")));
    if (p === "/api/inference/engine" && req.method === "GET") return response(res, 200, await engine());
    if (p === "/api/inference/measure" && req.method === "POST") {
      await inference.measure(onlyKeys(await body(req), "confirm"));
      return response(res, 200, await engine());
    }
    if (p === "/api/components/approve" && req.method === "POST")
      return response(res, 200, await components.approve(onlyKeys(await body(req), "id", "digest", "confirm")));
    if (p === "/api/components/revoke" && req.method === "POST")
      return response(res, 200, await components.revoke(onlyKeys(await body(req), "id", "confirm")));
    if (p === "/api/inference/config" && req.method === "POST") {
      if (agents.busy()) fail("Attends la fin du cycle.", 409);
      const result = inference.configure(onlyKeys(await body(req), ...ENGINE_KEYS));
      set("hardwarePreset", "custom");
      if (result.settings.mode !== "rules" && agents.settings().cloudReview) agents.configure({ cloudReview: false });
      return response(res, 200, result);
    }
    if (p === "/api/inference/models" && req.method === "POST") {
      // Le corps est validé avant tout appel à Ollama.
      if (Object.keys(await body(req)).length) fail("Aucun paramètre attendu.");
      return response(res, 200, { models: await inference.models() });
    }
  };
}
