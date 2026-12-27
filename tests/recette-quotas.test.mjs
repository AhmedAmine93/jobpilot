// Recette JP-136 : quotas de requêtes, de disque, de réseau, de tâches et d'envois. Données fictives, horloge simulée.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { destination, diskMeter, egressGuard, rateLimiter, sendQuota } from "../lib/limits.mjs";
import { pressure, resourceRepository, resourceSettings } from "../lib/resource-policy.mjs";
import { taskQueue } from "../lib/task-queue.mjs";
import { startServer } from "./helpers/server.mjs";

const quiet = { freeMiB: 8000, load: 0, cores: 4 };

test("JP-136 : cadence, avance épuisée puis reprise au rythme prévu", () => {
  let now = 0;
  const take = rateLimiter({ perMinute: 60, burst: 3, clock: () => now });
  assert.deepEqual([take(), take(), take()], [0, 0, 0]);
  assert.equal(take(), 1, "attente annoncée en secondes");
  now += 1000;
  assert.equal(take(), 0);
  assert.equal(take(), 1);
  now += 3600000;
  assert.deepEqual([take(), take(), take(), take()], [0, 0, 0, 1], "l'inactivité ne s'accumule pas");
});

test("JP-136 : disque presque plein ou données trop lourdes, toutes les tâches attendent sans se perdre", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-disque-"));
  fs.mkdirSync(path.join(dir, "cv"));
  fs.writeFileSync(path.join(dir, "cv", "a.pdf"), Buffer.alloc(3 * 1048576));
  let free = 300,
    now = Date.parse("2026-12-26T10:00:00Z");
  const disk = diskMeter(dir, { clock: () => now, statfs: () => ({ bavail: free, bsize: 1048576 }) });
  assert.deepEqual(disk(), { freeMiB: 300, dataMiB: 3 });
  const policy = resourceSettings({ minFreeDiskMiB: 512 });
  assert.deepEqual(pressure(policy, { ...quiet, disk: disk() }).reasons, ["Espace disque insuffisant"]);
  const heavy = { freeMiB: 90000, dataMiB: 5000 };
  assert.deepEqual(pressure(policy, { ...quiet, disk: heavy }).reasons, ["Dossier de données au-delà de la limite"]);
  // Mesure impossible : signalée inconnue, sans blocage.
  assert.equal(diskMeter("/inexistant-fictif")().freeMiB, null);
  assert.equal(pressure(policy, { ...quiet, disk: { freeMiB: null, dataMiB: null } }).blocked, false);

  const db = new DatabaseSync(":memory:");
  let runs = 0;
  const queue = taskQueue(db, {
    clock: () => new Date(now),
    snapshot: () => ({ profileId: "p1" }),
    current: () => ({ profileId: "p1" }),
    resource: () => pressure(policy, { ...quiet, disk: disk() }),
    run: async () => (runs++, { runId: "r1", status: "terminé" }),
  });
  queue.enqueue("mail");
  assert.equal(await queue.execute(), null);
  const [waiting] = queue.status().tasks;
  assert.deepEqual([waiting.state, waiting.defer_reason, runs], ["queued", "Espace disque insuffisant", 0]);
  free = 9000;
  now += 31000;
  await queue.execute();
  assert.equal(runs, 1, "la tâche reprend dès que la place revient");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("JP-136 : tâches par jour, par profil et par agent ; un agent emballé ne prive pas les autres", () => {
  const db = new DatabaseSync(":memory:");
  let now = Date.parse("2026-12-26T10:00:00Z"),
    profileId = "p1";
  const queue = taskQueue(db, {
    clock: () => new Date(now),
    snapshot: () => ({ profileId }),
    run: async () => ({}),
    perDay: () => 12,
  });
  const push = (role) => queue.cancel(queue.enqueue(role).task.id);
  for (let i = 0; i < 4; i++) push("mail");
  assert.throws(() => push("mail"), { status: 429, message: /cet agent/ });
  for (const role of ["skills", "analyst"]) for (let i = 0; i < 4; i++) push(role);
  assert.throws(() => push("cv"), { status: 429, message: /ce profil/ });
  profileId = "p2";
  push("mail");
  profileId = "p1";
  now += 86400000;
  push("mail");
});

test("JP-136 : appels externes bornés par destination, par jour, en cadence et en simultané", async () => {
  const db = new DatabaseSync(":memory:");
  let now = Date.parse("2026-12-26T10:00:00Z"),
    max = 5,
    active = 0,
    peak = 0;
  const seen = [];
  const make = () =>
    egressGuard(db, { perDay: () => max, concurrency: 2, waiting: 3, perMinute: 100, clock: () => now });
  const guard = make();
  const fetcher = guard.wrap(async (url, options) => {
    seen.push(options);
    peak = Math.max(peak, ++active);
    await new Promise((resolve) => setTimeout(resolve, 5));
    active--;
    return new Response("x".repeat(100), { headers: { "content-length": "100" } });
  });
  const gmail = "https://gmail.googleapis.com/gmail/v1/users/me/messages";
  await Promise.all(Array.from({ length: 5 }, () => fetcher(gmail, { redirect: "follow" })));
  assert.equal(peak, 2);
  assert.ok(
    seen.every((o) => o.redirect === "error" && o.signal),
    "redirection refusée et délai imposés à tous",
  );
  await assert.rejects(fetcher(gmail), { status: 429, message: /Google/ });
  await fetcher("https://graph.microsoft.com/v1.0/me");
  // Le moteur local n'est pas un appel externe.
  for (let i = 0; i < 8; i++) await fetcher("http://127.0.0.1:11434/api/tags");
  const row = (guard, name) => guard.usage().find((r) => r.destination === name);
  assert.deepEqual({ ...row(guard, "Google") }, { destination: "Google", calls: 5, refused: 1, received: 500 });
  guard.flush();
  assert.equal(row(make(), "Google").calls, 5, "le compteur survit à un redémarrage");
  await assert.rejects(make().wrap(fetcher)(gmail), { status: 429 });
  now += 86400000;
  await fetcher(gmail);
  max = 0;
  await assert.rejects(fetcher(gmail), { status: 429 }, "zéro bloque tout appel externe");
  // File d'attente pleine : refus plutôt qu'accumulation.
  max = 100;
  const many = await Promise.allSettled(Array.from({ length: 8 }, () => fetcher(gmail)));
  assert.equal(many.filter((r) => r.status === "rejected").length, 3);
  assert.equal(guard.load().active, 0);
  assert.equal(destination("carrieres.entreprise-fictive.example"), "Autre", "aucun nom de site choisi n'est compté");
});

test("JP-147 : une adresse hors de la liste des services est refusée avant tout appel", async () => {
  const db = new DatabaseSync(":memory:"),
    seen = [];
  const guard = egressGuard(db, { perDay: () => 100 });
  const fetcher = guard.wrap(async (url) => (seen.push(url), new Response("ok")));
  for (const url of [
    "https://exemple-fictif.fr/vol",
    "https://googleapis.com.exemple-fictif.fr/",
    "https://api.openai.com.evil.example/",
    "http://169.254.169.254/latest/meta-data",
    "http://192.168.1.1/",
  ])
    await assert.rejects(fetcher(url), { status: 403, message: /liste des services/ }, url);
  assert.deepEqual(seen, []);
  assert.equal(guard.usage().find((r) => r.destination === "Autre").refused, 5);
  await fetcher("https://boards-api.greenhouse.io/v1/boards/fictif/jobs");
  assert.equal(seen.length, 1);
});

test("JP-136 : une panne réseau ou un refus ne bloque pas les places", async () => {
  const guard = egressGuard(new DatabaseSync(":memory:"), { perDay: () => 100, concurrency: 1 });
  const broken = guard.wrap(async () => {
    throw TypeError("fetch failed");
  });
  for (let i = 0; i < 3; i++) await assert.rejects(broken("https://api.adzuna.com/x"), /fetch failed/);
  assert.deepEqual(guard.load(), { active: 0, waiting: 0 });
});

test("JP-136 : plafond d'envois du jour, tous canaux et par profil, résultat incertain compris", () => {
  const db = new DatabaseSync(":memory:");
  const now = new Date("2026-12-26T15:00:00").getTime(),
    today = new Date(now - 3600000).toISOString(),
    old = new Date(now - 86400000).toISOString();
  const quota = sendQuota(db, { limit: () => 3, clock: () => now });
  assert.equal(quota.count("p1"), 0, "aucune table encore créée");
  db.exec(`CREATE TABLE sends(id TEXT,status TEXT,created TEXT);
    CREATE TABLE career_applications(id TEXT,profile_id TEXT,state TEXT,updated_at TEXT);
    CREATE TABLE mailbox_send_intents(id TEXT,profile_id TEXT,state TEXT,updated TEXT);`);
  db.prepare("INSERT INTO sends VALUES('a','accepté',?)").run(old);
  const dossier = db.prepare("INSERT INTO career_applications VALUES(?,?,?,?)");
  dossier.run("1", "p1", "accepted", today);
  dossier.run("2", "p1", "uncertain", today);
  dossier.run("3", "p1", "recorded", today); // dépôt déclaré par le candidat : pas un envoi de JobPilot
  dossier.run("4", "p2", "accepted", today);
  quota.assertRoom("p1");
  db.prepare("INSERT INTO mailbox_send_intents VALUES('i','p1','sending',?)").run(today);
  assert.equal(quota.count("p1"), 3);
  assert.throws(() => quota.assertRoom("p1"), { status: 429, message: /3 envoi/ });
  quota.assertRoom("p2");
});

test("JP-136 : aucun quota ne s'élargit en silence, et aucun dépassement n'ouvre un appel payant", () => {
  const kept = {};
  const repo = resourceRepository(new DatabaseSync(":memory:"), {
    get: (k, d) => kept[k] ?? d,
    set: (k, v) => (kept[k] = v),
    // La mémoire libre de la machine d'essai ne doit pas décider du résultat.
    measure: (policy) => pressure(policy, quiet),
  });
  for (const wrong of [
    { sendsPerDay: 51 },
    { sendsPerDay: -1 },
    { minFreeDiskMiB: 1 },
    { externalPerDay: 1.5 },
    { tasksPerDay: "9" },
  ])
    assert.throws(() => repo.configure({ confirm: true, ...wrong }), { status: 400 }, JSON.stringify(wrong));
  assert.throws(() => repo.configure({ sendsPerDay: 5 }), /Confirme/);
  assert.equal(repo.configure({ confirm: true, sendsPerDay: 5 }).settings.sendsPerDay, 5);
  assert.throws(() => repo.configure({ confirm: true, cloudCalls: 9 }), /explicitement/);
  repo.configure({ confirm: true, localCalls: 1 });
  const id = repo.reserve("Ollama", "essai", "x", 10);
  repo.finish(id, { input: 1, output: 1 }, "done");
  assert.throws(() => repo.reserve("Ollama", "essai", "y", 10), { status: 429 });
  assert.deepEqual(
    repo.status().stats.map((s) => s.provider),
    ["Ollama"],
    "aucune bascule vers OpenAI",
  );
});

test(
  "JP-136 : interface locale, rafale refusée puis reprise, sans gêner la sonde de santé",
  { timeout: 40000 },
  async (t) => {
    const server = await startServer({ JOBPILOT_API_PER_MINUTE: "60" });
    t.after(server.stop);
    const all = await Promise.all(Array.from({ length: 45 }, () => server.call("GET", "/api/ops")));
    const refused = all.filter((r) => r.status === 429);
    assert.ok(refused.length >= 14 && all.some((r) => r.status === 200), refused.length + " refus");
    assert.ok(Number(refused[0].headers["retry-after"]) >= 1);
    assert.equal((await server.call("GET", "/healthz")).status, 200);
    // Une page étrangère est refusée avant de consommer le quota.
    await new Promise((resolve) => setTimeout(resolve, 2200));
    for (let i = 0; i < 5; i++)
      assert.equal(
        (await server.call("GET", "/api/ops", { headers: { Origin: "https://pirate.example" } })).status,
        403,
      );
    assert.equal((await server.call("GET", "/api/ops")).status, 200);
  },
);

test("JP-136 : sur le vrai serveur, un appel sortant est compté et borné", { timeout: 40000 }, async (t) => {
  const server = await startServer();
  t.after(server.stop);
  await server.call("GET", "/api/inference/engine");
  const { limits } = (await server.call("GET", "/api/ops")).data;
  assert.equal(limits.egress.find((e) => e.destination === "Ollama local")?.calls > 0, true);
  assert.equal(limits.sendsToday, 0);
  assert.ok(limits.disk.freeMiB > 0 && limits.disk.dataMiB >= 1);
});
