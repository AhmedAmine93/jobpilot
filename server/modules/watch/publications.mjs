import dns from "node:dns/promises";
import { randomUUID } from "node:crypto";
import { fail } from "../../http/respond.mjs";
import { isRefusal } from "../../../lib/deferral.mjs";
import { normalize } from "../../../public/core.mjs";
import { openPublicSite } from "../../../lib/browser-search.mjs";
import { careersUrl, readCareers } from "../../../lib/career-sites.mjs";
import { fetchPublicPage } from "../../../lib/public-feeds.mjs";

// Collecte de publications publiques par le navigateur local. Une plateforme = un adaptateur ci-dessous.
// Pas de compte, pas de contournement : une page qui demande une connexion ou un CAPTCHA arrête la source.
const mastodon = (id, name, origin, suspended) => ({
  suspended,
  id,
  name,
  origin,
  search: (keywords) => origin + "/tags/" + encodeURIComponent(normalize(keywords).replaceAll(" ", "")),
  permits: (u) => u.pathname.startsWith("/tags/") || !u.pathname.startsWith("/@"),
});
export const PLATFORMS = Object.freeze([
  mastodon(
    "mastodon",
    "Mastodon (mastodon.social)",
    "https://mastodon.social",
    "conditions de lecture automatisée à relire",
  ),
  mastodon("piaille", "Mastodon (piaille.fr)", "https://piaille.fr", "conditions de lecture automatisée non vérifiées"),
  { id: "careers", name: "Page carrières d’une entreprise", needsUrl: true },
]);
// Ces réseaux exigent un compte : la publication se colle à la main, jamais par un robot.
export const MANUAL_PLATFORMS = ["LinkedIn", "Facebook", "Bluesky", "X"];

const HOUR = 3600000,
  EVERY = 6 * HOUR,
  MAX_SOURCES = 10,
  MAX_ITEMS = 20,
  // Un refus n'a pas d'heure de fin : la source attend que le candidat ait vérifié.
  REFUSED = "acces-refuse";

// Coordonnées et comptes de personnes : retirés avant tout enregistrement.
export const withoutPersonalData = (text) =>
  String(text)
    .replace(/[^\s@<>;,]+@[^\s@<>;,]+\.[a-z]{2,}/gi, "[adresse masquée]")
    .replace(/(^|\s)@[\w.-]+(?:@[\w.-]+)?/g, "$1[compte masqué]")
    .replace(/(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{1,4}\)?[\s.-]?){3,6}\d{2}\b/g, (m) =>
      m.replace(/\D/g, "").length >= 9 ? "[téléphone masqué]" : m,
    );

/** Exécuté dans la page : aucun accès à Node. Le nom de l'auteur n'est pas lu. */
export function readPosts() {
  const text = (e, max) =>
    String(e?.innerText ?? e?.textContent ?? "")
      .trim()
      .slice(0, max);
  const posts = [...document.querySelectorAll('article,[role="article"],[itemtype*="SocialMediaPosting"]')]
    .slice(0, 40)
    .map((e) => {
      const time = e.querySelector("time[datetime]");
      const body = e.querySelector('[itemprop~="articleBody"],.status__content,.e-content');
      return {
        url: (time?.closest("a[href]") || e.querySelector('a[rel~="bookmark"],a.u-url'))?.href || "",
        published: time?.getAttribute("datetime") || "",
        text: text(body, 6000),
      };
    });
  return { title: document.title.slice(0, 300), body: text(document.body, 1800), posts };
}

/** Une annonce structurée, sous la forme d'une publication : même tri et même quarantaine que les autres. */
const asPublication = (job) => ({
  url: job.url,
  company: job.company,
  published: job.published,
  text: "Nous recrutons : " + job.title + "\n" + job.description,
  job,
});
export function publicationCollector(
  db,
  {
    watcher,
    activity,
    external,
    open = openPublicSite,
    resolve = dns.resolve4,
    page = fetchPublicPage,
    clock = Date.now,
    // Offres décrites par une page carrières, et fenêtre suivie par le candidat pour chaque lecture.
    importOffer = null,
    supervise = null,
    // Une source suspendue garde son lecteur et ses essais, mais personne ne peut l'activer.
    platforms = PLATFORMS.filter((p) => !p.suspended),
  },
) {
  db.exec(`CREATE TABLE IF NOT EXISTS watch_publication_sources(id TEXT PRIMARY KEY,profile_id TEXT NOT NULL,
    platform TEXT NOT NULL,url TEXT NOT NULL,company TEXT NOT NULL,auto INTEGER NOT NULL,last_attempt INTEGER,
    last_state TEXT,paused_until INTEGER,UNIQUE(profile_id,platform,url))`);
  const rows = (profileId) =>
    db.prepare("SELECT * FROM watch_publication_sources WHERE profile_id=? ORDER BY rowid").all(profileId);
  const view = (r) => ({
    id: r.id,
    platform: r.platform,
    name: PLATFORMS.find((p) => p.id === r.platform)?.name || r.platform,
    url: r.url,
    company: r.company,
    auto: !!r.auto,
    lastAttempt: r.last_attempt ? new Date(r.last_attempt).toISOString() : null,
    lastState: r.last_state,
    refused: r.last_state === REFUSED,
    suspended: platforms.some((p) => p.id === r.platform)
      ? ""
      : PLATFORMS.find((p) => p.id === r.platform)?.suspended || "",
    pausedUntil: r.last_state !== REFUSED && r.paused_until > clock() ? new Date(r.paused_until).toISOString() : null,
  });
  const list = (profileId) => rows(profileId).map(view);

  function add(profileId, b) {
    const platform = platforms.find((p) => p.id === b.platform);
    const known = PLATFORMS.find((p) => p.id === b.platform);
    if (!platform && known) fail(known.name + " : source suspendue, " + known.suspended + ".", 403);
    if (!platform) fail("Plateforme inconnue.");
    if (b.authorized !== true || typeof b.auto !== "boolean")
      fail("Confirme que ce site autorise la lecture automatisée.", 403);
    const company = typeof b.company === "string" ? b.company.trim().slice(0, 200) : "";
    if (platform.needsUrl && !company) fail("Nom de l’entreprise requis.");
    const url = platform.needsUrl ? careersUrl(b.url) : "";
    const old = db
      .prepare("SELECT id FROM watch_publication_sources WHERE profile_id=? AND platform=? AND url=?")
      .get(profileId, platform.id, url);
    if (!old && rows(profileId).length >= MAX_SOURCES) fail("Maximum dix sources.", 429);
    db.prepare(
      `INSERT INTO watch_publication_sources(id,profile_id,platform,url,company,auto) VALUES(?,?,?,?,?,?)
       ON CONFLICT(profile_id,platform,url) DO UPDATE SET auto=excluded.auto,company=excluded.company`,
    ).run(randomUUID(), profileId, platform.id, url, company, Number(b.auto));
    return { sources: list(profileId) };
  }
  function remove(profileId, id, b) {
    if (b.confirm !== true) fail("Confirme la suppression.");
    const { changes } = db
      .prepare("DELETE FROM watch_publication_sources WHERE profile_id=? AND id=?")
      .run(profileId, id);
    if (!changes) fail("Source introuvable.", 404);
    return { sources: list(profileId) };
  }

  async function readSocial(source, keywords, session) {
    const platform = PLATFORMS.find((p) => p.id === source.platform);
    const permit = (value) => {
      const u = URL.canParse(value) ? new URL(value) : null;
      return u?.origin === platform.origin && platform.permits(u) ? u : null;
    };
    const ready = async (page, _u, remaining) => {
      const timeout = Math.max(1, Math.min(6000, remaining()));
      await page.waitForSelector?.("article time[datetime]", { timeout }).catch(() => {});
    };
    const site = await open(platform.origin, { permit, ready, session });
    try {
      const { posts } = await site.visit(platform.search(keywords), { read: readPosts });
      return posts.filter((p) => p.url.startsWith(platform.origin + "/") && p.text).slice(0, MAX_ITEMS);
    } finally {
      await site.close();
    }
  }
  async function readCareerPage(source, session) {
    const { found, stopped } = await readCareers(source, { open, resolve, page, session });
    return Object.assign(found.map(asPublication), { stopped });
  }
  const finish = (id, state, pausedUntil = null) =>
    db
      .prepare("UPDATE watch_publication_sources SET last_state=?,paused_until=? WHERE id=?")
      .run(state, pausedUntil, id);
  const refusal = (e) =>
    isRefusal(e)
      ? [REFUSED, null]
      : e.status === 429
        ? ["trop-de-requetes", Number.isFinite(e.retryAt) ? e.retryAt : clock() + 24 * HOUR]
        : ["indisponible", clock() + EVERY];
  const STATES = {
    [REFUSED]: ["refused", "access"],
    "trop-de-requetes": ["paused", "quota"],
    indisponible: ["failed", "outage"],
  };
  const at = (ms) => new Date(ms).toISOString();
  function setback(state, until, reason) {
    const [name, kind] = STATES[state] ?? ["failed", "outage"];
    return { state: name, kind, reason: String(reason).slice(0, 200), resumeAt: name === "refused" ? null : at(until) };
  }

  const ready = (r, scheduled) =>
    platforms.some((p) => p.id === r.platform) &&
    (!scheduled || r.auto) &&
    r.last_state !== REFUSED &&
    !(r.paused_until > clock()) &&
    !(r.last_attempt > clock() - EVERY);
  const due = (profileId) => external && rows(profileId).some((r) => ready(r, true));
  let busy = false;
  async function collect(profileId, scheduled = false) {
    if (!external || busy) return { collected: 0, sources: 0, imported: 0, report: [] };
    const keywords = watcher.list(profileId).settings.keywords;
    busy = true;
    let collected = 0,
      sources = 0,
      imported = 0;
    const report = [];
    const label = (r) =>
      (r.company || PLATFORMS.find((p) => p.id === r.platform)?.name || r.platform) +
      (r.platform === "careers" ? " · Page carrières" : "");
    try {
      // Sources en pause : elles ne sont pas relues, mais elles sont dites.
      for (const r of rows(profileId))
        if (r.last_state === REFUSED || r.paused_until > clock())
          report.push({
            key: "page:" + r.id,
            name: label(r),
            found: 0,
            ...setback(
              r.last_state,
              r.paused_until,
              r.last_state === REFUSED
                ? "Le site a refusé la lecture. Vérifie l’accès, puis réactive cette source."
                : "Le site a demandé une pause.",
            ),
          });
      for (const source of rows(profileId).filter((r) => ready(r, scheduled))) {
        if (source.platform !== "careers" && !keywords) continue;
        db.prepare("UPDATE watch_publication_sources SET last_attempt=? WHERE id=?").run(clock(), source.id);
        sources++;
        const line = {
          key: "page:" + source.id,
          name: label(source),
          state: "ok",
          kind: null,
          found: 0,
          reason: null,
          resumeAt: null,
        };
        report.push(line);
        let session = null;
        try {
          session = (await supervise?.({ profileId, sourceKey: line.key, source: line.name })) ?? null;
          const items = await (source.platform === "careers"
            ? readCareerPage(source, session)
            : readSocial(source, keywords, session));
          for (const item of items) {
            try {
              const saved = watcher.capture(profileId, {
                url: item.url,
                company: item.company || source.company,
                text: withoutPersonalData(item.text).slice(0, 12000),
                published: Number.isFinite(Date.parse(item.published)) ? item.published : "",
                confirmPublic: true,
              });
              if (!saved.duplicate) collected++;
              line.found++;
              // Décrite par le site de l'entreprise et non suspecte : elle rejoint les offres sans confirmation à la main.
              if (item.job && !["quarantine", "promoted"].includes(saved.state) && importOffer) {
                imported += importOffer([{ ...item.job, source: "Guetteur · " + label(source) }], profileId).added;
                watcher.markImported(profileId, saved.id);
              }
            } catch {
              // Une publication illisible n'empêche pas de lire les suivantes.
            }
          }
          if (items.stopped) {
            const why = refusal(items.stopped);
            finish(source.id, ...why);
            Object.assign(line, setback(...why, items.stopped.message));
          } else finish(source.id, items.length ? "ok" : "rien-trouve");
          session?.end(items.stopped ?? null);
        } catch (e) {
          session?.end(e);
          if (["stopped", "emergency", "profile_changed", "timeout"].includes(e.code)) throw e;
          if (e.byUser) {
            // Fermée par le candidat : la source reste libre, elle sera relue à sa prochaine heure.
            finish(source.id, "ferme");
            Object.assign(line, { state: "stopped", kind: "user", reason: e.message });
            continue;
          }
          const why = refusal(e);
          finish(source.id, ...why);
          Object.assign(line, setback(...why, e.message));
        }
      }
    } finally {
      busy = false;
    }
    if (collected) activity.emit("watcher.publications.collected", { profileId, actor: "watcher" });
    return { collected, sources, imported, report };
  }
  /** Seule façon de relire après un refus : le geste du candidat. Un quota, lui, se respecte. */
  function lift(profileId, id) {
    return !!db
      .prepare(
        "UPDATE watch_publication_sources SET paused_until=NULL,last_attempt=NULL,last_state=NULL WHERE profile_id=? AND id=? AND last_state<>'trop-de-requetes'",
      )
      .run(profileId, id).changes;
  }
  function reopen(profileId, id, b) {
    if (b.confirm !== true) fail("Confirme que tu as vérifié l’accès à ce site.");
    if (!rows(profileId).some((r) => r.id === id)) fail("Source introuvable.", 404);
    if (!rows(profileId).some((r) => r.id === id && r.last_state === REFUSED))
      fail("Cette source n’est pas refusée : elle repart seule à son heure.", 409);
    lift(profileId, id);
    return { sources: list(profileId) };
  }
  return {
    lift,
    reopen,
    list,
    add,
    remove,
    collect,
    due,
    platforms: platforms.map(({ id, name, needsUrl }) => ({ id, name, needsUrl: !!needsUrl })),
  };
}
