// Recette JP-111 : ni OpenAI obligatoire, ni appel cloud non autorisé, arrêt au plafond.
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { inferenceService } from "../lib/inference.mjs";

const job = { id: "j", title: "DBA SQL", description: "SQL Oracle", category: "Bases de données" };
const profile = { id: "p", version: 1, cv: "Administration de bases SQL et Oracle en production.", name: "Fictif" };
const rows = [{ job, analysis: { coverage: 95 } }];
const performance = { applied: 0, responded: 0, interviews: 0, due: 0 };
const isCloud = (url) => !url.startsWith("http://127.0.0.1:11434/");

function service({ key = "cle-fictive", ollamaDown = false } = {}) {
  const db = new DatabaseSync(":memory:");
  const state = new Map();
  const urls = [];
  const fetcher = async (url) => {
    urls.push(String(url));
    if (!isCloud(String(url))) {
      if (ollamaDown) throw Error("moteur arrêté");
      if (String(url).endsWith("/api/tags"))
        return new Response(JSON.stringify({ models: [{ name: "qwen2.5:1.5b", size: 1 }] }));
      return new Response(JSON.stringify({ message: { content: '{"ids":[1]}' }, prompt_eval_count: 10 }));
    }
    const content = [{ type: "output_text", text: '{"familyId":2,"draftLimit":1}' }];
    return new Response(JSON.stringify({ output: [{ content }], usage: { input_tokens: 20, output_tokens: 5 } }));
  };
  const inference = inferenceService(db, {
    get: (k, d) => state.get(k) ?? d,
    set: (k, v) => state.set(k, v),
    cloudCredentials: () => (key ? { key } : null),
    fetcher,
  });
  return { inference, urls, supervise: () => inference.supervise(rows, performance, { maxDrafts: 3 }) };
}

test("JP-111 mode règles et mode local sans clé : aucun appel cloud", async () => {
  const rules = service({ key: null });
  assert.equal((await rules.inference.refine(job, profile)).provider, "Règles locales");
  assert.equal(await rules.supervise(), null);
  assert.equal(rules.urls.length, 0);
  const local = service({ key: null });
  local.inference.configure({ mode: "local" });
  assert.match((await local.inference.refine(job, profile)).provider, /^Ollama/);
  assert.equal(local.urls.filter(isCloud).length, 0);
});

test("JP-111 panne locale : erreur explicite, aucun basculement vers le cloud", async () => {
  for (const mode of ["local", "hybrid"]) {
    const f = service({ ollamaDown: true });
    f.inference.configure({ mode });
    await assert.rejects(f.inference.refine(job, profile), { status: 502 });
    assert.equal(await f.supervise(), null);
    assert.equal(f.urls.filter(isCloud).length, 0, mode);
  }
});

test("JP-111 hybride : accord explicite, un seul appel par jour et consommation comptée", async () => {
  const f = service();
  assert.throws(() => f.inference.configure({ mode: "hybrid", strategy: true }), /Autorise/);
  assert.equal(await f.supervise(), null);
  assert.equal(f.urls.filter(isCloud).length, 0);
  f.inference.configure({ mode: "hybrid", strategy: true, confirm: true });
  assert.equal((await f.supervise()).draftLimit, 1);
  assert.equal(await f.supervise(), null);
  assert.equal(f.urls.filter(isCloud).length, 1);
  const cloud = f.inference.status().stats.find((s) => s.provider === "OpenAI");
  assert.deepEqual([cloud.calls, cloud.inputTokens, cloud.outputTokens], [1, 20, 5]);
});

test("JP-111 plafond local atteint : arrêt sans repli payant", async () => {
  const f = service();
  f.inference.configure({ mode: "local", localLimit: 1 });
  await f.inference.refine(job, profile);
  await assert.rejects(f.inference.refine(job, { ...profile, version: 2, cv: profile.cv + " SQL avancé." }), {
    status: 429,
  });
  assert.equal(f.urls.filter(isCloud).length, 0);
});
