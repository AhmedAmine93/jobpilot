// Services extérieurs simulés, chargés avant le serveur (`--import`). Aucune requête ne sort : le fichier
// JP_FOURNISSEURS décide de chaque réponse et peut changer pendant l'essai. Les appels reçus sont notés à côté.
import fs from "node:fs";
import os from "node:os";

// La charge de la machine d'essai ne décide pas du résultat ; un PC trop chargé a ses propres essais.
os.loadavg = () => [0, 0, 0];

const file = process.env.JP_FOURNISSEURS;
const real = globalThis.fetch;
const offer = (id, title) => ({
  id,
  title,
  absolute_url: "https://boards.greenhouse.io/fictive/jobs/" + id,
  location: { name: "Paris, France" },
  content:
    "Support applicatif, SQL, ITIL, Linux. Société fictive, annonce d’essai suffisamment longue pour être analysée.",
  first_published: new Date().toISOString(),
});
globalThis.fetch = async (input, options) => {
  const url = new URL(String(input?.url ?? input));
  if (["127.0.0.1", "localhost"].includes(url.hostname)) return real(input, options);
  fs.appendFileSync(file + ".appels", url.hostname + url.pathname + "\n");
  const plan = JSON.parse(fs.readFileSync(file, "utf8"));
  const name = url.hostname.includes("greenhouse") ? "greenhouse" : url.hostname.includes("lever") ? "lever" : "autre";
  const { status = 200, retryAfter = null, titles = [] } = plan[name] ?? { status: 503 };
  const headers = retryAfter === null ? {} : { "Retry-After": String(retryAfter) };
  if (status !== 200) return new Response("{}", { status, headers });
  if (name === "greenhouse") return Response.json({ jobs: titles.map((t, i) => offer(i + 1, t)) });
  return Response.json(
    titles.map((t, i) => ({
      id: "l" + i,
      text: t,
      hostedUrl: "https://jobs.lever.co/fictive/l" + i,
      categories: { location: "Paris, France", commitment: "CDI" },
      descriptionPlain: "Support applicatif, SQL, ITIL, Linux. Société fictive, annonce d’essai.",
      createdAt: Date.now(),
    })),
  );
};
