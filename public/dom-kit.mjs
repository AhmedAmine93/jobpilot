// Petits éléments communs aux écrans récents : texte uniquement, jamais de HTML injecté.
export const el = (tag, cls = "", text = "") => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== "") node.textContent = text;
  return node;
};
export const when = (value) => (value ? new Date(value).toLocaleString("fr-FR") : "—");
export const pill = (text, tone = "") => el("span", "pill " + tone, text);
export const panel = (title, ...children) => {
  const section = el("section", "panel");
  const head = el("div", "panel-head");
  head.append(el("h2", "", title));
  const body = el("div", "panel-body stack");
  body.append(...children);
  section.append(head, body);
  return section;
};
export const row = (title, detail, end) => {
  const item = el("div", "task-card");
  const text = el("div");
  text.append(el("strong", "", title), el("p", "small", detail));
  item.append(text);
  if (end) item.append(end);
  return item;
};
export const link = (label, view) => {
  const button = el("button", "btn small-btn", label);
  button.type = "button";
  button.dataset.nav = view;
  return button;
};
export const empty = (text) => el("p", "hint", text);

export function page(root, title, description) {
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

export async function load(root, view, task) {
  try {
    await task();
  } catch (error) {
    if (!root.isConnected) return;
    view.content.replaceChildren();
    view.feedback.textContent = error.message || String(error);
  }
}

// Bouton asynchrone : bloqué pendant l'appel, erreur affichée dans la page.
export const action = (view, label, run, tone = "") => {
  const button = el("button", "btn small-btn " + tone, label);
  button.type = "button";
  button.onclick = async () => {
    button.disabled = true;
    view.feedback.textContent = "";
    try {
      await run();
    } catch (error) {
      view.feedback.textContent = error.message || String(error);
    } finally {
      button.disabled = false;
    }
  };
  return button;
};
export const field = (label, control) => {
  const wrapper = el("label", "field", label);
  wrapper.append(control);
  return wrapper;
};
export const input = (type = "text", value = "", props = {}) => Object.assign(el("input"), { type, value, ...props });
export const select = (entries, value = "") => {
  const control = el("select");
  for (const [id, label] of entries) control.append(Object.assign(el("option", "", label), { value: id }));
  control.value = value;
  return control;
};
export const details = (title, ...children) => {
  const node = el("details");
  node.append(el("summary", "", title), ...children);
  return node;
};
