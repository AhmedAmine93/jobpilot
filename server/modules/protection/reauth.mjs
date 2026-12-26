import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { fail } from "../../http/respond.mjs";

// Mot de passe local : redemandé avant une action qui expose, efface ou ouvre l'accès à tes données.
const COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const WINDOW = 5 * 60000,
  FREE_TRIES = 5;

const at = (method, pattern, what) => ({ method, pattern, what });
export const SENSITIVE = [
  at("GET", /^\/api\/backup$/, "exporter toutes tes données"),
  at("POST", /^\/api\/privacy\/profile\/export$/, "exporter ce profil"),
  at("DELETE", /^\/api\/privacy\/(?:profile|purge|mail)$/, "supprimer définitivement des données"),
  at("POST", /^\/api\/mobile\/(?:invite|confirm)$/, "associer un appareil"),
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

export function reauthentication({ get, set, audit = null, clock = Date.now }) {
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
    const salt = randomBytes(16);
    set("localPassword", { salt: salt.toString("base64"), hash: hash(password, salt).toString("base64") });
    open.clear();
    audit?.act("protection.password.changed");
  }
  function removePassword({ current }) {
    if (!enabled()) return;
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
    return { token, seconds: WINDOW / 1000 };
  }
  const unlocked = (token) =>
    typeof token === "string" && token.length === 43 && open.get(digest(token).toString("hex")) > clock();
  /** Nom de l'action si le mot de passe est encore à demander, sinon null. */
  function missing(method, path, token) {
    const what = enabled() && sensitiveAction(method, path);
    return what && !unlocked(token) ? what : null;
  }
  return { enabled, setPassword, removePassword, unlock, lock: () => open.clear(), missing };
}
