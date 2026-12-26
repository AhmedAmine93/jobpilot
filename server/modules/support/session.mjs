import { fail } from "../../http/respond.mjs";

// Deux rôles sur ce PC : le candidat, qui voit tout, et le support, qui dépanne sans voir la recherche d'emploi.
// Le mode support se ferme avec le mot de passe local ; à la fin du temps prévu, tout reste fermé jusque-là.
const right = (method, path, what) => ({ method, path, what });
export const SUPPORT_RIGHTS = [
  right("GET", "/api/ops", "Voir la santé du service, la file et les limites"),
  right("POST", "/api/support/queue", "Suspendre ou reprendre la file des agents"),
  right("POST", "/api/ops/incidents", "Ouvrir, prendre en charge et clôturer un incident technique"),
  right("GET", "/api/support/maintenance", "Lire les contrôles de maintenance"),
  right("GET", "/api/support/diagnostic", "Lire les erreurs regroupées par cause"),
  right("GET", "/api/support/bundle", "Exporter le diagnostic sans donnée personnelle"),
  right("GET", "/api/support/security", "Lire les alertes de sécurité"),
  right("POST", "/api/support/security/scan", "Relancer l’analyse du journal d’audit"),
  right("GET", "/api/support/logs", "Lire le journal technique expurgé"),
  right("GET", "/api/support/audit", "Lire le journal d’audit, sans identifiant de dossier ni de profil"),
  right("POST", "/api/support/ask", "Chercher dans la documentation"),
];
const DOOR = "/api/support/session";
export const SUPPORT_MINUTES = [15, 30, 60, 120];

export function supportSession({ get, set, reauth, audit, clock = Date.now }) {
  let until = get("supportMode")?.until ?? null;
  const save = (value) => {
    until = value;
    set("supportMode", value === null ? null : { until: value });
  };
  const state = () => (until === null ? "off" : until > clock() ? "open" : "expired");
  const status = () => ({
    state: state(),
    until: until === null ? null : new Date(until).toISOString(),
    passwordSet: reauth.enabled(),
    minutes: SUPPORT_MINUTES,
    rights: SUPPORT_RIGHTS.map((r) => r.what),
  });
  function open({ minutes, password }) {
    if (state() !== "off") fail("Le mode support est déjà ouvert.", 409);
    if (!SUPPORT_MINUTES.includes(minutes)) fail("Durée invalide.");
    if (!reauth.enabled())
      fail("Choisis d’abord un mot de passe local dans Confidentialité : lui seul referme le mode support.", 409);
    // Redemandé dès l'ouverture : on ne s'enferme pas dehors avec un mot de passe oublié.
    reauth.verify(password);
    reauth.lock();
    save(clock() + minutes * 60000);
    audit?.act("support.opened");
    return status();
  }
  function close({ password }) {
    if (state() === "off") return status();
    // Mot de passe effacé en maintenance : la personne a déjà la main sur ce compte du PC.
    if (reauth.enabled()) reauth.verify(password);
    save(null);
    audit?.act("support.closed");
    return status();
  }
  /** Raison du refus d'un appel, ou null. Tout ce qui n'est pas listé est refusé. */
  function refusal(method, path) {
    const now = state();
    if (now === "off" || path === DOOR) return null;
    if (now === "expired") return "Mode support terminé. Le mot de passe local rouvre JobPilot.";
    const allowed = SUPPORT_RIGHTS.some((r) => r.method === method && r.path === path);
    return allowed ? null : "Mode support : cette partie est fermée. Le candidat reprend la main sur /app/.";
  }
  const role = () => (state() === "off" ? "local" : "support");
  return { status, open, close, refusal, role };
}
