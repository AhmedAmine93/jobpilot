// Banc à deux profils fictifs. Chaque témoin est une valeur unique : la retrouver ailleurs que prévu est une fuite.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { startServer } from "./server.mjs";

const stub = new URL("../fixtures/fournisseurs-fictifs.mjs", import.meta.url).href;
// Sans chiffre : neuf chiffres de suite passent pour un téléphone, que JobPilot retire du CV avant tout modèle.
const letters = (hex) => hex.toUpperCase().replace(/\d/g, (d) => "GHIJKLMNOP"[d]);
const unique = (name) => "TEMOIN" + name + letters(randomBytes(8).toString("hex"));
export const NAMES = ["CV_A", "MAIL_A", "LETTRE_A", "NOTE_A", "CV_B", "COFFRE"];

export function bench(t, env = {}) {
  const box = fs.mkdtempSync(path.join(os.tmpdir(), "jp-temoins-"));
  t.after(() => fs.rmSync(box, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  const marks = Object.fromEntries(NAMES.map((name) => [name, unique(name.replace("_", ""))]));
  fs.writeFileSync(path.join(box, "temoins.json"), JSON.stringify(marks));
  const set = (value) => fs.writeFileSync(path.join(box, "reglages.json"), JSON.stringify(value));
  const file = path.join(box, "demandes.jsonl");
  return {
    box,
    marks,
    set,
    env: { NODE_OPTIONS: "--import=" + stub, JOBPILOT_TEST_FOURNISSEURS: box, ...env },
    /** Demandes parties vers les services fictifs. */
    requests: () =>
      fs.existsSync(file) ? fs.readFileSync(file, "utf8").trim().split("\n").filter(Boolean).map(JSON.parse) : [],
    /** Noms des témoins présents dans un texte. */
    found: (text) => NAMES.filter((name) => String(text).includes(marks[name])),
  };
}

/** Serveur avec deux profils remplis ; A est actif au retour. */
export async function twoProfiles(t, b, env = {}, start = startServer) {
  const server = await start({ ...b.env, ...env });
  t.after(server.stop);
  const ok = async (method, url, body) => {
    const r = await server.call(method, url, { body });
    if (r.status >= 300) throw Error(method + " " + url + " → " + r.status + " " + r.text.slice(0, 300));
    return r.data;
  };
  const activate = (id) => ok("POST", "/api/profiles/activate", { id });
  const cv = (mark) =>
    ["Camille Fictive", "Support applicatif " + mark, "Requêtes SQL et Oracle au quotidien, " + mark].join("\n");
  const fill = async (id, mark) => {
    const { profile } = await ok("GET", "/api/bootstrap");
    await ok("PATCH", "/api/profile", { id, cv: cv(mark), expectedVersion: profile.version });
  };
  const a = (await ok("GET", "/api/bootstrap")).profile;
  await fill(a.id, b.marks.CV_A);
  // La boîte commune du PC appartient au profil principal : les autres ont leurs propres comptes.
  const mail = await ok("POST", "/api/mail/import", {
    subject: "Entretien " + b.marks.MAIL_A,
    address: "recruteur@example.invalid",
    preview: "Proposition d'entretien " + b.marks.MAIL_A,
  });
  await ok("POST", "/api/jobs", {
    title: "Support SQL fictif",
    company: "Société Fictive",
    category: "Support / SI",
    description: "SQL et Oracle exigés pour ce poste de support applicatif fictif.",
    url: "https://example.invalid/offre",
  });
  const job = (await ok("GET", "/api/bootstrap")).jobs[0];
  const second = await ok("POST", "/api/profiles", { label: "Profil fictif B", cv: "" });
  await activate(second.id);
  await fill(second.id, b.marks.CV_B);
  await activate(a.id);
  await ok("POST", "/api/ai/config", { key: "sk-" + b.marks.COFFRE, model: "modele-fictif" });
  return { server, ok, activate, a: a.id, b: second.id, job, mail };
}
