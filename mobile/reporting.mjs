// Parler à Reporting depuis le téléphone, par écrit ou de vive voix. Le modèle, la transcription et la voix sont sur le PC.
import { ADVICE_LABEL, createCall, offerOf, partsOf, PHASES, readEvents } from "../public/voice-call.mjs";

export function reportingScreen({ api, stream, ui, show, redraw, openView }) {
  const { el, card, txt, pill, actions, heading, row, button, message, date } = ui;
  const bar = document.getElementById("call");
  let overview = null,
    voice = null,
    talk = null,
    draft = null,
    typed = "",
    writing = null,
    call = null,
    live = null;
  const at = (op = "") => "assistant/conversations/" + encodeURIComponent(talk.id) + op;

  async function load() {
    [overview, voice] = await Promise.all([api("assistant"), api("voice")]);
    if (talk) talk = await api(at()).catch(() => null);
  }
  async function ensure() {
    if (!talk) talk = { ...(await api("assistant/conversations", "POST", {})), messages: [] };
    return talk.id;
  }
  async function ask(text, onEvent, signal, channel = "text") {
    await ensure();
    await readEvents(await stream(at("/messages"), { text, channel }, signal), onEvent);
  }
  async function send(text) {
    const words = text.trim();
    if (!words || draft) return;
    typed = "";
    draft = { question: words, text: "", advice: "", action: "" };
    writing = new AbortController();
    page();
    try {
      await ask(
        words,
        (event) => {
          if (event.type === "text") draft[event.kind === "avis" ? "advice" : "text"] += event.text;
          if (event.type === "restart") draft.text = draft.advice = "";
          if (event.type === "action") draft.action = (event.action?.label ?? "") + "…";
          if (event.type === "error") message(event.error);
          paint();
        },
        writing.signal,
      );
    } catch (e) {
      if (!writing.signal.aborted) {
        message(e.message);
        typed = words;
      }
    }
    draft = null;
    await load().catch(() => {});
    redraw();
  }
  /** Le texte arrive plusieurs fois par seconde : seule la bulle en cours change, la saisie n'est pas touchée. */
  function paint() {
    const box = document.getElementById("answer");
    const advice = draft.advice.trim();
    if (box)
      box.textContent = [
        draft.action,
        draft.text || (advice ? "" : "Reporting réfléchit…"),
        advice && ADVICE_LABEL + " :\n" + advice,
      ]
        .filter(Boolean)
        .join("\n");
  }
  const bubble = (m) => {
    if (m.author === "call") return txt(m.text + " · " + date(m.at), "muted");
    if (m.author === "candidate") return el("div", { class: "bubble mine" }, m.text);
    const { facts, advice } = partsOf(m);
    return el(
      "div",
      { class: "bubble" },
      m.action
        ? txt((m.action.ok ? "✓ Fait : " : "✗ Pas fait : ") + m.action.label, m.action.ok ? "" : "warning")
        : null,
      facts ? txt(facts) : null,
      advice ? [txt(ADVICE_LABEL, "muted"), txt(advice, "advice")] : null,
      (m.suggestions ?? []).map((s, index) => {
        const { label, closed } = offerOf(s);
        if (closed) return txt(label, "muted");
        return button(label, async () => {
          try {
            await api("assistant/messages/" + encodeURIComponent(m.id) + "/accept", "POST", { index, confirm: true });
          } finally {
            await load();
            redraw();
          }
        });
      }),
      (m.notes ?? []).map((n) => txt(n, "muted")),
      el("small", {}, (m.channel === "voice" ? "Appel · " : "") + m.engine + " · " + date(m.at)),
    );
  };

  function start() {
    if (call) return;
    if (!voice?.ready)
      throw Error("Module de voix absent du PC : lance-y « " + (voice?.command ?? "npm run setup -- voice") + " ».");
    if (!voice.settings.enabled)
      throw Error("Autorise d’abord la voix sur le PC : Reporting, puis « Voix, mémoire et synthèses ».");
    call = createCall({
      show: (state) => ((live = state), drawCall()),
      link: {
        warm: async () => (await ensure(), api("voice/warm", "POST", {}, 120_000)),
        hear: (audio) => api("voice/hear", "POST", { audio }, 60_000),
        say: (text) => api("voice/say", "POST", { text }, 60_000),
        ask: (text, onEvent, signal) => ask(text, onEvent, signal, "voice"),
        hangup: (seconds) => api(at("/call"), "POST", { seconds }),
      },
    });
    void call.start({ pcVoice: !!voice.say });
  }
  function drawCall() {
    bar.hidden = !live;
    if (!live) return bar.replaceChildren();
    const over = live.phase === "ended";
    if (over) call = null;
    bar.replaceChildren(
      el(
        "div",
        { class: "call-who" },
        el("span", { class: "face", "data-phase": live.phase, "aria-hidden": "true" }, el("i")),
        el("span", { class: "mic" + (live.mic ? " on" : ""), "aria-hidden": "true" }),
        el("strong", {}, "Reporting"),
        el("small", { role: "status" }, PHASES[live.phase] + " · " + (live.mic ? "micro ouvert" : "micro fermé")),
      ),
      ...[
        live.heard ? txt("Toi : " + live.heard) : null,
        live.answer ? txt("Reporting : " + live.answer) : null,
        live.error ? txt(live.error, "warning") : null,
        live.voice === "none" && !over ? txt("Aucune voix disponible : les réponses s’affichent ici.", "muted") : null,
      ].filter(Boolean),
      over
        ? actions(button("Fermer", async () => ((live = null), drawCall(), await load(), redraw())))
        : actions(
            button(live.muted ? "Rouvrir le micro" : "Couper le micro", () => call.mute(!live.muted)),
            ["speaking", "thinking"].includes(live.phase) ? button("L’interrompre", () => call.interrupt()) : null,
            button("Raccrocher", () => call.hangup(), "danger"),
          ),
    );
  }

  function page() {
    const input = el("textarea", {
      rows: 2,
      maxlength: 2000,
      placeholder: "Écris à Reporting…",
      "aria-label": "Message à Reporting",
    });
    input.value = typed;
    input.addEventListener("input", () => (typed = input.value));
    const feed = el(
      "div",
      { class: "talk", role: "log" },
      (talk?.messages ?? []).map(bubble),
      draft
        ? [
            el("div", { class: "bubble mine" }, draft.question),
            el("div", { class: "bubble", id: "answer", "aria-busy": "true" }, "Reporting réfléchit…"),
          ]
        : null,
      !talk?.messages?.length && !draft
        ? txt("Écris ou appelle. Tu peux préciser, répondre, changer de sujet.", "muted")
        : null,
    );
    show(
      heading(
        "Reporting",
        "Ton interlocuteur. Il répond avec des faits, donne son avis à part et n’agit que sur un ordre clair.",
      ),
      overview.engine.code === "ready"
        ? null
        : card(txt(overview.engine.message + " " + (overview.engine.action ?? ""), "warning")),
      overview.attention.length
        ? card(
            el("h2", {}, "T’attend"),
            overview.attention.map((a) => txt(a.text)),
          )
        : null,
      card(
        actions(
          button("Appeler", start, "primary"),
          talk ? button("Nouvelle conversation", () => ((talk = null), page())) : null,
        ),
        feed,
        !talk && !draft ? actions(overview.starters.map((s) => button(s, () => send(s)))) : null,
        el(
          "div",
          { class: "composer" },
          input,
          draft ? button("Arrêter", () => writing.abort()) : button("Envoyer", () => send(input.value), "primary"),
        ),
        txt("Il ne peut ni envoyer un message, ni déposer une candidature, ni supprimer une donnée.", "muted"),
      ),
      !talk && overview.conversations.length
        ? card(
            el("h2", {}, "Conversations"),
            overview.conversations.slice(0, 20).map((c) =>
              row(
                c.title,
                date(c.updatedAt),
                button("Ouvrir", async () => ((talk = { id: c.id }), await load(), page())),
              ),
            ),
          )
        : null,
    );
    feed.lastElementChild?.scrollIntoView?.({ block: "nearest" });
  }
  return {
    page,
    load,
    busy: () => !!draft || document.activeElement?.tagName === "TEXTAREA",
    calling: () => !!call,
    /** Reporting t'appelle : une bannière, jamais un micro ouvert tout seul. */
    ring(alert, settle) {
      if (call || live) return;
      bar.hidden = false;
      const close = () => ((bar.hidden = true), bar.replaceChildren());
      bar.replaceChildren(
        el("strong", {}, "Reporting t’appelle"),
        txt("Un agent est bloqué et attend une décision."),
        actions(
          button(
            "Répondre",
            () => {
              close();
              start();
              void settle(alert);
              void openView("reporting");
            },
            "primary",
          ),
          button("Plus tard", async () => (close(), await settle(alert))),
        ),
      );
    },
    /** Session fermée ou données effacées : l'appel se coupe et rien ne reste à l'écran. */
    clear() {
      writing?.abort();
      void call?.hangup();
      overview = voice = talk = draft = call = live = null;
      typed = "";
      bar.hidden = true;
      bar.replaceChildren();
    },
    prepare: async () => (voice ??= await api("voice")),
  };
}
