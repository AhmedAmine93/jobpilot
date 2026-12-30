// Pages carrières choisies par le candidat, lues par le Hunter comme par le Guetteur. Seules les annonces que le site
// décrit lui-même (données structurées ou champs étiquetés) sont retenues ; rien n'est deviné dans le texte.
import { createHash } from "node:crypto";
import dns from "node:dns/promises";
import { normalize } from "../public/core.mjs";
import { extractPosting, openPublicSite } from "./browser-search.mjs";
import { fetchPublicPage } from "./public-feeds.mjs";
import { checkAutomaticSource } from "./source-policy.mjs";

const fail = (message, status = 400) => {
  throw Object.assign(Error(message), { status });
};
const MAX_PAGES = 8;
const LOOKS_LIKE_JOB = /offre|job|emploi|poste|career|carriere|position|vacanc|recrut/i;

export function careersUrl(value) {
  const invalid = () => fail("Adresse HTTPS de la page carrières requise.");
  if (!URL.canParse(value)) invalid();
  const u = checkAutomaticSource(value);
  if (
    u.protocol !== "https:" ||
    u.username ||
    u.port ||
    !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(u.hostname) ||
    /\.(?:local|test|internal|localhost)$/i.test(u.hostname) ||
    u.href.length > 500
  )
    invalid();
  u.hash = "";
  return u.href;
}

/** Une ligne par site : « Entreprise | https://… ». Le candidat confirme que chaque site autorise cette lecture. */
export function careerSites(input) {
  const { sites, authorized } = input ?? {};
  if (typeof sites !== "string" || Object.keys(input).some((k) => !["sites", "authorized"].includes(k)))
    fail("Liste de sites invalide.");
  const list = sites
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [company, url, more] = line.split("|").map((x) => x.trim());
      if (!company || !url || more !== undefined || company.length > 120)
        fail("Une ligne par site : Entreprise | https://adresse-de-la-page");
      const href = careersUrl(url);
      return { id: createHash("sha256").update(href).digest("hex").slice(0, 12), company, url: href };
    });
  const unique = [...new Map(list.map((s) => [s.id, s])).values()];
  if (unique.length > 10) fail("Dix sites au maximum.");
  if (unique.length && authorized !== true) fail("Confirme que ces sites autorisent la lecture automatisée.", 403);
  return unique;
}

/**
 * Lit la page puis, sur le même site, jusqu'à huit annonces. Un refus en cours de route garde ce qui a déjà été lu :
 * la cause est rendue dans `stopped`.
 */
export async function readCareers(
  { url, company },
  { open = openPublicSite, resolve = dns.resolve4, page = fetchPublicPage, session = null, prefer = "" } = {},
) {
  const start = new URL(careersUrl(url));
  const permit = (value) => {
    const u = URL.canParse(value) ? new URL(value) : null;
    return u?.origin === start.origin && !u.username && !u.password ? checkAutomaticSource(u) : null;
  };
  const found = [];
  const keep = (at, doc) => {
    const posting = extractPosting(at, doc, company);
    if (posting) found.push(posting);
    session?.progress({ seen: 1, kept: posting ? 1 : 0 });
    return posting;
  };
  const words = normalize(prefer).split(" ").filter(Boolean),
    rank = (link) => words.filter((w) => normalize(decodeURIComponent(link)).includes(w)).length;
  let site = null;
  try {
    site = await open(start.origin, { permit, transport: (u) => page(u, { resolve }), session });
    const first = await site.visit(start.href);
    if (extractPosting(start.href, first, company)) {
      keep(start.href, first);
      return { found, stopped: null };
    }
    const links = [...new Set(first.links.map((l) => permit(l)?.href.split("#")[0]).filter(Boolean))]
      .filter((l) => l !== start.href && LOOKS_LIKE_JOB.test(new URL(l).pathname))
      .sort((a, b) => rank(b) - rank(a))
      .slice(0, MAX_PAGES);
    for (const link of links) keep(link, await site.visit(link));
    return { found, stopped: null };
  } catch (e) {
    if (!found.length) throw e;
    return { found, stopped: e };
  } finally {
    await site?.close();
  }
}

/** Pour le Hunter : les annonces du site qui contiennent les mots de la recherche. Le tri fin reste celui de toutes les sources. */
export async function searchCareerSite(site, query, options = {}) {
  const { found, stopped } = await readCareers(site, { ...options, prefer: query.keywords });
  const terms = normalize(query.keywords).split(" ").filter(Boolean);
  const results = found.filter((job) => {
    const text = " " + normalize(job.title + " " + job.description) + " ";
    return terms.every((t) => text.includes(" " + t + " "));
  });
  const partialError = stopped
    ? String(stopped.message).slice(0, 200)
    : found.length
      ? ""
      : "Aucune annonce décrite par ce site : à ouvrir toi-même.";
  return {
    results: results.map((job) => ({ ...job, source: site.company + " · Page carrières" })),
    total: found.length,
    limited: found.length >= MAX_PAGES,
    ...(partialError ? { partialError } : {}),
    ...(stopped ? { stopped } : {}),
  };
}

const enc = encodeURIComponent;
/**
 * Sites qui interdisent les robots, ou dont les conditions n'ont pas été trouvées : JobPilot prépare la recherche, le
 * candidat ouvre le lien dans son navigateur et ajoute ce qui l'intéresse. Rien n'y est lu automatiquement.
 */
export function assistedSearches({ keywords = "", location = "" } = {}) {
  if (!keywords.trim()) return [];
  const q = enc(keywords.trim()),
    l = enc(location.trim());
  return [
    {
      id: "linkedin",
      name: "LinkedIn",
      url: `https://www.linkedin.com/jobs/search/?keywords=${q}&location=${l || "France"}`,
    },
    { id: "indeed", name: "Indeed", url: `https://fr.indeed.com/jobs?q=${q}&l=${l}` },
    { id: "hellowork", name: "HelloWork", url: `https://www.hellowork.com/fr-fr/emploi/recherche.html?k=${q}&l=${l}` },
    { id: "wttj", name: "Welcome to the Jungle", url: `https://www.welcometothejungle.com/fr/jobs?query=${q}` },
    { id: "apec", name: "Apec", url: `https://www.apec.fr/candidat/recherche-emploi.html/emploi?motsCles=${q}` },
  ];
}
