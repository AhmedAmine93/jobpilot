// Processus à part pour la voix : une panne du code natif n'arrête pas JobPilot, et la mémoire est rendue à la fin.
// Il ne lit que ses modèles, n'ouvre aucune connexion et n'écrit aucun son.
import { createRequire } from "node:module";

const [, , config] = process.argv;
const { hear, say, threads } = JSON.parse(config);
const sherpa = createRequire(import.meta.url)("sherpa-onnx-node");
let recognizer = null,
  speaker = null;
const listen = () =>
  (recognizer ??= new sherpa.OfflineRecognizer({
    featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: {
      whisper: { encoder: hear.encoder, decoder: hear.decoder, language: "fr", task: "transcribe", tailPaddings: -1 },
      tokens: hear.tokens,
      numThreads: threads,
      provider: "cpu",
      debug: 0,
    },
  }));
const speak = () =>
  (speaker ??= new sherpa.OfflineTts({
    model: {
      vits: { model: say.model, tokens: say.tokens, dataDir: say.dataDir },
      numThreads: Math.min(threads, 4),
      provider: "cpu",
      debug: 0,
    },
    maxNumSentences: 1,
  }));
process.on("message", ({ id, op, samples, text, speed }) => {
  try {
    if (op === "warm") {
      if (hear) listen();
      if (say) speak();
      return process.send({ id, ok: true });
    }
    if (op === "hear") {
      const stream = listen().createStream();
      stream.acceptWaveform({ sampleRate: 16000, samples });
      recognizer.decode(stream);
      return process.send({ id, text: recognizer.getResult(stream).text });
    }
    const audio = speak().generate({ text, sid: 0, speed });
    process.send({ id, samples: audio.samples, rate: audio.sampleRate });
  } catch (e) {
    process.send({ id, error: String(e?.message ?? e).slice(0, 200) });
  }
});
process.on("disconnect", () => process.exit(0));
