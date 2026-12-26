// Dossier de préparation lié à un entretien réel (JP-203) : offre, CV exact, preuves, écarts et questions.
// Rien n'est inventé : une information absente est listée comme inconnue. Aucun texte d'annonce n'est exécuté.
import { chooseQuestions } from "./interview.mjs";
import { requirements } from "./recruitment-tools.mjs";
import { inspectMailText } from "./mail-security.mjs";
import { safeUrl } from "../public/core.mjs";

const TEXT = {
  fr: {
    title: "Préparation d'entretien",
    cv: "CV utilisé",
    strengths: "Points à appuyer, avec la ligne du CV",
    gaps: "Écarts à préparer honnêtement",
    questions: "Questions probables",
    ask: "Questions à poser",
    unknown: "Informations absentes",
    source: "Source",
    missing: {
      url: "lien de l'annonce",
      location: "lieu",
      salary: "rémunération",
      contract: "type de contrat",
      experience: "expérience demandée",
      remote: "télétravail",
      description: "descriptif complet",
      date: "date de l'entretien",
      cv: "version du CV transmise",
    },
    prompts: {
      salary: "Quelle est la fourchette de rémunération prévue ?",
      contract: "Quel est le type de contrat et la date de début ?",
      remote: "Quelle est l'organisation du télétravail ?",
      experience: "Quel niveau d'expérience attendez-vous réellement ?",
      location: "Où se situe le poste ?",
    },
    team: "Comment l'équipe est-elle organisée et quels seraient les premiers objectifs ?",
    hostile: "L'annonce contient une consigne destinée à un assistant : elle a été ignorée.",
  },
  en: {
    title: "Interview preparation",
    cv: "CV used",
    strengths: "Points to support, with the CV line",
    gaps: "Gaps to prepare honestly",
    questions: "Likely questions (original wording)",
    ask: "Questions to ask",
    unknown: "Missing information",
    source: "Source",
    missing: {
      url: "job posting link",
      location: "location",
      salary: "salary",
      contract: "contract type",
      experience: "required experience",
      remote: "remote work",
      description: "full description",
      date: "interview date",
      cv: "CV version sent",
    },
    prompts: {
      salary: "What is the planned salary range?",
      contract: "What are the contract type and the start date?",
      remote: "How is remote work organised?",
      experience: "What level of experience do you really expect?",
      location: "Where is the position based?",
    },
    team: "How is the team organised and what would the first objectives be?",
    hostile: "The posting contains an instruction aimed at an assistant: it was ignored.",
  },
};

export function interviewPack({
  job,
  profile,
  dossier = null,
  version = null,
  appointments = [],
  language = "fr",
  now = new Date(),
}) {
  const t = TEXT[language];
  if (!t) throw Object.assign(Error("Langue disponible : fr ou en."), { status: 400 });
  const sent = dossier && ["accepted", "recorded", "uncertain"].includes(dossier.state);
  const cv = version?.text || profile.cv || "";
  const inspected = inspectMailText([job.title, job.description].filter(Boolean).join("\n"));
  const hostile = inspected.flags.includes("instruction-pattern");
  const r = requirements(job, { ...profile, cv });
  const quote = (text) => (inspectMailText(text).blocked ? "" : text);
  const next =
    appointments.filter((a) => a.start >= now.toISOString()).sort((a, b) => a.start.localeCompare(b.start))[0] || null;
  const missing = ["url", "location", "salary", "contract", "experience", "remote", "description"].filter(
    (k) => !String(job[k] || "").trim(),
  );
  if (!next) missing.push("date");
  if (!sent || !version) missing.push("cv");
  const { questions } = chooseQuestions(profile, job, { mode: "mixte", count: 8 }, null, { randomize: false });
  return {
    language,
    title: t.title + " — " + job.title + " · " + job.company,
    job: { id: job.id, title: job.title, company: job.company, url: safeUrl(job.url) || "", source: job.source || "" },
    interview: next && {
      start: next.start,
      end: next.end,
      daysLeft: Math.ceil((Date.parse(next.start) - now.getTime()) / 86400000),
    },
    cv: {
      label: t.cv,
      versionId: version?.id || null,
      exact: !!(sent && version),
      state: dossier?.state || null,
      revision: dossier?.revision || null,
      profileVersion: profile.version,
    },
    strengths: r.skills
      .filter((s) => s.cvEvidence.length)
      .map((s) => ({ skill: s.skill, importance: s.importance, evidence: s.cvEvidence[0], source: quote(s.source) }))
      .slice(0, 10),
    gaps: r.skills
      .filter((s) => !s.cvEvidence.length)
      .map((s) => ({ skill: s.skill, importance: s.importance, source: quote(s.source) }))
      .slice(0, 10),
    questions: questions.map((q) => ({ id: q.id, kind: q.kind, level: q.level, prompt: q.prompt, why: q.why })),
    ask: [...missing.filter((k) => t.prompts[k]).map((k) => t.prompts[k]), t.team],
    unknown: missing.map((k) => t.missing[k]),
    warnings: hostile ? [t.hostile] : [],
    labels: {
      strengths: t.strengths,
      gaps: t.gaps,
      questions: t.questions,
      ask: t.ask,
      unknown: t.unknown,
      source: t.source,
    },
  };
}
