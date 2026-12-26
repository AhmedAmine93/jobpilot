import { serviceSettings } from "../../../lib/service-health.mjs";
import { fail } from "../../http/respond.mjs";
import { DEFAULT_NOTIFICATIONS } from "../../../lib/notifications.mjs";
import { TRACKED } from "../../storage/setting-history.mjs";

// Tous les réglages au même endroit, leurs incohérences, leur historique et le retour en arrière.
export function configurationCenter(deps) {
  const { accounts, agents, availabilityMonitor, components, db, emergency, get, inference, notifications } = deps;
  const { profiles, publications, queue, resources, settingChanges, watchConfigured, watches } = deps;

  // Revenir en arrière repasse par la validation normale de chaque réglage : rien n'est réécrit de force.
  const RESTORE = {
    serviceSettings: (v) => deps.health.configure({ ...serviceSettings(v), confirm: true }),
    resourcePolicy: (v, b) =>
      resources.configure({ ...(v || defaultPolicy()), confirm: true, cloudConsent: b.paidConsent === true }),
    agentSettings: (v, b) => {
      if (agents.busy()) fail("Attends la fin du cycle.", 409);
      agents.configure({ ...defaultAgents(), ...v, cloudConsent: b.paidConsent === true });
    },
    inference: (v, b) => {
      if (agents.busy()) fail("Attends la fin du cycle.", 409);
      inference.configure({ mode: "rules", strategy: false, ...v, confirm: b.paidConsent === true });
    },
    notificationPreferences: (v) => notifications.configure({ ...DEFAULT_NOTIFICATIONS, ...v }),
    availabilitySchedule: (v) => {
      const { enabled = false, intervalHours = 24, batchSize = 3 } = v || {};
      const expectedVersion = availabilityMonitor.status().version;
      availabilityMonitor.configure({ enabled, intervalHours, batchSize, expectedVersion, confirm: true });
    },
  };
  const defaultPolicy = () => ({
    minAvailableMiB: 512,
    maxLoadPerCore: 2,
    cloudCalls: 3,
    cloudEstimatedTokens: 12000,
    localCalls: 10,
    minFreeDiskMiB: 512,
    maxDataMiB: 4096,
    sendsPerDay: 20,
    tasksPerDay: 300,
    externalPerDay: 5000,
  });
  const defaultAgents = () => ({
    auto: false,
    intervalHours: 24,
    maxDrafts: 5,
    minScore: 40,
    targetCoverage: 90,
    cloudReview: false,
    cloudDailyLimit: 1,
  });
  // Le retour qui rouvre une dépense possible demande un accord à part.
  function opensSpending(key, target) {
    const v = target || {};
    if (key === "resourcePolicy") {
      const now = resources.settings(),
        next = { ...defaultPolicy(), ...v };
      return next.cloudCalls > now.cloudCalls || next.cloudEstimatedTokens > now.cloudEstimatedTokens;
    }
    if (key === "agentSettings") {
      const now = agents.settings();
      return !!v.cloudReview && (!now.cloudReview || v.cloudDailyLimit > now.cloudDailyLimit);
    }
    return key === "inference" && !!v.strategy && !inference.settings().strategy;
  }

  function sections() {
    const agent = agents.settings(),
      policy = resources.settings(),
      engine = inference.settings(),
      note = notifications.preferences(),
      check = availabilityMonitor.status(),
      list = accounts.list(profiles.active().id);
    const yes = (v) => (v ? "Oui" : "Non");
    return [
      {
        label: "Quotas et seuils",
        screen: "ops",
        values: [
          ["Appels payants par jour", policy.cloudCalls],
          ["Jetons payants estimés par jour", policy.cloudEstimatedTokens],
          ["Appels locaux par jour", policy.localCalls],
          ["Mémoire gardée libre", policy.minAvailableMiB + " Mio"],
          ["Charge maximale par cœur", policy.maxLoadPerCore],
          ["Disque gardé libre", policy.minFreeDiskMiB + " Mio"],
          ["Données au plus", policy.maxDataMiB + " Mio"],
          ["Envois par jour", policy.sendsPerDay],
          ["Tâches d'agents par jour", policy.tasksPerDay],
          ["Appels externes par jour et par service", policy.externalPerDay],
        ],
      },
      {
        label: "Agents",
        screen: "agents",
        values: [
          ["Cycle automatique", agent.auto ? "Toutes les " + agent.intervalHours + " h" : "Non"],
          ["Brouillons par cycle", agent.maxDrafts],
          ["Score minimum", agent.minScore],
          ["Reformulation payante", agent.cloudReview ? agent.cloudDailyLimit + " par jour" : "Non"],
          ["File de tâches", queue.paused() ? "En pause" : "Active"],
        ],
      },
      {
        label: "Modèle et matériel",
        screen: "engine",
        values: [
          ["Moteur", { rules: "Règles", local: "Modèle local", hybrid: "Local et résumé OpenAI" }[engine.mode]],
          ["Modèle local", engine.mode === "rules" ? "Aucun" : engine.model],
          ["Contexte", engine.context],
          ["Puissance du PC", get("hardwarePreset", "custom") === "custom" ? "Personnalisée" : get("hardwarePreset")],
        ],
      },
      {
        label: "Horaires",
        screen: "watch",
        values: [
          ["Recherches planifiées", watches.all().filter((p) => p.auto).length],
          ["Vérification des annonces", check.enabled ? "Toutes les " + check.intervalHours + " h" : "Non"],
          ["Sources publiques planifiées", publications.list(profiles.active().id).filter((s) => s.auto).length],
        ],
      },
      {
        label: "Comptes",
        screen: "accounts",
        values: [
          ["Messageries connectées", list.filter((a) => a.connected).length + " sur " + list.length],
          ["Synchronisation automatique", list.filter((a) => a.auto).length],
        ],
      },
      {
        label: "Notifications",
        screen: "notifications",
        values: [
          ["Mode", { all: "Toutes", important: "Importantes", digest: "Résumé" }[note.mode]],
          ["Heures calmes", note.quiet ? note.quietFrom + " à " + note.quietTo : "Non"],
          ["Types masqués", note.mutedTypes.length],
        ],
      },
      {
        label: "Sécurité",
        screen: "security",
        values: [
          ["Arrêt d’urgence", yes(emergency.status().active)],
          ["Pause sur alerte critique", yes(get("securityPolicy", {}).pauseOnCritical)],
          ["Conservation des données", get("privacyRetentionDays", 365) + " jours"],
        ],
      },
    ];
  }

  async function checks() {
    const found = [],
      add = (level, text, screen) => found.push({ level, text, screen });
    const agent = agents.settings(),
      policy = resources.settings(),
      engine = inference.settings(),
      note = notifications.preferences();
    if (emergency.status().active) add("bloquant", "L’arrêt d’urgence est actif : aucun envoi ne partira.", "command");
    if (queue.paused()) add("attention", "La file est en pause : les agents n’avancent pas.", "queue");
    const planned = watches.all().filter((p) => p.auto);
    if (planned.length && !watchConfigured())
      add("bloquant", "Une recherche est planifiée mais aucune source n’est configurée.", "watch");
    if (engine.mode !== "rules") {
      const model = (await components.list()).find((c) => c.id === "model:" + engine.model);
      if (!model)
        add("bloquant", "Le modèle « " + engine.model + " » n’est pas installé ou Ollama est arrêté.", "engine");
      else if (model.state !== "approuve")
        add("bloquant", "Le modèle « " + engine.model + " » attend ton accord.", "engine");
    }
    if (agent.cloudReview && (!policy.cloudCalls || !policy.cloudEstimatedTokens))
      add("attention", "La reformulation payante est activée mais son budget est à zéro.", "ops");
    if (engine.localLimit > policy.localCalls)
      add("attention", "Le moteur permet plus d’appels locaux que le plafond du PC : le plus petit gagne.", "ops");
    const pressure = resources.pressure();
    if (pressure.blocked)
      add("attention", "Ressources justes en ce moment : " + pressure.reasons.join(", ") + ".", "ops");
    if (note.mode === "digest" && note.quiet)
      add("info", "Résumés et heures calmes se cumulent : une alerte peut attendre le matin.", "notifications");
    for (const a of accounts.list(profiles.active().id))
      if (!a.connected) add("attention", "La messagerie « " + a.label + " » n’est pas connectée.", "accounts");
    for (const s of publications.list(profiles.active().id))
      if (s.pausedUntil && s.lastState === "acces-refuse")
        add("attention", "« " + (s.company || s.name) + " » refuse la lecture automatisée.", "watcher");
    return found;
  }
  const history = () =>
    settingChanges.list().map((c) => ({
      ...c,
      restorable: Object.hasOwn(RESTORE, c.key),
      opensSpending: Object.hasOwn(RESTORE, c.key) && opensSpending(c.key, c.before),
    }));
  const view = async () => ({ sections: sections(), checks: await checks(), history: history() });
  async function restore(b) {
    const change = Number.isInteger(b.id) ? settingChanges.find(b.id) : null;
    if (!change || !Object.hasOwn(RESTORE, change.key)) fail("Ce changement ne se restaure pas ici.", 404);
    if (b.confirm !== true) fail("Confirme le retour à l’ancienne valeur.");
    if (opensSpending(change.key, change.before) && b.paidConsent !== true)
      fail("Ce retour rouvre un budget payant : confirme-le à part.", 403);
    db.exec("SAVEPOINT restore_setting");
    try {
      RESTORE[change.key](change.before, b);
      db.exec("RELEASE restore_setting");
    } catch (e) {
      db.exec("ROLLBACK TO restore_setting; RELEASE restore_setting");
      throw e;
    }
    return view();
  }
  return { view, restore, labels: TRACKED };
}
