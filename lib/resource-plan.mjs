// Quel moteur local peut tourner maintenant, sur ce PC ? Les modes sont des hypothèses
// tant qu'aucune exécution n'a été mesurée ici. Jamais de recours à un service payant.
// `callsPerDay` et `minutesPerDay` : usage raisonnable de la machine, par agent. Aucun appel local n'est facturé.
export const MEMORY_TIERS = Object.freeze([
  { id: "4", label: "4 Go", modelMiB: 0, context: 1024, parallel: 1, seconds: 60, callsPerDay: 10, minutesPerDay: 15 },
  {
    id: "8",
    label: "8 Go",
    modelMiB: 2000,
    context: 1024,
    parallel: 1,
    seconds: 90,
    callsPerDay: 30,
    minutesPerDay: 30,
  },
  {
    id: "16",
    label: "16 Go",
    modelMiB: 5200,
    context: 2048,
    parallel: 1,
    seconds: 120,
    callsPerDay: 100,
    minutesPerDay: 60,
  },
  {
    id: "32",
    label: "32 Go",
    modelMiB: 10000,
    context: 4096,
    parallel: 1,
    seconds: 180,
    callsPerDay: 200,
    minutesPerDay: 180,
  },
  {
    id: "64",
    label: "64 Go",
    modelMiB: 22000,
    context: 8192,
    parallel: 2,
    seconds: 180,
    callsPerDay: 400,
    minutesPerDay: 360,
  },
]);
// Un modèle chargé en entier sur la carte graphique ne garde en RAM que son enveloppe.
const GPU_RAM_MIB = 1500;
const contextFor = (vramMiB) => (vramMiB >= 22000 ? 16384 : vramMiB >= 11000 ? 8192 : vramMiB >= 7000 ? 4096 : 2048);

/** Limites et contexte conseillés pour ce PC. La carte graphique relève ce que la seule RAM permettrait. */
export function machineDefaults({ totalGiB, vramMiB = 0 }) {
  const tier = tierFor(totalGiB),
    fast = vramMiB >= 6000;
  return {
    context: Math.max(tier.context, fast ? contextFor(vramMiB) : 0),
    callsPerDay: fast ? Math.max(tier.callsPerDay, 500) : tier.callsPerDay,
    minutesPerDay: fast ? Math.max(tier.minutesPerDay, 360) : tier.minutesPerDay,
    // Recharger un modèle de 12 Go à chaque question coûterait plus que de le garder quelques minutes.
    keepMinutes: fast ? 10 : totalGiB >= 27 ? 5 : 0,
  };
}
// Un PC « 16 Go » annonce souvent 15,5 Gio ou moins : 15 % de tolérance.
export const tierFor = (totalGiB) =>
  MEMORY_TIERS.findLast((tier) => totalGiB >= Number(tier.id) * 0.85) || MEMORY_TIERS[0];

// Mémoire occupée par un modèle : sa taille sur disque, 5 % et 500 Mio de marge, et son contexte. Une marge de 20 %
// refusait à tort un modèle de 13 Go sur une carte de 16 Go, où il tient et tourne.
export const estimateMiB = (bytes, context) => Math.ceil((bytes / 1048576) * 1.05 + 500 + context * 0.25);

const median = (values) => {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : null;
};
export function measured(measures, model, context) {
  const rows = measures.filter((m) => m.model === model && m.context >= context);
  if (!rows.length) return null;
  return {
    runs: rows.length,
    tokensPerSecond: median(rows.map((m) => m.tokensPerSecond)),
    seconds: median(rows.map((m) => m.seconds)),
    // La mémoire garde le pire cas observé, jamais une moyenne.
    usedMiB: Math.max(0, ...rows.map((m) => m.usedMiB || 0)) || null,
    vramMiB: Math.max(0, ...rows.map((m) => m.vramMiB || 0)) || null,
    // Le plus défavorable des derniers relevés : un seul débordement en RAM suffit à le signaler.
    gpuPercent: rows.some((m) => Number.isFinite(m.gpuPercent))
      ? Math.min(...rows.map((m) => m.gpuPercent).filter(Number.isFinite))
      : null,
  };
}

export function localPlan({
  totalGiB,
  freeMiB,
  loadPerCore = 0,
  cores,
  policy,
  model = null,
  context = 2048,
  measures = [],
  alreadyLoaded = false,
  vramMiB = 0,
}) {
  const tier = tierFor(totalGiB),
    // Une carte graphique permet un contexte plus grand que la RAM seule.
    limit = Math.max(tier.context, vramMiB >= 6000 ? contextFor(vramMiB) : 0);
  const seen = model ? measured(measures, model.name, context) : null;
  const size = model ? estimateMiB(model.bytes, Math.min(context, limit)) : 0;
  // Constaté par Ollama, ou probable parce que tout le modèle tient dans la VRAM. Le premier l'emporte.
  const gpu = seen?.gpuPercent != null ? seen.gpuPercent >= 95 : size > 0 && size <= vramMiB;
  const plan = {
    tier: tier.id,
    context: Math.min(context, limit),
    place: !model ? null : gpu ? "gpu" : "ram",
    vramMiB: vramMiB || null,
    threads: Math.max(1, Math.floor(cores / 2)),
    parallel: tier.parallel,
    maxSeconds: tier.seconds,
    basis: seen ? "mesuré" : "hypothèse",
    measured: seen,
    neededMiB: model ? (gpu ? Math.min(size, GPU_RAM_MIB) : Math.max(size, seen?.usedMiB || 0)) : 0,
    freeMiB,
    reasons: [],
  };
  if (loadPerCore > policy.maxLoadPerCore) plan.reasons.push("Processeur déjà très chargé.");
  if (freeMiB < policy.minAvailableMiB) plan.reasons.push("Mémoire libre sous la réserve de sécurité.");
  if (!model) plan.reasons.push("Aucun modèle local choisi ou installé : les règles suffisent.");
  else if (!alreadyLoaded && freeMiB - plan.neededMiB < policy.minAvailableMiB)
    plan.reasons.push(
      "Ce modèle demande environ " +
        plan.neededMiB +
        " Mio de RAM ; " +
        freeMiB +
        " Mio sont libres, réserve comprise.",
    );
  plan.engine = plan.reasons.length ? "rules" : "local";
  return plan;
}

// Les modes proposés à l'écran, avec le modèle installé le plus gros qui tient dans chacun.
export function tierTable(models, { totalGiB, measures = [], vramMiB = 0 }) {
  const current = tierFor(totalGiB);
  return MEMORY_TIERS.map((tier) => {
    const model = models
      .filter(
        (m) =>
          estimateMiB(m.bytes, tier.context) <=
          (tier.id === current.id ? Math.max(tier.modelMiB, vramMiB) : tier.modelMiB),
      )
      .sort((a, b) => b.bytes - a.bytes)[0];
    const seen = model && tier.id === current.id ? measured(measures, model.name, tier.context) : null;
    return {
      ...tier,
      current: tier.id === current.id,
      model: model?.name || null,
      basis: seen ? "mesuré" : "hypothèse",
      measured: seen,
    };
  });
}

// Plusieurs PC : seuls des calculs sans donnée personnelle partent vers un autre poste.
export function placement(plan, workers = []) {
  const online = workers.filter((w) => w.online);
  return [
    { place: "Ce PC", tasks: plan.engine === "local" ? ["Modèle local", "Règles"] : ["Règles"] },
    ...online.map((w) => ({ place: w.label, tasks: ["Compatibilité CV et offre"] })),
  ];
}
