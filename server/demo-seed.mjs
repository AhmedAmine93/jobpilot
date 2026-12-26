import { DEMO_CANDIDATE, DEMO_PROFILE, demoJobs } from "../lib/demo.mjs";
import { datePlus, now } from "./shared/dates.mjs";
import { secureMail } from "../lib/mail-security.mjs";

// Données fictives du mode démonstration.
export function seedDemo(deps) {
  const { allJobs, importJobs, mailActivity, patchJob, profiles, putMail, transaction, watches } = deps;
  const q = profiles.update("principal", DEMO_PROFILE);
  profiles.updateCandidate(q.id, { expectedVersion: q.version, candidate: DEMO_CANDIDATE });
  watches.save({ label: "Recherche fictive SQL", keywords: "SQL", location: "Paris", auto: false });
  importJobs(demoJobs());
  const rows = allJobs(),
    first = rows.find((j) => j.sourceId === "demo-support"),
    second = rows.find((j) => j.sourceId === "demo-dba");
  patchJob(first, {
    status: "Entretien",
    notes: "Exemple fictif de suivi, aucun contact réel.",
    interview: datePlus(3),
  });
  patchJob(second, { status: "À préparer", notes: "Exemple fictif de candidature à préparer." });
  const m = {
    id: "demo-mail",
    subject: "Entretien — exemple fictif",
    sender: "Recruteur fictif",
    address: "recruteur@example.invalid",
    preview: "Proposition d’entretien fictive pour le poste Support SQL. Aucun message réel.",
    received: now(),
    webLink: "",
    manual: true,
    linkedJob: first.id,
  };
  Object.assign(m, secureMail(m, { source: "manual" }));
  transaction(() => {
    putMail(m);
    mailActivity(m);
  });
}
