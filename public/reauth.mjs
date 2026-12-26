// Mot de passe local, demandé par l'interface historique quand le serveur le réclame.
let unlock = "";
export const unlockHeader = () => (unlock ? { "X-Jobpilot-Unlock": unlock } : {});
/** Vrai une fois le mot de passe accepté, faux si l'utilisateur renonce. */
export function askPassword(action, csrf) {
  return new Promise((resolve) => {
    const box = document.createElement("dialog"),
      form = document.createElement("form"),
      title = document.createElement("h2"),
      label = document.createElement("label"),
      input = document.createElement("input"),
      error = document.createElement("p"),
      actions = document.createElement("div");
    box.className = "panel password-box";
    form.className = "stack";
    title.textContent = "Mot de passe local";
    label.className = "field";
    label.textContent = "Nécessaire pour " + action;
    input.type = "password";
    input.autocomplete = "current-password";
    input.required = true;
    error.setAttribute("role", "alert");
    actions.className = "actions";
    const button = (text, type, cls = "") => {
      const b = document.createElement("button");
      b.className = "btn " + cls;
      b.type = type;
      b.textContent = text;
      return b;
    };
    const cancel = button("Annuler", "button");
    actions.append(button("Continuer", "submit", "primary"), cancel);
    label.append(input);
    form.append(title, label, error, actions);
    box.append(form);
    document.body.append(box);
    const finish = (value) => {
      box.close();
      box.remove();
      resolve(value);
    };
    cancel.addEventListener("click", () => finish(false));
    box.addEventListener("cancel", () => finish(false));
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const res = await fetch("/api/protection/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Jobpilot-CSRF": csrf },
        body: JSON.stringify({ password: input.value }),
      }).catch(() => null);
      const data = await res?.json().catch(() => null);
      if (res?.ok) {
        unlock = data.token;
        return finish(true);
      }
      input.value = "";
      error.textContent = data?.error || "JobPilot ne répond pas.";
      input.focus();
    });
    box.showModal();
  });
}
