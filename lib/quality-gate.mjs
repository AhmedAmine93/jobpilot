// Agent Qualité (JP-216) : contrôle déterministe et indépendant d'un dossier avant tout acte externe.
// Il ne modifie, n'approuve et n'envoie rien ; seul le candidat peut lever une anomalie, avec un motif.
import { createHash } from "node:crypto";
import { normalize } from "../public/core.mjs";
import { filterOffer } from "./criteria.mjs";
import { CLOSED_AVAILABILITY } from "./offer-health.mjs";
import { assessOffer } from "./offer-risk.mjs";
import { affirmed, answeredText, claimed, personalText } from "./personal-claims.mjs";

const PLACEHOLDER = /\[[^\]\n]{3,120}\]|\bX{3,}\b|\bTODO\b|lorem ipsum/i;
// Réponses où le candidat parle de ses acquis ; coordonnées, salaire, préavis et autorisation n'en sont pas.
const CLAIMING = ["headline", "skills", "certifications", "motivation"];
const years = (text) => new Set(String(text || "").match(/\b(?:19|20)\d{2}\b/g) || []);
// Durées, niveaux et diplômes : ce qu'un recruteur vérifie en premier.
const NUMBERS =
  "un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf vingt"
    .split(" ")
    .map((word, i) => [word, String(i + 1)]);
const facts = (text) => {
  const flat = NUMBERS.reduceRight(
    (t, [w, n]) => t.replace(new RegExp("\\b" + w + "(?= ans?\\b| annees?\\b)", "g"), n),
    normalize(text),
  );
  return new Map(
    [
      ...flat.matchAll(
        /\b(?:(\d{1,2}) (?:ans?|annees?|years?)|(expert|senior|confirme|bilingue|certifie)\w*|(bts|dut|licence|bachelor|master|doctorat|mba)\w*)\b/g,
      ),
    ].map((m) => [m[1] ? m[1] + " ans" : m[2] || m[3], m[0]]),
  );
};
const fingerprint = (value) => createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 24);
const identity = (company, title) => normalize(company) + "|" + normalize(title);

/** @returns {{verdict:"pass"|"review"|"blocked", findings:Array, risk:object}} */
export function inspectDossier({ dossier, snapshot, job, profile, others = [], clock = Date.now() }) {
  const findings = [];
  const add = (code, severity, label, evidence, resolvable = true) =>
    findings.push({
      code,
      severity,
      label,
      evidence,
      resolvable,
      key: code + ":" + fingerprint([code, evidence]),
    });
  const list = (values) => values.slice(0, 8).join(", ");

  if (dossier.stale || !job)
    add("stale", "critical", "Le profil ou l'offre a changé depuis la préparation", "Régénère le dossier.", false);

  // Faits : tout ce que le dossier affirme doit exister dans le CV source ou le profil déclaré.
  const candidate = profile.candidate || {};
  const declared = [
    profile.cv,
    profile.headline,
    ...(candidate.skills || []).filter((s) => s.level > 0).map((s) => s.name),
    ...(candidate.experiences || []).map((e) => [e.title, e.organization, e.start, e.end, e.description].join(" ")),
    ...[...(candidate.degrees || []), ...(candidate.certifications || [])]
      .filter((q) => q.status === "obtenue")
      .map((q) => [q.title, q.organization, q.obtained].join(" ")),
    ...(candidate.languages || []).map((l) => l.name),
  ].join("\n");
  const known = new Set(affirmed(declared));
  const sourceFacts = facts(declared);
  // L'objectif reprend l'intitulé du poste : ce n'est pas une compétence revendiquée.
  const claims = snapshot.cv
    .split("\n")
    .filter((line) => !line.startsWith("OBJECTIF :"))
    .join("\n");
  // Même famille, autres mots : le CV dit « .NET », le dossier « C# ». Les anciens brouillons en contiennent.
  const says = (text, skill) => (" " + normalize(text) + " ").includes(" " + normalize(skill) + " ");
  // Un constat par champ : corriger ou justifier la lettre ne vaut pas pour les réponses.
  const fields = [
    { name: "du CV", text: claims, where: "" },
    { name: "de la lettre", text: personalText(snapshot.body, job, profile.name), where: "Lettre : " },
    ...[...snapshot.answers.filter((q) => CLAIMING.includes(q.id)), ...snapshot.customQuestions].map((q) => ({
      name: "d'une réponse",
      text: answeredText(q, job, profile.name),
      where: "« " + q.question.slice(0, 120) + " » : ",
    })),
  ];
  for (const { name, text, where } of fields) {
    const said = claimed(text, String(profile.cv || ""));
    const invented = said.filter((s) => !known.has(s));
    if (invented.length)
      add(
        "unsupported-skill",
        "critical",
        "Compétence " + name + " absente du CV source et du profil",
        where + list(invented),
      );
    const reworded = said.filter((s) => known.has(s) && says(text, s) && !says(declared, s));
    if (reworded.length)
      add(
        "reworded-skill",
        "critical",
        "Compétence " + name + " absente telle quelle du CV source et du profil",
        where + list(reworded),
      );
    const newFacts = [...facts(text)].filter(([fact]) => !sourceFacts.has(fact)).map(([, words]) => words);
    if (newFacts.length)
      add(
        "unsupported-claim",
        "critical",
        "Durée, niveau ou diplôme " + (where ? name + " " : "") + "absent du CV source et du profil",
        where + list(newFacts),
      );
  }
  const newYears = [...years(claims)].filter((y) => !years(declared).has(y));
  if (newYears.length)
    add("unsupported-date", "critical", "Année du CV absente du CV source et du profil", list(newYears));

  const holder = [snapshot.subject, snapshot.body, snapshot.cv].map((t) => PLACEHOLDER.exec(t)?.[0]).find(Boolean);
  if (holder) add("placeholder", "critical", "Texte à compléter encore présent", holder.slice(0, 120));
  if (job && !normalize(snapshot.subject + " " + snapshot.body).includes(normalize(job.company)))
    add("company-missing", "warning", "La lettre ne cite pas l'entreprise", job.company);
  const blanks = [...snapshot.answers, ...snapshot.customQuestions].filter((q) => q.required && !q.answer);
  if (blanks.length)
    add("answers", "critical", "Réponse obligatoire manquante", list(blanks.map((q) => q.question)), false);

  // Destination et doublons.
  if (!snapshot.recipient) add("recipient", "info", "Aucun destinataire : dépôt manuel uniquement", "—");
  else if (job?.contact && normalize(job.contact) !== normalize(snapshot.recipient))
    add("recipient-changed", "warning", "Destinataire différent du contact de l'offre", snapshot.recipient);
  if (job) {
    const same = others.filter(
      (o) => o.jobId !== job.id && identity(o.company, o.title) === identity(job.company, job.title),
    );
    if (same.length)
      add(
        "duplicate",
        "critical",
        "Candidature déjà transmise pour le même poste",
        list(same.map((o) => o.title + " — " + o.company)),
      );

    // Adéquation : critères du profil et état de l'offre.
    const criteria = filterOffer(job, candidate.target || {}, clock);
    if (criteria.excluded.length) add("criteria", "critical", "Offre hors de tes critères", list(criteria.excluded));
    if (criteria.unknown.length)
      add("criteria-unknown", "info", "Critères non vérifiables dans l'annonce", list(criteria.unknown));
    if (CLOSED_AVAILABILITY.includes(job.availability))
      add("closed", "critical", "Annonce signalée comme retirée ou expirée", job.availability);
  }
  const risk = assessOffer(job || {});
  if (risk.level === "high")
    add("fraud-risk", "critical", "Signaux d'arnaque dans l'annonce", list(risk.signals.map((s) => s.label)));
  else if (risk.level === "review")
    add("fraud-review", "warning", "Points à vérifier dans l'annonce", list(risk.signals.map((s) => s.label)));

  const open = (severity) => findings.some((f) => f.severity === severity);
  return { verdict: open("critical") ? "blocked" : open("warning") ? "review" : "pass", findings, risk };
}
