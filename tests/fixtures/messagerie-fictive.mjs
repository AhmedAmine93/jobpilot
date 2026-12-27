// Test uniquement : un compte Microsoft fictif (connexion, messages, agenda, envoi) à côté des portails fictifs.
// Rien ne sort du PC. Le dossier JOBPILOT_TEST_MAILBOX sert de boîte : reception.json, agenda.json, envoyes.jsonl, mode.
import fs from "node:fs";
import path from "node:path";
import "./portails-fictifs.mjs";

const box = process.env.JOBPILOT_TEST_MAILBOX;
if (box) {
  const portals = globalThis.fetch;
  const read = (file, fallback) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(box, file), "utf8"));
    } catch {
      return fallback;
    }
  };
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(input?.url ?? input);
    if (url.hostname === "login.microsoftonline.com" && url.pathname.endsWith("/token"))
      return json({ access_token: "jeton-fictif", refresh_token: "suite-fictive", expires_in: 3600 });
    if (url.hostname !== "graph.microsoft.com") return portals(input, options);
    const mode = read("mode", "ok");
    if (mode === "coupe") throw new TypeError("fetch failed");
    if (url.pathname === "/v1.0/me")
      return json({ id: "compte-fictif", displayName: "Personne Fictive", mail: "personne@example.invalid" });
    if (url.pathname === "/v1.0/me/mailFolders/inbox/messages") return json({ value: read("reception.json", []) });
    if (url.pathname.startsWith("/v1.0/me/messages/")) {
      const id = decodeURIComponent(url.pathname.split("/").pop());
      const found = read("reception.json", []).find((m) => m.id === id);
      return found ? json({ body: { contentType: "text", content: found.fullText } }) : json({}, 404);
    }
    if (url.pathname === "/v1.0/me/calendarView") return json({ value: read("agenda.json", []) });
    if (url.pathname === "/v1.0/me/sendMail") {
      fs.appendFileSync(path.join(box, "envoyes.jsonl"), options.body + "\n");
      // Le message est parti mais la réponse se perd : l'application ne peut pas savoir.
      if (mode === "reponse-perdue") throw new TypeError("fetch failed");
      // Laisse le temps à un double clic d'arriver pendant l'envoi.
      await new Promise((resolve) => setTimeout(resolve, 150));
      return new Response(null, { status: 202 });
    }
    return json({ error: "adresse fictive inconnue" }, 404);
  };
}
