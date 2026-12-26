import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { inferencePool } from "../lib/inference-pool.mjs";
import { inferenceService, ollamaChat } from "../lib/inference.mjs";
import { estimateMiB, localPlan, MEMORY_TIERS, placement, tierFor, tierTable } from "../lib/resource-plan.mjs";
import { componentRegistry } from "../lib/components.mjs";
import { startServer } from "./helpers/server.mjs";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const memory = () => {
  const values = new Map();
  return { get: (k, d = null) => values.get(k) ?? d, set: (k, v) => values.set(k, v) };
};
const policy = { minAvailableMiB: 512, maxLoadPerCore: 2 };
const job = { id: "j", title: "Support SQL", description: "SQL, Python", category: "Bases de données" };
const profile = { id: "p1", version: 1, cv: "Personne fictive\n2020-2023 : administration Oracle SQL au quotidien." };

test("JP-234 : une seule exécution à la fois, le candidat passe avant les agents", async () => {
  const pool = inferencePool(),
    seen = [];
  let active = 0;
  const task = (name) => async () => {
    assert.equal(++active, 1, "jamais deux modèles en même temps");
    await wait(10);
    active--;
    seen.push(name);
  };
  const run = (name, priority) => pool.run({ role: name, profileId: "p1", model: "m", priority }, task(name));
  await Promise.all([
    run("premier", "background"),
    run("fond", "background"),
    run("agent", "agent"),
    run("candidat", "candidate"),
  ]);
  assert.deepEqual(seen, ["premier", "candidat", "agent", "fond"]);
  assert.equal(pool.busy(), false);
});

test("JP-234 : file bornée, attente bornée, contextes séparés par rôle, profil et version", async () => {
  const pool = inferencePool({ waitMs: 20 });
  let release;
  const blocked = pool.run({ role: "cv", profileId: "p1", model: "m" }, () => new Promise((r) => (release = r)));
  const waiting = Array.from({ length: 8 }, () =>
    pool.run({ role: "cv", profileId: "p1", model: "m" }, async () => 1).catch((e) => e),
  );
  await wait(0);
  assert.throws(() => pool.run({ role: "cv", profileId: "p1", model: "m" }, async () => 1), /saturé/);
  assert.ok((await Promise.all(waiting)).every((e) => e.code === "saturated"));
  release();
  await blocked;
  pool.session("cv", profile).set("clé", "réponse du profil 1");
  assert.equal(pool.session("cv", profile).get("clé"), "réponse du profil 1");
  assert.equal(pool.session("cv", { ...profile, id: "p2" }).get("clé"), undefined);
  assert.equal(pool.session("mail", profile).get("clé"), undefined);
  assert.equal(pool.session("cv", { ...profile, version: 2 }).get("clé"), undefined);
});

test("JP-234 : un modèle resté en mémoire est retiré avant d'en charger un autre", async () => {
  const unloaded = [],
    keep = [];
  const pool = inferencePool({ unload: async (m) => unloaded.push(m) });
  const run = (model) =>
    pool.run({ role: "cv", profileId: "p1", model }, async ({ keepLoaded }) => {
      keep.push([model, keepLoaded]);
      await wait(5);
    });
  await Promise.all([run("petit"), run("petit"), run("grand")]);
  assert.deepEqual(
    keep.map((k) => k[0]),
    ["petit", "petit", "grand"],
  );
  await run("petit");
  assert.ok(!pool.status().loaded.includes("grand"));
  assert.ok(unloaded.every((m) => m === "petit" || m === "grand"));
});

test(
  "JP-234 : délai dépassé pendant le retrait d'un modèle, la tâche s'arrête et la file repart",
  { timeout: 5000 },
  async () => {
    // Retrait qui ne répond plus : le moteur local est bloqué sur l'ancien modèle.
    let stuck = false,
      called = 0;
    const pool = inferencePool({ unload: () => (stuck ? new Promise(() => {}) : Promise.resolve()) });
    const ask = (model, task, options = {}) => pool.run({ role: "cv", profileId: "p1", model, ...options }, task);
    const slow = async () => {
      await wait(5);
      return 1;
    };
    await Promise.all([ask("ancien", slow), ask("ancien", slow)]);
    // Un modèle reste en mémoire quand une autre demande l'attendait : on recrée ce cas.
    const first = ask("ancien", slow),
      second = ask("ancien", slow);
    await first;
    stuck = true;
    const late = ask("nouveau", async () => called++, { maxSeconds: 0.05 });
    await second;
    await assert.rejects(late, (e) => e.code === "overload" && /Temps de calcul dépassé/.test(e.message));
    assert.equal(called, 0, "le calcul ne part pas après son délai");
    assert.equal(pool.busy(), false);
    assert.equal((await ask("nouveau", async () => 7)).value, 7, "la demande suivante passe");
  },
);

test(
  "JP-234 : délai dépassé juste avant le calcul, un moteur qui ignore l'arrêt ne bloque pas la file",
  { timeout: 5000 },
  async () => {
    const pool = inferencePool({ unload: () => wait(40) });
    const ask = (model, task, options = {}) => pool.run({ role: "cv", profileId: "p1", model, ...options }, task);
    const first = ask("ancien", () => wait(5)),
      second = ask("ancien", () => wait(5));
    await first;
    // Le retrait dure plus longtemps que le délai, puis réussit.
    const late = ask("nouveau", () => new Promise(() => {}), { maxSeconds: 0.01 });
    await second;
    await assert.rejects(Promise.race([late, wait(500).then(() => "file bloquée")]), /Temps de calcul dépassé/);
    assert.equal((await ask("nouveau", async () => 7)).value, 7);
  },
);

test(
  "JP-234 : deux calculs en parallèle, un modèle demandé entre-temps n'est pas retiré pendant qu'il sert",
  { timeout: 5000 },
  async () => {
    const using = new Map(),
      wrong = [];
    let release;
    const gate = new Promise((resolve) => (release = resolve));
    const pool = inferencePool({
      parallel: () => 2,
      unload: async (model) => {
        if (using.get(model)) wrong.push(model);
        if (model === "a") await gate;
      },
    });
    const ask = (model, ms = 5) =>
      pool.run({ role: "cv", profileId: "p1", model }, async () => {
        using.set(model, (using.get(model) || 0) + 1);
        await wait(ms);
        using.set(model, using.get(model) - 1);
      });
    // « a » et « b » restent en mémoire : d'autres demandes les attendaient.
    await Promise.all([ask("a"), ask("b"), ask("a"), ask("b")]);
    assert.deepEqual(pool.status().loaded.sort(), ["a", "b"]);
    const c = ask("c"); // retire « a », puis « b »
    await wait(5);
    const b = ask("b", 60); // « b » sert de nouveau pendant ce temps
    await wait(5);
    release();
    await Promise.all([b, c]);
    assert.deepEqual(wrong, []);
  },
);

test("JP-235 : surcharge ou temps dépassé pendant un calcul, arrêt puis place libre", async () => {
  let blocked = false;
  const pool = inferencePool({
    sampleMs: 5,
    pressure: () => ({
      blocked,
      freeMiB: blocked ? 100 : 4000,
      reasons: blocked ? ["RAM disponible insuffisante"] : [],
    }),
  });
  let signal;
  const run = pool.run(
    { role: "cv", profileId: "p1", model: "m" },
    (o) => ((signal = o.signal), new Promise(() => {})),
  );
  await wait(10);
  blocked = true;
  await assert.rejects(run, (e) => e.code === "overload" && /Surcharge/.test(e.message));
  assert.equal(signal.aborted, true, "la requête vers le moteur est coupée");
  blocked = false;
  await assert.rejects(
    pool.run({ role: "cv", profileId: "p1", model: "m", maxSeconds: 0.01 }, () => new Promise(() => {})),
    /Temps de calcul dépassé/,
  );
  assert.equal((await pool.run({ role: "cv", profileId: "p1", model: "m" }, async () => 7)).value, 7);
});

test("JP-235 : modes 4 à 64 Go, mémoire réellement libre, hypothèse tant que rien n'est mesuré", () => {
  assert.deepEqual(
    MEMORY_TIERS.map((t) => t.id),
    ["4", "8", "16", "32", "64"],
  );
  assert.deepEqual(
    [3.7, 7.6, 15.4, 31.2, 62.7, 128].map((g) => tierFor(g).id),
    ["4", "8", "16", "32", "64", "64"],
  );
  const model = { name: "petit", bytes: 1000 * 1048576 },
    base = { totalGiB: 15.5, cores: 8, policy, model, context: 2048 };
  const ok = localPlan({ ...base, freeMiB: 6000 });
  assert.deepEqual([ok.engine, ok.basis, ok.threads], ["local", "hypothèse", 4]);
  assert.equal(ok.neededMiB, estimateMiB(model.bytes, 2048));
  // Même PC de 16 Go, mais presque tout est déjà pris : règles.
  const full = localPlan({ ...base, freeMiB: 1500 });
  assert.equal(full.engine, "rules");
  assert.match(full.reasons.join(), /1500 Mio sont libres/);
  assert.equal(localPlan({ ...base, freeMiB: 6000, loadPerCore: 3 }).engine, "rules");
  assert.equal(localPlan({ ...base, model: null, freeMiB: 6000 }).engine, "rules", "aucun modèle obligatoire");
  // Une mesure réelle plus gourmande que l'estimation l'emporte.
  const measures = [
    { model: "petit", context: 2048, seconds: 4, tokensPerSecond: 12, usedMiB: 5700 },
    { model: "petit", context: 2048, seconds: 6, tokensPerSecond: 10, usedMiB: 1200 },
  ];
  const seen = localPlan({ ...base, freeMiB: 6000, measures });
  assert.deepEqual([seen.basis, seen.neededMiB, seen.engine], ["mesuré", 5700, "rules"]);
  const table = tierTable([model, { name: "grand", bytes: 20000 * 1048576 }], { totalGiB: 15.5, measures });
  assert.deepEqual(
    table.map((t) => t.model),
    [null, "petit", "petit", "petit", "petit"],
  );
  assert.deepEqual(
    table.filter((t) => t.basis === "mesuré").map((t) => t.id),
    ["16"],
    "mesuré pour ce PC seulement",
  );
});

test("JP-235 : multi-PC, seul un calcul sans donnée personnelle part ailleurs", () => {
  const plan = { engine: "local" };
  const places = placement(plan, [
    { label: "PC salon", online: true },
    { label: "PC éteint", online: false },
  ]);
  assert.deepEqual(
    places.map((p) => p.place),
    ["Ce PC", "PC salon"],
  );
  assert.deepEqual(places[1].tasks, ["Compatibilité CV et offre"]);
});

test("JP-234 : sans moteur utilisable, les règles répondent et rien ne part vers un service payant", async () => {
  const db = new DatabaseSync(":memory:"),
    store = memory(),
    urls = [];
  const inference = inferenceService(db, {
    ...store,
    cloudCredentials: () => ({ key: "fictive" }),
    fetcher: async (url) => {
      urls.push(url);
      throw Error("moteur arrêté");
    },
  });
  inference.configure({ mode: "local" });
  const answer = await inference.refineOrRules(job, profile);
  assert.equal(answer.provider, "Règles locales");
  assert.ok(answer.text.includes("Personne fictive") && answer.fallback);
  assert.ok(urls.length && urls.every((u) => u.startsWith("http://127.0.0.1:11434/")));
  await assert.rejects(inference.measure({}), /Confirme/);
  db.close();
});

test("JP-142 : modèle jamais approuvé ou remplacé en douce : refusé avant tout chargement", async () => {
  const store = memory();
  let digest = "a".repeat(64);
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push(new URL(url).pathname);
    if (url.endsWith("/api/tags")) return Response.json({ models: [{ name: "petit:latest", size: 1000, digest }] });
    if (url.endsWith("/api/show")) return Response.json({ license: "Apache License\nVersion 2.0, January 2004" });
    return Response.json({
      message: { content: '{"ids":[1]}' },
      prompt_eval_count: 20,
      eval_count: 10,
      eval_duration: 2e9,
      sent: JSON.parse(init.body),
    });
  };
  const db = new DatabaseSync(":memory:");
  let inference;
  const components = componentRegistry({
    ...store,
    models: () => inference.models(),
    fetcher,
    locate: () => null,
    chromium: async () => null,
  });
  inference = inferenceService(db, {
    ...store,
    cloudCredentials: () => null,
    fetcher,
    localChat: (cfg, messages, options) => ollamaChat(cfg, messages, { ...options, fetcher }),
    approved: components.requireModel,
  });
  inference.configure({ mode: "local", model: "petit", localLimit: 10 });
  await assert.rejects(inference.refine(job, profile), /à approuver/);
  assert.ok(!calls.includes("/api/chat"), "aucun chargement avant l'accord");
  const [model] = (await components.list()).filter((c) => c.kind === "Modèle");
  assert.deepEqual([model.state, model.licence], ["a-approuver", "Apache License Version 2.0, January 2004"]);
  await assert.rejects(components.approve({ id: model.id, digest: "b".repeat(64), confirm: true }), /a changé/);
  await components.approve({ id: model.id, digest: model.digest, confirm: true });
  assert.match((await inference.refine(job, profile)).provider, /Ollama/);
  assert.equal(inference.measures()[0].tokensPerSecond, 5);
  digest = "c".repeat(64);
  const other = { ...profile, id: "p2" };
  await assert.rejects(inference.refine(job, other), /a changé depuis ton accord/);
  assert.equal((await components.list()).find((c) => c.id === model.id).state, "modifie");
  await components.revoke({ id: model.id, confirm: true });
  await assert.rejects(inference.refine(job, other), /à approuver/);
  db.close();
});

test("JP-142 : programme local, empreinte réelle, changement signalé, rien n'est exécuté", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-comp-")),
    file = path.join(dir, "tesseract");
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(file, "programme fictif");
  const registry = componentRegistry({
    ...memory(),
    models: async () => [],
    locate: (id) => (id === "tesseract" ? file : null),
    chromium: async () => null,
  });
  const read = async () => (await registry.list()).find((c) => c.id === "tesseract");
  const first = await read();
  assert.match(first.digest, /^[a-f0-9]{64}$/);
  assert.equal(first.state, "a-approuver");
  assert.equal((await registry.list()).find((c) => c.id === "ollama").state, "absent");
  await registry.approve({ id: "tesseract", digest: first.digest, confirm: true });
  assert.equal((await read()).state, "approuve");
  fs.writeFileSync(file, "programme fictif remplacé");
  assert.equal((await read()).state, "modifie");
});

test("JP-142 : aucun téléchargement de modèle, de paquet ou de navigateur dans l'application", () => {
  const files = ["server", "lib", "public", "mobile"].flatMap((dir) =>
    fs
      .readdirSync(dir, { recursive: true })
      .filter((f) => f.endsWith(".mjs"))
      .map((f) => path.join(dir, f)),
  );
  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(source, /\/api\/(?:pull|create|push)\b/, file);
    assert.doesNotMatch(source, /(?:spawn|exec|execFile)(?:Sync)?\(\s*["'`](?:npm|npx|pip|curl|wget|ollama)/, file);
  }
});

test("Moteur local par l'API : lecture, réglage, refus, sans Ollama installé", { timeout: 30000 }, async (t) => {
  const server = await startServer();
  t.after(server.stop);
  await server.call("GET", "/api/bootstrap");
  const { status, data } = await server.call("GET", "/api/inference/engine");
  assert.equal(status, 200);
  assert.equal(data.plan.engine, "rules");
  assert.deepEqual(data.tiers.filter((x) => x.current).length, 1);
  assert.deepEqual(data.placement, [{ place: "Ce PC", tasks: ["Règles"] }]);
  const refused = await server.call("POST", "/api/components/approve", {
    body: { id: "inconnu", digest: "x", confirm: true },
  });
  assert.equal(refused.status, 404);
  assert.equal((await server.call("POST", "/api/inference/measure", { body: { confirm: true } })).status, 409);
});
