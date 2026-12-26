import { interviewRepository } from "../../../lib/interview.mjs";
import { learningRepository } from "../../../lib/learning.mjs";
import { negotiationRepository } from "../../../lib/negotiation.mjs";

// Formation, entretiens et négociation.
export function createCareerService(deps) {
  const { activity, allJobs, certifications, db, jobById, profiles } = deps;
  const learning = learningRepository(db, { certifications, profiles, allJobs, activity });
  const interviews = interviewRepository(db, { profiles, jobById, activity });
  const negotiation = negotiationRepository(db, { profiles, jobById, activity });
  const learningTimer = setInterval(() => {
    try {
      learning.reminders();
    } catch {}
    try {
      interviews.reminders();
    } catch {}
    try {
      negotiation.reminders();
    } catch {}
  }, 60000);
  learningTimer.unref();
  return { learning, interviews, negotiation };
}
