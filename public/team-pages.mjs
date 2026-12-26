// Écrans repris de la maquette V5.1, alimentés uniquement par les API existantes.
// Tout contenu venant du serveur entre dans le DOM sous forme de texte.
const el = (tag, cls = "", text = "") => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== "") node.textContent = text;
  return node;
};
const when = (value) => (value ? new Date(value).toLocaleString("fr-FR") : "—");
const pill = (text, tone = "") => el("span", "pill " + tone, text);
const panel = (title, ...children) => {
  const section = el("section", "panel");
  const head = el("div", "panel-head");
  head.append(el("h2", "", title));
  const body = el("div", "panel-body stack");
  body.append(...children);
  section.append(head, body);
  return section;
};
const row = (title, detail, end) => {
  const item = el("div", "task-card");
  const text = el("div");
  text.append(el("strong", "", title), el("p", "small", detail));
  item.append(text);
  if (end) item.append(end);
  return item;
};
const link = (label, view) => {
  const button = el("button", "btn small-btn", label);
  button.type = "button";
  button.dataset.nav = view;
  return button;
};
const empty = (text) => el("p", "hint", text);

function page(root, title, description) {
  const head = el("div", "page-head");
  const text = el("div");
  text.append(el("h1", "", title), el("p", "", description));
  head.append(text);
  const feedback = el("p", "hint");
  feedback.setAttribute("role", "status");
  const content = el("div", "stack");
  content.append(empty("Chargement…"));
  root.replaceChildren(head, feedback, content);
  return { content, feedback };
}

async function load(root, view, task) {
  try {
    await task();
  } catch (error) {
    if (!root.isConnected) return;
    view.content.replaceChildren();
    view.feedback.textContent = error.message || String(error);
  }
}

const STATES = { working: "En travail", queued: "En attente", paused: "En pause", idle: "Au repos" };

// Conversation avec un agent : mêmes commandes bornées que la Salle des agents.
function conversation(root, view, api, { fixedRole, extra }) {
  let data = null;
  let role = fixedRole || "reporting";
  let busy = false;
  async function send(message) {
    if (busy || !message.trim()) return;
    busy = true;
    try {
      const answer = await api("/api/room/ask", "POST", { role, message: message.trim() });
      view.feedback.textContent = answer.accepted ? "" : answer.message;
      data = await api("/api/room");
      if (root.isConnected) render();
    } catch (error) {
      view.feedback.textContent = error.message;
    } finally {
      busy = false;
    }
  }
  function render() {
    const feed = el("div", "chat-feed");
    feed.setAttribute("role", "log");
    const labels = Object.fromEntries(data.agents.map((agent) => [agent.role, agent.label]));
    const messages = data.messages.filter((m) => m.sender === role || m.recipient === role);
    for (const m of messages) {
      const bubble = el("div", "bubble" + (m.sender === "candidate" ? " mine" : ""), m.text);
      bubble.append(el("small", "", (m.sender === "candidate" ? "Toi" : labels[m.sender] || m.sender) + " · " + when(m.occurred_at)));
      feed.append(bubble);
    }
    if (!messages.length) feed.append(empty("Aucun échange avec cet agent pour le moment."));
    const chips = el("div", "actions");
    for (const command of (data.commands?.[role] || []).slice(0, 6)) {
      const chip = el("button", "btn small-btn", command);
      chip.type = "button";
      chip.onclick = () => send(command);
      chips.append(chip);
    }
    const form = el("form", "chat-form");
    const input = el("input");
    input.maxLength = 240;
    input.required = true;
    input.placeholder = "Écris une commande, par exemple « " + (data.commands?.[role]?.[0] || "rapport") + " »";
    input.setAttribute("aria-label", "Message à l’agent");
    const submit = el("button", "btn primary", "Envoyer");
    submit.type = "submit";
    form.append(input, submit);
    form.onsubmit = (event) => {
      event.preventDefault();
      send(input.value);
    };
    const chat = panel("Conversation avec " + (labels[role] || role), feed, chips, form);
    const layout = el("div", "split");
    if (fixedRole) layout.append(chat, extra(data));
    else {
      const roster = data.agents.map((agent) => {
        const button = el("button", "mail-item" + (agent.role === role ? " active" : ""));
        button.type = "button";
        button.append(el("strong", "", agent.label), el("p", "", STATES[agent.state] || agent.state));
        button.onclick = () => {
          role = agent.role;
          render();
        };
        return button;
      });
      layout.classList.add("chat-split");
      layout.append(panel("Équipe", ...roster), chat);
    }
    view.content.replaceChildren(layout);
    feed.scrollTop = feed.scrollHeight;
  }
  return load(root, view, async () => {
    data = await api("/api/room");
    if (root.isConnected) render();
  });
}

const PROGRESS = {
  analyses: "CV analysés",
  prepared: "CV préparés",
  submissions: "Dossiers transmis ou déclarés",
  handoffs: "Échanges internes",
};

const screens = {
  report(root, { api }) {
    const view = page(root, "Reporting IA", "Interroge les données enregistrées par ton équipe locale.");
    const extra = (data) =>
      panel(
        "Journée du " + data.day,
        ...Object.entries(PROGRESS).map(([key, label]) =>
          row(label, "Objectif : " + data.goals[key], el("strong", "score", String(data.progress[key] ?? 0))),
        ),
        link("Ouvrir la Salle des agents", "room"),
      );
    return conversation(root, view, api, { fixedRole: "reporting", extra });
  },

  messenger(root, { api }) {
    const view = page(root, "Messagerie agents", "Échange avec chaque agent ; les commandes restent limitées à son rôle.");
    return conversation(root, view, api, {});
  },

  contacts(root, { api }) {
    const view = page(root, "Carnet recruteurs", "Canaux professionnels enregistrés par le Guetteur pour ce profil.");
    return load(root, view, async () => {
      const data = await api("/api/watcher");
      if (!root.isConnected) return;
      const rows = data.contacts.map((c) =>
        row(
          [c.company, c.name].filter(Boolean).join(" · "),
          [c.role, c.channel, c.destination, "vérifié le " + when(c.verified)].filter(Boolean).join(" · "),
          pill(c.blocked ? "Opposé" : "Autorisé", c.blocked ? "rose" : "green"),
        ),
      );
      view.content.replaceChildren(
        panel(
          rows.length + " contact(s)",
          ...(rows.length ? rows : [empty("Aucun contact enregistré.")]),
          link("Ajouter ou contacter depuis le Guetteur", "watcher"),
        ),
      );
    });
  },

  security(root, { api }) {
    const view = page(root, "Sécurité & confidentialité", "État réel de l’installation locale et de tes consentements.");
    return load(root, view, async () => {
      const [workshop, diagnostics, mobile] = await Promise.all([
        api("/api/workshop"),
        api("/api/diagnostics"),
        api("/api/mobile/status"),
      ]);
      if (!root.isConnected) return;
      const privacy = workshop.privacy;
      const checks = diagnostics.checks.map((c) =>
        row(c.id, c.ok ? c.detail : c.detail + " " + c.action, pill(c.ok ? "Conforme" : c.required ? "À corriger" : "Facultatif", c.ok ? "green" : c.required ? "rose" : "amber")),
      );
      const consents = privacy.history.map((h) =>
        row(privacy.notices[h.kind] || h.kind, when(h.at), pill(String(h.decision))),
      );
      const devices = (mobile.devices || []).map((d) => row(d.label, "Expire le " + when(d.expiresAt)));
      const grid = el("div", "split");
      grid.append(
        panel("Contrôles de l’installation", ...checks),
        panel(
          "Consentements",
          el("p", "small", "Conservation des données : " + privacy.retentionDays + " jours."),
          ...(consents.length ? consents : [empty("Aucune décision enregistrée.")]),
          link("Gérer dans Paramètres", "settings"),
        ),
        panel(
          "Appareils associés",
          ...(devices.length ? devices : [empty("Aucun appareil associé.")]),
          link("Compagnon mobile", "mobile"),
        ),
      );
      view.content.replaceChildren(grid);
    });
  },

  plugins(root, { state }) {
    const view = page(root, "Extensions & connecteurs", "Ce qui est réellement branché sur cette installation.");
    const data = state.data;
    const items = [
      ["Microsoft Outlook", "Lecture et envoi après validation", data.outlook?.connected, "settings"],
      ["Gmail", "Lecture de la boîte après autorisation", data.gmail?.connected, "settings"],
      ["IMAP", "Autres fournisseurs de messagerie", data.imap?.configured || data.imap?.connected, "settings"],
      ["Analyse OpenAI", "Facultative, avec consentement à chaque génération", data.ai?.configured, "settings"],
    ];
    const grid = el("div", "preset-grid");
    for (const [name, description, on, target] of items) {
      const card = panel(name, el("p", "small", description), pill(on ? "Connecté" : "Non connecté", on ? "green" : ""), link("Configurer", target));
      grid.append(card);
    }
    view.content.replaceChildren(grid);
  },

  workflow(root, { state }) {
    const view = page(root, "Parcours de candidature", "Les étapes suivies par JobPilot, avec ta validation avant toute action externe.");
    const steps = [
      ["Offre trouvée", "Scout et Guetteur", "jobs"],
      ["Analyse", "Analyste", "jobs"],
      ["CV ciblé", "Atelier CV", "cv"],
      ["Validation", "Toi", "pipeline"],
      ["Candidature", "Dossier validé", "pipeline"],
      ["Suivi", "Messagerie et agenda", "mail"],
      ["Entretien", "Coach entretien", "interviews"],
    ];
    const flow = el("div", "flow");
    steps.forEach(([title, actor, target], index) => {
      if (index) flow.append(el("span", "flow-arrow", "→"));
      const node = link("", target);
      node.className = "flow-node";
      node.append(el("strong", "", title), el("small", "", actor));
      flow.append(node);
    });
    view.content.replaceChildren(
      panel("De l’offre à l’entretien", flow),
      panel(
        "Volumes actuels",
        row("Offres en base", "Toutes sources", el("strong", "score", String(state.data.jobs.length))),
        row("Candidatures suivies", "Tous statuts", el("strong", "score", String(state.data.applications.length))),
        row("Versions de CV", "Brouillons et versions enregistrées", el("strong", "score", String(state.data.versions.length))),
      ),
    );
  },
};

export function mountTeam(root, screen, context) {
  return screens[screen](root, context);
}
