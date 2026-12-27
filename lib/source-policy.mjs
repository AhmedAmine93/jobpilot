// Les autorisations individuelles des pages et flux ne lèvent jamais une suspension du registre.
import { SOURCE_REGISTRY } from "./recruitment-tools.mjs";

const manual = new Set([
  ...SOURCE_REGISTRY.filter((s) => !s.automatic && s.url).map((s) =>
    new URL(s.url).hostname.replace(/^(?:www|fr|candidat)\./, ""),
  ),
  "mastodon.social",
  "piaille.fr",
  "facebook.com",
  "instagram.com",
  "twitter.com",
  "x.com",
  "bsky.app",
  "lnkd.in",
  // Sites du groupe HelloWork, aux mêmes conditions.
  "regionsjob.com",
  "parisjob.com",
  "cadreo.com",
  // Serveurs Mastodon francophones ou généraux, chacun avec ses propres conditions.
  "mastodon.online",
  "mamot.fr",
  "framapiaf.org",
]);
// Sociétés présentes sous plusieurs pays : indeed.fr, indeed.co.uk, be.linkedin.com…
const brands = new Set(["indeed", "linkedin", "hellowork", "welcometothejungle"]);
// Fil d'un compte sur un serveur inconnu : « /@nom », et son flux « /@nom.rss ».
const ACCOUNT = /^\/@[\w.-]+/;

export function checkAutomaticSource(value) {
  const url = new URL(value);
  const host = url.hostname.replace(/\.+$/, "");
  const social = ACCOUNT.test(url.pathname) || host.split(".").slice(0, -1).some((label) => brands.has(label));
  for (const domain of manual) {
    if (social || host === domain || host.endsWith("." + domain)) {
      throw Object.assign(
        Error(
          "Collecte suspendue pour cette source : importe le contenu à la main.",
        ),
        { status: 403 },
      );
    }
  }
  return url;
}
