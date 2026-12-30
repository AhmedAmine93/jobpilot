// Lots 01 et 02 : 22 agents pilotés ensemble, et une source en pause qui n'arrête qu'elle.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { startServer } from "./helpers/server.mjs";

const CV =
  "Camille Test\nTechnicienne support applicatif, 2023-2025\nDiagnostic SQL et suivi des tickets ITIL sous Linux.\n" +
  "Administration Linux et requêtes SQL quotidiennes en production.";
const preload = pathToFileURL(path.resolve("tests/fixtures/sources-pilotees.mjs")).href;

/** Serveur avec Greenhouse et Lever simulés, un CV et une recherche « support ». */
async function withProviders(plan, work, more = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-fournisseurs-")),
    file = path.join(dir, "plan.json"),
    say = (next) => fs.writeFileSync(file, JSON.stringify(next)),
    env = { JP_FOURNISSEURS: file, NODE_OPTIONS: "--import=" + preload, ...more };
  say(plan);
  const s = await startServer(env);
  try {
    const { profile } = (await s.call("GET", "/api/bootstrap")).data;
    const named = await s.call("PATCH", "/api/profile", {
      body: { id: profile.id, expectedVersion: profile.version, name: "Camille Test", cv: CV },
    });
    assert.equal(named.status, 200, JSON.stringify(named.data));
    const sources = await s.call("POST", "/api/watch/boards", {
      body: { boards: "greenhouse:fictive:Société Alpha\nlever:fictive:Société Bêta" },
    });
    assert.equal(sources.status, 200, JSON.stringify(sources.data));
    const saved = await s.call("POST", "/api/watch/config", {
      body: { keywords: "support", location: "France", days: 30 },
    });
    assert.equal(saved.status, 200, JSON.stringify(saved.data));
    const calls = () =>
      fs.existsSync(file + ".appels")
        ? fs
            .readFileSync(file + ".appels", "utf8")
            .trim()
            .split("\n")
        : [];
    return await work({ s, say, calls, dir, env, preset: saved.data.id });
  } finally {
    await s.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const until = async (check, ms = 20000) => {
  const end = Date.now() + ms;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) throw Error("Délai dépassé : " + check);
    await new Promise((r) => setTimeout(r, 150));
  }
};
const hunters = async (s) => (await s.call("GET", "/api/queue")).data.tasks.filter((t) => t.role === "hunter");
const enqueue = (s, preset) =>
  s.call("POST", "/api/queue/tasks", { body: { agent: "hunter", presetId: preset, confirm: true } });

test(
  "Anomalie du 29/12 : quota atteint, la recherche est reportée avec son heure, sa source et sa raison",
  { timeout: 60000 },
  () =>
    withProviders(
      { greenhouse: { status: 429, retryAfter: 1800 }, lever: { status: 429, retryAfter: 3600 } },
      async ({ s, preset }) => {
        await enqueue(s, preset);
        const task = await until(async () =>
          (await hunters(s)).find((t) => !["queued", "running"].includes(t.view?.state ?? t.state)),
        );
        assert.equal(task.view?.state, "deferred", "état affiché : " + (task.view?.state ?? task.state));
        assert.equal(task.view.label, "Reportée");
        assert.match(task.view.source, /greenhouse · Société Alpha/);
        assert.match(task.view.reason, /429/);
        const wait = (Date.parse(task.view.resumeAt) - Date.now()) / 60000;
        assert.ok(wait > 25 && wait <= 31, "reprise dans " + wait + " min");
        assert.equal(task.attempt, 1, "aucune tentative consommée");
        const { pauses } = (await s.call("GET", "/api/bootstrap")).data.watch;
        assert.deepEqual(
          pauses.map((p) => [p.provider, p.kind]),
          [
            ["greenhouse", "quota"],
            ["lever", "quota"],
          ],
        );
      },
    ),
);

test(
  "Une source en pause : l'autre travaille, la première est redemandée seule à l'heure dite",
  { timeout: 60000 },
  () =>
    withProviders(
      { greenhouse: { status: 429, retryAfter: 1800 }, lever: { titles: ["Support applicatif N2"] } },
      async ({ s, preset, calls }) => {
        await enqueue(s, preset);
        const [done, later] = await until(async () => {
          const all = await hunters(s);
          const ok = all.find((t) => t.state === "succeeded"),
            next = all.find((t) => t.view.state === "deferred");
          return ok && next && [ok, next];
        });
        assert.equal(done.view.state, "partial");
        assert.deepEqual(later.input.sources, ["greenhouse"], "seule la source en pause est redemandée");
        assert.match(later.view.source, /Société Alpha/);
        assert.equal((await s.call("GET", "/api/bootstrap")).data.jobs.length, 1);
        assert.equal(calls().filter((c) => c.includes("greenhouse")).length, 1);
      },
    ),
);

test(
  "Pause et report survivent à un redémarrage, puis la recherche repart seule et aboutit",
  { timeout: 90000 },
  async () => {
    const data = fs.mkdtempSync(path.join(os.tmpdir(), "jp-reprise-"));
    try {
      await withProviders(
        { greenhouse: { status: 429, retryAfter: 1800 }, lever: { status: 429, retryAfter: 1800 } },
        async ({ s, preset }) => {
          await enqueue(s, preset);
          await until(async () => (await hunters(s)).find((t) => t.view.state === "deferred"));
        },
        { JOBPILOT_DATA: data, JOBPILOT_ENCRYPT: "0" },
      );
      // L'heure de reprise passe, sans attendre une demi-heure : seules les deux dates changent.
      const file = path.join(data, "jobpilot.sqlite"),
        clear = fs.existsSync(file);
      if (clear) {
        const db = new DatabaseSync(file);
        const before = db.prepare("SELECT COUNT(*) AS n FROM provider_pauses").get().n;
        assert.equal(before, 2, "pauses gardées en base");
        db.prepare("UPDATE provider_pauses SET until=0").run();
        db.prepare("UPDATE career_tasks SET not_before=? WHERE role='hunter'").run(new Date(0).toISOString());
        db.close();
      }
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-plan-")),
        plan = path.join(dir, "plan.json");
      fs.writeFileSync(
        plan,
        JSON.stringify({ greenhouse: { titles: ["Support SQL"] }, lever: { titles: ["Support Linux"] } }),
      );
      const s = await startServer({ JOBPILOT_DATA: data, JP_FOURNISSEURS: plan, NODE_OPTIONS: "--import=" + preload });
      try {
        const expected = clear ? "done" : "deferred";
        const task = await until(async () => (await hunters(s)).find((t) => t.view.state === expected));
        if (clear) assert.equal(task.attempt, 1, "la même tâche, sans tentative perdue");
      } finally {
        await s.stop();
        fs.rmSync(dir, { recursive: true, force: true });
      }
    } finally {
      fs.rmSync(data, { recursive: true, force: true });
    }
  },
);

test(
  "Clé ou accès refusé : la tâche attend le candidat, avec l'action à faire, et ne se relance pas seule",
  { timeout: 60000 },
  () =>
    withProviders({ greenhouse: { status: 403 }, lever: { status: 401 } }, async ({ s, preset }) => {
      await enqueue(s, preset);
      const task = await until(async () => (await hunters(s)).find((t) => t.view.state === "waiting"));
      assert.equal(task.view.label, "En attente de toi");
      assert.match(task.view.action, /Veille/);
      assert.equal(task.view.resumeAt, null);
      const again = await s.call("POST", "/api/queue/tasks/" + task.id + "/retry", { body: { confirm: true } });
      assert.equal(again.status, 202, JSON.stringify(again.data));
    }),
);

test(
  "Démarrage collectif : 22 agents suivis, chacun fait son travail dans l'ordre, sans aucun envoi",
  { timeout: 120000 },
  () =>
    withProviders(
      {
        greenhouse: { titles: ["Support applicatif SQL", "Support Linux ITIL"] },
        lever: { titles: ["Support production"] },
      },
      async ({ s }) => {
        const before = (await s.call("GET", "/api/team")).data;
        assert.equal(before.agents.length, 22);
        assert.equal(new Set(before.agents.map((a) => a.role)).size, 22);
        assert.equal(before.active, false);
        assert.equal((await s.call("POST", "/api/team/start", { body: {} })).status, 400, "accord explicite requis");
        const started = await s.call("POST", "/api/team/start", { body: { confirm: true } });
        assert.equal(started.status, 202, JSON.stringify(started.data));
        const run = await until(async () => {
          const [last] = (await s.call("GET", "/api/team")).data.runs.slice(-1);
          return last?.finishedAt && last;
        }, 90000);
        assert.equal(run.failed, 0, JSON.stringify(run.tasks.filter((t) => t.view.state !== "done")));
        assert.deepEqual(
          [...run.roles, ...run.absent.map((a) => a.role)].sort(),
          before.agents.map((a) => a.role).sort(),
          "aucun agent n'est oublié en silence",
        );
        assert.deepEqual(
          run.absent.map((a) => a.role),
          ["calendar"],
          JSON.stringify(run.absent),
        );
        const at = (role, key) => run.tasks.find((t) => t.role === role)[key];
        for (const [first, then] of [
          ["daily", "hunter"],
          ["hunter", "antifraud"],
          ["antifraud", "analyst"],
          ["analyst", "predictive"],
          ["predictive", "cv"],
          ["cv", "application"],
          ["application", "quality"],
          ["quality", "reporting"],
        ])
          assert.ok(at(first, "finishedAt") <= at(then, "startedAt"), first + " avant " + then);
        const dossiers = (await s.call("GET", "/api/applications")).data.dossiers;
        assert.ok(dossiers.length >= 1, "dossiers préparés");
        assert.ok(
          dossiers.every((d) => d.state === "draft"),
          "tous attendent le candidat",
        );
        const view = (await s.call("GET", "/api/team")).data;
        assert.equal(view.active, true);
        assert.ok(
          view.agents.filter((a) => a.enabled && a.ready).every((a) => a.nextAt),
          "chaque agent a son prochain passage",
        );
        // Second passage immédiat : rien à refaire en double.
        const again = await s.call("POST", "/api/team/agents/cv/run", { body: { confirm: true } });
        assert.equal(again.status, 202);
        await until(
          async () => (await s.call("GET", "/api/team")).data.agents.find((a) => a.role === "cv").task.state === "done",
        );
        assert.equal((await s.call("GET", "/api/applications")).data.dossiers.length, dossiers.length);
      },
    ),
);

test(
  "Chaque agent démarre seul, se règle et se suspend ; un agent non prêt dit ce qui lui manque",
  { timeout: 120000 },
  () =>
    withProviders({ greenhouse: { titles: ["Support SQL"] }, lever: { titles: [] } }, async ({ s }) => {
      const { agents } = (await s.call("GET", "/api/team")).data;
      for (const { role, ready } of agents) {
        const r = await s.call("POST", "/api/team/agents/" + role + "/run", { body: { confirm: true } });
        assert.equal(r.status, ready ? 202 : 409, role + " " + JSON.stringify(r.data));
        if (!ready) assert.match(r.data.error, /agenda/i);
        else
          await until(async () => {
            const { task } = (await s.call("GET", "/api/team")).data.agents.find((a) => a.role === role);
            assert.notEqual(task?.state, "failed", role + " " + JSON.stringify(task));
            return ["done", "partial"].includes(task?.state);
          });
      }
      const set = (role, body) => s.call("PATCH", "/api/team/agents/" + role, { body });
      assert.equal((await set("hunter", { everyMinutes: 5 })).status, 400, "pas sous la limite de l'agent");
      assert.equal((await set("hunter", { everyMinutes: 180 })).status, 200);
      const off = await set("negotiation", { enabled: false });
      assert.equal(off.data.agents.find((a) => a.role === "negotiation").enabled, false);
      const started = await s.call("POST", "/api/team/start", { body: { confirm: true } });
      assert.ok(!started.data.run.roles.includes("negotiation"), "suspendu : il ne part pas");
      const stopped = await s.call("POST", "/api/team/stop", { body: { confirm: true, cancel: true } });
      assert.equal(stopped.data.active, false);
      assert.ok(stopped.data.agents.every((a) => a.nextAt === null));
    }),
);

// --- Règles de la file, sans serveur ---
const { taskQueue } = await import("../lib/task-queue.mjs");
const { providerPauses } = await import("../lib/provider-pauses.mjs");
const { order, TEAM, together } = await import("../lib/team.mjs");
const { Deferred, retryAfter } = await import("../lib/deferral.mjs");
const { searchSources } = await import("../lib/sources.mjs");
const { egressGuard } = await import("../lib/limits.mjs");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const done = (role) => ({ id: "run-" + role, kind: role, status: "terminé", result: {} });

test("Deux agents de voies différentes avancent ensemble, deux de la même voie l'un après l'autre", async () => {
  const db = new DatabaseSync(":memory:"),
    now = new Set(),
    seen = [];
  const run = async (role) => {
    now.add(role);
    seen.push([...now].sort().join("+"));
    await wait(40);
    now.delete(role);
    return done(role);
  };
  const q = taskQueue(db, { run, capacity: () => 4, compatible: together });
  for (const role of ["hunter", "analyst", "cv", "mail"]) q.enqueue(role, role === "hunter" ? { presetId: "p" } : {});
  q.pump();
  while (Object.keys(q.status().counts).some((s) => ["queued", "running"].includes(s))) await wait(10);
  assert.ok(
    seen.some((s) => s.includes("hunter") && s.includes("analyst")),
    seen.join(" | "),
  );
  assert.ok(!seen.some((s) => s.includes("analyst") && s.includes("cv")), "analyse et CV partagent le calcul");
  db.close();
});

test("Coupure en plein passage : la tâche d'équipe est refaite, celles qui l'attendaient l'attendent toujours", async () => {
  const db = new DatabaseSync(":memory:"),
    calls = [];
  const deps = { run: async (role) => (calls.push(role), done(role)), capacity: () => 2, compatible: together };
  let q = taskQueue(db, deps);
  const first = q.enqueue("analyst", {}, "team", { teamId: "t" }).task,
    then = q.enqueue("cv", {}, "team", { teamId: "t", dependsOn: [first.id] }).task,
    manual = q.enqueue("skills").task;
  db.prepare("UPDATE career_tasks SET state='running' WHERE id IN (?,?)").run(first.id, manual.id);
  q = taskQueue(db, deps);
  const again = q.team("t").find((t) => t.parent_id === first.id);
  assert.equal(again.attempt, 2);
  assert.deepEqual(q.team("t").find((t) => t.id === then.id).depends_on, [again.id]);
  assert.equal(
    q.status().tasks.filter((t) => t.role === "skills").length,
    1,
    "lancée à la main : elle attend ta décision",
  );
  q.pump();
  while (q.status().counts.queued) await wait(5);
  await wait(10);
  assert.deepEqual(calls, ["analyst", "cv"]);
  db.close();
});

test("Une dépendance reportée ne retient pas les suivants", async () => {
  const db = new DatabaseSync(":memory:"),
    calls = [];
  const run = async (role) => {
    if (role === "hunter") throw new Deferred("quota", { until: Date.now() + 3600000, source: "France Travail" });
    calls.push(role);
    return done(role);
  };
  const q = taskQueue(db, { run, capacity: () => 2, compatible: together });
  const hunt = q.enqueue("hunter", { presetId: "p" }, "team", { teamId: "t" }).task;
  q.enqueue("analyst", {}, "team", { teamId: "t", dependsOn: [hunt.id] });
  q.pump();
  await wait(60);
  assert.deepEqual(calls, ["analyst"]);
  const [task] = q.status().tasks.filter((t) => t.role === "hunter");
  assert.equal(task.view.state, "deferred");
  assert.equal(task.view.source, "France Travail");
  db.close();
});

test("PC trop chargé : l'ordre de l'équipe tient, sans bloquer les suivants pour toujours", async () => {
  // Vu sur le macOS de GitHub : l'agent lourd attendait 30 s, et ceux qui comptaient sur lui partaient avant lui.
  const db = new DatabaseSync(":memory:"),
    calls = [];
  let blocked = true,
    time = Date.now();
  const run = async (role) => (calls.push(role), done(role));
  const q = taskQueue(db, {
    run,
    capacity: () => 2,
    compatible: together,
    clock: () => new Date(time),
    resource: () => ({ blocked, reasons: blocked ? ["Charge CPU élevée"] : [] }),
  });
  const team = () => {
    const first = q.enqueue("cv", {}, "team", { teamId: "t" }).task;
    q.enqueue("quality", {}, "team", { teamId: "t", dependsOn: [first.id] });
  };
  const later = async () => {
    time += 31000;
    q.pump();
    await wait(20);
  };
  team();
  q.pump();
  await wait(20);
  await later();
  assert.deepEqual(calls, [], "le contrôle qualité attend le CV");
  assert.equal(q.status().tasks.find((t) => t.role === "cv").view.source, "Ce PC");
  blocked = false;
  await later();
  await later();
  assert.deepEqual(calls, ["cv", "quality"]);
  blocked = true;
  calls.length = 0;
  team();
  for (let i = 0; i < 30 && !calls.length; i++) await later();
  assert.deepEqual(calls, ["quality"], "après une dizaine de minutes, les agents légers avancent sans lui");
  db.close();
});

test("Limite de JobPilot et quota du service : jamais confondus", async () => {
  const db = new DatabaseSync(":memory:"),
    pauses = providerPauses(db);
  const guard = egressGuard(db, { perDay: () => 0 });
  const boards = [{ provider: "greenhouse", slug: "fictive", company: "Alpha" }];
  const query = { keywords: "support", location: "", days: 14, pages: 1 };
  await assert.rejects(
    searchSources({
      boards,
      query,
      providerPause: pauses,
      fetcher: guard.wrap(async () => Response.json({ jobs: [] })),
    }),
    (e) => e.code === "deferred" && e.kind === "internal" && /Plafond quotidien/.test(e.message),
  );
  assert.deepEqual(pauses.list(), [], "aucune pause mise au compte du fournisseur");
  const at = Date.now();
  assert.equal(retryAfter("120", { now: at }), at + 120000);
  assert.equal(retryAfter("999999999", { now: at }), at + 7 * 86400000, "borné à sept jours");
  assert.equal(retryAfter(null, { now: at, fallbackMs: 60000 }), at + 60000);
  pauses.set("adzuna", at + 5000).set("adzuna", at + 1000);
  assert.equal(pauses.get("adzuna"), at + 5000, "une pause n'est jamais raccourcie");
  assert.equal(pauses.lift("adzuna"), false, "un quota ne se lève pas à la main");
  db.close();
});

test("L'ordre de départ respecte toutes les dépendances des 22 agents", () => {
  const all = order(TEAM.map((a) => a.role));
  assert.equal(all.length, 22);
  for (const { role, after } of TEAM)
    for (const before of after) assert.ok(all.indexOf(before) < all.indexOf(role), before + " → " + role);
});

test("File vide ou en attente : elle se repose, elle ne tourne pas en boucle", async () => {
  const db = new DatabaseSync(":memory:");
  let looks = 0;
  const queue = taskQueue(db, {
    run: async (role) => done(role),
    capacity: () => (looks++, 4),
    compatible: () => true,
  });
  const quiet = async (what) => {
    looks = 0;
    await new Promise((r) => setTimeout(r, 300));
    assert.ok(looks < 5, what + " : " + looks + " passages à vide en 0,3 s");
  };
  queue.pump();
  await quiet("file vide");
  queue.enqueue("analyst", {});
  queue.pump();
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(queue.status().tasks[0].state, "succeeded");
  await quiet("travail fini");
  queue.enqueue("mail", {}, "team", { notBefore: new Date(Date.now() + 60000).toISOString() });
  queue.pump();
  await quiet("tâche prévue plus tard");
  db.close();
});
