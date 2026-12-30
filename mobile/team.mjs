// L'équipe et son navigateur vus du téléphone : tout se lit et se commande sur le PC, rien n'est gardé ici.
const TONES = {
  running: "info",
  done: "success",
  partial: "warning",
  degraded: "warning",
  deferred: "warning",
  waiting: "warning",
  failed: "error",
  interrupted: "warning",
};
const EVERY = [15, 30, 60, 120, 180, 360, 720, 1440, 2880, 10080];
const LIVE = ["queued", "running", "deferred", "waiting"];
const STEER = { pause: "Mettre en pause", resume: "Reprendre", close: "Fermer" };
const every = (m) => (m < 60 ? m + " min" : m < 1440 ? m / 60 + " h" : m === 1440 ? "1 jour" : m / 1440 + " jours");
const label = (a) =>
  LIVE.includes(a.task?.state)
    ? a.task.label
    : !a.enabled
      ? "Suspendu"
      : a.missing
        ? "À préparer"
        : (a.task?.label ?? "Prêt");

export function teamScreen({ api, ui, reload, show }) {
  const { el, card, txt, pill, actions, heading, row, button, field, date, message } = ui;
  const opened = new Set();
  const ask = async (question, work) => {
    if (!confirm(question)) return;
    await work();
    await reload();
  };
  function agent(a) {
    const shown = LIVE.includes(a.task?.state) || a.enabled ? TONES[a.task?.state] : "";
    const rhythm = el(
      "select",
      { "aria-label": "Fréquence de " + a.name },
      [...new Set([...EVERY.filter((m) => m >= a.minMinutes), a.everyMinutes])]
        .sort((x, y) => x - y)
        .map((m) => el("option", { value: m }, "Toutes les " + every(m))),
    );
    rhythm.value = String(a.everyMinutes);
    rhythm.addEventListener("change", async () => {
      try {
        await api("team/agents/" + a.role, "PATCH", { everyMinutes: Number(rhythm.value) });
      } catch (e) {
        message(e.message);
      }
      await reload().catch((e) => message(e.message));
    });
    const box = el(
      "details",
      { class: "agent", "data-agent": a.role },
      el(
        "summary",
        {},
        el("span", {}, a.name),
        pill(label(a), a.missing && !LIVE.includes(a.task?.state) ? "warning" : shown),
      ),
      txt(a.mission, "muted"),
      a.task?.reason
        ? txt(a.task.reason + (a.task.resumeAt ? " Reprise " + date(a.task.resumeAt) + "." : ""), "warning")
        : null,
      a.task?.action ? txt(a.task.action, "warning") : null,
      a.missing ? txt(a.missing.reason + " À régler sur le PC.", "warning") : null,
      txt(
        (a.task?.finishedAt ? "Dernier passage " + date(a.task.finishedAt) + ". " : "") +
          (a.nextAt ? "Prochain " + date(a.nextAt) + "." : ""),
        "muted",
      ),
      field("Fréquence", rhythm),
      actions(
        a.missing
          ? null
          : button(
              "Lancer",
              async () => {
                await api("team/agents/" + a.role + "/run", "POST", { confirm: true });
                await reload();
              },
              "primary",
            ),
        button(a.enabled ? "Suspendre" : "Activer", async () => {
          await api("team/agents/" + a.role, "PATCH", { enabled: !a.enabled });
          await reload();
        }),
      ),
    );
    box.open = opened.has(a.role);
    box.addEventListener("toggle", () => (box.open ? opened.add(a.role) : opened.delete(a.role)));
    return box;
  }
  const session = (s) =>
    el(
      "div",
      { class: "agent", "data-session": s.id },
      el("div", { class: "row" }, el("strong", {}, s.source), pill(s.label, s.state === "waiting" ? "warning" : "")),
      txt(s.step),
      txt(s.pages + " page(s) · " + s.seen + " annonce(s) vue(s) · " + s.kept + " gardée(s)", "muted"),
      s.url ? txt(s.url, "muted") : null,
      s.reason ? txt(s.reason, "warning") : null,
      s.state === "waiting"
        ? txt(
            "Le site demande une action humaine : fais-la dans la fenêtre ouverte sur le PC, puis reprends.",
            "warning",
          )
        : null,
      actions(
        s.actions.map((op) =>
          button(
            STEER[op],
            async () => {
              await api("browser/sessions/" + encodeURIComponent(s.id) + "/" + op, "POST", {});
              await reload();
            },
            op === "close" ? "danger" : "",
          ),
        ),
      ),
    );
  return function page({ team, browser, executions }) {
    const open = browser.sessions.filter((s) => s.live),
      count = (state) => team.agents.filter((a) => a.task?.state === state).length;
    const start = button(
      team.active ? "Refaire un passage" : "Démarrer l’équipe",
      () =>
        ask("Démarrer l’équipe sur le PC ? Rien n’est envoyé sans ton accord.", () =>
          api("team/start", "POST", { confirm: true }),
        ),
      "primary",
    );
    const stop = (text, cancel, question) =>
      button(
        text,
        () => ask(question, () => api("team/stop", "POST", { confirm: true, cancel })),
        cancel ? "danger" : "",
      );
    show(
      heading("L’équipe", "Les 22 agents travaillent sur ton PC. Tu les commandes d’ici."),
      card(
        el("h2", {}, team.active ? "Équipe active" : "Équipe en pause"),
        txt(
          count("running") +
            " au travail · " +
            count("queued") +
            " en file · " +
            count("deferred") +
            " reporté(s) · " +
            count("waiting") +
            " en attente de toi",
          "muted",
        ),
        actions(
          start,
          team.active
            ? stop("Mettre en pause", false, "Mettre l’équipe en pause ? Les tâches en file se terminent.")
            : null,
          team.active
            ? stop(
                "Tout arrêter",
                true,
                "Arrêter l’équipe et annuler ses tâches ? Le travail déjà enregistré est gardé.",
              )
            : null,
        ),
      ),
      card(
        el("h2", {}, "Navigateur du PC"),
        open.length ? open.map(session) : txt("Aucune page en cours de lecture.", "muted"),
      ),
      ...team.stages.map((name, i) => card(el("h2", {}, name), team.agents.filter((a) => a.stage === i).map(agent))),
      card(
        el("h2", {}, "Derniers résultats"),
        executions.executions.length
          ? executions.executions
              .slice(0, 12)
              .map((x) =>
                row(
                  x.agent,
                  (x.produced || x.reason || "Rien de produit") +
                    " · " +
                    (x.model ? "modèle " + x.model : "règles") +
                    (x.fallback ? " (modèle sans réponse)" : "") +
                    " · " +
                    date(x.startedAt),
                  pill(x.label, TONES[x.state] ?? ""),
                ),
              )
          : txt("Aucun passage enregistré.", "muted"),
      ),
      button("Actualiser", reload),
    );
  };
}
