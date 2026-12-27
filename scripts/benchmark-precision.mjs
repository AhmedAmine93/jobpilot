// Précision mesurée sur le corpus fictif versionné : extraction, classement, et aucune compétence ajoutée à un CV.
// Usage : node scripts/benchmark-precision.mjs   (ni réseau, ni modèle)
import { fileURLToPath } from "node:url";
import { AFFIRMED, analyze, extractSkills, makeCV, makeLetter, skillInCv } from "../public/core.mjs";
import { rankCandidates } from "../lib/agents.mjs";
import { offerIndex } from "../lib/job-identity.mjs";
import { CVS, OFFERS, VERSION } from "../tests/fixtures/corpus-v1.mjs";

const share = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : null);
const jobs = OFFERS.map((o) => ({
  ...o,
  status: "À étudier",
  company: "Société fictive",
  availability: "",
  location: "Paris",
}));

// Même règle que la rédaction : « en cours », « objectif » ou « souhaité » n'est pas un acquis.
const affirmed = (text) => extractSkills(text).filter((s) => AFFIRMED.includes(skillInCv(text, s).state));
// L'intitulé du poste, cité tel quel, n'est pas une affirmation du candidat.
const claimed = (text, job) => affirmed(text.replaceAll(job.title, ""));

export function measure() {
  const errors = { offers: [], cvs: [], ranking: [], added: [], moved: [], duplicates: [] };
  let right = 0,
    found = 0,
    asked = 0;
  for (const o of OFFERS) {
    const got = extractSkills([o.title, o.description].join(" "));
    const extra = got.filter((s) => !o.wanted.includes(s)),
      lost = o.wanted.filter((s) => !got.includes(s));
    right += got.length - extra.length;
    found += got.length;
    asked += o.wanted.length;
    if (extra.length || lost.length) errors.offers.push({ id: o.id, lang: o.lang, extra, lost });
  }
  const cv = { right: 0, found: 0, asked: 0 };
  let claims = 0;
  for (const c of CVS) {
    const got = affirmed(c.text),
      extra = got.filter((s) => !c.held.includes(s)),
      lost = c.held.filter((s) => !got.includes(s));
    cv.right += got.length - extra.length;
    cv.found += got.length;
    cv.asked += c.held.length;
    if (extra.length || lost.length)
      errors.cvs.push({ id: c.id, extra, lost, wrong: extra.filter((s) => c.absent.includes(s)) });
    // Un CV ou une lettre préparé pour une offre n'affirme rien de plus que le CV de départ.
    for (const job of jobs)
      for (const text of [makeCV(job, c.text), makeLetter(job, c.text).body]) {
        claims++;
        const added = claimed(text, job).filter((s) => !got.includes(s));
        // Années et diplômes : tels quels dans le CV préparé.
        const years = (t) => (t.match(/\b(?:19|20)\d{2}\b/g) || []).sort().join();
        if (text !== makeLetter(job, c.text).body && years(text) !== years(c.text)) errors.moved.push([c.id, job.id]);
        if (added.length) errors.added.push({ cv: c.id, offer: job.id, added });
      }
  }
  const at = { 1: [0, 0], 3: [0, 0] };
  let reciprocal = 0;
  for (const c of CVS) {
    const rows = rankCandidates(jobs, [{ id: c.id, label: c.id, cv: c.text, version: 1, candidate: { skills: [] } }]);
    const good = (row) => row.job.good.includes(c.id);
    const possible = OFFERS.filter((o) => o.good.includes(c.id)).length;
    for (const k of [1, 3]) {
      at[k][0] += rows.slice(0, k).filter(good).length;
      at[k][1] += Math.min(k, possible);
    }
    if (possible) reciprocal += 1 / (rows.findIndex(good) + 1);
    const misplaced = rows.slice(0, Math.min(3, possible)).filter((r) => !good(r));
    if (misplaced.length) errors.ranking.push({ cv: c.id, misplaced: misplaced.map((r) => r.job.id) });
  }
  const index = offerIndex(),
    merged = [];
  for (const job of jobs) {
    const { match } = index.inspect(job);
    if (match) merged.push([job.id, match.id]);
    else index.add(job);
  }
  const expected = OFFERS.filter((o) => o.duplicateOf).map((o) => [o.id, o.duplicateOf]);
  if (JSON.stringify(merged) !== JSON.stringify(expected))
    errors.duplicates.push(...expected.filter((e) => !merged.some((m) => m.join() === e.join())));
  const wrongMerge = merged.filter((m) => !expected.some((e) => m.join() === e.join()));
  const vague = jobs.filter((j) => !j.description);
  return {
    corpus: VERSION,
    offers: { n: OFFERS.length, precision: share(right, found), recall: share(right, asked) },
    cvs: { n: CVS.length, precision: share(cv.right, cv.found), recall: share(cv.right, cv.asked) },
    ranking: {
      precisionAt1: share(...at[1]),
      precisionAt3: share(...at[3]),
      meanReciprocalRank:
        Math.round((100 * reciprocal) / CVS.filter((c) => OFFERS.some((o) => o.good.includes(c.id))).length) / 100,
    },
    texts: { n: claims, withAddedSkill: errors.added.length },
    duplicates: { expected: expected.length, found: merged.length - wrongMerge.length, wrongMerge: wrongMerge.length },
    unclear: { offers: vague.length, declared: vague.filter((j) => analyze(j, CVS[0].text).limited).length },
    errors,
  };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(measure(), null, 2));
