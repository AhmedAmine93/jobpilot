import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import { fail } from "../../http/respond.mjs";

// Mot de passe local : redemandé avant une action qui expose, efface ou ouvre l'accès à tes données.
const COST = { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 };
// 2 958 mots de passe très courants de dix caractères ou plus (SecLists, licence MIT), réduits à un repère FNV-1a :
// assez pour les reconnaître, sans publier la liste. Ce repère n'est jamais calculé pour stocker un mot de passe.
const COMMON = new Set(
  fs
    .readFileSync(new URL("../../../lib/common-passwords.txt", import.meta.url), "utf8")
    .trim()
    .split(/\r?\n/),
);
const mark = (text) => {
  let h = 0x811c9dc5;
  for (const byte of Buffer.from(text)) h = Math.imul(h ^ byte, 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
};
/** Mots évidents ici : le nom de l'application et ceux du profil. */
function tooObvious(password, words) {
  const low = password.toLowerCase();
  if (COMMON.has(mark(low)) || new Set(low).size < 5) return true;
  const rest = ["jobpilot", ...words].reduce((text, word) => text.replaceAll(word.toLowerCase(), ""), low);
  return rest.length < 6;
}
const WINDOW = 5 * 60000,
  FREE_TRIES = 5;

const at = (method, pattern, what) => ({ method, pattern, what });
export const SENSITIVE = [
  at("GET", /^\/api\/backup$/, "exporter toutes tes données"),
  at("POST", /^\/api\/privacy\/profile\/export$/, "exporter ce profil"),
  at("DELETE", /^\/api\/privacy\/(?:profile|purge|mail)$/, "supprimer définitivement des données"),
  at("POST", /^\/api\/mobile\/(?:invite|confirm|certificate)$/, "associer un appareil"),
  at("POST", /^\/api\/workers\/enroll$/, "associer un autre PC"),
  at("POST", /^\/api\/accounts(?:\/[^/]+\/connect)?$/, "relier une messagerie"),
  at("POST", /^\/api\/(?:ai|outlook|gmail|imap)\/config$/, "modifier une clé ou un compte"),
  at("POST", /^\/api\/watch\/france-travail$/, "modifier une clé ou un compte"),
  at("POST", /^\/api\/emergency\/release$/, "lever l’arrêt d’urgence"),
  at("POST", /^\/api\/protection\/(?:encryption|key|documents)$/, "changer la protection de tes données"),
];
export const sensitiveAction = (method, path) =>
  SENSITIVE.find((s) => s.method === method && s.pattern.test(path))?.what || null;

const hash = (password, salt) => scryptSync(password, salt, 32, COST);
const digest = (token) => createHash("sha256").update(token).digest();

/** `required` : sans mot de passe, une action sensible attend qu'il soit choisi. Faux en démonstration seulement. */
export function reauthentication({ get, set, audit = null, words = () => [], clock = Date.now, required = true }) {
  // En mémoire seulement : un redémarrage ferme toutes les fenêtres d'accès.
  const open = new Map();
  let failures = 0,
    blockedUntil = 0;
  const saved = () => get("localPassword");
  const enabled = () => !!saved();
  function check(password) {
    const { salt, hash: expected } = saved();
    if (clock() < blockedUntil)
      fail("Trop d’essais. Attends " + Math.ceil((blockedUntil - clock()) / 60000) + " min.", 429);
    const ok =
      typeof password === "string" &&
      password.length <= 200 &&
      timingSafeEqual(hash(password, Buffer.from(salt, "base64")), Buffer.from(expected, "base64"));
    if (ok) {
      failures = 0;
      return;
    }
    failures++;
    // Au-delà de cinq essais : 1 min, puis 2, 4, 8, et 15 au plus.
    if (failures >= FREE_TRIES) blockedUntil = clock() + Math.min(15, 2 ** (failures - FREE_TRIES)) * 60000;
    audit?.act("protection.password.refused");
    fail("Mot de passe incorrect.", 403);
  }
  function setPassword({ current, password }) {
    if (enabled()) check(current);
    if (typeof password !== "string" || password.length < 10 || password.length > 200)
      fail("Choisis un mot de passe de 10 caractères au moins.");
    if (tooObvious(password, words()))
      fail("Ce mot de passe est trop courant ou contient ton nom : choisis une phrase.");
    const salt = randomBytes(16);
    set("localPassword", { salt: salt.toString("base64"), hash: hash(password, salt).toString("base64") });
    open.clear();
    audit?.act("protection.password.changed");
  }
  function removePassword({ current }) {
    if (!enabled()) return;
    if (required) fail("Le mot de passe local est obligatoire : tu peux le changer, pas le retirer.", 409);
    check(current);
    set("localPassword", null);
    open.clear();
    audit?.act("protection.password.removed");
  }
  /** Ouvre un accès de cinq minutes pour cet onglet seulement. */
  function unlock({ password }) {
    if (!enabled()) fail("Aucun mot de passe local n’est défini.", 409);
    check(password);
    const token = randomBytes(32).toString("base64url");
    for (const [key, until] of open) if (until <= clock()) open.delete(key);
    open.set(digest(token).toString("hex"), clock() + WINDOW);
    audit?.act("protection.unlocked");
    return { token, seconds: WINDOW / 1000 };
  }
  const unlocked = (token) =>
    typeof token === "string" && token.length === 43 && open.get(digest(token).toString("hex")) > clock();
  /** Nom de l'action si le mot de passe est encore à demander, sinon null. */
  function missing(method, path, token) {
    const what = (enabled() || required) && sensitiveAction(method, path);
    return what && !unlocked(token) ? what : null;
  }
  return { enabled, required, verify: check, setPassword, removePassword, unlock, lock: () => open.clear(), missing };
}
