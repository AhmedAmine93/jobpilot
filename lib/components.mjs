// Composants installés hors de JobPilot : d'où ils viennent, leur licence, leur empreinte et ton accord.
// Rien n'est téléchargé ni exécuté ici : lecture de fichiers locaux et d'Ollama sur ce PC.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

const OLLAMA = "http://127.0.0.1:11434";
const fail = (message, status = 400) => {
  throw Object.assign(Error(message), { status });
};
export const EXTERNAL_COMPONENTS = Object.freeze([
  {
    id: "pdftotext",
    name: "Poppler (pdftotext)",
    use: "Lire le texte des PDF",
    licence: "GPL-2.0-or-later",
    source: "https://poppler.freedesktop.org",
  },
  {
    id: "tesseract",
    name: "Tesseract",
    use: "Lire le texte des images",
    licence: "Apache-2.0",
    source: "https://github.com/tesseract-ocr/tesseract",
  },
  {
    id: "ollama",
    name: "Ollama",
    use: "Faire tourner un modèle d'IA sur ce PC",
    licence: "MIT",
    source: "https://github.com/ollama/ollama",
  },
  {
    id: "chromium",
    name: "Chromium (Playwright)",
    use: "Chercher des offres sur les sites choisis",
    licence: "BSD-3-Clause",
    source: "https://playwright.dev",
  },
]);

export function findBinary(name, env = process.env, platform = process.platform) {
  for (const dir of String(env.PATH || "")
    .split(path.delimiter)
    .filter(Boolean)
    .slice(0, 200)) {
    const file = path.join(dir, name + (platform === "win32" ? ".exe" : ""));
    try {
      if (fs.statSync(file).isFile()) return fs.realpathSync(file);
    } catch {}
  }
  return null;
}
async function chromiumPath() {
  try {
    const file = (await import("playwright")).chromium.executablePath();
    return fs.existsSync(file) ? file : null;
  } catch {
    return null;
  }
}
// Empreinte recalculée seulement si le fichier a changé de taille ou de date.
const known = new Map();
async function sha256(file) {
  const { size, mtimeMs } = fs.statSync(file),
    stamp = size + ":" + mtimeMs;
  if (known.get(file)?.stamp === stamp) return known.get(file).digest;
  const hash = createHash("sha256");
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  const digest = hash.digest("hex");
  known.set(file, { stamp, digest });
  return digest;
}
async function installedModels(fetcher, models) {
  const list = await models().catch(() => null);
  if (!list) return [];
  return Promise.all(
    list.slice(0, 20).map(async (m) => {
      let licence = "Non déclarée par le modèle";
      try {
        const r = await fetcher(OLLAMA + "/api/show", {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(5000),
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model: m.name }),
        });
        const text = [(await r.json()).license].flat().find((v) => typeof v === "string" && v.trim());
        if (text)
          licence = text
            .trim()
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean)
            .slice(0, 2)
            .join(" ")
            .slice(0, 160);
      } catch {}
      return {
        id: "model:" + m.name,
        kind: "Modèle",
        name: m.name,
        use: "Choisir des extraits du CV",
        licence,
        source: "https://ollama.com/library/" + m.name.split(":")[0],
        digest: m.digest || null,
        bytes: m.bytes,
      };
    }),
  );
}

export function componentRegistry({
  get,
  set,
  models,
  fetcher = fetch,
  locate = findBinary,
  chromium = chromiumPath,
  clock = () => new Date(),
}) {
  const approvals = () => get("componentApprovals", {});
  const stateOf = (c) => {
    if (!c.digest) return c.installed === false ? "absent" : "inconnu";
    const ok = approvals()[c.id];
    return !ok ? "a-approuver" : ok.digest === c.digest ? "approuve" : "modifie";
  };
  async function list() {
    const binaries = await Promise.all(
      EXTERNAL_COMPONENTS.map(async (c) => {
        const file = c.id === "chromium" ? await chromium() : locate(c.id);
        let digest = null;
        if (file)
          try {
            digest = await sha256(file);
          } catch {}
        return { ...c, kind: "Programme", installed: !!file, file, digest };
      }),
    );
    return [...binaries, ...(await installedModels(fetcher, models))].map((c) => ({
      ...c,
      state: stateOf(c),
      approvedAt: approvals()[c.id]?.at || null,
    }));
  }
  async function approve(b) {
    if (b?.confirm !== true) fail("Confirme la source et la licence de ce composant.");
    const found = (await list()).find((c) => c.id === b.id);
    if (!found?.digest) fail("Composant absent ou empreinte illisible.", 404);
    if (found.digest !== b.digest) fail("Le composant a changé depuis l'affichage : relis sa fiche.", 409);
    set("componentApprovals", {
      ...approvals(),
      [found.id]: { digest: found.digest, licence: found.licence, at: clock().toISOString() },
    });
    return { components: await list() };
  }
  async function revoke(b) {
    if (b?.confirm !== true || !Object.hasOwn(approvals(), b.id)) fail("Accord introuvable ou non confirmé.");
    const { [b.id]: _removed, ...rest } = approvals();
    set("componentApprovals", rest);
    return { components: await list() };
  }
  // Appelé juste avant de charger un modèle : un modèle remplacé sous le même nom est refusé.
  function requireModel(model) {
    const ok = approvals()["model:" + model.name];
    if (!ok) fail("Modèle à approuver dans Moteur local avant sa première utilisation.", 409);
    if (!model.digest || ok.digest !== model.digest)
      fail("Le modèle a changé depuis ton accord : vérifie-le dans Moteur local.", 409);
  }
  return { list, approve, revoke, requireModel };
}
