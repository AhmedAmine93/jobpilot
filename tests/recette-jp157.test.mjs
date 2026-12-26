// Recette JP-157 : refus d'outils, schémas fermés, aucun accès système et aucun acte sur sortie malformée.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { activityRepository } from "../lib/activity.mjs";
import { CONTRACTS, agentContext } from "../lib/agent-contracts.mjs";
import { taskQueue } from "../lib/task-queue.mjs";

test("JP-157 : aucun outil système exposé aux agents, aucun module système dans les contrats", () => {
  const system = ["exec", "spawn", "shell", "readFile", "writeFile", "fetch", "eval", "require", "import"];
  for (const role of Object.keys(CONTRACTS)) {
    const context = agentContext(role, Object.fromEntries(system.map((name) => [name, () => assert.fail(name)])));
    assert.deepEqual(context.capabilities, [], role);
    for (const name of system) assert.throws(() => context.call(name), { status: 403 });
  }
  for (const file of ["agent-contracts.mjs", "agent-scope.mjs"]) {
    const source = fs.readFileSync(new URL("../lib/" + file, import.meta.url), "utf8");
    assert.doesNotMatch(source, /node:(fs|child_process|net|http|https|vm)|\bfetch\(|\beval\(/, file);
  }
});

test("JP-157 : une sortie hors schéma ne produit ni succès, ni résultat, ni notification", async () => {
  const good = { id: "run-1", kind: "cv", status: "terminé", result: {} };
  const malformed = [
    null,
    "texte libre",
    { ...good, kind: "mail" },
    { ...good, status: "envoyé" },
    { ...good, result: [] },
    { ...good, id: "" },
  ];
  for (const output of malformed) {
    const db = new DatabaseSync(":memory:");
    const activity = activityRepository(db);
    const queue = taskQueue(db, { activity, run: async () => output });
    const executed = await queue.execute(queue.enqueue("cv").task.id);
    assert.equal(executed.result, undefined);
    assert.equal(executed.task.state, "failed");
    assert.equal(db.prepare("SELECT result FROM career_tasks").get().result, null);
    const types = activity.list({}).events.map((e) => e.event_type);
    assert.ok(!types.includes("task.completed"));
    db.close();
  }
  const db = new DatabaseSync(":memory:");
  const queue = taskQueue(db, { run: async () => good });
  assert.throws(() => queue.enqueue("cv", { commande: "envoyer" }), { status: 400 });
  assert.throws(() => queue.enqueue("shell"), { status: 400 });
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM career_tasks").get().n, 0);
  assert.equal((await queue.execute(queue.enqueue("cv").task.id)).task.state, "succeeded");
});
