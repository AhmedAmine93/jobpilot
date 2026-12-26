// Interface à rouvrir après une connexion OAuth : celle d'où la connexion a été lancée.
const pending = new Map();
const LIFE = 15 * 60 * 1000;

// À appeler avec l'adresse du fournisseur : son paramètre « state » identifie la tentative.
export function rememberReturn(req, url, now = Date.now()) {
  for (const [state, item] of pending) if (item.until < now) pending.delete(state);
  const state = new URL(url).searchParams.get("state");
  if (state && req.headers["x-jobpilot-interface"] === "app") pending.set(state, { until: now + LIFE });
}

// Seules deux destinations existent : aucune adresse fournie par le navigateur n'est réutilisée.
export function returnLocation(params, screen, now = Date.now()) {
  const state = params.get("state");
  const item = pending.get(state);
  pending.delete(state);
  return (item && item.until >= now ? "/app/#/" : "/#") + screen;
}
