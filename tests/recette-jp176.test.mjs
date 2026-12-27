// Recette JP-176 : file distribuée, pannes et baux.
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { activityRepository } from "../lib/activity.mjs";
import { distributedWorkers, workerComputation } from "../lib/distributed-workers.mjs";

function setup() {
  const db = new DatabaseSync(":memory:");
  const activity = activityRepository(db);
  const profile = { id: "p1", version: 1, cv: "SQL Oracle", candidate: {} };
  const jobs = new Map(
    Array.from({ length: 40 }, (_, i) => ["j" + i, { id: "j" + i, title: "DBA", description: "SQL Terraform " + i }]),
  );
  let time = Date.parse("2026-12-20T10:00:00Z"),
    halted = false;
  const options = {
    profiles: { requireProfile: () => profile },
    jobById: (id) => jobs.get(id),
    seal: (v) => JSON.stringify(v),
    unseal: (v) => JSON.parse(v),
    activity,
    clock: () => time,
    halted: () => halted,
  };
  let queue = distributedWorkers(db, options);
  const enroll = () => queue.enroll("p1", { confirm: true, label: "Worker fictif" });
  const enqueue = (id) => queue.enqueue("p1", { confirm: true, jobId: id, expectedVersion: profile.version });
  return {
    db,
    activity,
    profile,
    jobs,
    enroll,
    enqueue,
    queue: () => queue,
    restart: () => (queue = distributedWorkers(db, options)),
    tick: (ms) => (time += ms),
    halt: (value) => (halted = value),
    state: (id) => db.prepare("SELECT state,attempt FROM distributed_tasks WHERE id=?").get(id),
    notifications: () => activity.list({ eventType: "offer.analyzed" }).events.length,
  };
}
const done = (task) => ({ id: task.id, lease: task.lease, result: workerComputation(task.role, task.input) });

test("JP-176 : claim perdu, redémarrage, complete perdu et rejeu : une seule écriture et notification", () => {
  const f = setup();
  const worker = f.enroll();
  const { id } = f.enqueue("j0");
  assert.equal(f.enqueue("j0").duplicate, true);
  const lost = f.queue().claim(worker.token).task;
  assert.throws(() => f.queue().claim(worker.token), { status: 409 });
  f.restart();
  f.tick(60_001);
  const task = f.queue().claim(worker.token).task;
  assert.equal(task.id, id);
  assert.throws(() => f.queue().complete(worker.token, done(lost)), { status: 409 });
  assert.equal(f.queue().complete(worker.token, done(task)).state, "done");
  f.restart();
  assert.equal(f.queue().complete(worker.token, done(task)).duplicate, true);
  assert.throws(
    () => f.queue().complete(worker.token, { ...done(task), result: { matched: [], gaps: [], coverage: 0 } }),
    { status: 422 },
  );
  assert.equal(f.notifications(), 1);
  assert.equal(f.state(id).state, "done");
  f.db.close();
});

test("JP-122 : arrêt d'urgence ou pause : un autre PC ne reçoit plus rien, et la tâche attend", () => {
  const f = setup();
  const worker = f.enroll();
  const { id } = f.enqueue("j0");
  f.halt(true);
  assert.deepEqual(f.queue().claim(worker.token), { task: null });
  assert.deepEqual({ ...f.state(id) }, { state: "queued", attempt: 0 });
  f.halt(false);
  assert.equal(f.queue().claim(worker.token).task.id, id);
  f.db.close();
});

test("JP-176 : reprise bornée à trois baux, puis échec", () => {
  const f = setup();
  const worker = f.enroll();
  const { id } = f.enqueue("j0");
  for (let attempt = 1; attempt <= 3; attempt++) {
    assert.equal(f.queue().claim(worker.token).task.id, id);
    f.tick(60_001);
  }
  assert.equal(f.queue().claim(worker.token).task, null);
  assert.deepEqual({ ...f.state(id) }, { state: "failed", attempt: 3 });
  assert.equal(f.notifications(), 0);
  f.db.close();
});

test("JP-176 : révocation, expiration du worker, résultat obsolète et quota plein", () => {
  const f = setup();
  const worker = f.enroll();
  const { id } = f.enqueue("j0");
  const task = f.queue().claim(worker.token).task;
  f.queue().revoke("p1", worker.id, { confirm: true });
  assert.equal(f.state(id).state, "queued");
  assert.throws(() => f.queue().complete(worker.token, done(task)), { status: 401 });
  assert.throws(() => f.queue().claim(worker.token), { status: 401 });

  const second = f.enroll();
  const current = f.queue().claim(second.token).task;
  f.jobs.get("j0").description = "Offre modifiée après le claim";
  assert.equal(f.queue().complete(second.token, done(current)).state, "stale");
  assert.equal(f.notifications(), 0);

  for (let i = 1; i <= 30; i++) f.enqueue("j" + i);
  assert.throws(() => f.enqueue("j31"), /pleine/);
  f.tick(24 * 3600_000 + 1);
  assert.throws(() => f.queue().claim(second.token), { status: 401 });
  f.db.close();
});
