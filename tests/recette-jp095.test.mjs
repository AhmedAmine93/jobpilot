// Recette JP-095 : un profil modifié rend les analyses obsolètes et impose de revalider les actes.
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { taskQueue } from "../lib/task-queue.mjs";
import { fingerprint } from "../lib/agents.mjs";
import { accounts, dossiers } from "./helpers/send.mjs";

test("JP-095 dossier : obsolète, envoi et dépôt bloqués jusqu'à une nouvelle validation", async () => {
  const f = dossiers();
  const d = f.approved();
  const a = f.repo.prepareSend(d.id, { ...f.expected(d), confirm: true });
  const approval = { authorizationId: a.authorizationId, digest: a.digest, confirm: true };
  f.profile.version = 2;
  assert.equal(f.repo.detail(d.id).stale, true);
  assert.equal(f.repo.detail(d.id).canSend, false);
  await assert.rejects(f.repo.execute(d.id, approval), /changé/);
  assert.throws(() => f.repo.prepareSend(d.id, { ...f.expected(d), confirm: true }), /changé/);
  const fresh = f.repo.regenerate(d.id, { ...f.expected(d), confirm: true });
  assert.equal(fresh.stale, false);
  assert.equal(fresh.state, "draft");
  await assert.rejects(f.repo.execute(d.id, approval));
  assert.equal(f.repo.history(d.id, 1).snapshot.profile.version, 1);
  assert.equal(f.calls.length, 0);
});

test("JP-095 analyses et tâches : empreinte renouvelée, tâche en attente interrompue", async () => {
  const job = { id: "j1", title: "DBA", description: "SQL" };
  const profile = { id: "p1", cv: "CV fictif SQL", version: 1 };
  assert.notEqual(fingerprint(job, profile), fingerprint(job, { ...profile, version: 2 }));
  const db = new DatabaseSync(":memory:");
  let version = 1;
  const scope = () => ({ profileId: "p1", version });
  const queue = taskQueue(db, { snapshot: scope, current: scope, run: async () => assert.fail("exécutée") });
  const { id } = queue.enqueue("cv").task;
  version = 2;
  assert.equal(await queue.execute(id), null);
  assert.equal(queue.status().tasks[0].state, "interrupted");
  assert.equal(queue.status().tasks[0].error_code, "profile_changed");
  assert.throws(() => queue.retry(id, true), /profil a changé/);
});

test("JP-095 compte mail : une approbation préparée avant le changement est refusée", async () => {
  const f = accounts();
  const intent = f.repo.prepare("p1", f.id, f.message);
  f.profile.version = 2;
  await assert.rejects(f.repo.execute("p1", f.id, intent.id, { digest: intent.digest, confirm: true }), /périmée/);
  assert.equal(f.calls.length, 0);
});
