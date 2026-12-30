// Un appel avec Reporting, le même code sur le PC et sur le téléphone. Le micro n'est ouvert qu'entre « Appeler » et
// « Raccrocher ». Chaque phrase part au PC, y est transcrite, puis oubliée.
const RATE = 16000,
  FRAME = 0.02;

/** Ce que fait l'appel, en mots. */
export const PHASES = {
  idle: "",
  calling: "Appel en cours…",
  listening: "Je t’écoute",
  hearing: "Tu parles…",
  thinking: "Reporting réfléchit…",
  speaking: "Reporting parle",
  muted: "Micro coupé",
  reconnecting: "Connexion perdue, je réessaie…",
  ended: "Appel terminé",
};
/** Une réponse a deux parts : les faits, écrits par l'application, et l'avis du modèle, présenté comme tel. */
export const partsOf = (m) =>
  m.avisAt === undefined
    ? { facts: m.text, advice: "" }
    : { facts: m.text.slice(0, m.avisAt).trim(), advice: m.text.slice(m.avisAt) };
export const ADVICE_LABEL = "Avis du modèle, pas un fait de ton dossier";
const OFFERED = {
  done: " · fait",
  running: " · en cours",
  uncertain: " · à vérifier : JobPilot s’est coupé pendant l’action",
  declined: " · tu as dit non",
  replaced: " · question reposée plus bas",
};
/** Une proposition sert une seule fois. Après un refus motivé, elle peut être retentée. */
export const offerOf = (s) => {
  const state = s.state ?? (s.done ? "done" : "");
  return { label: (s.ask && !state ? "Oui : " : "") + s.label + (OFFERED[state] ?? ""), closed: state in OFFERED };
};
/** Lit une réponse au fil de l'eau : une ligne JSON par événement. */
export async function readEvents(body, onEvent) {
  const reader = body.getReader(),
    text = new TextDecoder();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    rest += done ? text.decode() : text.decode(value, { stream: true });
    const lines = rest.split("\n");
    rest = lines.pop();
    for (const line of lines) if (line) onEvent(JSON.parse(line));
    if (done) break;
  }
  if (rest.trim()) onEvent(JSON.parse(rest));
}

/**
 * Repère le début et la fin d'une phrase dans des blocs de 20 ms. Le seuil suit le bruit de la pièce.
 * `push` rend null, { type: "start" } ou { type: "end", pcm }.
 */
export function speechDetector({ silence = 0.8, minimum = 0.3, longest = 25, floor = 0.006 } = {}) {
  const before = [];
  let noise = floor,
    loud = 0,
    quiet = 0,
    voiced = 0,
    frames = null;
  return {
    speaking: () => frames !== null,
    reset() {
      frames = null;
      loud = quiet = 0;
      before.length = 0;
    },
    push({ pcm, level }, { harder = false } = {}) {
      // Pendant que Reporting parle, il faut parler plus nettement : sa propre voix ne doit pas le couper.
      const threshold = Math.max(floor * 2, noise * 3) * (harder ? 2.2 : 1),
        active = level > threshold;
      if (!frames) {
        if (!active) noise = noise * 0.97 + level * 0.03;
        before.push(pcm);
        if (before.length > 18) before.shift();
        loud = active ? loud + 1 : Math.max(0, loud - 1);
        if (loud < (harder ? 9 : 5)) return null;
        frames = before.splice(0);
        voiced = loud;
        quiet = 0;
        return { type: "start" };
      }
      frames.push(pcm);
      quiet = active ? 0 : quiet + 1;
      if (active) voiced++;
      const seconds = frames.length * FRAME;
      if (quiet * FRAME < silence && seconds < longest) return null;
      const said = frames,
        spoken = voiced * FRAME;
      frames = null;
      loud = quiet = 0;
      if (spoken < minimum) return { type: "end", pcm: null };
      const all = new Int16Array(said.length * pcm.length);
      said.forEach((block, i) => all.set(block, i * pcm.length));
      return { type: "end", pcm: all };
    },
  };
}
export function toBase64(pcm) {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer;
/** Voix de l'appareil, seulement si elle est locale : aucune lecture par un service distant. */
export function deviceVoice(all = globalThis.speechSynthesis?.getVoices() ?? []) {
  return all.find((v) => v.localService && v.lang.toLowerCase().startsWith("fr")) ?? null;
}
/** Le réseau a manqué : la demande peut repartir. Un refus du PC, lui, a un code et n'est pas insisté. */
const offline = (e) =>
  !(e?.status > 0) &&
  (e?.offline === true ||
    e?.status === 0 ||
    e?.name === "TypeError" ||
    /network|fetch|load failed/i.test(e?.message ?? ""));

/**
 * `link` : { warm(), hear(audio), say(text), ask(text, onEvent, signal), hangup(seconds) } — tous vers le PC.
 * `show` reçoit l'état complet à chaque changement. États : calling, listening, hearing, thinking, speaking, muted,
 * reconnecting, ended.
 */
export function createCall({
  link,
  show,
  workletUrl = "/voice-capture.js",
  now = () => Date.now(),
  wait = (ms) => new Promise((r) => setTimeout(r, ms)),
}) {
  const state = {
    phase: "idle",
    muted: false,
    mic: false,
    level: 0,
    heard: "",
    answer: "",
    error: "",
    startedAt: null,
    voice: "",
  };
  const detector = speechDetector();
  let context = null,
    stream = null,
    node = null,
    source = null,
    turn = null,
    queue = Promise.resolve(),
    playing = null,
    alive = false,
    awake = null,
    shownLevel = 0;
  const set = (changes) => {
    Object.assign(state, changes);
    show({ ...state });
  };
  const idle = () => set({ phase: state.muted ? "muted" : "listening" });

  /** Une coupure du réseau n'arrête pas l'appel : la même demande repart, avec une attente qui grandit. */
  async function steady(work) {
    for (let attempt = 0; ; attempt++) {
      try {
        const result = await work();
        if (state.phase === "reconnecting") idle();
        return result;
      } catch (e) {
        if (!alive || !offline(e) || attempt >= 7) throw e;
        set({ phase: "reconnecting", error: "Connexion perdue, je réessaie…" });
        await wait(Math.min(8000, 500 * 2 ** attempt));
        if (!alive) throw e;
      }
    }
  }
  function hush() {
    turn?.abort();
    turn = null;
    playing?.stop();
    playing = null;
    globalThis.speechSynthesis?.cancel();
    queue = Promise.resolve();
  }
  async function play(text, signal) {
    if (signal.aborted || !alive) return;
    if (state.voice === "pc") {
      const { audio } = await steady(() => link.say(text));
      if (signal.aborted || !alive) return;
      const buffer = await context.decodeAudioData(fromBase64(audio));
      if (signal.aborted || !alive) return;
      set({ phase: "speaking" });
      await new Promise((done) => {
        const player = context.createBufferSource();
        player.buffer = buffer;
        player.connect(context.destination);
        player.onended = done;
        playing = { stop: () => (player.stop(), done()) };
        player.start();
      });
      playing = null;
      return;
    }
    const voice = deviceVoice();
    if (!voice) return;
    set({ phase: "speaking" });
    await new Promise((done) => {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      u.lang = voice.lang;
      u.onend = u.onerror = done;
      playing = { stop: () => (speechSynthesis.cancel(), done()) };
      speechSynthesis.speak(u);
    });
    playing = null;
  }
  async function answer(text) {
    const mine = new AbortController();
    turn = mine;
    set({ phase: "thinking", heard: text, answer: "", error: "" });
    let line = "",
      advised = false;
    const say = (part) => {
      const words = part.trim();
      if (words)
        queue = queue
          .then(() => play(words, mine.signal))
          .catch((e) => !mine.signal.aborted && set({ error: e.message }));
    };
    const flush = (all) => {
      // Phrase par phrase : la voix commence avant la fin de la réponse.
      const cut = all
        ? line.length
        : Math.max(line.lastIndexOf(". "), line.lastIndexOf("! "), line.lastIndexOf("? "), line.lastIndexOf("\n")) + 1;
      if (cut <= 0) return;
      say(line.slice(0, cut));
      line = line.slice(cut);
    };
    try {
      // Une réponse perdue en route n'est pas redemandée : l'action a peut-être été faite. Le texte se relit à l'écran.
      await link.ask(
        text,
        (event) => {
          if (mine.signal.aborted) return;
          if (event.type === "text") {
            // À l'oreille, rien ne distingue un conseil d'un fait : on l'annonce.
            if (event.kind === "avis" && !advised && state.answer) {
              flush(true);
              line = "Mon avis : ";
            }
            advised ||= event.kind === "avis";
            line += event.text;
            set({ answer: state.answer + event.text });
            flush(false);
          }
          if (event.type === "restart") {
            hushVoice();
            line = "";
            advised = false;
            set({ answer: "" });
          }
          if (event.type === "error") set({ error: event.error });
        },
        mine.signal,
      );
      flush(true);
      await queue;
    } catch (e) {
      if (!mine.signal.aborted) {
        set({ error: offline(e) ? "Connexion coupée pendant la réponse : relis-la dans la conversation." : e.message });
        if (offline(e)) await steady(() => link.warm()).catch(() => {});
      }
    }
    if (turn === mine) {
      turn = null;
      if (alive) idle();
    }
  }
  const hushVoice = () => {
    playing?.stop();
    playing = null;
    queue = Promise.resolve();
  };
  async function utterance(pcm) {
    set({ phase: "thinking" });
    try {
      const { text } = await steady(() => link.hear(toBase64(pcm)));
      if (!alive) return;
      if (!text) return idle();
      await answer(text);
    } catch (e) {
      if (alive) {
        set({ error: e.message });
        idle();
      }
    }
  }
  function frame(data) {
    if (!alive || state.muted) return;
    const event = detector.push(data, { harder: state.phase === "speaking" });
    if (Math.abs(data.level - shownLevel) > 0.01) set({ level: (shownLevel = data.level) });
    if (event?.type === "start") {
      // Tu parles : Reporting se tait et le calcul en cours s'arrête.
      hush();
      set({ phase: "hearing", error: "" });
    }
    if (event?.type === "end") event.pcm ? void utterance(event.pcm) : idle();
  }
  // Téléphone : l'écran reste allumé pendant l'appel, et le son repart au retour dans l'application.
  const stayAwake = async () => {
    if (!alive || document.hidden) return;
    void context?.resume().catch(() => {});
    awake = (await navigator.wakeLock?.request("screen").catch(() => null)) ?? null;
    if (!alive) void awake?.release();
  };
  async function start({ pcVoice = false } = {}) {
    if (alive) return;
    alive = true;
    set({
      phase: "calling",
      error: "",
      heard: "",
      answer: "",
      voice: pcVoice ? "pc" : deviceVoice() ? "device" : "none",
      muted: false,
    });
    try {
      // À faire dans le geste « Appeler » : sinon l'iPhone garde le son et le micro fermés.
      context = new (globalThis.AudioContext ?? globalThis.webkitAudioContext)();
      await context.resume();
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
      if (!alive) return release();
      set({ mic: true });
      await context.audioWorklet.addModule(workletUrl);
      source = context.createMediaStreamSource(stream);
      node = new AudioWorkletNode(context, "jobpilot-capture", { numberOfInputs: 1, numberOfOutputs: 0 });
      node.port.onmessage = (e) => frame(e.data);
      source.connect(node);
      // Micro retiré par le système (appel téléphonique, casque débranché) : on le dit au lieu d'écouter dans le vide.
      const [track] = stream.getAudioTracks();
      track.onended = () => alive && hangup("Le micro a été coupé par l’appareil.");
      track.onmute = () =>
        alive && set({ mic: false, error: "Micro suspendu par l’appareil : reviens dans JobPilot." });
      track.onunmute = () => alive && set({ mic: !state.muted, error: "" });
      document.addEventListener("visibilitychange", stayAwake);
      void stayAwake();
      await steady(() => link.warm());
      if (!alive) return;
      set({ startedAt: now() });
      idle();
    } catch (e) {
      const denied = ["NotAllowedError", "SecurityError"].includes(e?.name),
        absent = e?.name === "NotFoundError";
      await hangup(
        denied
          ? "Micro refusé. Autorise-le pour ce site, puis rappelle."
          : absent
            ? "Aucun micro trouvé."
            : (e?.message ?? "Appel impossible."),
      );
    }
  }
  function release() {
    globalThis.document?.removeEventListener("visibilitychange", stayAwake);
    void awake?.release().catch(() => {});
    awake = null;
    source?.disconnect();
    node?.port.close();
    node = source = null;
    for (const track of stream?.getTracks() ?? []) {
      track.onended = track.onmute = track.onunmute = null;
      track.stop();
    }
    stream = null;
    void context?.close().catch(() => {});
    context = null;
  }
  async function hangup(error = "") {
    if (!alive) return;
    alive = false;
    hush();
    detector.reset();
    release();
    const seconds = state.startedAt ? Math.round((now() - state.startedAt) / 1000) : 0;
    set({ phase: "ended", mic: false, level: 0, error, seconds });
    if (state.startedAt) await link.hangup(seconds).catch(() => {});
  }
  function mute(value) {
    if (!alive) return;
    // Piste coupée à la source : le voyant du navigateur s'éteint ou change, rien n'entre.
    for (const track of stream?.getAudioTracks() ?? []) track.enabled = !value;
    detector.reset();
    set({ muted: value, mic: !value, level: 0 });
    if (!turn) idle();
  }
  return { start, hangup, mute, interrupt: () => (hush(), alive && idle()), state: () => ({ ...state }), RATE };
}
