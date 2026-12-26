// Seul point d'écriture de HTML de l'ancienne interface. Le texte est déjà échappé par les écrans ; ici, l'arbre est
// construit hors de la page puis nettoyé, pour qu'un oubli d'échappement n'ouvre jamais la porte à un script.
const REMOVED = "script,iframe,frame,object,embed,applet,base,link,meta,style,template,noscript,svg,math,portal";
const ADDRESSES = [
  "href",
  "src",
  "action",
  "formaction",
  "poster",
  "background",
  "cite",
  "data",
  "srcdoc",
  "xlink:href",
];
const SAFE = /^(?:https?:|mailto:|tel:|blob:|#|\/(?!\/)|[^:]*$)/i;
const policy = globalThis.trustedTypes?.createPolicy("jobpilot", { createHTML: (html) => html });

export function safeTree(html) {
  const { body } = new DOMParser().parseFromString(policy ? policy.createHTML(html) : html, "text/html");
  for (const node of body.querySelectorAll(REMOVED)) node.remove();
  for (const node of body.querySelectorAll("*"))
    for (const { name, value } of [...node.attributes]) {
      const compact = [...value].filter((c) => c > " ").join("");
      if (/^on/i.test(name) || (ADDRESSES.includes(name.toLowerCase()) && !SAFE.test(compact)))
        node.removeAttribute(name);
    }
  return body;
}
export function mount(target, html) {
  target.replaceChildren(...safeTree(html).childNodes);
}
