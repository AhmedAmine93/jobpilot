// Recette JP-058 : redémarrage en cours de tâche, sans perte ni double exécution.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { taskQueue } from "../lib/task-queue.mjs";

test("JP-058 : états conservés au redémarrage, reprise unique et différée, annulation", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-queue-"));
  const file = path.join(dir, "queue.sqlite");
  let time = Date.parse("2026-12-21T10:00:00Z");
  let runs = 0;
  const open = (run) => {
    const db = new DatabaseSync(file);
    return { db, queue: taskQueue(db, { run, clock: () => new Date(time) }) };
  };
  const first = open(() => {
    runs++;
    return new Promise(() => {});
  });
  const running = first.queue.enqueue("mail").task.id;
  const waiting = first.queue.enqueue("skills").task.id;
  void first.queue.execute(running);
  const second = open(async (role) => {
    runs++;
    return { id: "run-" + runs, kind: role, status: "terminé", result: {} };
  });
  t.after(() => {
    first.db.close();
    second.db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const states = () => Object.fromEntries(second.queue.status().tasks.map((x) => [x.id, x.state]));
  assert.deepEqual(states(), { [running]: "interrupted", [waiting]: "queued" });
  assert.equal(await second.queue.execute(running), null);
  assert.equal(runs, 1);
  assert.equal((await second.queue.execute(waiting)).task.state, "succeeded");
  assert.throws(() => second.queue.retry(running), /Confirme/);
  const retry = second.queue.retry(running, true).task.id;
  assert.throws(() => second.queue.retry(running, true), /déjà été créée/);
  assert.equal(await second.queue.execute(), null);
  time += 60000;
  assert.equal((await second.queue.execute()).task.id, retry);
  assert.equal(await second.queue.execute(), null);
  assert.equal(runs, 3);
  const canceled = second.queue.enqueue("cv").task.id;
  assert.equal(second.queue.cancel(canceled).state, "canceled");
  assert.equal(await second.queue.execute(canceled), null);
  assert.equal(second.queue.status().tasks.length, 4);
});
