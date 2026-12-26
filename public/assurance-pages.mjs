// Reporting, incidents et assistance. Le serveur décide ; ces écrans affichent et demandent confirmation.
import {
  action,
  details,
  el,
  empty,
  field,
  input,
  link,
  load,
  page,
  panel,
  pill,
  row,
  select,
  when,
} from "./dom-kit.mjs";

const day = (offset = 0) =>
  new Date(Date.now() + offset * 86400000).toLocaleDateString("en-CA", { timeZone: "Europe/Paris" });
const query = (values) => new URLSearchParams(Object.entries(values).filter(([, v]) => v)).toString();
const TONES = { constat: "green", hypothèse: "amber", inconnu: "" };

// --- Reporting ---
function report(root, { api, state }) {
  const view = page(root, "Reporting IA", "Pose tes questions, enchaîne les précisions et vérifie chaque chiffre.");
  const filters = { from: day(-6), to: day(), category: "", agent: "" };
  let data = null;
  let metrics = null;
  async function send(message) {
    await api("/api/reporting/ask", "POST", { message });
    data = await api("/api/reporting");
    render();
  }
  async function measure() {
    metrics = await api("/api/reporting/metrics?" + query(filters));
    render();
  }
  function bubble(turn) {
    const answer = el("div", "bubble", turn.answer.text);
    for (const fact of turn.answer.facts) {
      const line = el("p", "fact");
      line.append(pill(fact.type, TONES[fact.type]), document.createTextNode(" " + fact.text));
      answer.append(line);
    }
    if (turn.answer.options.length) {
      const options = el("div", "actions");
      for (const option of turn.answer.options) options.append(action(view, option, () => send(option)));
      answer.append(options);
    }
    if (turn.answer.sources.length)
      answer.append(
        details(
          turn.answer.sources.length + " événement(s) source",
          ...turn.answer.sources.map((s) => el("small", "", when(s.at) + " · " + s.type + " · " + s.eventId)),
        ),
      );
    answer.append(el("small", "", "Reporting · " + when(turn.at)));
    return [el("div", "bubble mine", turn.message), answer];
  }
  function render() {
    if (!root.isConnected) return;
    const feed = el("div", "chat-feed");
    feed.setAttribute("role", "log");
    feed.append(...data.turns.flatMap(bubble));
    if (!data.turns.length)
      feed.append(empty("Exemple : « Combien de candidatures cette semaine ? », puis « Et la semaine dernière ? »."));
    const chips = el("div", "actions");
    for (const text of ["Bilan", "Candidatures cette semaine", "Offres compatibles ce mois", "Erreurs hier"])
      chips.append(action(view, text, () => send(text)));
    const form = el("form", "chat-form");
    const question = input("text", "", {
      maxLength: 240,
      required: true,
      placeholder: "Ex. Pourquoi l’offre de Novalys a été écartée ?",
    });
    question.setAttribute("aria-label", "Question à Reporting");
    const submit = el("button", "btn primary", "Envoyer");
    submit.type = "submit";
    form.append(question, submit);
    form.onsubmit = async (event) => {
      event.preventDefault();
      submit.disabled = true;
      try {
        await send(question.value);
      } catch (error) {
        view.feedback.textContent = error.message;
        submit.disabled = false;
      }
    };
    const digest = select(
      [
        ["off", "Aucune"],
        ["daily", "Chaque jour"],
        ["weekly", "Chaque semaine"],
      ],
      data.settings.digest,
    );
    const keep = input("number", String(data.settings.retentionDays), { min: "1", max: "365" });
    const settings = details(
      "Réglages de la conversation",
      field("Synthèse périodique (notification locale)", digest),
      field("Conserver les échanges (jours)", keep),
      action(view, "Enregistrer", async () => {
        if (
          digest.value !== "off" &&
          digest.value !== data.settings.digest &&
          !confirm("Recevoir cette synthèse dans les notifications ?")
        )
          return;
        data.settings = await api("/api/reporting/settings", "PATCH", {
          digest: digest.value,
          retentionDays: Number(keep.value),
          confirm: true,
        });
        view.feedback.textContent = "Réglages enregistrés.";
      }),
      action(view, "Effacer la conversation", async () => {
        if (!confirm("Effacer toute la conversation avec Reporting ?")) return;
        await api("/api/reporting/clear", "POST", { confirm: true });
        data = await api("/api/reporting");
        render();
      }),
    );
    const controls = el("div", "filter-row");
    const from = input("date", filters.from);
    const to = input("date", filters.to);
    const category = select([["", "Tous les métiers"], ...state.data.categories.map((c) => [c, c])], filters.category);
    controls.append(
      field("Du", from),
      field("Au", to),
      field("Métier", category),
      action(
        view,
        "Appliquer",
        async () => {
          Object.assign(filters, { from: from.value, to: to.value, category: category.value });
          await measure();
        },
        "primary",
      ),
      action(view, "Exporter (Markdown)", async () => {
        const { content } = await api("/api/reporting/report?" + query({ ...filters, format: "markdown" }));
        const url = URL.createObjectURL(new Blob([content], { type: "text/markdown" }));
        Object.assign(document.createElement("a"), { href: url, download: "Rapport-JobPilot.md" }).click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }),
    );
    const grid = el("div", "aurora-report-grid");
    for (const m of Object.values(metrics.metrics)) {
      const card = el("article", "aurora-report-kpi");
      card.append(el("strong", "", m.count === null ? "—" : String(m.count)), el("small", "", m.label));
      grid.append(card);
    }
    const gap = metrics.reconciliation.missingEvents.length + metrics.reconciliation.missingDossiers.length;
    const layout = el("div", "split");
    const notes = [
      el(
        "p",
        "small",
        metrics.unknownCompatibility + " offre(s) de compatibilité inconnue. « — » : mesure non rattachée à un métier.",
      ),
    ];
    if (gap)
      notes.push(
        el("p", "notice warn", gap + " écart(s) entre le journal et les dossiers : à vérifier dans Candidatures."),
      );
    layout.append(panel("Conversation", feed, chips, form, settings), panel("Indicateurs", controls, grid, ...notes));
    view.content.replaceChildren(layout);
    feed.scrollTop = feed.scrollHeight;
  }
  return load(root, view, async () => {
    [data, metrics] = await Promise.all([api("/api/reporting"), api("/api/reporting/metrics?" + query(filters))]);
    render();
  });
}

// --- Incidents ---
const ROLE = {
  reporting: "Reporting",
  analyst: "Analyste",
  application: "Candidatures",
  quality: "Qualité",
  predictive: "Prédiction",
  candidate: "Toi",
};
const ACTION_STATES = { proposed: "À décider", approved: "Approuvée", done: "Terminée", rejected: "Refusée" };
function incidents(root, { api, state }) {
  const view = page(
    root,
    "Incidents",
    "Signale une candidature inadaptée, suspends les envois et reprends après correction.",
  );
  let data = null;
  let current = null;
  let slots = null;
  const path = () => "/api/incidents/" + encodeURIComponent(current.id);
  const act = async (op, body = {}) => {
    current = await api(path() + "/" + op, "POST", { expectedVersion: current.version, ...body });
    render();
  };
  async function show(id) {
    current = await api("/api/incidents/" + encodeURIComponent(id));
    slots = null;
    render();
  }
  async function reload() {
    data = await api("/api/incidents");
    current = null;
    render();
  }
  function opening() {
    const job = select(
      state.data.jobs.slice(0, 500).map((j) => [j.id, j.title + " — " + j.company]),
      data.suspects[0]?.jobId || state.data.jobs[0]?.id,
    );
    const kind = select(Object.entries(data.kinds), "mismatch");
    const reason = Object.assign(el("textarea"), { rows: 3, maxLength: 1000 });
    return panel(
      "Signaler",
      field("Offre concernée", job),
      field("Type", kind),
      field("Ce qui ne va pas (10 caractères minimum)", reason),
      el(
        "p",
        "hint",
        "Les envois de cette offre sont suspendus. Si la candidature est déjà partie, tous les envois du profil le sont.",
      ),
      action(
        view,
        "Ouvrir l’incident",
        async () => {
          if (!confirm("Ouvrir l’incident et suspendre les envois concernés ?")) return;
          current = await api("/api/incidents", "POST", {
            jobId: job.value,
            kind: kind.value,
            reason: reason.value,
            confirm: true,
          });
          data = await api("/api/incidents");
          render();
        },
        "primary",
      ),
    );
  }
  function overview() {
    const list = data.incidents.map((i) => {
      const end = el("div", "actions");
      end.append(
        pill(i.state === "open" ? "Ouvert" : "Clos", i.state === "open" ? "rose" : "green"),
        action(view, "Ouvrir", () => show(i.id)),
      );
      return row(i.label, i.title + " · " + i.company + " · " + when(i.openedAt), end);
    });
    const suspects = data.suspects.map((s) =>
      row(s.title + " — " + s.company, "Déjà transmise, hors critères : " + s.excluded.join(", ")),
    );
    const grid = el("div", "split");
    grid.append(
      panel(
        "Suivi",
        ...(list.length ? list : [empty("Aucun incident.")]),
        ...(suspects.length ? [el("h3", "", "À examiner"), ...suspects] : []),
      ),
      opening(),
    );
    view.content.replaceChildren(grid);
  }
  function detail() {
    const open = current.state === "open";
    const head = panel(
      current.label + " — " + current.title,
      el("p", "", current.reason),
      row(
        "Envois suspendus",
        current.hold === "profile" ? "Tout le profil" : "Cette offre",
        pill(open ? "Ouvert" : "Clos", open ? "rose" : "green"),
      ),
      ...(current.recurrence
        ? [el("p", "notice warn", current.recurrence + " incident(s) du même type sur 90 jours.")]
        : []),
      ...current.evidence.criteria.trace.map((t) =>
        row(
          t.label,
          "Attendu : " + t.expected + " · Annonce : " + (t.found ?? "non précisé"),
          pill(
            { matched: "Respecté", excluded: "Non respecté", unknown: "Inconnu" }[t.status],
            { matched: "green", excluded: "rose" }[t.status] || "",
          ),
        ),
      ),
      action(view, "Retour à la liste", reload),
    );
    const notes = current.entries.filter((e) => ["note", "answer"].includes(e.kind));
    const facts = current.entries.findLast((e) => e.kind === "meeting")?.payload;
    const talk = Object.assign(el("textarea"), { rows: 2, maxLength: 1000 });
    const role = select([
      ["", "Remarque générale"],
      ["analyst", "Question à l’Analyste"],
      ["application", "Question à Candidatures"],
      ["quality", "Question à Qualité"],
      ["predictive", "Question à Prédiction"],
    ]);
    const meeting = panel(
      "Réunion d’urgence",
      ...(current.slot ? [el("p", "", "Créneau réservé : " + when(current.slot.start))] : []),
      ...(open && !current.slot
        ? [
            action(view, "Proposer des créneaux", async () => {
              slots = await api(path() + "/slots");
              render();
            }),
          ]
        : []),
      ...(slots && !current.slot
        ? [
            el("p", "hint", slots.notice),
            ...slots.slots.map((s) =>
              action(view, when(s.start), async () => {
                if (confirm("Réserver ce créneau dans ton agenda JobPilot ?"))
                  await act("reserve", { start: s.start, end: s.end, confirm: true });
              }),
            ),
          ]
        : []),
      ...(open
        ? [
            action(
              view,
              facts ? "Rouvrir la réunion" : "Ouvrir la réunion maintenant",
              async () => {
                if (confirm("Réunir les agents concernés ?")) await act("meeting", { confirm: true });
              },
              "primary",
            ),
            link("Parler dans la Salle des agents", "room"),
          ]
        : []),
      ...Object.entries(facts?.statements || {}).map(([name, text]) => row(ROLE[name] || name, text)),
      ...notes.map((n) => el("div", "bubble" + (n.author === "candidate" ? " mine" : ""), n.payload.text)),
      ...(open
        ? [
            field("Destinataire", role),
            field("Ta remarque ou ta question", talk),
            action(view, "Consigner", () =>
              act("say", { text: talk.value, ...(role.value ? { role: role.value } : {}) }),
            ),
          ]
        : []),
    );
    const title = input("text", "", { maxLength: 200 });
    const due = input("date", day(7));
    const criterion = input("text", "", { maxLength: 300 });
    const salary = input("number", "", { min: "0", max: "500000" });
    const experience = input("number", "", { min: "0", max: "50" });
    const plan = panel(
      "Plan correctif",
      ...current.actions.map((a) => {
        const buttons = el("div", "actions");
        const decide = (label, decision, extra = () => ({})) =>
          action(view, label, async () => {
            const more = extra();
            if (more && confirm(label + " ?"))
              await act("decide", { actionId: a.id, decision, confirm: true, ...more });
          });
        buttons.append(pill(ACTION_STATES[a.state], { done: "green", rejected: "rose" }[a.state] || "amber"));
        if (open && a.state === "proposed") buttons.append(decide("Approuver", "approve"), decide("Refuser", "reject"));
        if (open && a.state === "approved")
          buttons.append(
            decide("Terminer", "done", () => {
              const proof = prompt("Quelle preuve montre que c’est fait ?");
              return proof ? { proof } : null;
            }),
          );
        if (open && a.previous) buttons.append(decide("Restaurer les critères", "rollback"));
        const change = a.change
          ? " · Critères : " +
            Object.entries(a.change)
              .map(([k, v]) => k + " → " + v)
              .join(", ")
          : "";
        return row(
          a.title,
          (ROLE[a.owner] || a.owner) + " · avant le " + a.due + " · réussite : " + a.criterion + change,
          buttons,
        );
      }),
      ...(open
        ? [
            details(
              "Ajouter une action",
              field("Décision", title),
              field("Échéance", due),
              field("Critère de réussite", criterion),
              field("Nouveau salaire minimum annuel (facultatif)", salary),
              field("Nouvelle expérience maximum en années (facultatif)", experience),
              action(view, "Proposer", () => {
                const criteria = {
                  ...(salary.value ? { minSalary: Number(salary.value) } : {}),
                  ...(experience.value ? { maxExperience: Number(experience.value) } : {}),
                };
                return act("plan", {
                  title: title.value,
                  owner: "candidate",
                  due: due.value,
                  criterion: criterion.value,
                  ...(Object.keys(criteria).length ? { change: { criteria } } : {}),
                });
              }),
            ),
          ]
        : []),
    );
    const simulation = current.entries.findLast((e) => e.kind === "simulation")?.payload;
    const conclusion = Object.assign(el("textarea"), { rows: 2, maxLength: 1000 });
    const accept = input("checkbox");
    const resume = panel(
      "Simulation et reprise",
      ...(simulation
        ? [
            el(
              "p",
              simulation.caught ? "notice green" : "notice warn",
              simulation.caught
                ? "Le même cas serait maintenant bloqué : " + simulation.reasons.join(", ") + "."
                : "Le même cas passerait encore avec les règles actuelles.",
            ),
            el(
              "p",
              "small",
              simulation.toRevalidate +
                " dossier(s) validé(s) à régénérer · " +
                simulation.pending.length +
                " dossier(s) en attente contrôlé(s).",
            ),
          ]
        : [empty("Aucune simulation.")]),
      ...(open
        ? [
            action(view, "Simuler avec les critères actuels", () => act("simulate")),
            field("Conclusion (10 caractères minimum)", conclusion),
            ...(simulation && !simulation.caught ? [field("J’accepte que ce cas puisse se reproduire", accept)] : []),
            action(
              view,
              "Clôturer et reprendre les envois",
              async () => {
                if (confirm("Clôturer l’incident ? Aucun envoi n’est relancé automatiquement."))
                  await act("resolve", { resolution: conclusion.value, acceptUncaught: accept.checked, confirm: true });
              },
              "primary",
            ),
          ]
        : [el("p", "", current.resolution)]),
      details("Compte rendu", el("pre", "", current.minutes)),
    );
    const grid = el("div", "split");
    grid.append(head, meeting, plan, resume);
    view.content.replaceChildren(grid);
  }
  const render = () => root.isConnected && (current ? detail() : overview());
  return load(root, view, reload);
}

// --- Assistance ---
const SERVICE = {
  ok: ["Conforme", "green"],
  warning: ["À surveiller", "amber"],
  error: ["À corriger", "rose"],
  optional: ["Facultatif", ""],
  unknown: ["Inconnu", ""],
};
function assist(root, { api }) {
  const view = page(
    root,
    "Assistance",
    "Comprendre, réparer et surveiller ton installation. Rien n’est exécuté à ta place.",
  );
  let answers = [];
  let security = null;
  function render(maintenance, diagnostic) {
    const question = input("text", "", { maxLength: 240, placeholder: "Ex. Comment restaurer une sauvegarde ?" });
    const ask = action(
      view,
      "Chercher",
      async () => {
        answers = [await api("/api/support/ask", "POST", { question: question.value })];
        render(maintenance, diagnostic);
      },
      "primary",
    );
    const docs = panel(
      "Agent Documentation",
      field("Ta question sur JobPilot", question),
      ask,
      ...answers.flatMap((a) =>
        a.accepted
          ? a.results.map((r) => {
              const box = el("div", "subsection");
              box.append(
                el("h3", "", r.title),
                el("p", "", r.excerpt),
                el("small", "", r.file + " · version " + a.version),
              );
              if (r.screen) box.append(link("Ouvrir l’écran", r.screen));
              return box;
            })
          : [el("p", "notice", a.message)],
      ),
    );
    const services = panel(
      "Agent Maintenance",
      ...maintenance.services.map((s) => {
        const [label, tone] = SERVICE[s.state];
        const item = row(s.id, s.detail, pill(label, tone));
        if (!s.proposal) return item;
        const box = el("div", "subsection");
        box.append(
          item,
          details(
            s.proposal.title,
            ...s.proposal.steps.map((x) => el("p", "small", x)),
            el("p", "small", "Retour arrière : " + s.proposal.rollback),
            el("small", "", s.proposal.doc),
          ),
        );
        return box;
      }),
    );
    const failures = panel(
      "Agent Diagnostic · 7 jours",
      ...(diagnostic.groups.length
        ? diagnostic.groups.map((g) => {
            const c = diagnostic.causes[g.cause];
            const box = el("div", "subsection");
            box.append(
              row(g.label, g.count + " fois · dernière : " + when(g.lastAt), pill(c.label, "amber")),
              details("Que faire ?", ...c.procedure.map((x) => el("p", "small", x)), el("p", "small", c.escalate)),
            );
            return box;
          })
        : [empty("Aucune erreur sur la période.")]),
      action(view, "Exporter le diagnostic (sans donnée personnelle)", async () => {
        const url = URL.createObjectURL(
          new Blob([JSON.stringify(await api("/api/support/bundle"), null, 2)], { type: "application/json" }),
        );
        Object.assign(document.createElement("a"), { href: url, download: "Diagnostic-JobPilot.json" }).click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }),
    );
    const update = async (request) => {
      security = await request;
      render(maintenance, diagnostic);
    };
    const watch = panel(
      "Agent Cybersécurité",
      el("p", "small", security.notice),
      ...(security.alerts.length
        ? security.alerts.map((a) => {
            const buttons = el("div", "actions");
            buttons.append(
              pill(
                a.state === "open" ? "Ouverte" : "Close",
                a.state === "open" ? (a.severity === "critical" ? "rose" : "amber") : "",
              ),
            );
            if (a.state === "open")
              buttons.append(
                action(
                  view,
                  "Clore",
                  () =>
                    confirm("Clore cette alerte après vérification ?") &&
                    update(api("/api/support/security/close", "POST", { id: a.id, confirm: true })),
                ),
              );
            return row(a.label + " (" + a.count + ")", a.advice, buttons);
          })
        : [empty("Aucune alerte.")]),
      action(view, "Analyser maintenant", () => update(api("/api/support/security/scan", "POST", { confirm: true }))),
      action(
        view,
        security.policy.pauseOnCritical
          ? "Ne plus suspendre automatiquement"
          : "Suspendre la file en cas d’alerte critique",
        () =>
          confirm("Modifier la politique de confinement ?") &&
          update(
            api("/api/support/security/policy", "POST", {
              pauseOnCritical: !security.policy.pauseOnCritical,
              confirm: true,
            }),
          ),
      ),
    );
    const grid = el("div", "split");
    grid.append(docs, services, failures, watch);
    if (root.isConnected) view.content.replaceChildren(grid);
  }
  return load(root, view, async () => {
    const [maintenance, diagnostic, alerts] = await Promise.all([
      api("/api/support/maintenance"),
      api("/api/support/diagnostic"),
      api("/api/support/security"),
    ]);
    security = alerts;
    render(maintenance, diagnostic);
  });
}

// --- Commandement ---
const AGENT = {
  working: ["En travail", "green"],
  queued: ["En attente", "amber"],
  paused: ["En pause", "amber"],
  idle: ["Au repos", ""],
};
const seconds = (ms) => (ms === null ? "—" : ms < 1000 ? ms + " ms" : (ms / 1000).toFixed(1) + " s");
function command(root, { api }) {
  const view = page(
    root,
    "Commandement",
    "L’état réel de chaque agent, avec sa dernière preuve. Tout peut être arrêté d’ici.",
  );
  async function refresh() {
    const d = await api("/api/command");
    if (!root.isConnected) return;
    const stop = panel(
      "Arrêt d’urgence",
      el(
        "p",
        d.emergency.active ? "notice warn" : "small",
        d.emergency.active
          ? "Actif depuis le " + when(d.emergency.at) + " : aucun envoi n’est possible."
          : "Bloque tous les envois, suspend la file et annule ce qui n’est pas encore parti. Un message déjà envoyé ne peut pas être rappelé.",
      ),
      d.emergency.active
        ? action(view, "Lever l’arrêt", async () => {
            if (!confirm("Autoriser de nouveau les envois ? Chaque dossier devra être autorisé à nouveau.")) return;
            const r = await api("/api/emergency/release", "POST", { confirm: true });
            await refresh();
            view.feedback.textContent = r.notice;
          })
        : action(
            view,
            "Tout arrêter",
            async () => {
              if (!confirm("Bloquer tous les envois maintenant ?")) return;
              const r = await api("/api/emergency/engage", "POST", { confirm: true });
              await refresh();
              view.feedback.textContent =
                r.canceledTasks +
                " tâche(s) annulée(s), " +
                r.expiredAuthorizations +
                " autorisation(s) retirée(s). " +
                r.notice;
            },
            "danger",
          ),
    );
    const queue = panel(
      "File et ressources",
      row(
        "File",
        d.queue.pending + " tâche(s) en cours ou en attente",
        pill(d.queue.paused ? "Suspendue" : "Active", d.queue.paused ? "amber" : "green"),
      ),
      row("Incidents ouverts", "Suspendent les envois concernés", el("strong", "score", String(d.openIncidents))),
      row(
        "Machine",
        d.pressure.freeMiB + " Mio libres · charge " + d.pressure.loadPerCore + " par cœur",
        pill(d.pressure.blocked ? "Saturée" : "Disponible", d.pressure.blocked ? "rose" : "green"),
      ),
      ...d.ai.map((x) =>
        row(
          x.provider + (x.paid ? " (payant)" : " (local)"),
          x.calls + " appel(s) aujourd’hui · jetons déclarés : " + (x.declaredTokens ?? "non communiqué"),
        ),
      ),
      action(view, d.queue.paused ? "Reprendre la file" : "Suspendre la file", async () => {
        if (!confirm("Modifier l’exécution des nouvelles tâches ?")) return;
        await api("/api/queue/config", "PATCH", { paused: !d.queue.paused });
        await refresh();
      }),
      action(view, "Actualiser", refresh),
      el("p", "hint", d.notice),
    );
    const agents = panel(
      "Agents",
      ...d.agents.map((a) => {
        const [label, tone] = AGENT[a.state];
        const end = el("div", "actions");
        end.append(pill(label, tone));
        if (a.task && a.state !== "working")
          end.append(
            action(view, "Annuler", async () => {
              if (!confirm("Annuler cette tâche en attente ?")) return;
              await api("/api/queue/tasks/" + encodeURIComponent(a.task) + "/cancel", "POST", {});
              await refresh();
            }),
          );
        const proof = a.proof ? "dernière preuve il y a " + a.proof.ageMinutes + " min" : "aucune activité enregistrée";
        return row(
          a.label,
          a.done24h +
            " réussie(s), " +
            a.failed24h +
            " en échec sur 24 h · durée médiane " +
            seconds(a.durationMs.p50) +
            ", p95 " +
            seconds(a.durationMs.p95) +
            " · " +
            proof,
          end,
        );
      }),
    );
    const left = el("div", "stack");
    left.append(stop, queue);
    const grid = el("div", "split");
    grid.append(left, agents);
    view.content.replaceChildren(grid);
  }
  return load(root, view, refresh);
}

// --- Préparation d'un entretien réel ---
function prepare(root, { api, state }) {
  const view = page(
    root,
    "Préparer un entretien",
    "Une fiche par offre : le CV envoyé, tes preuves, les écarts et les questions.",
  );
  const jobs = [...state.data.jobs].sort((a, b) => Number(b.status === "Entretien") - Number(a.status === "Entretien"));
  const job = select(
    jobs.slice(0, 500).map((j) => [j.id, (j.status === "Entretien" ? "★ " : "") + j.title + " — " + j.company]),
    jobs[0]?.id,
  );
  const language = select(
    [
      ["fr", "Français"],
      ["en", "Anglais"],
    ],
    "fr",
  );
  const sheet = el("div", "split");
  const list = (title, items) => panel(title, ...(items.length ? items : [empty("Rien à signaler.")]));
  async function show() {
    const p = await api("/api/interviews/pack?" + query({ jobId: job.value, language: language.value }));
    const line = (x) => el("p", "", "• " + x);
    sheet.replaceChildren(
      panel(
        p.title,
        ...p.warnings.map((w) => el("p", "notice warn", w)),
        row(
          p.cv.label,
          p.cv.exact
            ? "Version transmise, révision " + p.cv.revision
            : "CV actuel du profil : aucune version transmise n’est connue",
          pill(p.cv.exact ? "Exact" : "À vérifier", p.cv.exact ? "green" : "amber"),
        ),
        row(
          "Rendez-vous",
          p.interview
            ? when(p.interview.start) + " · dans " + p.interview.daysLeft + " jour(s)"
            : "Aucun créneau d’entretien citant cette entreprise dans l’agenda",
        ),
        ...(p.job.source ? [el("small", "", p.labels.source + " : " + p.job.source)] : []),
      ),
      list(
        p.labels.strengths,
        p.strengths.map((s) => row(s.skill, s.evidence, pill(s.importance))),
      ),
      list(
        p.labels.gaps,
        p.gaps.map((g) => row(g.skill, g.source, pill(g.importance, "amber"))),
      ),
      list(
        p.labels.questions,
        p.questions.map((q) => row(q.prompt, "Niveau " + q.level + " · " + q.why.join(" ; "))),
      ),
      list(p.labels.ask, p.ask.map(line)),
      list(p.labels.unknown, p.unknown.map(line)),
    );
  }
  const controls = el("div", "filter-row");
  controls.append(
    field("Offre", job),
    field("Langue", language),
    action(view, "Préparer la fiche", show, "primary"),
    link("S’entraîner", "interviews"),
  );
  view.content.replaceChildren(
    jobs.length ? panel("Choisir l’offre", controls) : empty("Ajoute d’abord une offre."),
    sheet,
  );
}

const screens = { report, incidents, assist, command, prepare };
export const mountAssurance = (root, screen, context) => screens[screen](root, context);
