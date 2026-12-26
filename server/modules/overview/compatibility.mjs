import { hash } from "node:crypto";
import { analyze } from "../../../public/core.mjs";

// Indice CV/offre de toute la base. Une offre n'est recalculée que si elle ou le CV a changé.
export function createCompatibility() {
  let cv = null;
  let known = new Map();
  return (jobs, currentCv) => {
    const previous = currentCv === cv ? known : new Map();
    cv = currentCv;
    known = new Map();
    return jobs.map((job) => {
      const print = hash("sha256", JSON.stringify(job));
      const old = previous.get(job.id);
      const entry = old?.print === print ? old : { print, index: analyze(job, cv).index };
      known.set(job.id, entry);
      return { ...job, index: entry.index };
    });
  };
}
