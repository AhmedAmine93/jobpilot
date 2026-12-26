import dns from "node:dns/promises";
import { randomUUID } from "node:crypto";
import { fail } from "../../http/respond.mjs";
import { normalize } from "../../../public/core.mjs";
import { openPublicSite, parsedJobs } from "../../../lib/browser-search.mjs";
import { plainText } from "../../../lib/plain-text.mjs";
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
  MAX_PAGES = 8;

// Coordonnées et comptes de personnes : retirés avant tout enregistrement.
export const withoutPersonalData = (text) =>
  String(text)
    .replace(/[^\s@<>;,]+@[^\s@<>;,]+\.[a-z]{2,}/gi, "[adresse masquée]")
    .replace(/(^|\s)@[\w.-]+(?:@[\w.-]+)?/g, "$1[compte masqué]")
    .replace(/(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{1,4}\)?[\s.-]?){3,6}\d{2}\b/g, (m) =>
      m.replace(/\D/g, "").length >= 9 ? "[téléphone masqué]" : m,
    );
const plain = (html) => plainText(html, { lines: true });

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

export function careerPosting(url, doc, company) {
  const jobs = parsedJobs(doc);
  const job = jobs.length === 1 ? jobs[0] : jobs.length ? null : doc.domKind ? doc.domJob : null;
  if (!job?.title || !job.description) return null;
  if (Number.isFinite(Date.parse(job.validThrough)) && Date.parse(job.validThrough) < Date.now()) return null;
  return {
    url,
    company: String(job.hiringOrganization?.name || company).slice(0, 200),
    published: Number.isFinite(Date.parse(job.datePosted)) ? new Date(job.datePosted).toISOString() : "",
    text: "Nous recrutons : " + plain(job.title).slice(0, 300) + "\n" + plain(job.description),
  };
}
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
    suspended: platforms.some((p) => p.id === r.platform)
      ? ""
      : PLATFORMS.find((p) => p.id === r.platform)?.suspended || "",
    pausedUntil: r.paused_until > clock() ? new Date(r.paused_until).toISOString() : null,
  });
  const list = (profileId) => rows(profileId).map(view);

  function careersUrl(value) {
    let u;
    try {
      u = new URL(value);
    } catch {
      fail("Adresse HTTPS de la page carrières requise.");
    }
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.port ||
      !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname) ||
      /\.(?:local|test|internal|localhost)$/i.test(u.hostname) ||
      u.href.length > 500
    )
      fail("Adresse HTTPS de la page carrières requise.");
    if (/(?:^|\.)(?:linkedin|facebook|instagram|x|twitter)\.com$|(?:^|\.)bsky\.app$/i.test(u.hostname))
      fail("Ce réseau demande un compte : colle la publication à la main.", 403);
    u.hash = "";
    return u.href;
  }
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

  async function readSocial(source, keywords) {
    const platform = PLATFORMS.find((p) => p.id === source.platform);
    const permit = (value) => {
      const u = URL.canParse(value) ? new URL(value) : null;
      return u?.origin === platform.origin && platform.permits(u) ? u : null;
    };
    const ready = async (page, _u, remaining) => {
      const timeout = Math.max(1, Math.min(6000, remaining()));
      await page.waitForSelector?.("article time[datetime]", { timeout }).catch(() => {});
    };
    const site = await open(platform.origin, { permit, ready });
    try {
      const { posts } = await site.visit(platform.search(keywords), { read: readPosts });
      return posts.filter((p) => p.url.startsWith(platform.origin + "/") && p.text).slice(0, MAX_ITEMS);
    } finally {
      await site.close();
    }
  }
  async function readCareers(source) {
    const start = new URL(source.url);
    const permit = (value) => {
      const u = URL.canParse(value) ? new URL(value) : null;
      return u?.origin === start.origin && !u.username ? u : null;
    };
    const site = await open(start.origin, { permit, transport: (u) => page(u, { resolve }) });
    const found = [];
    try {
      const first = await site.visit(start.href);
      const own = careerPosting(start.href, first, source.company);
      if (own) return [own];
      const links = [...new Set(first.links.map((l) => permit(l)?.href.split("#")[0]).filter(Boolean))]
        .filter((l) => l !== start.href && /offre|job|emploi|poste|career|carriere|position/i.test(new URL(l).pathname))
        .slice(0, MAX_PAGES);
      for (const link of links) {
        const posting = careerPosting(link, await site.visit(link), source.company);
        if (posting) found.push(posting);
      }
      return found;
    } catch (e) {
      // Un refus en cours de route garde ce qui a déjà été lu, puis la source est mise en pause.
      if (!found.length) throw e;
      return Object.assign(found, { stopped: e });
    } finally {
      await site.close();
    }
  }
  const finish = (id, state, pausedUntil = null) =>
    db
      .prepare("UPDATE watch_publication_sources SET last_state=?,paused_until=? WHERE id=?")
      .run(state, pausedUntil, id);
  const refusal = (e) =>
    [401, 403].includes(e.status)
      ? ["acces-refuse", clock() + 7 * 24 * HOUR]
      : e.status === 429
        ? ["trop-de-requetes", clock() + 24 * HOUR]
        : ["indisponible", clock() + EVERY];

  const ready = (r, scheduled) =>
    platforms.some((p) => p.id === r.platform) &&
    (!scheduled || r.auto) &&
    !(r.paused_until > clock()) &&
    !(r.last_attempt > clock() - EVERY);
  const due = (profileId) => external && rows(profileId).some((r) => ready(r, true));
  let busy = false;
  async function collect(profileId, scheduled = false) {
    if (!external || busy) return { collected: 0, sources: 0 };
    const keywords = watcher.list(profileId).settings.keywords;
    busy = true;
    let collected = 0,
      sources = 0;
    try {
      for (const source of rows(profileId).filter((r) => ready(r, scheduled))) {
        if (source.platform !== "careers" && !keywords) continue;
        db.prepare("UPDATE watch_publication_sources SET last_attempt=? WHERE id=?").run(clock(), source.id);
        sources++;
        try {
          const items = await (source.platform === "careers" ? readCareers(source) : readSocial(source, keywords));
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
            } catch {
              // Une publication illisible n'empêche pas de lire les suivantes.
            }
          }
          if (items.stopped) finish(source.id, ...refusal(items.stopped));
          else finish(source.id, items.length ? "ok" : "rien-trouve");
        } catch (e) {
          finish(source.id, ...refusal(e));
        }
      }
    } finally {
      busy = false;
    }
    if (collected) activity.emit("watcher.publications.collected", { profileId, actor: "watcher" });
    return { collected, sources };
  }
  return {
    list,
    add,
    remove,
    collect,
    due,
    platforms: platforms.map(({ id, name, needsUrl }) => ({ id, name, needsUrl: !!needsUrl })),
  };
}
