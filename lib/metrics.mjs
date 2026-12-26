// Métriques Prometheus : des nombres et des étiquettes en liste fermée. Ni nom, ni offre, ni adresse.
const STATES = ["queued", "running", "succeeded", "failed", "interrupted", "canceled"];
const BUCKETS = [25, 100, 250, 1000, 5000];
const label = (value) => String(value).replace(/[\\"\n]/g, "_");

/** Compteurs HTTP du processus : classe de statut et durée. */
export function httpCounters() {
  const classes = { "2xx": 0, "3xx": 0, "4xx": 0, "5xx": 0 },
    buckets = BUCKETS.map(() => 0);
  let count = 0,
    sum = 0;
  return {
    record(status, ms) {
      const key = Math.floor(status / 100) + "xx";
      if (Object.hasOwn(classes, key)) classes[key]++;
      count++;
      sum += ms;
      BUCKETS.forEach((limit, i) => ms <= limit && buckets[i]++);
    },
    read: () => ({ classes: { ...classes }, buckets: [...buckets], count, sum }),
  };
}

/** `d` rassemble les états déjà calculés ailleurs ; une valeur inconnue est omise plutôt qu'inventée. */
export function renderMetrics(d) {
  const out = [];
  const add = (name, type, help, values) => {
    const known = values.filter(([, value]) => typeof value === "number" && Number.isFinite(value));
    if (!known.length) return;
    out.push("# HELP jobpilot_" + name + " " + help, "# TYPE jobpilot_" + name + " " + type);
    for (const [labels, value, suffix = ""] of known) {
      const text = Object.entries(labels || {})
        .map(([k, v]) => k + '="' + label(v) + '"')
        .join(",");
      out.push("jobpilot_" + name + suffix + (text ? "{" + text + "}" : "") + " " + value);
    }
  };
  const one = (name, help, value) =>
    add(name, "gauge", help, [[null, typeof value === "boolean" ? Number(value) : value]]);
  one("process_uptime_seconds", "Durée depuis le démarrage", d.uptimeSeconds);
  one("process_resident_memory_bytes", "Mémoire du processus", d.memoryBytes);
  add(
    "queue_tasks",
    "gauge",
    "Tâches par état",
    STATES.map((state) => [{ state }, d.queue?.[state] || 0]),
  );
  one("queue_paused", "File suspendue", d.paused);
  one("queue_oldest_seconds", "Attente de la plus ancienne tâche prête", d.oldestSeconds);
  one("task_running_seconds", "Durée de la tâche en cours", d.runningSeconds);
  one("redis_enabled", "Redis configuré", d.redis?.enabled);
  one("redis_reachable", "Redis joignable", d.redis?.reachable);
  one("heartbeat_age_seconds", "Âge du dernier battement", d.health?.ageSeconds);
  one("event_loop_lag_seconds", "Retard de la boucle, 99e centile", d.health ? d.health.lagMs / 1000 : undefined);
  one("unclean_stops_24h", "Arrêts brutaux sur 24 heures", d.health?.unclean24h);
  one("restart_loop", "Démarrages en boucle détectés", d.health?.looping);
  one(
    "disk_free_bytes",
    "Place libre sur le disque des données",
    d.disk?.freeMiB == null ? undefined : d.disk.freeMiB * 1048576,
  );
  one("disk_reserve_bytes", "Place libre exigée", d.diskReserveMiB == null ? undefined : d.diskReserveMiB * 1048576);
  one("data_bytes", "Taille du dossier de données", d.disk?.dataMiB == null ? undefined : d.disk.dataMiB * 1048576);
  one("database_bytes", "Taille de la base", d.databaseBytes);
  one("backup_age_seconds", "Âge de la dernière sauvegarde", d.backupAgeSeconds);
  one("outbox_pending", "Événements à router", d.outbox?.pending);
  one("outbox_oldest_seconds", "Attente du plus ancien événement à router", d.outbox?.oldestSeconds);
  one("emergency_stop", "Arrêt d'urgence actif", d.emergency);
  one("incidents_open", "Incidents techniques ouverts", d.openIncidents);
  add(
    "egress_calls_today",
    "gauge",
    "Appels sortants du jour",
    (d.egress || []).map((r) => [{ destination: r.destination }, r.calls]),
  );
  add(
    "egress_refused_today",
    "gauge",
    "Appels sortants refusés du jour",
    (d.egress || []).map((r) => [{ destination: r.destination }, r.refused]),
  );
  add(
    "ai_calls_today",
    "gauge",
    "Appels de modèle du jour",
    (d.ai || []).map((r) => [{ provider: r.provider }, r.calls]),
  );
  if (d.http) {
    add(
      "http_responses_total",
      "counter",
      "Réponses par classe",
      Object.entries(d.http.classes).map(([k, v]) => [{ class: k }, v]),
    );
    add("http_duration_milliseconds", "histogram", "Durée des réponses", [
      ...BUCKETS.map((le, i) => [{ le }, d.http.buckets[i], "_bucket"]),
      [{ le: "+Inf" }, d.http.count, "_bucket"],
      [null, d.http.sum, "_sum"],
      [null, d.http.count, "_count"],
    ]);
  }
  return out.join("\n") + "\n";
}
