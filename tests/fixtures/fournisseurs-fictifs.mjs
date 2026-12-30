// Test uniquement : OpenAI et Ollama fictifs, et un collecteur. Rien ne sort du PC : toute autre adresse échoue.
// Le collecteur note l'hôte, l'heure et le NOM des témoins vus dans la demande, jamais leur valeur ni le contenu.
// `retenu` garde la réponse d'un service jusqu'au réglage suivant ; `sourd` l'imite sans même entendre la demande d'arrêt. `pages` donne la réponse JSON d'un autre site, par nom d'hôte.
// Le dossier JOBPILOT_TEST_FOURNISSEURS contient temoins.json (nom → valeur), reglages.json et demandes.jsonl.
import fs from "node:fs";
import path from "node:path";
import "./calm-load.mjs";
import "../../scripts/ci-network-guard.mjs";

const box = process.env.JOBPILOT_TEST_FOURNISSEURS;
if (box) {
  const read = (file, fallback) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(box, file), "utf8"));
    } catch {
      return fallback;
    }
  };
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
  const note = (row) => fs.appendFileSync(path.join(box, "demandes.jsonl"), JSON.stringify(row) + "\n");
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(input?.url ?? input);
    const local = url.hostname === "127.0.0.1" && url.port === "11434";
    const sent = JSON.stringify([url.href, options.headers ?? {}, options.body ?? ""]);
    const seen = Object.entries(read("temoins.json", {}))
      .filter(([, value]) => sent.includes(value))
      .map(([name]) => name);
    const service = local ? "ollama" : url.hostname;
    note({ service, path: url.pathname, seen, at: Date.now() });
    const { attente = {}, muet = [], sourd = [], refus = [], reponse = {}, pages = {} } = read("reglages.json", {});
    const signal = options.signal;
    const stop = () => note({ service, path: url.pathname, arret: true, at: Date.now() });
    while (sourd.includes(service) && read("reglages.json", {}).sourd?.includes(service))
      await new Promise((resolve) => setTimeout(resolve, 25));
    await new Promise((resolve, reject) => {
      const abort = () => (stop(), reject(signal.reason));
      if (signal?.aborted) return abort();
      signal?.addEventListener("abort", abort, { once: true });
      // `retenu` : la réponse attend que l'essai la libère, quelle que soit la lenteur de la machine.
      const answer = () =>
        read("reglages.json", {}).retenu?.includes(service)
          ? setTimeout(answer, 25)
          : setTimeout(resolve, attente[service] ?? 0);
      if (!muet.includes(service)) answer();
    });
    if (refus.includes(service)) return json({ error: "refus fictif" }, 500);
    if (local && url.pathname === "/api/tags")
      return json({ models: [{ name: "fictif:1b", size: 1000, digest: "a".repeat(64) }] });
    if (local)
      return json({ message: { content: reponse.ollama ?? '{"ids":[1]}' }, prompt_eval_count: 10, eval_count: 5 });
    if (service === "api.openai.com")
      return json({
        output: [{ content: [{ type: "output_text", text: reponse.openai ?? '{"ids":[1]}' }] }],
        usage: { input_tokens: 20, output_tokens: 5 },
      });
    if (pages[service]) return json(pages[service]);
    throw new TypeError("fetch failed");
  };
}
