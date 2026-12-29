import { normalize } from "../../../public/core.mjs";

const DAY = 86400000;
const clip = (v, n) =>
  String(v ?? "")
    .trim()
    .slice(0, n);

/**
 * Entreprises qui recrutent, d'après ce que JobPilot a déjà lu : offres, publications, cabinets suivis. Chaque ligne garde
 * ses provenances. Rien n'est cherché sur des personnes : seuls les contacts ajoutés par le candidat sont comptés.
 */
export function hiringCompanies({
  jobs,
  publications,
  firms,
  contacts,
  dossiers,
  wanted = "",
  clock = Date.now,
  days = 45,
}) {
  const since = clock() - days * DAY,
    rows = new Map();
  const at = (name) => {
    const key = normalize(name);
    if (!key) return null;
    if (!rows.has(key))
      rows.set(key, {
        company: clip(name, 200),
        offers: 0,
        publications: 0,
        contacts: 0,
        followed: false,
        opposed: false,
        lastSeen: null,
        sources: [],
        open: null,
      });
    return rows.get(key);
  };
  const seen = (row, date, source) => {
    const time = Date.parse(date);
    if (Number.isFinite(time) && (!row.lastSeen || time > Date.parse(row.lastSeen)))
      row.lastSeen = new Date(time).toISOString();
    if (source && !row.sources.includes(source) && row.sources.length < 5) row.sources.push(source);
  };
  for (const job of jobs) {
    if (!(Date.parse(job.published || job.imported) >= since)) continue;
    const row = at(job.company);
    if (!row) continue;
    row.offers++;
    seen(row, job.published || job.imported, clip(job.source, 80));
    if (!row.open) row.open = { title: clip(job.title, 200), url: job.url || "" };
  }
  for (const p of publications) {
    if (!["lead", "review", "promoted"].includes(p.state) || !(Date.parse(p.published || p.created) >= since)) continue;
    const row = at(p.company);
    if (!row) continue;
    row.publications++;
    seen(row, p.published || p.created, "Publication");
    row.open ??= { title: "", url: p.url };
  }
  for (const f of firms) {
    const row = at(f.name);
    row.followed = true;
    row.opposed ||= !!f.opposed;
    seen(row, f.followedSince, "Annuaire public des entreprises");
  }
  for (const c of contacts) {
    const row = rows.get(normalize(c.company));
    if (!row) continue;
    row.contacts++;
    row.opposed ||= !!c.blocked;
  }
  const applied = new Set(dossiers.map((d) => normalize(d.company)));
  return [...rows.values()]
    .map(({ open, ...row }) => ({
      ...row,
      applied: applied.has(normalize(row.company)),
      // Une proposition à relire, jamais un envoi. Elle dit d'où vient l'idée.
      suggestion:
        row.opposed || applied.has(normalize(row.company)) || !(row.offers + row.publications)
          ? null
          : {
              role: clip(wanted, 150),
              url: open?.url ?? "",
              reason:
                "J’ai vu que vous recrutez" +
                (open?.title ? " (« " + open.title + " »)" : "") +
                ", et je souhaite vous proposer mon profil pour des besoins proches.",
            },
    }))
    .sort(
      (a, b) =>
        b.offers + b.publications - (a.offers + a.publications) || String(b.lastSeen).localeCompare(String(a.lastSeen)),
    )
    .slice(0, 100);
}
