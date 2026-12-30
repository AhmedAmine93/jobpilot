// CR15-01 à 03 : un arrêt demandé tient, même si l'outil finit normalement, si le PC se coupe ou si le profil est en pause.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { Deferred, NeedsUser } from "../lib/deferral.mjs";
import { taskQueue } from "../lib/task-queue.mjs";
import { workspace } from "./helpers/server.mjs";
import { bench, twoProfiles } from "./helpers/temoins.mjs";

const SCOPE = { profileId: "camille", version: 1 };
const finished = (role) => ({ id: "passage", kind: role, status: "terminé", result: {} });
/** Une file dont l'essai décide quand et comment l'outil se termine. */
function held(more = {}) {
  const db = more.db ?? new DatabaseSync(":memory:"),
    relayed = [];
  let settle;
  const q = taskQueue(db, {
    snapshot: () => SCOPE,
    current: () => SCOPE,
    run: () => new Promise((resolve, reject) => (settle = { resolve, reject })),
    onFinished: (t) => relayed.push(t.role),
    ...more,
  });
  return { db, q, relayed, end: () => settle };
}

test("Arrêt demandé, l'outil finit normalement : jamais « terminée », et rien n'enchaîne derrière", async () => {
  const stops = {
    "à la main": [(q, id) => q.cancel(id, "camille"), "canceled", "stopped"],
    "arrêt d'urgence": [(q) => q.stopAll("emergency"), "canceled", "emergency"],
    "deux fois": [(q, id) => (q.cancel(id, "camille"), q.cancel(id, "camille")), "canceled", "stopped"],
  };
  for (const [name, [stop, state, code]] of Object.entries(stops)) {
    const { db, q, relayed, end } = held(),
      { id } = q.enqueue("analyst", {}, "team", { teamId: "e" }).task;
    const running = q.execute(id);
    stop(q, id);
    end().resolve(finished("analyst"));
    const { task } = await running;
    assert.deepEqual([task.state, task.error_code], [state, code], name);
    assert.deepEqual(relayed, [], name + " : aucun relais vers les agents suivants");
    assert.match(task.view.reason, /déjà fini/, "on ne prétend pas avoir effacé ce qui était fait");
    assert.equal(q.status().counts.succeeded ?? 0, 0);
    db.close();
  }
});

test("Durée dépassée ou profil changé : un résultat rendu trop tard ne compte pas comme réussi", async () => {
  const slow = held({ limit: () => 0.02 }),
    late = slow.q.enqueue("analyst").task;
  const first = slow.q.execute(late.id);
  await new Promise((r) => setTimeout(r, 60));
  slow.end().resolve(finished("analyst"));
  assert.deepEqual([(await first).task.state, (await first).task.error_code], ["failed", "timeout"]);
  let now = SCOPE;
  const moved = held({ current: () => now }),
    other = moved.q.enqueue("analyst").task,
    second = moved.q.execute(other.id);
  now = { profileId: "autre", version: 1 };
  moved.end().resolve(finished("analyst"));
  assert.deepEqual([(await second).task.state, (await second).task.error_code], ["interrupted", "profile_changed"]);
  for (const x of [slow, moved]) x.db.close();
});

test("Arrêt demandé, puis l'outil demande un report ou une action : la tâche reste annulée", async () => {
  for (const e of [
    new Deferred("quota", { until: Date.now() + 60000 }),
    new NeedsUser("clé refusée"),
    Error("panne quelconque"),
  ]) {
    const { db, q, end } = held(),
      { id } = q.enqueue("analyst", {}, "scheduled").task,
      running = q.execute(id);
    q.cancel(id, "camille");
    end().reject(e);
    assert.equal((await running).task.state, "canceled", e.message);
    assert.equal(q.status().counts.queued ?? 0, 0);
    db.close();
  }
});

/** La base telle qu'elle est sur le disque à l'instant donné : ce qu'un démarrage retrouve après une coupure. */
function cut(db) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "jp-coupure-")), "base.sqlite");
  db.exec("VACUUM INTO '" + file.replaceAll("'", "''") + "'");
  return { copy: new DatabaseSync(file), clean: () => fs.rmSync(path.dirname(file), { recursive: true, force: true }) };
}
test("Coupure après une demande d'arrêt : rien ne repart, quel que soit le déclencheur", async () => {
  for (const trigger of ["team", "scheduled", "relay", "manual", "retry"])
    for (const asked of [true, false]) {
      const { db, q, end } = held({ clock: () => new Date(Date.now() + (trigger === "retry" ? 120000 : 0)) });
      const { id } = q.enqueue("analyst", {}, trigger, { teamId: "e", notBefore: new Date(0).toISOString() }).task,
        after = q.enqueue("cv", {}, "team", {
          teamId: "e",
          dependsOn: [id],
          notBefore: new Date(0).toISOString(),
        }).task;
      const running = q.execute(id);
      if (asked) q.cancel(id, "camille");
      const { copy, clean } = cut(db),
        calls = [],
        back = taskQueue(copy, {
          snapshot: () => SCOPE,
          current: () => SCOPE,
          run: async (role) => (calls.push(role), finished(role)),
        });
      const same = back.team("e").filter((t) => t.role === "analyst"),
        resumed = same.filter((t) => t.state === "queued");
      if (asked) {
        assert.deepEqual(
          same.map((t) => [t.state, t.error_code]),
          [["canceled", "stopped"]],
          trigger,
        );
        assert.match(same[0].view.reason, /ne repart pas/);
        await back.execute();
        assert.deepEqual(calls, ["cv"], trigger + " : ce qui l'attendait n'est pas bloqué pour toujours");
      } else
        assert.equal(resumed.length, ["team", "scheduled", "relay"].includes(trigger) ? 1 : 0, "témoin : " + trigger);
      assert.ok(back.team("e").some((t) => t.id === after.id));
      end().resolve(finished("analyst"));
      await running;
      copy.close();
      clean();
      db.close();
    }
});

test("Profil en pause : aucun chemin d'exécution ne passe, et l'autre profil continue", async () => {
  let who = SCOPE;
  const db = new DatabaseSync(":memory:"),
    ran = [];
  const q = taskQueue(db, {
    snapshot: () => who,
    current: () => who,
    run: async (role) => (ran.push(who.profileId + ":" + role), finished(role)),
  });
  const { id } = q.enqueue("analyst").task;
  q.setProfilePaused("camille", true);
  assert.equal(await q.execute(id), null, "tâche désignée par son identifiant");
  assert.equal(await q.execute(), null, "tâche suivante");
  assert.equal(q.pump(), 0, "réveil de la file");
  await assert.rejects(q.runNow("skills"), { status: 409 });
  assert.deepEqual(ran, []);
  assert.equal(
    q.status("camille").tasks.find((t) => t.id === id).state,
    "queued",
    "elle attend, elle n'est pas perdue",
  );
  who = { profileId: "sacha", version: 1 };
  await q.runNow("skills");
  assert.deepEqual(ran, ["sacha:skills"]);
  who = SCOPE;
  q.setProfilePaused("camille", false);
  assert.equal((await q.execute(id)).task.state, "succeeded");
  db.close();
});

test(
  "Vrai serveur coupé net juste après « Arrêter l'équipe » : au redémarrage, rien ne repart",
  { timeout: 120000 },
  async (t) => {
    const b = bench(t);
    // Le service n'entend même pas la demande d'arrêt : la tâche est encore ouverte quand le serveur meurt.
    b.set({ sourd: ["api.openai.com"] });
    const { start } = workspace(t, "jp-arret-coupe-"),
      s = await twoProfiles(t, b, {}, start);
    await s.ok("POST", "/api/agents/config", {
      auto: false,
      intervalHours: 24,
      maxDrafts: 5,
      minScore: 20,
      cloudReview: true,
      cloudDailyLimit: 3,
      cloudConsent: true,
    });
    await s.ok("POST", "/api/team/start", { confirm: true });
    const until = async (check, what) => {
      for (let i = 0; i < 600; i++) {
        if (await check()) return;
        await new Promise((r) => setTimeout(r, 50));
      }
      throw Error("Jamais arrivé : " + what);
    };
    await until(() => b.requests().some((r) => r.service === "api.openai.com"), "un agent attend le service");
    await s.ok("POST", "/api/team/stop", { confirm: true, cancel: true });
    const { tasks } = await s.ok("GET", "/api/queue"),
      open = tasks.filter((x) => x.state === "running");
    assert.ok(
      open.some((x) => x.stop_requested_at),
      "l'arrêt est demandé, pas encore confirmé",
    );
    await s.server.kill();
    const sent = b.requests().length;
    b.set({});
    const again = await start(b.env);
    await new Promise((r) => setTimeout(r, 2500));
    const after = (await again.call("GET", "/api/queue")).data.tasks;
    for (const { id } of open) assert.equal(after.find((x) => x.id === id).state, "canceled");
    assert.deepEqual(
      after.filter((x) => ["queued", "running"].includes(x.state)),
      [],
      "aucune tâche recréée",
    );
    assert.equal(after.length, tasks.length);
    assert.equal(b.requests().length, sent, "aucune nouvelle demande au service");
  },
);
