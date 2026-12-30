// Lots 06 et 07 : appel vocal local et exécutions sans ambiguïté.
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { detectGpus, gpuLabel, parseNvidiaSmi, parseWindowsRegistry } from "../lib/gpu.mjs";
import { inferenceService, inferenceSettings } from "../lib/inference.mjs";
import { localPlan, machineDefaults } from "../lib/resource-plan.mjs";
import { VOICE_PACKS } from "../lib/voice-packs.mjs";
import { cleanHeard, readPcm, speakable, voiceService, wav } from "../lib/voice.mjs";
import { createCall, deviceVoice, speechDetector, toBase64 } from "../public/voice-call.mjs";
import { startServer } from "./helpers/server.mjs";

const GIB = 1073741824;
const block = (level) => ({ pcm: new Int16Array(320).fill(Math.round(level * 32767)), level });
const feed = (d, level, n, o) => {
  const events = [];
  for (let i = 0; i < n; i++) {
    const e = d.push(block(level), o);
    if (e) events.push(e);
  }
  return events;
};

test("Carte graphique : RX 6900 XT et ses 16 Go lus dans le registre de Windows, pas les 4 Go habituels", async () => {
  const registry = `
HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\0000
    DriverDesc    REG_SZ    AMD Radeon RX 6900 XT
    HardwareInformation.qwMemorySize    REG_QWORD    0x3ff000000
    HardwareInformation.MemorySize    REG_BINARY    00000000

HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\0001
    DriverDesc    REG_SZ    Intel(R) UHD Graphics 770

HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\0002
    DriverDesc    REG_SZ    Microsoft Basic Display Adapter
`;
  const cards = parseWindowsRegistry(registry);
  assert.deepEqual(
    cards.map((c) => [c.vendor, c.vramMiB]),
    [
      ["AMD", 16368],
      ["Intel", null],
    ],
  );
  assert.match(gpuLabel(cards), /RX 6900 XT · 16 Go de VRAM/);
  const found = await detectGpus({ platform: "win32", exec: async (file) => (file === "reg" ? registry : "") });
  assert.equal(found[0].name, "AMD Radeon RX 6900 XT");
  assert.deepEqual(
    parseNvidiaSmi("NVIDIA GeForce RTX 4070, 12282 MiB\n").map((c) => [c.vendor, c.vramMiB]),
    [["NVIDIA", 12282]],
  );
  assert.equal(gpuLabel(null), "Lecture en cours", "inconnu n'est pas absent");
  assert.equal(gpuLabel([]), "Non détectée");
});

test("PC d'Ahmed : GPT-OSS 20B accepté sur la carte, contexte et limites relevés, RAM et VRAM séparées", () => {
  const model = { name: "gpt-oss:20b", bytes: 13.8e9 },
    base = {
      totalGiB: 31.9,
      freeMiB: 9000,
      cores: 20,
      policy: { maxLoadPerCore: 2, minAvailableMiB: 512 },
      model,
      context: 4096,
    };
  const plan = localPlan({ ...base, vramMiB: 16368 });
  assert.deepEqual([plan.engine, plan.place, plan.context], ["local", "gpu", 4096]);
  assert.ok(plan.neededMiB <= 1500, "seule l'enveloppe reste en RAM");
  assert.equal(localPlan(base).engine, "rules", "sans carte, 9 Go libres ne suffisent pas");
  const seen = [
    { model: model.name, context: 4096, gpuPercent: 40, usedMiB: 7000, vramMiB: 6000, seconds: 3, tokensPerSecond: 9 },
  ];
  assert.equal(
    localPlan({ ...base, vramMiB: 16368, measures: seen }).place,
    "ram",
    "ce qu'Ollama a constaté l'emporte sur le calcul",
  );
  const limits = machineDefaults({ totalGiB: 31.9, vramMiB: 16368 });
  assert.ok(
    limits.context >= 8192 && limits.callsPerDay >= 500 && limits.minutesPerDay >= 360 && limits.keepMinutes > 0,
    JSON.stringify(limits),
  );
  const small = machineDefaults({ totalGiB: 7.8 });
  assert.ok(small.callsPerDay < limits.callsPerDay && small.keepMinutes === 0);
  const own = inferenceSettings({ agents: { reporting: { model: "gpt-oss:20b", callsPerDay: 900 }, cv: {} } }, limits);
  assert.deepEqual(
    [own.agents.reporting.model, own.agents.reporting.callsPerDay, own.agents.cv.model],
    ["gpt-oss:20b", 900, null],
  );
  assert.equal(own.localLimit, limits.callsPerDay);
});

test("Mise à jour : les anciens plafonds enregistrés d'office laissent place à ceux du PC, un vrai choix reste", () => {
  const db = new DatabaseSync(":memory:"),
    kept = new Map([
      ["inference", { mode: "local", model: "gpt-oss:20b", localLimit: 3, context: 4096, strategy: false }],
    ]),
    defaults = machineDefaults({ totalGiB: 31.9, vramMiB: 16368 });
  const engine = inferenceService(db, {
    get: (k, d) => kept.get(k) ?? d,
    set: (k, v) => kept.set(k, v),
    defaults: () => defaults,
    cloudCredentials: () => null,
  });
  const after = engine.settings();
  assert.deepEqual([after.mode, after.model], ["local", "gpt-oss:20b"], "le moteur choisi ne change pas");
  assert.deepEqual([after.localLimit, after.context], [defaults.callsPerDay, defaults.context]);
  engine.configure({ localLimit: 7 });
  assert.equal(engine.settings().localLimit, 7, "un choix fait depuis l'emporte");
  assert.equal(engine.settings().context, defaults.context);
});

test("Fin de phrase : le bruit de fond n'en ouvre pas, une pause courte ne coupe pas", () => {
  const d = speechDetector();
  assert.deepEqual(feed(d, 0.004, 200), [], "silence de la pièce");
  assert.deepEqual(
    feed(d, 0.2, 5).map((e) => e.type),
    ["start"],
  );
  assert.deepEqual(feed(d, 0.2, 60), []);
  assert.deepEqual(feed(d, 0.003, 25), [], "une demi-seconde d'hésitation");
  feed(d, 0.2, 40);
  const [end] = feed(d, 0.003, 60);
  assert.equal(end.type, "end");
  assert.ok(end.pcm.length > 320 * 100);
  feed(d, 0.2, 6);
  assert.equal(feed(d, 0.003, 60)[0].pcm, null, "un claquement n'est pas une phrase");
  const long = speechDetector();
  assert.ok(
    feed(long, 0.2, 1400).some((e) => e.type === "end"),
    "coupée avant la limite de 30 secondes",
  );
  const loud = speechDetector();
  feed(loud, 0.004, 100);
  assert.deepEqual(
    feed(loud, 0.02, 30, { harder: true }),
    [],
    "sa propre voix, faible au micro, ne coupe pas Reporting",
  );
  assert.equal(feed(loud, 0.2, 12, { harder: true })[0].type, "start", "la tienne, si");
});

test("Son : taille bornée, formules de générique ignorées, noms d'agents rétablis, texte lisible à voix haute", () => {
  assert.throws(
    () => readPcm(""),
    (e) => e.status === 413,
  );
  assert.throws(
    () => readPcm("A".repeat(2_000_000)),
    (e) => e.status === 413,
  );
  assert.throws(
    () => readPcm(Buffer.alloc(100).toString("base64")),
    (e) => e.status === 422,
  );
  assert.ok(readPcm(toBase64(new Int16Array(16000).fill(1000))).length > 16000);
  const file = wav(new Float32Array(2205), 22050);
  assert.deepEqual([file.toString("latin1", 0, 4), file.readUInt32LE(24), file.length], ["RIFF", 22050, 44 + 4410]);
  for (const noise of [
    "Sous-titres réalisés par la communauté d'Amara.org",
    "Merci d'avoir regardé cette vidéo !",
    "[Musique]",
    "...",
  ])
    assert.equal(cleanHeard(noise), "", noise);
  assert.equal(cleanHeard("Pourquoi le hanté est bloqué ?"), "Pourquoi le Hunter est bloqué ?");
  assert.equal(cleanHeard("Lance le getter et le job analist."), "Lance le Guetteur et le Job Analyst.");
  // Seulement juste après un « oui » : ailleurs, le mot reste tel qu'entendu.
  assert.equal(cleanHeard("Oui, fella."), "Oui, fais-le.");
  assert.equal(cleanHeard("Bonjour fella."), "Bonjour fella.");
  // Formes relevées à l'écoute réelle, avec le petit et le grand modèle.
  for (const name of ["gateur", "guettor", "guetteur", "guettard", "guetter", "guéteur", "guet heure"])
    assert.equal(cleanHeard("lance le " + name + " s'il te plaît."), "lance le Guetteur s'il te plaît.", name);
  const kept = "Je fais le guet, je prends le goûter et le gâteau";
  assert.equal(cleanHeard(kept), kept);
  assert.equal(cleanHeard("Je suis hanté par ça"), "Je suis hanté par ça");
  assert.equal(speakable("• Support — Alpha · indice 80/100 https://x.y/z"), "Support, Alpha · indice 80 sur cent");
  assert.equal(deviceVoice([{ lang: "fr-FR", localService: false }]), null, "jamais une voix distante");
  assert.equal(deviceVoice([{ lang: "fr-FR", localService: true, name: "Julie" }]).name, "Julie");
  for (const pack of VOICE_PACKS)
    assert.ok(
      /^[0-9a-f]{64}$/.test(pack.sha256) && pack.licence && pack.url.startsWith("https://github.com/"),
      pack.id,
    );
});

test("Service vocal : accord d'abord, panne contenue, arrêt propre", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-voix-")),
    store = new Map(),
    children = [];
  for (const pack of VOICE_PACKS.filter((p) => ["whisper-base", "piper-siwis"].includes(p.id)))
    for (const file of Object.values(pack.files)) {
      fs.mkdirSync(path.join(dir, pack.folder), { recursive: true });
      fs.writeFileSync(path.join(dir, pack.folder, file), "");
    }
  let mode = "ok";
  const start = () => {
    const c = Object.assign(new EventEmitter(), { killed: false });
    c.kill = () => ((c.killed = true), c.emit("exit"));
    c.send = ({ id, op }) =>
      queueMicrotask(() => {
        if (mode === "crash") return c.emit("exit");
        c.emit(
          "message",
          op === "say"
            ? { id, samples: new Float32Array(100), rate: 22050 }
            : op === "hear"
              ? { id, text: " Bonjour " }
              : { id, ok: true },
        );
      });
    children.push(c);
    return c;
  };
  const make = (installed = true) =>
    voiceService({
      dir,
      get: (k, d) => store.get(k) ?? d,
      set: (k, v) => store.set(k, v),
      installed: () => installed,
      start,
      totalGiB: 32,
    });
  assert.deepEqual(make(false).status().missing, ["module"]);
  const v = make(),
    sound = toBase64(new Int16Array(16000).fill(2000));
  await assert.rejects(v.hear(sound), (e) => e.status === 403, "aucune écoute sans accord");
  assert.equal(children.length, 0, "rien n'est chargé avant l'accord");
  v.configure({ enabled: true });
  assert.equal((await v.hear(sound)).text, "Bonjour");
  // Sur un silence, le petit modèle inventait une phrase (vu sur le Windows de GitHub) : il n'est plus interrogé.
  assert.equal((await v.hear(toBase64(new Int16Array(16000)))).text, "", "silence");
  assert.equal((await v.hear(toBase64(new Int16Array(16000).map((_, i) => (i % 2 ? 40 : -40))))).text, "", "souffle");
  assert.ok((await v.say("Salut")).audio.length > 40);
  assert.equal(children.length, 1, "un seul processus, réutilisé");
  mode = "crash";
  await assert.rejects(v.hear(sound), (e) => e.status === 503 && /écrit/.test(e.message));
  mode = "ok";
  assert.equal((await v.hear(sound)).text, "Bonjour", "repart tout seul après une panne");
  v.configure({ enabled: false });
  assert.equal(children.at(-1).killed, true);
  assert.throws(() => v.configure({ speed: 9 }), /invalide/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("Appel : micro refusé dit clairement, réseau coupé puis repris, son jamais conservé", async () => {
  const shown = [],
    saved = globalThis.AudioContext;
  const refuse = async () => {
    throw Object.assign(Error("no"), { name: "NotAllowedError" });
  };
  globalThis.document ??= { hidden: false, addEventListener() {}, removeEventListener() {} };
  globalThis.AudioContext = class {
    resume = async () => {};
    close = async () => {};
  };
  const media = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { mediaDevices: { getUserMedia: refuse } },
  });
  try {
    const call = createCall({ link: { hangup: async () => {} }, show: (s) => shown.push(s) });
    await call.start();
    assert.equal(shown.at(-1).phase, "ended");
    assert.match(shown.at(-1).error, /Micro refusé/);
    assert.equal(shown.at(-1).mic, false);
  } finally {
    globalThis.AudioContext = saved;
    if (media) Object.defineProperty(globalThis, "navigator", media);
  }
  const code = fs.readFileSync("lib/voice.mjs", "utf8") + fs.readFileSync("lib/voice-worker.mjs", "utf8");
  assert.doesNotMatch(code, /writeFile|createWriteStream|appendFile|\bfetch\(/, "ni fichier, ni réseau");
});

const preload = pathToFileURL(path.resolve("tests/fixtures/ollama-pilote.mjs")).href;
test(
  "Exécutions : une tentative sans réponse n'est jamais montrée comme une réponse du modèle",
  { timeout: 60000 },
  async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jp-executions-")),
      file = path.join(dir, "ollama.json"),
      plan = (p) => fs.writeFileSync(file, JSON.stringify(p));
    plan({ thinking: 5000 });
    const s = await startServer({ JP_OLLAMA: file, NODE_OPTIONS: "--import=" + preload });
    try {
      const { profile } = (await s.call("GET", "/api/bootstrap")).data;
      await s.call("PATCH", "/api/profile", {
        body: {
          id: profile.id,
          expectedVersion: profile.version,
          name: "Camille Test",
          cv: "Camille Test\nAdministration SQL et support ITIL sous Linux pendant trois ans en production.",
        },
      });
      const add = (n) =>
        s.call("POST", "/api/jobs", {
          body: {
            title: "Support SQL " + n,
            company: "Alpha " + n,
            category: "Support / SI",
            description: "SQL, ITIL et Linux exigés pour ce poste fictif.",
            url: "https://example.com/" + n,
          },
        });
      await add(1);
      await s.call("POST", "/api/inference/config", { body: { mode: "local", model: "gpt-oss:20b", keepMinutes: 5 } });
      const model = (await s.call("GET", "/api/inference/engine")).data.components.find(
        (c) => c.name === "gpt-oss:20b",
      );
      await s.call("POST", "/api/components/approve", { body: { id: model.id, digest: model.digest, confirm: true } });
      const run = async () => {
        const r = await s.call("POST", "/api/agents/run", { body: { agent: "cv" } });
        assert.equal(r.status, 200, JSON.stringify(r.data));
        return (await s.call("GET", "/api/executions?role=cv")).data.executions[0];
      };
      const mute = await run();
      assert.deepEqual(
        [mute.state, mute.label, mute.engine, mute.model],
        ["degraded", "Terminée en mode réduit", "règles", null],
      );
      assert.match(mute.produced, /1 brouillon de CV préparé ; modèle local sans réponse, règles utilisées/);
      assert.match(mute.fallback, /réfléchi sans donner de réponse/);
      assert.deepEqual([mute.ai.answers, mute.ai.failures], [0, 1]);
      assert.ok(mute.ai.outputTokens > 0 && mute.durationMs >= 0 && mute.startedAt && mute.finishedAt && mute.runId);
      await add(2);
      plan({ reply: '{"ids":[1]}' });
      const good = await run();
      assert.deepEqual(
        [good.state, good.engine, good.model, good.ai.answers, good.ai.failures],
        ["done", "modèle", "gpt-oss:20b", 2, 0],
      );
      assert.equal(good.ai.gpuPercent, 100);
      const detail = (await s.call("GET", "/api/executions/" + good.id)).data;
      assert.ok(detail.steps.some((x) => x.tool === "refineLocal" && x.target === "Ollama local"));
      assert.equal((await s.call("GET", "/api/executions/inconnue")).status, 404);
    } finally {
      await s.stop();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  },
);
