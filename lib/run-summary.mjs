// Ce qu'un cycle a vraiment produit, en une phrase tirée de ses compteurs. Rien n'est déduit d'un simple « terminé ».
const s = (n, one, many = one + "s") => (n > 1 ? n + " " + many : (n || "aucun") + " " + one);
const none = (n, one, many, empty) => (n ? s(n, one, many) : empty);
const DESCRIBE = {
  hunter: (r) =>
    none(r.found, "offre trouvée", "offres trouvées", "aucune offre trouvée") +
    ", " +
    none(r.added, "nouvelle", "nouvelles", "aucune nouvelle") +
    (r.duplicates ? ", " + s(r.duplicates, "doublon") : ""),
  watcher: (r) =>
    none(r.collected, "publication lue", "publications lues", "aucune nouvelle publication") +
    (r.imported ? ", " + s(r.imported, "offre ajoutée", "offres ajoutées") : "") +
    (r.companies ? ", " + s(r.companies, "entreprise qui recrute", "entreprises qui recrutent") : ""),
  mail: (r) =>
    none(r.messages, "message lu", "messages lus", "aucun message") +
    (r.relevant ? ", " + r.relevant + " utile" + (r.relevant > 1 ? "s" : "") : ""),
  calendar: (r) =>
    none(r.interviews, "entretien à venir", "entretiens à venir", "aucun entretien prévu") +
    (r.conflicts ? ", " + s(r.conflicts, "conflit") : ""),
  antifraud: (r) =>
    s(r.checked, "offre contrôlée", "offres contrôlées") +
    ", " +
    none(r.flagged, "écartée", "écartées", "aucune écartée") +
    (r.review ? ", " + r.review + " à surveiller" : ""),
  analyst: (r) =>
    s(r.considered, "offre lue", "offres lues") + ", " + none(r.ranked, "classée", "classées", "aucune classée"),
  predictive: (r) =>
    s(r.scored, "offre notée", "offres notées") + (r.prepare ? ", " + r.prepare + " à préparer en priorité" : ""),
  cv: (r) =>
    none(r.created, "brouillon de CV préparé", "brouillons de CV préparés", "aucun nouveau brouillon de CV") +
    model(r.local),
  application: (r) =>
    none(r.created, "dossier préparé, à valider", "dossiers préparés, à valider", "aucun nouveau dossier") +
    (r.waiting ? " ; " + r.waiting + " en attente de ta validation" : ""),
  quality: (r) =>
    s(r.inspected, "dossier contrôlé", "dossiers contrôlés") + (r.blocked ? ", " + s(r.blocked, "bloqué") : ""),
  reply: (r) => none(r.created, "réponse préparée", "réponses préparées", "aucune réponse à préparer"),
  interview: (r) =>
    none(r.created, "séance d’entretien préparée", "séances d’entretien préparées", "aucune nouvelle séance") +
    (r.toReview ? ", " + r.toReview + " à revoir" : ""),
  negotiation: (r) => none(r.proposals, "proposition comparée", "propositions comparées", "aucune proposition reçue"),
  performance: (r) =>
    none(r.applied, "candidature suivie", "candidatures suivies", "aucune candidature enregistrée") +
    (r.due ? ", " + s(r.due, "relance à faire", "relances à faire") : ""),
  skills: (r) =>
    s(r.described, "offre étudiée", "offres étudiées") +
    ", " +
    none(r.skills?.length, "compétence demandée", "compétences demandées", "aucune compétence relevée"),
  maintenance: (r) =>
    s(r.checked, "contrôle") +
    (r.errors ? ", " + s(r.errors, "erreur") : "") +
    (r.warnings ? ", " + s(r.warnings, "point à surveiller", "points à surveiller") : "") +
    (r.errors || r.warnings ? "" : ", tout va bien"),
  diagnostic: (r) => none(r.failures, "échec expliqué", "échecs expliqués", "aucun échec cette semaine"),
  documentation: (r) => none(r.found, "guide utile trouvé", "guides utiles trouvés", "aucun guide à proposer"),
  security: (r) => none(r.alerts, "alerte ouverte", "alertes ouvertes", "aucune alerte"),
  reporting: (r) =>
    none(r.decide?.length, "sujet attend ta décision", "sujets attendent ta décision", "rien n’attend ta décision"),
  daily: (r) =>
    r.analysis
      ? DESCRIBE.analyst(r.analysis) + ", " + DESCRIBE.cv({ ...r.drafts, local: r.local })
      : (r.ready ?? 0) + " agents prêts" + (r.missing?.length ? ", " + r.missing.length + " à configurer" : ""),
  availability: (r) =>
    r.status === "ignoré" ? "rien à vérifier pour l’instant" : s(r.checked, "annonce vérifiée", "annonces vérifiées"),
};
/** Le rôle du modèle est dit à part : une tentative ratée n'est jamais comptée comme une réponse. */
function model(local) {
  if (!local?.enabled) return "";
  if (local.improved)
    return (
      " ; modèle local : " + s(local.improved, "proposition") + (local.failed ? ", " + s(local.failed, "échec") : "")
    );
  if (local.failed) return " ; modèle local sans réponse, règles utilisées";
  return "";
}
export function describeRun(kind, result) {
  try {
    return result && DESCRIBE[kind] ? DESCRIBE[kind](result) : null;
  } catch {
    return null;
  }
}
/** Vrai si ce passage mérite d'être raconté : un travail produit, un manque ou un échec. */
export const worthTelling = (text) =>
  !!text && !/^(aucun|aucune|rien|0 )/.test(text) | /, \d|; \d/.test(text) && !/tout va bien/.test(text);
/** Sources non lues, avec leur raison : ce qui manque au résultat ci-dessus. */
export const missingSources = (result) =>
  (Array.isArray(result?.sources) ? result.sources : [])
    .filter((x) => x.state && x.state !== "ok")
    .map(({ name, state, reason, resumeAt }) => ({ name, state, reason, resumeAt }));
