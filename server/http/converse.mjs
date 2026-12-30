// Une réponse de Reporting au fil de l'eau : une ligne JSON par événement. Fermer la connexion arrête le calcul.
import { redactError } from "./respond.mjs";

const HEADERS = {
  "Content-Type": "application/x-ndjson; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
};
/**
 * Événements : question, action, text, restart (le texte déjà reçu est remplacé), done, error. Un texte de sorte « avis »
 * vient du modèle ; sans sorte, il est écrit par l'application à partir de ses données.
 */
export async function converse(req, res, turns, profileId, conversationId, b, headers = {}) {
  const gone = new AbortController();
  res.on("close", () => res.writableFinished || gone.abort());
  // Les refus connus d'avance (conversation inconnue, message vide) gardent leur code HTTP : rien n'est encore écrit.
  const write = (event) => {
    if (gone.signal.aborted) return;
    if (!res.headersSent) res.writeHead(200, { ...HEADERS, ...headers });
    res.write(JSON.stringify(event) + "\n");
  };
  try {
    const message = await turns.turn(profileId, conversationId, b, {
      signal: gone.signal,
      onText: (text, kind) => write({ type: "text", text, ...(kind ? { kind } : {}) }),
      onEvent: write,
    });
    write({ type: "done", message });
  } catch (e) {
    if (!res.headersSent && !gone.signal.aborted) throw e;
    if (!e.status || e.status >= 500) res.failure = { name: e.name, code: e.code ?? null };
    write({
      type: "error",
      error: e.status && e.status < 500 ? redactError(e.message) : "Reporting n’a pas pu répondre. Réessaie.",
    });
  }
  res.end();
}
