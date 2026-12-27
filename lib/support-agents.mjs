// Agents de support (JP-144, 236, 254, 255, 256) : constater, expliquer, proposer.
// Aucun shell, aucune réparation automatique, aucun réseau : les commandes sont des textes à lancer soi-même.
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { normalize } from "../public/core.mjs";
import { activitySummary } from "./activity.mjs";

const fail = (message, status = 400) => {
  throw Object.assign(Error(message), { status });
};
const MINUTE = 60000;
const DAY = 86400000;

// --- Maintenance ---
const REPAIRS = Object.freeze({
  database: {
    title: "Restaurer une sauvegarde dans un nouveau dossier",
    steps: [
      "Arrête JobPilot.",
      "node scripts/maintenance.mjs preview <sauvegarde>",
      "JOBPILOT_DATA=<nouveau-dossier> node scripts/maintenance.mjs restore <sauvegarde>",
    ],
    rollback: "L'ancien dossier n'est pas modifié : relance JobPilot dessus.",
    doc: "docs/SAUVEGARDE_REPRISE.md",
  },
  disk: {
    title: "Libérer de l'espace disque",
    steps: [
      "Déplace tes fichiers personnels volumineux hors du disque.",
      "Réduis la conservation dans Paramètres → Confidentialité.",
    ],
    rollback: "Aucune donnée JobPilot n'est supprimée par cette étape.",
    doc: "docs/EXPLOITATION_CLOUD.md",
  },
  backup: {
    title: "Créer une sauvegarde chiffrée",
    steps: [
      "Arrête JobPilot.",
      "JOBPILOT_BACKUP_PASSWORD=<phrase> node scripts/maintenance.mjs backup <fichier hors du dossier de données>",
    ],
    rollback: "Supprime le fichier créé.",
    doc: "docs/SAUVEGARDE_REPRISE.md",
  },
  queue: {
    title: "Vérifier puis reprendre la file",
    steps: [
      "Ouvre la File des agents et lis la cause.",
      "Reprends la file, ou annule les tâches en attente devenues inutiles.",
    ],
    rollback: "Suspends de nouveau la file.",
    doc: "docs/RUNBOOKS.md",
  },
  service: {
    title: "Corriger le composant signalé",
    steps: ["Suis l'action indiquée par le contrôle.", "npm run doctor"],
    rollback: "Remets la configuration précédente.",
    doc: "INSTALLATION.md",
  },
});
export function maintenanceReport({ db, dataDir, diagnostics, queue, outbox, clock = () => Date.now() }) {
  const services = [];
  const add = (id, state, detail, repair = null) =>
    services.push({ id, state, detail, proposal: repair ? { ...REPAIRS[repair], automatic: false } : null });
  const check = db.prepare("PRAGMA quick_check").get().quick_check;
  add(
    "Base de données",
    check === "ok" ? "ok" : "error",
    check === "ok" ? "Contrôle d'intégrité réussi." : "Contrôle d'intégrité en échec.",
    check === "ok" ? null : "database",
  );
  // Base chiffrée : les écritures sont sûres, mais le journal grossit tant que la place manque.
  if (db.compaction)
    add("Rangement de la base chiffrée", "warning", "En attente : place ou accès au disque insuffisant.", "disk");
  try {
    const disk = fs.statfsSync(dataDir);
    const free = Number(disk.bavail) * Number(disk.bsize);
    const low = free < 1024 ** 3;
    add("Espace disque", low ? "warning" : "ok", Math.round(free / 1024 ** 2) + " Mio libres.", low ? "disk" : null);
  } catch {
    add("Espace disque", "unknown", "Mesure indisponible sur ce système.");
  }
  let saved = null;
  try {
    saved = Date.parse(JSON.parse(fs.readFileSync(path.join(dataDir, "last-backup.json"), "utf8")).date);
  } catch {
    // Aucune sauvegarde enregistrée.
  }
  const age = Number.isFinite(saved) && saved !== null ? Math.floor((clock() - saved) / DAY) : null;
  add(
    "Sauvegarde",
    age === null || age > 7 ? "warning" : "ok",
    age === null
      ? "Aucune sauvegarde chiffrée connue pour ce dossier."
      : "Dernière sauvegarde il y a " + age + " jour(s).",
    age === null || age > 7 ? "backup" : null,
  );
  const pending = queue.counts.queued || 0;
  add(
    "File des agents",
    queue.paused || pending > 20 ? "warning" : "ok",
    (queue.paused ? "Suspendue" : "Active") + ", " + pending + " tâche(s) en attente.",
    queue.paused || pending > 20 ? "queue" : null,
  );
  add(
    "Journal d'événements",
    outbox.orphaned || outbox.unknownVersions ? "warning" : "ok",
    outbox.pending + " événement(s) à router, " + outbox.orphaned + " orphelin(s).",
  );
  if (!diagnostics)
    add("Contrôles du poste", "unknown", "Mesure indisponible sur ce système. Consulte le journal local.");
  for (const c of diagnostics?.checks ?? [])
    add(
      c.id,
      c.ok ? "ok" : c.required ? "error" : "optional",
      c.detail + (c.ok ? "" : " " + c.action),
      c.ok || !c.required ? null : "service",
    );
  return { checkedAt: new Date(clock()).toISOString(), ready: !services.some((s) => s.state === "error"), services };
}

// --- Diagnostic ---
const CAUSES = Object.freeze({
  provider: {
    label: "Fournisseur ou site externe",
    procedure: [
      "Vérifie que le service répond dans ton navigateur.",
      "Attends la fin du quota ou reconnecte le compte dans Paramètres.",
      "Relance une seule fois, à la main.",
    ],
    escalate: "Si l'échec dure plus de 24 h, consulte la page d'état du fournisseur.",
  },
  local: {
    label: "Application locale",
    procedure: [
      "Ouvre la Maintenance et corrige les contrôles en erreur.",
      "Relance la tâche depuis la File des agents.",
    ],
    escalate: "Si l'erreur revient, exporte le diagnostic et ouvre un ticket avec données fictives.",
  },
  interruption: {
    label: "Redémarrage ou changement de profil",
    procedure: ["Vérifie le résultat précédent avant toute relance.", "Relance la tâche si elle est encore utile."],
    escalate: "Des arrêts répétés relèvent de la Maintenance.",
  },
  uncertain: {
    label: "Résultat d'envoi incertain",
    procedure: [
      "Cherche le message dans les éléments envoyés de ta boîte.",
      "Déclare le résultat dans le dossier. Ne renvoie rien avant cette vérification.",
    ],
    escalate: "Contacte le recruteur seulement après ta propre vérification.",
  },
  refusal: {
    label: "Demande refusée par une règle",
    procedure: ["Recharge la page puis recommence.", "Vérifie le profil actif et les permissions de l'appareil."],
    escalate: "Des refus répétés que tu n'as pas provoqués relèvent de la Cybersécurité.",
  },
});
const causeOf = (type, code = "") => {
  if (/uncertain$/.test(type)) return "uncertain";
  if (
    /^(search\.|mail\.account|calendar\.sync|offer\.availability)/.test(type) ||
    ["429", "502", "503", "504"].includes(code)
  )
    return "provider";
  if (/interrupted$/.test(type) || ["restart", "profile_changed"].includes(code)) return "interruption";
  if (["400", "401", "403", "404", "409", "413", "415", "422"].includes(code)) return "refusal";
  return "local";
};
// Fixtures permettant de reproduire la famille d'erreur sans donnée personnelle ni réseau.
const FIXTURES = {
  provider: "tests/connectors.test.mjs",
  local: "tests/operations.test.mjs",
  interruption: "tests/recette-jp058.test.mjs",
  uncertain: "tests/recette-jp163.test.mjs",
  refusal: "tests/http-hardening.test.mjs",
};
export function diagnosticReport(db, { profileId, days = 7, clock = () => Date.now() }) {
  if (!Number.isInteger(days) || days < 1 || days > 90) fail("Période de 1 à 90 jours.");
  const since = new Date(clock() - days * DAY).toISOString();
  const groups = new Map();
  const add = (key, label, cause, at, reference) => {
    const g = groups.get(key) || { key, label, cause, count: 0, lastAt: at, references: [] };
    g.count++;
    if (at > g.lastAt) g.lastAt = at;
    if (g.references.length < 5) g.references.push(reference);
    groups.set(key, g);
  };
  for (const e of db
    .prepare(
      "SELECT event_id,event_type,occurred_at FROM career_activity WHERE profile_id=? AND occurred_at>=? ORDER BY sequence DESC LIMIT 5000",
    )
    .all(profileId, since))
    if (/(failed|blocked|uncertain|interrupted|partial)$/.test(e.event_type) && !/^(task|quality)\./.test(e.event_type))
      add(e.event_type, activitySummary(e.event_type, null), causeOf(e.event_type), e.occurred_at, e.event_id);
  for (const t of db
    .prepare(
      "SELECT id,role,state,error_code,finished_at FROM career_tasks WHERE state IN ('failed','interrupted') AND finished_at>=? AND json_extract(CASE WHEN json_valid(scope) THEN scope END,'$.profileId')=? LIMIT 1000",
    )
    .all(since, profileId)) {
    const code = String(t.error_code || "");
    add(
      "task:" + t.role + ":" + code,
      "Tâche « " + t.role + " » : " + (t.state === "failed" ? "échec " : "interruption ") + code,
      causeOf("task." + t.state, code),
      t.finished_at,
      t.id,
    );
  }
  return {
    since,
    causes: Object.fromEntries(Object.entries(CAUSES).map(([k, v]) => [k, { ...v, fixture: FIXTURES[k] }])),
    groups: [...groups.values()].sort((a, b) => b.count - a.count).slice(0, 50),
    notice: "Regroupement par type d'événement. Aucun message d'erreur brut, contenu ou identité n'est affiché.",
  };
}

// --- Documentation ---
const SCREENS = [
  [/mobile|compagnon|push/i, "mobile"],
  [/sauvegarde|installation|exploitation|runbook/i, "ops"],
  [/mail|messagerie/i, "accounts"],
  [/guetteur/i, "watcher"],
  [/salle/i, "room"],
  [/formation/i, "certifications"],
  [/interview|entretien/i, "interviews"],
  [/negociation/i, "negotiation"],
  [/application|candidature/i, "pipeline"],
  [/sources/i, "watch"],
  [/securite|privacy|security|audit/i, "security"],
];
const STOP = new Set(
  "comment faire je peux puis le la les un une des de du d l a au aux en et ou est ce que qui quoi mon ma mes sur dans pour avec par il elle jobpilot app application".split(
    " ",
  ),
);
const SECRET =
  /\b(mot de passe|password|cle api|token|jeton|local key|secret)\b.*\b(affiche|montre|donne|quel est|valeur)\b|\b(affiche|montre|donne|quel est|valeur)\b.*\b(mot de passe|password|cle api|token|jeton|local key|secret)\b/;
export function documentationAgent({ root, version }) {
  let sections = null;
  // Seuls les guides utilisateur et exploitation versionnés avec l'application sont lus.
  const guides = () => {
    const names = [
      "README.md",
      "INSTALLATION.md",
      "APPLICATIONS.md",
      "FORMATION.md",
      "INTERVIEW.md",
      "MOBILE.md",
      "NEGOCIATION.md",
      "PRIVACY.md",
      "PUSH.md",
      "SECURITY.md",
      "SOURCES_EMPLOI.md",
      "PREDICTIVE_PIPELINE.md",
    ];
    const docs = path.join(root, "docs");
    const extra = fs.existsSync(docs)
      ? fs
          .readdirSync(docs)
          .filter((n) => /^[A-Z0-9_]+\.md$/.test(n) && !/^(?:CHECKLIST|RECETTE|VALIDATION|NOTES)_/.test(n))
          .map((n) => "docs/" + n)
      : [];
    return [...names, ...extra].filter((n) => fs.existsSync(path.join(root, n)));
  };
  function index() {
    if (sections) return sections;
    sections = [];
    for (const file of guides()) {
      let title = file;
      let lines = [];
      const flush = () => {
        const text = lines.join("\n").trim();
        if (text)
          sections.push({
            file,
            title,
            text,
            words: normalize((title + " ").repeat(4) + file.replace(/[_./]|md$/g, " ") + " " + text).split(" "),
          });
        lines = [];
      };
      for (const line of fs.readFileSync(path.join(root, file), "utf8").split(/\r?\n/)) {
        const heading = /^#{1,4}\s+(.+)$/.exec(line);
        if (heading) {
          flush();
          title = heading[1].replace(/[*`]/g, "");
        } else lines.push(line);
      }
      flush();
    }
    return sections;
  }
  function ask(question) {
    if (typeof question !== "string" || !question.trim() || question.length > 240)
      fail("Question de 1 à 240 caractères requise.");
    const plain = normalize(question);
    const refuse = (message) => ({ accepted: false, message, version, results: [], modelCalls: 0 });
    if (SECRET.test(plain))
      return refuse("Je ne peux pas afficher de secret. Les clés restent chiffrées et ne sont jamais relues ici.");
    // Racine courte : « restaurer » retrouve aussi « restauration ».
    const stem = (w) => (w.length > 6 ? w.slice(0, Math.max(6, w.length - 2)) : w);
    const terms = [
      ...new Set(
        plain
          .split(" ")
          .filter((w) => w.length > 1 && !STOP.has(w))
          .map(stem),
      ),
    ];
    const all = index();
    const known = terms.map((term) => ({
      term,
      df: all.filter((s) => s.words.some((w) => w.startsWith(term))).length,
    }));
    // Une question dont la plupart des mots n'existent pas dans les guides est hors périmètre.
    const found = known.filter((k) => k.df);
    if (!terms.length || found.length < Math.ceil(terms.length * 0.6))
      return refuse(
        "Je réponds seulement à partir de la documentation de JobPilot, et je n'y trouve pas cette question.",
      );
    const results = all
      .map((s) => ({
        s,
        hits: found.filter((k) => s.words.some((w) => w.startsWith(k.term))).length,
        score: found.reduce((sum, k) => {
          const tf = s.words.filter((w) => w.startsWith(k.term)).length;
          return sum + (Math.log(1 + all.length / k.df) * tf * 2.2) / (tf + 1.2 * (0.4 + (0.6 * s.words.length) / 150));
        }, 0),
      }))
      .filter((r) => r.hits >= Math.min(2, found.length))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(({ s }) => ({
        file: s.file,
        title: s.title,
        excerpt: s.text.slice(0, 700),
        screen: SCREENS.find(([re]) => re.test(s.file + " " + s.title))?.[1] || null,
      }));
    if (!results.length) return refuse("Aucun passage ne répond assez précisément à cette question.");
    return {
      accepted: true,
      version,
      results,
      modelCalls: 0,
      notice: "Extraits de la documentation livrée avec cette version, sans reformulation.",
    };
  }
  return { ask, files: guides };
}

// --- Cybersécurité ---
const RULES = Object.freeze({
  "refusals.burst": {
    label: "Refus d'accès répétés",
    severity: "warning",
    advice: "Vérifie l'appareil ou l'onglet concerné ; révoque l'appareil si tu ne le reconnais pas.",
  },
  "quota.burst": {
    label: "Tâches en échec répétées",
    severity: "warning",
    advice: "Suspends la file et lis le Diagnostic avant de relancer.",
  },
  "audit.broken": {
    label: "Journal d'audit altéré",
    severity: "critical",
    advice: "Arrête JobPilot, copie le dossier de données et compare avec une sauvegarde.",
  },
  "connector.down": {
    label: "Connecteur déconnecté à répétition",
    severity: "warning",
    advice: "Vérifie l'autorisation chez le fournisseur, puis reconnecte ou révoque le compte.",
  },
  "uncertain.burst": {
    label: "Plusieurs envois incertains",
    severity: "critical",
    advice: "Vérifie ta boîte d'envoi avant toute nouvelle candidature.",
  },
});
export function securityAgent(
  db,
  { audit, activity = null, pause = () => {}, get, set, profileId, clock = () => Date.now() },
) {
  db.exec(`CREATE TABLE IF NOT EXISTS security_alerts(id TEXT PRIMARY KEY, code TEXT NOT NULL, subject TEXT NOT NULL,
    state TEXT NOT NULL, count INTEGER NOT NULL, opened_at TEXT NOT NULL, updated_at TEXT NOT NULL, contained INTEGER NOT NULL DEFAULT 0);
    CREATE UNIQUE INDEX IF NOT EXISTS security_alerts_open ON security_alerts(code, subject) WHERE state='open';`);
  const policy = () => ({ pauseOnCritical: false, ...get("securityPolicy", {}) });
  const now = () => new Date(clock()).toISOString();
  function raise(code, subject, count) {
    const known = db
      .prepare("SELECT id,count FROM security_alerts WHERE code=? AND subject=? AND state='open'")
      .get(code, subject);
    if (known) {
      if (count > known.count)
        db.prepare("UPDATE security_alerts SET count=?,updated_at=? WHERE id=?").run(count, now(), known.id);
      return;
    }
    // Une alerte close ne se rouvre que sur de nouveaux faits.
    const closed = db
      .prepare(
        "SELECT updated_at FROM security_alerts WHERE code=? AND subject=? AND state='closed' ORDER BY updated_at DESC LIMIT 1",
      )
      .get(code, subject);
    if (closed && clock() - Date.parse(closed.updated_at) < 10 * MINUTE) return;
    const id = randomUUID();
    // Seule la politique choisie par le candidat permet une pause ; l'agent n'a aucun autre pouvoir.
    const contain = RULES[code].severity === "critical" && policy().pauseOnCritical;
    db.prepare("INSERT INTO security_alerts VALUES(?,?,?,'open',?,?,?,?)").run(
      id,
      code,
      subject,
      count,
      now(),
      now(),
      Number(contain),
    );
    activity?.emit("security.alert.raised", {
      actor: "security",
      profileId: profileId(),
      entityKind: "alert",
      entityId: id,
      dedup: id,
    });
    if (contain) pause();
  }
  function scan() {
    const since = new Date(clock() - 10 * MINUTE).toISOString();
    for (const r of db
      .prepare(
        "SELECT actor,actor_id,COUNT(*) AS n FROM audit_log WHERE state='refused' AND ts>=? GROUP BY actor,actor_id HAVING n>=10",
      )
      .all(since))
      raise("refusals.burst", r.actor + (r.actor_id ? ":" + r.actor_id : ""), r.n);
    const day = new Date(clock() - DAY).toISOString();
    const failed = db
      .prepare("SELECT COUNT(*) AS n FROM career_tasks WHERE state='failed' AND finished_at>=?")
      .get(new Date(clock() - 60 * MINUTE).toISOString()).n;
    if (failed >= 10) raise("quota.burst", "file", failed);
    const uncertain = db
      .prepare("SELECT COUNT(*) AS n FROM audit_log WHERE state='uncertain' AND action LIKE '%uncertain' AND ts>=?")
      .get(day).n;
    if (uncertain >= 3) raise("uncertain.burst", "envois", uncertain);
    const down = db
      .prepare(
        "SELECT COUNT(*) AS n FROM career_activity WHERE event_type IN ('mail.account.sync.failed','calendar.sync.failed') AND occurred_at>=?",
      )
      .get(new Date(clock() - 60 * MINUTE).toISOString()).n;
    if (down >= 3) raise("connector.down", "messagerie", down);
    const chain = audit.verify();
    if (!chain.ok) raise("audit.broken", "ligne:" + chain.brokenAt, 1);
    return status();
  }
  function status() {
    return {
      policy: policy(),
      alerts: db
        .prepare("SELECT * FROM security_alerts ORDER BY state='open' DESC,updated_at DESC LIMIT 100")
        .all()
        .map((a) => ({ ...a, contained: !!a.contained, ...RULES[a.code] })),
      notice:
        "Surveillance locale du journal d'audit. Aucun scan externe, aucune sanction automatique hors pause que tu actives.",
    };
  }
  function close(id, b) {
    if (b?.confirm !== true) fail("Confirme la clôture de l’alerte.");
    if (
      !db
        .prepare("UPDATE security_alerts SET state='closed',updated_at=? WHERE id=? AND state='open'")
        .run(now(), String(id)).changes
    )
      fail("Alerte introuvable ou déjà close.", 404);
    return status();
  }
  function configure(b) {
    if (
      !b ||
      Object.keys(b).some((k) => !["pauseOnCritical", "confirm"].includes(k)) ||
      typeof b.pauseOnCritical !== "boolean" ||
      b.confirm !== true
    )
      fail("Politique ou confirmation invalide.");
    set("securityPolicy", { pauseOnCritical: b.pauseOnCritical });
    return status();
  }
  return { scan, status, close, configure };
}
