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
]);

export function checkAutomaticSource(value) {
  const url = new URL(value);
  const host = url.hostname.replace(/\.+$/, "");
  for (const domain of manual) {
    if (host === domain || host.endsWith("." + domain)) {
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
