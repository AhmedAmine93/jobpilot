// Boucle réelle du module de voix : ce PC lit une phrase, l'écoute, et doit retrouver les mots. Rien ne sort du PC.
// Prérequis : npm run setup -- voice
import assert from "node:assert/strict";
import os from "node:os";
import { speakable, voiceService } from "../lib/voice.mjs";
import { voiceFolder } from "../server/voice-folder.mjs";
import { toBase64 } from "../public/voice-call.mjs";

const kept = new Map();
const voice = voiceService({ dir: voiceFolder(), get: (k, d) => kept.get(k) ?? d, set: (k, v) => kept.set(k, v) });
const status = voice.status();
if (!status.ready || !status.say)
  throw Error("Module de voix incomplet : " + status.missing.join(", ") + ". Lance " + status.command);
await assert.rejects(voice.hear("AAAA"), { status: 403 }, "rien ne s'écoute sans accord");
voice.configure({ enabled: true });

/** Ramène un WAV à 16 kHz, comme le micro. */
function heard(audio) {
  const file = Buffer.from(audio, "base64"),
    rate = file.readUInt32LE(24),
    pcm = new Int16Array(file.buffer.slice(file.byteOffset + 44, file.byteOffset + file.length)),
    out = new Int16Array(Math.floor((pcm.length * 16000) / rate));
  for (let i = 0; i < out.length; i++) out[i] = pcm[Math.floor((i * rate) / 16000)];
  return out;
}
let failed = 0;
const from = performance.now();
await voice.warm();
console.log(
  "Chargement : " + Math.round(performance.now() - from) + " ms · " + status.hear.label + " · " + status.say.label,
);
for (const [text, words] of [
  ["Lance le guetteur, s'il te plaît.", /guetteur/i],
  ["Cherche des offres de support applicatif à Saint-Denis.", /support applicatif.*saint.denis/i],
  ["Qu'est-ce que mes agents ont fait cette nuit ?", /agents.*nuit/i],
]) {
  // La voix de synthèse change un peu à chaque lecture : trois essais, et le compte est affiché.
  let understood = 0;
  for (let i = 0; i < 3; i++) {
    const said = await voice.say(speakable(text)),
      back = await voice.hear(toBase64(heard(said.audio)));
    if (words.test(back.text)) understood++;
    console.log("       « " + back.text + " » · lecture " + said.ms + " ms, écoute " + back.ms + " ms");
  }
  if (understood < 2) failed++;
  console.log((understood < 2 ? "ÉCHEC " : "ok    ") + understood + " fois sur 3 : " + text);
}
const silence = await voice.hear(toBase64(new Int16Array(16000)));
console.log((silence.text === "" ? "ok    " : "ÉCHEC ") + "une seconde de silence ne dit rien");
if (silence.text) failed++;
voice.stop();
console.log(failed ? failed + " phrase(s) mal comprise(s)" : "Voix locale : réussi sur " + os.platform());
process.exit(failed ? 1 : 0);
