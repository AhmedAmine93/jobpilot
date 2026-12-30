// Voix locales facultatives : reconnaissance Whisper et synthèse Piper, exécutées sur ce PC par sherpa-onnx.
// Chaque archive est épinglée : adresse, taille et empreinte. Rien n'est téléchargé sans la commande du candidat.
import fs from "node:fs";
import path from "node:path";

const RELEASES = "https://github.com/k2-fsa/sherpa-onnx/releases/download/";
const whisper = (id, size, more) => ({
  id: "whisper-" + id,
  kind: "hear",
  folder: "sherpa-onnx-whisper-" + id,
  url: RELEASES + "asr-models/sherpa-onnx-whisper-" + id + ".tar.bz2",
  files: { encoder: id + "-encoder.int8.onnx", decoder: id + "-decoder.int8.onnx", tokens: id + "-tokens.txt" },
  licence: "MIT (Whisper, OpenAI)",
  bytes: size,
  ...more,
});
/** Du plus fidèle au plus léger : le premier présent sur le disque est utilisé. */
export const VOICE_PACKS = Object.freeze([
  whisper("turbo", 563790207, {
    label: "Whisper turbo",
    sha256: "b11acbbcd660b44a8e0df33724feb5aaa709cf65668f2823d59f656312544f22",
    ramMiB: 1600,
  }),
  whisper("small", 639387718, {
    label: "Whisper small",
    sha256: "486a46afbb7ba798507190ffe02fea2dd726049af212e774537efac6afb210a6",
    ramMiB: 700,
  }),
  whisper("base", 207557382, {
    label: "Whisper base, se trompe plus souvent",
    sha256: "911b2083efd7c0dca2ac3b358b75222660dc09fb716d64fbfc417ba6c99ff3de",
    ramMiB: 350,
  }),
  {
    id: "piper-siwis",
    kind: "say",
    label: "Voix française Siwis",
    folder: "vits-piper-fr_FR-siwis-medium",
    url: RELEASES + "tts-models/vits-piper-fr_FR-siwis-medium.tar.bz2",
    files: { model: "fr_FR-siwis-medium.onnx", tokens: "tokens.txt", dataDir: "espeak-ng-data" },
    licence: "CC BY 4.0 (voix SIWIS), prononciation espeak-ng GPL 3",
    bytes: 67207459,
    sha256: "375909aa30842b3a4efa10b1beb1d761af792960ae6873b4d53889f96c66195b",
    ramMiB: 120,
  },
]);
export const packPaths = (dir, pack) =>
  Object.fromEntries(Object.entries(pack.files).map(([name, file]) => [name, path.join(dir, pack.folder, file)]));
export const packInstalled = (dir, pack) => Object.values(packPaths(dir, pack)).every((file) => fs.existsSync(file));
/** Conseil selon la mémoire : le modèle fidèle demande environ 1,6 Go pendant un appel. */
export const recommendedHearing = (totalGiB) =>
  totalGiB >= 13 ? "whisper-turbo" : totalGiB >= 7 ? "whisper-small" : "whisper-base";
