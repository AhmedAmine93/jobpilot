// Quotas (JP-136) : requêtes locales, espace disque, sorties réseau et envois. Un dépassement est refusé ou
// reporté, jamais contourné : aucun quota n'ouvre un appel payant à la place.
import fs from "node:fs";
import path from "node:path";

const refuse = (message, status = 429, extra = {}) => Object.assign(Error(message), { status, ...extra });

/** Seau de jetons : `burst` d'avance, puis `perMinute` en régime continu. Rend 0 ou l'attente en secondes. */
export function rateLimiter({ perMinute, burst = perMinute, clock = Date.now }) {
  let tokens = burst,
    last = clock();
  return () => {
    const now = clock();
    tokens = Math.min(burst, tokens + ((now - last) / 60000) * perMinute);
    last = now;
    if (tokens < 1) return Math.max(1, Math.ceil(((1 - tokens) / perMinute) * 60));
    tokens--;
    return 0;
  };
}

/** Place libre sur le disque des données et taille du dossier, relues au plus toutes les 30 secondes. */
export function diskMeter(dir, { clock = Date.now, statfs = fs.statfsSync } = {}) {
  let known = null,
    at = 0;
  function size(folder) {
    let total = 0;
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const file = path.join(folder, entry.name);
      try {
        if (entry.isDirectory()) total += size(file);
        else if (entry.isFile()) total += fs.statSync(file).size;
      } catch {
        // Fichier temporaire disparu entre la liste et la lecture.
      }
    }
    return total;
  }
  return () => {
    if (known && clock() - at < 30000) return known;
    at = clock();
    try {
      const { bavail, bsize } = statfs(dir);
      known = { freeMiB: Math.floor((bavail * bsize) / 1048576), dataMiB: Math.ceil(size(dir) / 1048576) };
    } catch {
      // Mesure impossible : on ne bloque pas sur une valeur inconnue, elle est signalée comme telle.
      known = { freeMiB: null, dataMiB: null };
    }
    return known;
  };
}

// Familles de destinations : ni adresse complète, ni site choisi par l'utilisateur dans les compteurs.
const DESTINATIONS = [
  ["OpenAI", /(^|\.)openai\.com$/],
  ["Google", /(^|\.)(googleapis|google)\.com$/],
  ["Microsoft", /(^|\.)(microsoft|microsoftonline)\.com$/],
  ["France Travail", /(^|\.)francetravail\.(io|fr)$/],
  ["Adzuna", /(^|\.)adzuna\.com$/],
  ["Greenhouse", /(^|\.)greenhouse\.io$/],
  ["Lever", /(^|\.)lever\.co$/],
  ["Annuaire public", /(^|\.)api\.gouv\.fr$/],
  ["Mastodon", /^(mastodon\.social|piaille\.fr)$/],
  ["Expo", /^exp\.host$/],
  ["Ollama local", /^(localhost|127\.0\.0\.1|\[::1\])$/],
];
export const destination = (host) => DESTINATIONS.find(([, pattern]) => pattern.test(host))?.[0] || "Autre";

/**
 * Passage unique des appels HTTP sortants : simultanéité, cadence et volume par jour et par destination.
 * Les compteurs sont écrits par lots ; un arrêt brutal en perd une minute au plus.
 */
export function egressGuard(
  db,
  { perDay, concurrency = 8, waiting = 100, perMinute = 240, clock = Date.now, log = null },
) {
  db.exec(`CREATE TABLE IF NOT EXISTS resource_egress(day TEXT NOT NULL,destination TEXT NOT NULL,calls INTEGER NOT NULL,
    refused INTEGER NOT NULL,received INTEGER NOT NULL,PRIMARY KEY(day,destination));`);
  const today = () => new Date(clock()).toLocaleDateString("en-CA");
  const pending = new Map(),
    limiters = new Map(),
    line = [];
  let active = 0;
  const add = (name, field, n = 1) => {
    const row = pending.get(name) || { calls: 0, refused: 0, received: 0 };
    row[field] += n;
    pending.set(name, row);
  };
  function flush() {
    const day = today();
    for (const [name, r] of pending) {
      db.prepare(
        `INSERT INTO resource_egress VALUES(?,?,?,?,?) ON CONFLICT(day,destination) DO UPDATE SET
         calls=calls+excluded.calls,refused=refused+excluded.refused,received=received+excluded.received`,
      ).run(day, name, r.calls, r.refused, r.received);
      pending.delete(name);
    }
    db.prepare("DELETE FROM resource_egress WHERE day<?").run(
      new Date(clock() - 30 * 86400000).toLocaleDateString("en-CA"),
    );
  }
  function usage() {
    const rows = new Map(
      db
        .prepare("SELECT destination,calls,refused,received FROM resource_egress WHERE day=?")
        .all(today())
        .map((r) => [r.destination, { ...r }]),
    );
    for (const [name, r] of pending) {
      const row = rows.get(name) || { destination: name, calls: 0, refused: 0, received: 0 };
      for (const key of ["calls", "refused", "received"]) row[key] += r[key];
      rows.set(name, row);
    }
    return [...rows.values()].sort((a, b) => b.calls - a.calls);
  }
  function admit(name) {
    const local = name === "Ollama local";
    if (!limiters.has(name)) limiters.set(name, rateLimiter({ perMinute, clock }));
    const used = usage().find((r) => r.destination === name)?.calls || 0;
    const wait = local ? 0 : limiters.get(name)();
    const over = !local && used >= perDay();
    if (!wait && !over) return add(name, "calls");
    add(name, "refused");
    log?.warn("egress.refused", { code: over ? "day" : "minute" });
    throw refuse(
      over
        ? "Plafond quotidien d’appels atteint pour " + name + ". Reprise demain, ou relève la limite dans l’Atelier."
        : "Trop d’appels vers " + name + ". Réessaie dans " + wait + " s.",
    );
  }
  const turn = () => {
    if (active < concurrency) return void active++;
    if (line.length >= waiting) throw refuse("Trop d’appels externes en attente. Réessaie dans une minute.");
    return new Promise((resolve) => line.push(resolve));
  };
  const leave = () => {
    const next = line.shift();
    if (next) next();
    else active--;
  };
  /** Enveloppe `fetch` : même signature, mêmes erreurs réseau. */
  const wrap = (fetcher) =>
    async function boundedFetch(input, options) {
      const name = destination(new URL(typeof input === "string" ? input : input.url || String(input)).hostname);
      // Liste fermée : un connecteur détourné ne peut pas joindre une autre adresse. Les pages choisies par le candidat
      // passent par un autre chemin, qui vérifie l'adresse et refuse les réseaux privés (public-feeds.mjs).
      if (name === "Autre") {
        add(name, "refused");
        log?.warn("egress.refused", { code: "destination" });
        throw refuse("Cette adresse n’est pas dans la liste des services autorisés.", 403);
      }
      admit(name);
      await turn();
      try {
        // Rappelé ici pour tous : pas de redirection suivie, jamais d'attente sans fin.
        const res = await fetcher(input, { signal: AbortSignal.timeout(60000), ...options, redirect: "error" });
        const size = Number(res.headers?.get?.("content-length"));
        if (size > 0) add(name, "received", size);
        return res;
      } finally {
        leave();
      }
    };
  return { wrap, usage, flush, load: () => ({ active, waiting: line.length }) };
}

const OUT = "('sending','accepted','uncertain')";
// Chaque chemin d'envoi, avec sa date. Un résultat incertain compte : le message est peut-être parti.
const SENDS = [
  ["sends", "SELECT COUNT(*) AS n FROM sends WHERE created>=?", false],
  [
    "career_reply_drafts",
    "SELECT COUNT(*) AS n FROM career_reply_drafts WHERE updated_at>=? AND state IN " + OUT,
    false,
  ],
  [
    "career_applications",
    "SELECT COUNT(*) AS n FROM career_applications WHERE updated_at>=? AND state IN " + OUT,
    true,
  ],
  ["mailbox_send_intents", "SELECT COUNT(*) AS n FROM mailbox_send_intents WHERE updated>=? AND state IN " + OUT, true],
];
/** Plafond d'envois par jour et par profil, tous canaux confondus. */
export function sendQuota(db, { limit, clock = Date.now }) {
  const exists = (table) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table);
  function count(profileId) {
    const start = new Date(clock());
    start.setHours(0, 0, 0, 0);
    const since = start.toISOString();
    return SENDS.filter(([table]) => exists(table)).reduce(
      (total, [, sql, scoped]) =>
        total + (scoped ? db.prepare(sql + " AND profile_id=?").get(since, profileId) : db.prepare(sql).get(since)).n,
      0,
    );
  }
  function assertRoom(profileId) {
    const max = limit();
    if (count(profileId) >= max)
      throw refuse(
        "Plafond de " + max + " envoi(s) par jour atteint. Reprise demain, ou change la limite dans l’Atelier.",
      );
  }
  return { count, assertRoom };
}
