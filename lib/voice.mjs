// Appels avec Reporting : écouter et parler sur ce PC. Le son n'est ni enregistré, ni envoyé ailleurs, ni journalisé.
import { fork } from "node:child_process";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { packInstalled, packPaths, recommendedHearing, VOICE_PACKS } from "./voice-packs.mjs";

const fail = (message, status = 400) => {
  throw Object.assign(Error(message), { status });
};
const RATE = 16000,
  MAX_SECONDS = 30,
  IDLE_MS = 10 * 60000;
export function moduleInstalled() {
  try {
    import.meta.resolve("sherpa-onnx-node");
    return true;
  } catch {
    return false;
  }
}

/** Son reçu en PCM 16 bits, 16 kHz, une voie. Trop court : ce n'est pas une phrase. Trop long : Whisper le couperait. */
export function readPcm(base64) {
  if (typeof base64 !== "string" || !base64 || base64.length > (MAX_SECONDS * RATE * 2 * 4) / 3 + 8)
    fail("Son absent ou de plus de 30 secondes.", 413);
  const raw = Buffer.from(base64, "base64");
  if (raw.length < RATE * 0.4 || raw.length % 2) fail("Son trop court ou illisible.", 422);
  // Une demi-seconde de silence à la fin : sans elle, le dernier mot est parfois perdu.
  const samples = new Float32Array(raw.length / 2 + RATE / 2);
  for (let i = 0; i < raw.length / 2; i++) samples[i] = raw.readInt16LE(i * 2) / 32768;
  return samples;
}
/** Une voix, même basse, dépasse ce niveau sur au moins un trentième de seconde. En dessous, le modèle inventerait. */
export function audible(samples, level = 0.004) {
  const frame = 480;
  for (let from = 0; from + frame <= samples.length; from += frame) {
    let sum = 0;
    for (let i = from; i < from + frame; i++) sum += samples[i] * samples[i];
    if (sum > level * level * frame) return true;
  }
  return false;
}
export function wav(samples, rate) {
  const data = Buffer.alloc(44 + samples.length * 2);
  data.write("RIFF", 0);
  data.writeUInt32LE(36 + samples.length * 2, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(rate, 24);
  data.writeUInt32LE(rate * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++)
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return data;
}
// Whisper remplit parfois un silence avec une formule de générique : ce n'est pas la voix du candidat.
const NOISE =
  /^(?:sous[- ]titr|merci d['’]avoir regard|abonnez|\[.*\]$|\(.*\)$|\*.*\*$|[.\s…]*$|sous-titres? r[ée]alis)/i;
// Mots mal entendus, corrigés seulement là où ils sont attendus : après un article, un ordre ou un « oui ».
const HEARD = [
  [/\b(le|du|au|la)\s+(?:guet ?heure|gu[eéè]t\p{L}{1,5}|gett?h?(?:eu|o|e)rs?|gatt?eurs?)(?!\p{L})/giu, "$1 Guetteur"],
  [/\b(le|du|au)\s+(?:hanté|hunteur|honteur|unteur|heunteur|hanteur|hunter|un thé)(?!\p{L})/giu, "$1 Hunter"],
  [/\bjob\s+(?:analist|analyste?|annaliste)(?!\p{L})/giu, "Job Analyst"],
  [/\bd[ .-]?b[ .-]?a(?!\p{L})/giu, "DBA"],
  // « Oui, fais-le » entendu une fois sur quatre « Oui, fella » : ce mot n'existe pas en français.
  [/^(oui|ouais|ok|d['’]accord)([\s,.!]+)f[ea]lla(?!\p{L})/iu, "$1$2fais-le"],
];
export function cleanHeard(text) {
  const plain = String(text ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (NOISE.test(plain)) return "";
  return HEARD.reduce((t, [pattern, to]) => t.replace(pattern, to), plain).slice(0, 1000);
}
/** Ce qui se lit à voix haute : sans puces, sans adresses, sans symboles. */
export const speakable = (text) =>
  String(text ?? "")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[•*#_`>|[\]{}«»"]/g, " ")
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/(\d+)\s*\/\s*100\b/g, "$1 sur cent")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 600);

export function voiceService({
  dir,
  get,
  set,
  totalGiB = os.totalmem() / 1073741824,
  clock = Date.now,
  installed = moduleInstalled,
  start = null,
}) {
  let child = null,
    idle = null,
    next = 1,
    broken = null;
  const waiting = new Map();
  const settings = () => {
    const s = get("voice", {});
    return { enabled: s.enabled === true, speed: s.speed ?? 1, calls: s.calls === true };
  };
  function configure(b) {
    if (!b || Object.keys(b).some((k) => !["enabled", "speed", "calls"].includes(k))) fail("Réglage inconnu.");
    const nextOne = { ...settings(), ...b };
    if (
      typeof nextOne.enabled !== "boolean" ||
      typeof nextOne.calls !== "boolean" ||
      !(nextOne.speed >= 0.7 && nextOne.speed <= 1.5)
    )
      fail("Réglage invalide.");
    set("voice", nextOne);
    if (!nextOne.enabled) stop();
    return status();
  }
  const pack = (kind) => VOICE_PACKS.find((p) => p.kind === kind && packInstalled(dir, p)) ?? null;
  function status() {
    const hear = pack("hear"),
      say = pack("say"),
      module = installed();
    return {
      settings: settings(),
      hear: module && hear ? { id: hear.id, label: hear.label } : null,
      say: module && say ? { id: say.id, label: say.label } : null,
      ready: module && !!hear,
      // Sans voix installée, l'appareil peut lire avec sa propre voix locale : l'appel reste possible.
      missing: [...(module ? [] : ["module"]), ...(hear ? [] : ["reconnaissance"]), ...(say ? [] : ["voix"])],
      command: "npm run setup -- voice",
      recommended: recommendedHearing(totalGiB),
      running: !!child,
      problem: broken,
    };
  }
  function stop() {
    clearTimeout(idle);
    child?.kill();
    child = null;
  }
  function rest() {
    clearTimeout(idle);
    idle = setTimeout(() => (waiting.size ? rest() : stop()), IDLE_MS);
    idle.unref?.();
  }
  function open() {
    if (child) return child;
    const hear = pack("hear"),
      say = pack("say");
    if (!installed() || (!hear && !say)) fail("Voix locale non installée : npm run setup -- voice", 409);
    const config = {
      hear: hear && packPaths(dir, hear),
      say: say && packPaths(dir, say),
      threads: Math.max(1, Math.min(8, Math.floor(os.availableParallelism() / 2))),
    };
    const launch =
      start ??
      ((c) =>
        fork(fileURLToPath(new URL("./voice-worker.mjs", import.meta.url)), [JSON.stringify(c)], {
          serialization: "advanced",
          stdio: ["ignore", "ignore", "ignore", "ipc"],
          execArgv: [],
          env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP },
        }));
    const mine = launch(config);
    mine.on("message", ({ id, ...answer }) => {
      const job = waiting.get(id);
      if (!job) return;
      waiting.delete(id);
      clearTimeout(job.timer);
      if (answer.error)
        job.reject(Object.assign(Error("La voix locale n’a pas répondu : " + answer.error), { status: 502 }));
      else job.resolve(answer);
    });
    const gone = () => {
      if (child === mine) child = null;
      for (const [id, job] of waiting)
        if (job.child === mine) {
          waiting.delete(id);
          clearTimeout(job.timer);
          broken = new Date(clock()).toISOString();
          job.reject(
            Object.assign(Error("La voix locale s’est arrêtée. Réessaie, ou continue par écrit."), { status: 503 }),
          );
        }
    };
    mine.on("exit", gone);
    mine.on("error", gone);
    child = mine;
    return child;
  }
  function call(op, payload = {}, seconds = 60) {
    const worker = open();
    rest();
    if (waiting.size >= 12) fail("Trop de demandes vocales à la fois.", 429);
    const id = next++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        waiting.delete(id);
        reject(Object.assign(Error("La voix locale met trop de temps à répondre."), { status: 504 }));
        stop();
      }, seconds * 1000);
      waiting.set(id, { resolve, reject, timer, child: worker });
      worker.send({ id, op, ...payload });
    }).then((r) => ((broken = null), r));
  }
  const allowed = () =>
    settings().enabled || fail("Active d’abord les appels vocaux : le micro ne sert qu’avec ton accord.", 403);
  return {
    status,
    configure,
    stop,
    /** Charge les modèles au décrochage : la première phrase n'attend pas. */
    warm: async () => (allowed(), await call("warm", {}, 120), status()),
    async hear(base64) {
      allowed();
      const from = clock(),
        samples = readPcm(base64);
      if (!audible(samples)) return { text: "", ms: 0 };
      const { text } = await call("hear", { samples });
      return { text: cleanHeard(text), ms: clock() - from };
    },
    async say(text) {
      allowed();
      if (!pack("say")) fail("Aucune voix installée : l’appareil lit avec sa propre voix.", 409);
      const clean = speakable(text);
      if (!clean) fail("Rien à lire.", 422);
      const from = clock(),
        { samples, rate } = await call("say", { text: clean, speed: settings().speed });
      return {
        audio: wav(samples, rate).toString("base64"),
        ms: clock() - from,
        seconds: Math.round((samples.length / rate) * 10) / 10,
      };
    },
  };
}
