// Formulaire de candidature d'un portail : lire les champs, proposer des valeurs du dossier validé, remplir.
// Jamais d'envoi : aucune touche Entrée, aucun clic, et le réseau refuse tout sauf la lecture pendant le remplissage.
import { createHash } from "node:crypto";
import { normalize } from "../public/core.mjs";

export const PORTALS = Object.freeze([
  { id: "greenhouse", name: "Greenhouse", site: "greenhouse.io", host: /^(?:job-)?boards(?:\.eu)?\.greenhouse\.io$/ },
  { id: "lever", name: "Lever", site: "lever.co", host: /^jobs(?:\.eu)?\.lever\.co$/ },
]);
export function portalOf(value) {
  if (!URL.canParse(value)) return null;
  const u = new URL(value);
  if (u.protocol !== "https:" || u.username || u.password || u.port || u.href.length > 1000) return null;
  const portal = PORTALS.find((p) => p.host.test(u.hostname));
  return portal ? { ...portal, url: u.origin + u.pathname } : null;
}
export const sameSite = (portal, value) =>
  URL.canParse(value) &&
  (new URL(value).hostname === portal.site || new URL(value).hostname.endsWith("." + portal.site));

/** Exécuté dans la page. Ne rend que la structure : libellés, types et choix, jamais une valeur déjà saisie. */
export function readForm() {
  const text = (e) => (e?.innerText ?? e?.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  const forms = [...document.forms].filter((f) => f.querySelector('input[type="file"],input[type="email"]'));
  const captcha = !!document.querySelector('iframe[src*="captcha"],[class*="captcha"],[data-sitekey]');
  if (forms.length !== 1) return { forms: forms.length, captcha, fields: [] };
  const labelOf = (e) =>
    text(e.labels?.[0]) ||
    e.getAttribute("aria-label") ||
    text(document.getElementById(e.getAttribute("aria-labelledby") || "")) ||
    text(e.closest("fieldset")?.querySelector("legend")) ||
    e.getAttribute("placeholder") ||
    "";
  const fields = [...forms[0].querySelectorAll("input,textarea,select")]
    .filter((e) => !e.disabled && !["hidden", "submit", "button", "image", "reset", "password"].includes(e.type))
    .slice(0, 80)
    .map((e, index) => {
      e.setAttribute("data-jobpilot", String(index));
      return {
        index,
        label: labelOf(e).replace(/\s*[*✱]\s*$/, ""),
        type: e.tagName === "INPUT" ? e.type : e.tagName.toLowerCase(),
        required: e.required || e.getAttribute("aria-required") === "true" || /[*✱]\s*$/.test(labelOf(e)),
        accept: e.getAttribute("accept") || "",
        options: e.tagName === "SELECT" ? [...e.options].slice(0, 60).map((o) => text(o)) : [],
      };
    });
  return { forms: 1, captcha, fields };
}

// Questions qui touchent à la vie privée ou engagent juridiquement : toujours laissées au candidat.
const PERSONAL =
  /\b(genre|sexe|gender|pronoun|pronoms?|handicap|disability|rqth|ethni|race|origine|nationalit|religion|veteran|sante|health|orientation|age|naissance|birth|consent|consentement|accepte|agree|certifie|privacy|rgpd|gdpr|visa|sponsor|autorisation de travail)/;
const words = (label) => normalize(label);
function known({ name = "", email = "", phone = "", city = "", links = [] }, letter) {
  const parts = name.trim().split(/\s+/),
    link = (host) => links.find((l) => l.includes(host)) || "";
  return [
    [/\b(first name|prenom)\b/, parts.length > 1 ? parts[0] : "", "Profil"],
    [/\b(last name|family name|surname|nom de famille)\b/, parts.length > 1 ? parts.slice(1).join(" ") : "", "Profil"],
    [/^(full name|nom complet|name|nom et prenom|nom prenom|votre nom)$/, name, "Profil"],
    [/^nom$/, parts.length > 1 ? parts.slice(1).join(" ") : "", "Profil"],
    [/\b(e ?mail|courriel|adresse electronique)\b/, email, "Profil"],
    [/\b(phone|telephone|mobile|portable)\b/, phone, "Profil"],
    [/\b(location|city|ville|localisation)\b/, city, "Profil"],
    [/\blinkedin\b/, link("linkedin.com"), "Profil"],
    [/\bgithub\b/, link("github.com"), "Profil"],
    [/\b(cover letter|lettre de motivation|additional information|message)\b/, letter, "Lettre du dossier"],
  ];
}
/** Associe chaque champ à une valeur déjà validée par le candidat. Sans correspondance sûre, le champ reste vide. */
export function mapFields(fields, { person, dossier }) {
  const answers = [...dossier.answers, ...dossier.customQuestions].filter((q) => q.answer);
  const rules = known(person, dossier.body);
  let cv = false;
  return fields.map((field) => {
    const label = words(field.label),
      row = { ...field, value: "", source: "" };
    const leave = (reason) => ({ ...row, reason });
    if (!label) return leave("Champ sans libellé");
    if (PERSONAL.test(label)) return leave("Question personnelle : à toi de répondre");
    if (field.type === "file") {
      const isCv = /\b(resume|cv|curriculum)\b/.test(label);
      if (!isCv || cv) return leave("Fichier à choisir toi-même");
      if (field.accept && !/pdf|\*\/\*/i.test(field.accept)) return leave("Le portail n’accepte pas le PDF");
      cv = true;
      return { ...row, value: "CV-JobPilot.pdf", source: "CV validé du dossier" };
    }
    if (["checkbox", "radio"].includes(field.type)) return leave("Case ou choix : à toi de cocher");
    const answer = answers.find((q) => words(q.question) === label);
    const [, value, source] = answer
      ? [null, answer.answer, "Réponse du dossier"]
      : rules.find(([pattern]) => pattern.test(label)) || [];
    if (!value)
      return leave(field.required ? "Obligatoire : à compléter toi-même" : "Pas d’information dans ton dossier");
    if (field.type === "select") {
      const option = field.options.find((o) => words(o) === words(value));
      return option ? { ...row, value: option, source } : leave("Aucun choix identique à ta réponse");
    }
    return { ...row, value: String(value).slice(0, 15000), source };
  });
}
/** Lie l'accord au formulaire exact, aux valeurs exactes et à la révision exacte du dossier. */
export const planDigest = (plan) =>
  createHash("sha256")
    .update(
      JSON.stringify([
        plan.url,
        plan.dossierId,
        plan.revision,
        plan.dossierDigest,
        plan.fields.map((f) => [f.index, f.label, f.type, f.required, f.options, f.value]),
      ]),
    )
    .digest("hex");

/** Remplit la page déjà lue. Chaque valeur est relue ; un champ qui la refuse est signalé, pas forcé. */
export async function fillForm(page, fields, pdf) {
  const refused = [];
  for (const field of fields.filter((f) => f.value)) {
    const input = page.locator('[data-jobpilot="' + field.index + '"]');
    try {
      if (field.type === "file")
        await input.setInputFiles({ name: field.value, mimeType: "application/pdf", buffer: pdf }, { timeout: 5000 });
      else if (field.type === "select") await input.selectOption({ label: field.value }, { timeout: 5000 });
      else {
        await input.fill(field.value, { timeout: 5000 });
        if ((await input.inputValue()) !== field.value.replace(/\r\n/g, "\n")) refused.push(field.label);
      }
    } catch {
      refused.push(field.label);
    }
  }
  return refused;
}
