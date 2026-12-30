// Page docs/API.md : écrite d'après le contrat figé et le code des routes, jamais à la main.
// Appelée par `npm run contracts -- --write` ; tests/recette-contrats.test.mjs refuse une page périmée.
import fs from "node:fs";
import path from "node:path";

const root = path.dirname(import.meta.dirname);
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const SOURCES = [
  ...fs
    .readdirSync(path.join(root, "server/modules"))
    .map((name) => "server/modules/" + name + "/routes.mjs")
    .filter((file) => fs.existsSync(path.join(root, file)))
    .sort(),
  "lib/account-routes.mjs",
  "lib/mobile-server.mjs",
  "server/modules/mobile/team.mjs",
];
const FAMILIES = [
  [
    "Démarrage, profils et réglages",
    /^\/api\/(?:bootstrap|backup|profile|profiles|candidate|configuration|onboarding|privacy|hardware|diagnostics|show|tags|components)\b/,
  ],
  ["Offres, veille et sources", /^\/api\/(?:jobs|watch|browser|analysis|predictive|versions|cv|generate|ai)\b/],
  ["Candidatures et garde des envois", /^\/api\/(?:applications|quality|emergency|incidents)\b/],
  [
    "Messagerie, réponses et agenda",
    /^\/api\/(?:mail|outlook|gmail|imap|accounts|replies|calendar|activity|notifications)\b|^\/oauth/,
  ],
  [
    "Agents, file et moteur",
    /^\/api\/(?:agents|team|executions|queue|inference|command|chat|workers|room|reporting|assistant|voice|pilotage)\b/,
  ],
  ["Guetteur et carnet", /^\/api\/watcher\b/],
  ["Entretiens, formation et négociation", /^\/api\/(?:interviews|learning|certifications|negotiation|workshop)\b/],
  ["Protection, support et exploitation", /^\/api\/(?:protection|support|ops|mobile)\b/],
  ["Compagnon mobile et workers, canal HTTPS séparé", /^\/api\/v1\b/],
];
const quoted = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const VERBS = ["GET", "POST", "PATCH", "DELETE"];
const verbsIn = (statement) =>
  [...statement.matchAll(/(?:req\.method|\bm) ?=== ?"(\w+)"/g)]
    .map((m) => m[1])
    .concat(/\["GET", "POST"\]\.includes\(req\.method\)/.test(statement) ? ["GET", "POST"] : []);
/** Condition « if » qui contient la position donnée. */
const condition = (text, at) => text.slice(text.lastIndexOf("if", at), at + 200).split(/\)\s*(?:return|\{|\n)/)[0];
// Deux fichiers compacts, relus à la main : lib/account-routes.mjs et lib/mobile-server.mjs.
const BY_HAND = {
  GET: /^\/api\/accounts\/:id\/(?:messages|files|intents)$|^\/api\/v1\/(?:incidents|interviews|negotiation|executions)\/:id$|^\/api\/v1\/watcher(?:\/draft\/:id)?$/,
  "GET, POST": /^\/api\/accounts$/,
  DELETE: /^\/api\/accounts\/:id$|^\/api\/assistant\/memories\/:id$/,
  "GET, DELETE": /^\/api\/v1\/assistant\/conversations\/:id$/,
  "GET, PATCH, DELETE": /^\/api\/assistant\/conversations\/:id$/,
  PATCH: /^\/api\/(?:v1\/)?team\/agents\/:id$/,
  POST: /^\/api\/accounts\/:id\/\w+$|^\/api\/(?:v1\/)?team\/agents\/:id\/run$|^\/api\/(?:v1\/)?assistant\/(?:conversations\/:id\/(?:messages|call)|messages\/:id\/accept)$|^\/api\/(?:v1\/)?browser\/sessions\/:id\/\w+$|^\/api\/v1\/(?:watcher\/\w+\/:id|worker\/\w+)$/,
};
/** Méthodes lues dans le code : route entière, puis dernière partie, puis préfixe commun à une famille. */
function methods(route, texts) {
  const parts = route.split("/"),
    depth = parts[2] === "v1" ? 4 : 3,
    family = parts.slice(0, depth).join("/"),
    last = parts.at(-1);
  const own = texts.filter((t) => t.includes('"' + family));
  const search = (literal, scope = own) =>
    scope.flatMap((text) =>
      [...text.matchAll(new RegExp(quoted(literal), "g"))].flatMap((m) => verbsIn(condition(text, m.index))),
    );
  const prefix = route.slice(0, route.lastIndexOf("/") + 1).replace(/:id\/$/, "");
  const inFamily = own
    .filter((text) => text.includes('startsWith("' + prefix + '")'))
    .map((text) => text.slice(text.indexOf('startsWith("' + prefix + '")')));
  const tries = [
    () => search('"' + route + '"'),
    () => (last === ":id" ? search("!op", inFamily) : parts.length > depth ? search('"' + last + '"', inFamily) : []),
    () => search('startsWith("' + prefix + '")'),
    () => search('startsWith("' + family + '/")'),
    // Module dont toutes les écritures sont des POST, filtrées en tête.
    () => (own.some((text) => text.includes('if (req.method !== "POST") return;')) ? ["POST"] : []),
  ];
  const relu = Object.keys(BY_HAND).find((name) => BY_HAND[name].test(route));
  if (relu) return relu;
  for (const attempt of tries) {
    const found = new Set(attempt());
    if (found.size) return VERBS.filter((name) => found.has(name)).join(", ");
  }
  return "—";
}
const keys = (shape) =>
  Array.isArray(shape) ? "liste" : typeof shape === "object" ? Object.keys(shape).join(", ") : String(shape);

export function apiPage() {
  const { routes, responses } = JSON.parse(read("docs/contrats/api.json"));
  const texts = SOURCES.map(read);
  // Le registre des gabarits sert aussi aux journaux : il cite des routes d'Ollama et des racines sans réponse.
  const other = [
    "/api",
    "/api/v1",
    "/api/v1/worker",
    "/oauth",
    "/api/agents/drafts",
    "/api/mobile/devices",
    "/api/mobile/push",
    "/api/team/agents",
    "/api/browser/sessions",
    "/api/assistant/messages",
    "/api/v1/team/agents",
    "/api/v1/browser/sessions",
    "/api/v1/assistant/messages",
    "/api/ps",
    "/api/show",
    "/api/tags",
    "/api/chat",
    "/api/generate",
  ];
  const real = routes.filter((r) => !other.includes(r));
  const sections = FAMILIES.map(([title, pattern]) => {
    const own = real.filter((r) => pattern.test(r) && (title.startsWith("Compagnon") || !r.startsWith("/api/v1")));
    const rows = own.map((r) => "| `" + r + "` | " + methods(r, texts) + " |").join("\n");
    return "### " + title + "\n\n| Route | Méthodes |\n|---|---|\n" + rows;
  });
  const lost = real.filter((r) => !FAMILIES.some(([, pattern]) => pattern.test(r)));
  if (lost.length) throw Error("Routes sans famille dans scripts/api-doc.mjs : " + lost.join(", "));
  return `# API locale

> Page écrite par \`npm run contracts -- --write\`, d'après le [contrat figé](contrats/README.md) et le code. Ne la modifie pas à la main.

${real.length} routes. L'API sert les interfaces de JobPilot, sur le même PC. Ce n'est pas une API publique : aucune clé d'accès pour un tiers, aucune ouverture au réseau.

## Appeler l'API

| Règle | Détail |
|---|---|
| Adresse | \`http://localhost:4375\`, boucle locale seulement. Un autre nom d'hôte est refusé |
| Format | JSON, 6 Mo au plus |
| Jeton | \`GET /api/bootstrap\` renvoie \`csrf\`. Toute écriture l'exige dans \`X-Jobpilot-CSRF\`, avec la bonne origine |
| Profil | \`X-Jobpilot-Profile\` facultatif : si un autre onglet a changé de profil, l'écriture est refusée au lieu de tomber au mauvais endroit |
| Action sensible | \`POST /api/protection/unlock\` donne un accès de cinq minutes, à passer dans \`X-Jobpilot-Unlock\` |
| Identifiants | Opaques. Une recherche de mots passe dans le corps, jamais dans l'adresse |

\`\`\`sh
csrf=$(curl -s http://localhost:4375/api/bootstrap | node -pe 'JSON.parse(require("fs").readFileSync(0)).csrf')
curl -s http://localhost:4375/api/jobs -H "Origin: http://localhost:4375" -H "X-Jobpilot-CSRF: $csrf" \\
  -H "Content-Type: application/json" \\
  -d '{"title":"DBA SQL","company":"Exemple fictif","category":"Bases de données"}'
\`\`\`

## Réponses

| Code | Sens |
|---|---|
| 200, 201 | Fait. Pour un envoi, lis \`state\` : \`accepted\` veut dire « pris par le fournisseur », pas « livré » |
| 400 | Donnée refusée, rien n'a changé |
| 401, 403 | Origine, jeton, permission, mot de passe ou accord manquant. \`code\` précise le cas |
| 404 | Élément inconnu pour ce profil |
| 409 | Version dépassée, accord consommé ou expiré, incident ouvert |
| 423 | Arrêt d'urgence actif |
| 429 | Trop de demandes ou quota du jour. \`Retry-After\` si connu |
| 502, 503 | Service extérieur indisponible |

Une erreur a la forme \`{"error": "message lisible", "code": "cas-précis"}\` ; \`code\` n'est pas toujours présent. Le message ne contient ni chemin, ni pile, ni donnée privée.

## Envoyer : trois appels, un seul envoi

1. \`POST /api/applications/:id/approve\` fige la révision relue.
2. \`POST /api/applications/:id/authorize\` rend un accord lié au contenu, valable cinq minutes.
3. \`POST /api/applications/:id/send\` consomme cet accord. Un second appel reçoit 409.

Les réponses aux recruteurs (\`/api/replies\`) et les comptes (\`/api/accounts\`) suivent le même schéma.

## Compatibilité

Une route ou une clé de réponse n'est jamais retirée sans nouvelle version : un essai compare le code au contrat. Une clé peut s'ajouter.

## Routes

\`:id\` remplace un identifiant.

${sections.join("\n\n")}

## Réponses figées

Premier niveau de ${Object.keys(responses).length} lectures. Forme complète : [api.json](contrats/api.json).

| Lecture | Clés |
|---|---|
${Object.entries(responses)
  .map(([route, shape]) => "| `" + route + "` | " + keys(shape) + " |")
  .join("\n")}
`;
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === import.meta.filename)
  fs.writeFileSync(path.join(root, "docs/API.md"), apiPage());
