// Quel moteur local peut tourner maintenant, sur ce PC ? Les modes sont des hypothèses
// tant qu'aucune exécution n'a été mesurée ici. Jamais de recours à un service payant.
export const MEMORY_TIERS = Object.freeze([
  { id: "4", label: "4 Go", modelMiB: 0, context: 1024, parallel: 1, seconds: 60 },
  { id: "8", label: "8 Go", modelMiB: 1700, context: 1024, parallel: 1, seconds: 90 },
  { id: "16", label: "16 Go", modelMiB: 5200, context: 2048, parallel: 1, seconds: 120 },
  { id: "32", label: "32 Go", modelMiB: 10000, context: 4096, parallel: 1, seconds: 120 },
  { id: "64", label: "64 Go", modelMiB: 22000, context: 4096, parallel: 2, seconds: 120 },
]);
// Un PC « 16 Go » annonce souvent 15,5 Gio ou moins : 15 % de tolérance.
export const tierFor = (totalGiB) =>
  MEMORY_TIERS.findLast((tier) => totalGiB >= Number(tier.id) * 0.85) || MEMORY_TIERS[0];

// Mémoire occupée par un modèle : sa taille sur disque, 20 % de marge et son contexte.
export const estimateMiB = (bytes, context) => Math.ceil((bytes / 1048576) * 1.2 + context * 0.25);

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
}) {
  const tier = tierFor(totalGiB);
  const seen = model ? measured(measures, model.name, context) : null;
  const plan = {
    tier: tier.id,
    context: Math.min(context, tier.context),
    threads: Math.max(1, Math.floor(cores / 2)),
    parallel: tier.parallel,
    maxSeconds: tier.seconds,
    basis: seen ? "mesuré" : "hypothèse",
    measured: seen,
    neededMiB: model ? Math.max(estimateMiB(model.bytes, Math.min(context, tier.context)), seen?.usedMiB || 0) : 0,
    freeMiB,
    reasons: [],
  };
  if (loadPerCore > policy.maxLoadPerCore) plan.reasons.push("Processeur déjà très chargé.");
  if (freeMiB < policy.minAvailableMiB) plan.reasons.push("Mémoire libre sous la réserve de sécurité.");
  if (!model) plan.reasons.push("Aucun modèle local choisi ou installé : les règles suffisent.");
  else if (!alreadyLoaded && freeMiB - plan.neededMiB < policy.minAvailableMiB)
    plan.reasons.push(
      "Ce modèle demande environ " + plan.neededMiB + " Mio ; " + freeMiB + " Mio sont libres, réserve comprise.",
    );
  plan.engine = plan.reasons.length ? "rules" : "local";
  return plan;
}

// Les modes proposés à l'écran, avec le modèle installé le plus gros qui tient dans chacun.
export function tierTable(models, { totalGiB, measures = [] }) {
  const current = tierFor(totalGiB);
  return MEMORY_TIERS.map((tier) => {
    const model = models
      .filter((m) => estimateMiB(m.bytes, tier.context) <= tier.modelMiB)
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
