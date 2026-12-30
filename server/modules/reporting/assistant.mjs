import { rhythmLabel } from "../../../lib/assistant-intents.mjs";
import { assistantRepository, assistantTurns } from "../../../lib/assistant.mjs";
import { describeRun, missingSources, worthTelling } from "../../../lib/run-summary.mjs";
import { memberOf, TEAM, TEAM_ROLES } from "../../../lib/team.mjs";
import { createSpeech } from "./speech.mjs";

const HOUR = 3600000;
const clip = (v, n) =>
  String(v ?? "")
    .trim()
    .slice(0, n);
const fail = (message, status = 400, links = []) => {
  throw Object.assign(Error(message), { status, links });
};
const OPEN = ["À étudier", "À préparer", "À reprendre"];

/** Reporting : ce qu'il sait, ce qu'il peut demander à l'équipe, et comment il répond sans modèle. */
export function createAssistant(deps) {
  const { db, profiles } = deps;
  const repo = assistantRepository(db, { activity: deps.activity });
  const local = (at) => new Date(at).toLocaleString("fr-FR", { weekday: "short", hour: "2-digit", minute: "2-digit" });
  const nameOf = (profileId) => {
    const { name } = profiles.requireProfile(profileId);
    return !name || name === "Candidat" ? "" : clip(name.split(/\s+/)[0], 40);
  };
  function since(period) {
    const start = new Date();
    if (period.id === "semaine") return Date.now() - 7 * 24 * HOUR;
    if (period.id === "mois") return Date.now() - 30 * 24 * HOUR;
    if (period.id === "nuit") {
      // De 20 h à maintenant : la nuit qui vient de passer.
      if (start.getHours() < 20) start.setDate(start.getDate() - 1);
      return start.setHours(20, 0, 0, 0);
    }
    if (period.id === "hier") start.setDate(start.getDate() - 1);
    return start.setHours(0, 0, 0, 0);
  }
  /** Travail réellement terminé, relu dans le journal des cycles de ce profil. */
  function work(profileId, period) {
    const from = since(period),
      to = period.id === "hier" ? from + 24 * HOUR : Date.now() + 1000;
    const rows = db
      .prepare(
        "SELECT kind,status,finished,result,error FROM agent_runs WHERE profile_id=? AND started>=? AND started<? ORDER BY started DESC,rowid DESC LIMIT 400",
      )
      .all(profileId, new Date(from).toISOString(), new Date(to).toISOString());
    const by = new Map();
    for (const r of rows) {
      const a = by.get(r.kind) ?? { agent: memberOf(r.kind)?.name ?? r.kind, passages: 0, echecs: 0, dernier: null };
      a.passages++;
      if (r.status === "échec") a.echecs++;
      if (!a.dernier) {
        const result = r.result ? JSON.parse(r.result) : null;
        a.dernier = {
          quand: r.finished ? local(r.finished) : "en cours",
          etat: r.status,
          resultat: describeRun(r.kind, result) ?? clip(r.error, 160),
        };
        a.a_dire = worthTelling(a.dernier.resultat) || r.status !== "terminé";
        const missing = missingSources(result);
        if (missing.length) a.a_dire = true;
        if (missing.length)
          a.dernier.sources_manquantes = missing.slice(0, 4).map((m) => m.name + " : " + clip(m.reason, 100));
      }
      by.set(r.kind, a);
    }
    return [...by.values()];
  }
  function agentsNow(profileId, only = []) {
    const { active, agents } = deps.team.view(profileId);
    const rows = agents
      .filter((a) =>
        only.length
          ? only.includes(a.role)
          : a.task &&
            ["running", "queued", "deferred", "waiting", "failed", "partial", "degraded"].includes(a.task.state),
      )
      .map((a) => ({
        agent: a.name,
        mission: only.length ? a.mission : undefined,
        etat: a.task?.label ?? (a.ready ? "Jamais lancé" : "À configurer"),
        raison: a.task?.reason ?? a.missing?.reason ?? undefined,
        source: a.task?.source ?? undefined,
        reprise: a.task?.resumeAt ? local(a.task.resumeAt) : undefined,
        a_faire: a.task?.action ?? a.missing?.action?.label ?? undefined,
        prochain: a.nextAt ? local(a.nextAt) : undefined,
        ecran: only.length ? (a.missing?.action?.route ?? undefined) : undefined,
      }));
    return { equipe: active ? "démarrée" : "non démarrée", agents: rows };
  }
  const waitingFor = (profileId) => {
    const dossiers = deps.applications.list(profileId),
      drafts = db
        .prepare("SELECT COUNT(*) AS n FROM agent_drafts WHERE profile_id=? AND status='à vérifier'")
        .get(profileId).n,
      incidents = deps.incidents.list(profileId).incidents.filter((i) => i.state === "open").length;
    return [
      [dossiers.filter((d) => d.state === "draft").length, "dossier à valider", "dossiers à valider", "pipeline"],
      [drafts, "brouillon de CV à relire", "brouillons de CV à relire", "agents"],
      [
        dossiers.filter((d) => d.state === "uncertain").length,
        "envoi incertain à vérifier",
        "envois incertains à vérifier",
        "pipeline",
      ],
      [incidents, "incident ouvert", "incidents ouverts", "incidents"],
    ]
      .filter(([n]) => n)
      .map(([n, one, many, route]) => ({ nombre: n, quoi: n > 1 ? many : one, route }));
  };
  function offers(profileId) {
    const rank = new Map(((deps.agents.status().ranking ?? {}).shortlist ?? []).map((r) => [r.jobId, r]));
    const open = deps.allJobs().filter((j) => OPEN.includes(j.status) && !j.appliedAt);
    const top = open
      .map((j) => ({ j, r: rank.get(j.id) }))
      .sort((a, b) => (b.r?.index ?? -1) - (a.r?.index ?? -1))
      .slice(0, 5)
      .map(({ j, r }) => ({
        poste: clip(j.title, 90),
        entreprise: clip(j.company, 60),
        lieu: clip(j.location, 40),
        indice_cv: r ? r.index : "pas encore classée",
        salaire: clip(j.salary, 40) || "non précisé",
      }));
    return { a_traiter: open.length, meilleures: top };
  }
  function skills(profileId) {
    const last = db
      .prepare(
        "SELECT result FROM agent_runs WHERE profile_id=? AND kind='skills' AND status='terminé' ORDER BY started DESC LIMIT 1",
      )
      .get(profileId);
    if (!last) return { etude: "pas encore faite" };
    const r = JSON.parse(last.result);
    return {
      offres_etudiees: r.described,
      les_plus_demandees: (r.skills ?? []).slice(0, 8).map((x) => ({
        competence: x.name ?? x.skill,
        demandes: x.count ?? x.n,
        dans_le_cv: x.inCv ?? x.present ?? x.held ?? undefined,
      })),
      certifications: (r.certifications ?? []).slice(0, 4).map((c) => ({ nom: c.name, offres: c.directCount })),
    };
  }
  const numbers = (profileId, days) => {
    const day = (n) => new Date(Date.now() - n * 24 * HOUR).toLocaleDateString("en-CA");
    const { metrics } = deps.reporting.measure(profileId, days ? { from: day(days - 1), to: day(0) } : {});
    return Object.fromEntries(
      Object.values(metrics)
        .filter((m) => m.count)
        .map((m) => [m.label, m.count]),
    );
  };
  function strategy(profileId) {
    const jobs = deps.allJobs(),
      sent = jobs.filter((j) => j.appliedAt),
      answered = sent.filter((j) => ["Réponse reçue", "Entretien", "Offre reçue", "Refus"].includes(j.status)).length;
    const bySource = {};
    for (const j of jobs)
      bySource[clip(String(j.source || "Ajout manuel").split(" · ")[0], 40)] =
        (bySource[clip(String(j.source || "Ajout manuel").split(" · ")[0], 40)] ?? 0) + 1;
    return {
      offres: jobs.length,
      candidatures: sent.length,
      reponses: answered,
      offres_par_source: bySource,
      sources_actives: deps.watchConfigured(),
      relances_dues: deps.agents.status().performance?.due ?? null,
    };
  }

  async function facts(profileId, intent, done) {
    const has = (t) => intent.topics.includes(t);
    const known = {
      maintenant: new Date().toLocaleString("fr-FR", { dateStyle: "full", timeStyle: "short" }),
      // Toujours dit au modèle, et opposé à ce qu'il écrit : personne n'a postulé tant que ce nombre est nul.
      candidatures_envoyees: deps.allJobs().filter((j) => j.appliedAt).length,
      en_attente_de_la_personne: waitingFor(profileId).map(({ nombre, quoi }) => nombre + " " + quoi),
      ...agentsNow(profileId, intent.roles),
    };
    if (deps.emergencyActive()) known.arret_d_urgence = "actif : rien ne part";
    if (intent.low)
      known.humeur =
        "La personne semble découragée : écoute d'abord, sans blague ni reproche, puis propose un petit pas.";
    if (has("activity") || (intent.greeting && !intent.topics.length))
      known["travail_" + intent.period.id] = work(profileId, intent.period);
    if (has("activity") || has("applications"))
      known.chiffres = numbers(profileId, { semaine: 7, mois: 30 }[intent.period.id]);
    if (has("blocked"))
      known.pauses = deps.sourcePauses().map((p) => ({
        service: p.name,
        cause: p.label,
        ...(p.until ? { jusqu_a: local(p.until) } : { a_faire: "Vérifie l’accès dans Veille, puis « J’ai vérifié »." }),
      }));
    if (has("offers") || has("strategy") || done?.name === "recherche.lancer") known.offres = offers(profileId);
    if (has("skills") || has("strategy")) known.competences = skills(profileId);
    if (has("strategy") || done?.name === "reunion.ouvrir") known.strategie = strategy(profileId);
    if (has("companies"))
      known.entreprises_qui_recrutent = deps
        .companies(profileId)
        .slice(0, 6)
        .map((c) => ({
          entreprise: clip(c.company, 60),
          offres: c.offers,
          publications: c.publications,
          contacts: c.contacts,
        }));
    if (has("mail")) known.messagerie = deps.agents.status().mail ?? "pas encore lue";
    if (has("interview"))
      known.entretiens = {
        a_preparer: deps
          .allJobs()
          .filter((j) => j.status === "Entretien")
          .map((j) => clip(j.title + " chez " + j.company, 120))
          .slice(0, 5),
        seances: deps.interviews
          .list(profileId)
          .sessions.slice(0, 3)
          .map((x) => ({ poste: x.job?.title ?? x.family, etat: x.status })),
      };
    if (has("engine")) known.modele = await deps.engineState("reporting");
    return known;
  }

  /** Chaque action passe par le service qui la porte, avec ses contrôles habituels. */
  async function act(profileId, { name, args = {} }) {
    const ok = (result, links = []) => ({ result, links });
    const link = (label, route) => ({ label, route });
    if (name === "urgence") {
      deps.emergency.engage({ confirm: true });
      return ok(
        "Arrêt d’urgence activé : plus aucun envoi, plus aucune sortie réseau. Tu le lèveras toi-même dans Commandement.",
        [link("Commandement", "command")],
      );
    }
    if (name === "equipe.lancer") {
      const { run } = deps.team.start(profileId, { confirm: true });
      return ok(
        run.roles.length +
          " agents sur " +
          TEAM.length +
          " sont lancés." +
          (run.absent.length
            ? " À configurer : " +
              run.absent
                .map((a) => memberOf(a.role).name + " (" + a.reason.replace(/\.$/, "").toLowerCase() + ")")
                .join(", ") +
              "."
            : ""),
        [link("Suivre l’équipe", "team")],
      );
    }
    if (name === "equipe.suspendre") {
      deps.team.stop(profileId, { confirm: true, cancel: true });
      return ok("L’équipe est en pause. Rien n’est perdu, elle repartira quand tu voudras.", [
        link("L’équipe", "team"),
      ]);
    }
    if (name === "agent.lancer" || name === "guetteur.elargir") {
      const role = name === "guetteur.elargir" ? "watcher" : args.role;
      if (!TEAM_ROLES.includes(role)) fail("Agent inconnu.");
      deps.team.runOne(profileId, role, { confirm: true });
      if (role !== "watcher")
        return ok(memberOf(role).name + " est lancé. Son résultat s’affichera dans l’équipe.", [
          link("L’équipe", "team"),
        ]);
      const list = deps.publications.list(profileId).length + deps.watcher.list(profileId).feeds.length;
      return ok(
        "Le Guetteur est lancé. " +
          (list
            ? "Il relit " + list + " source" + (list > 1 ? "s" : "") + " et les entreprises déjà repérées."
            : "Il n’a encore aucune source à lire : ajoute une page carrières ou un flux, sinon il n’a que tes offres à exploiter."),
        [link("Guetteur", "watcher")],
      );
    }
    if (name === "agent.activer" || name === "agent.suspendre") {
      if (!TEAM_ROLES.includes(args.role)) fail("Agent inconnu.");
      deps.team.configure(profileId, args.role, { enabled: name === "agent.activer" });
      return ok(
        memberOf(args.role).name +
          (name === "agent.activer"
            ? " est de retour dans l’équipe."
            : " ne travaillera plus avec l’équipe jusqu’à ce que tu le remettes."),
        [link("L’équipe", "team")],
      );
    }
    if (name === "agent.frequence") {
      if (!TEAM_ROLES.includes(args.role)) fail("Agent inconnu.");
      const { active } = deps.team.configure(profileId, args.role, { enabled: true, everyMinutes: args.minutes });
      return ok(
        "C’est réglé : " +
          memberOf(args.role).name +
          " travaille " +
          rhythmLabel(args.minutes) +
          (active ? "." : ", dès que l’équipe est démarrée. Dis « lance l’équipe » quand tu veux."),
        [link("L’équipe", "team")],
      );
    }
    if (name === "recherche.lancer") {
      const label = "Demande à Reporting",
        old = deps.watches.all().find((p) => p.label === label);
      if (!deps.watchConfigured())
        fail("Aucune source de recherche n’est activée. Choisis-en une dans Veille et je lance la recherche.", 409, [
          link("Choisir mes sources", "watch"),
        ]);
      const preset = deps.watches.save({
        ...(old ? { id: old.id } : { create: true, ...deps.watches.selected(), auto: false }),
        label,
        keywords: args.keywords,
        location: args.location ?? "",
        contract: args.contract ?? "",
      });
      deps.queue.enqueue("hunter", { presetId: preset.id });
      deps.queue.pump();
      return ok(
        "Recherche lancée : « " +
          args.keywords +
          " »" +
          (args.location ? " à " + args.location : "") +
          ". Les offres trouvées passeront ensuite par l’anti-arnaque, l’analyse et la préparation.",
        [link("Offres", "jobs"), link("Navigateur", "browser")],
      );
    }
    if (name === "reunion.ouvrir") {
      const roles = args.roles.filter((r) => TEAM_ROLES.includes(r));
      const meeting = deps.room.convene(profileId, { roles });
      return ok("Réunion ouverte avec " + meeting.participants.length + " agents. Chacun a donné son état.", [
        link("Entrer dans la salle", "room"),
      ]);
    }
    if (name === "reunion.clore") {
      const { meeting } = deps.room.snapshot(profileId);
      if (!meeting) fail("Aucune réunion n’est ouverte.", 409);
      deps.room.close(profileId, { id: meeting.id });
      return ok("Réunion terminée. Le compte rendu reste dans la salle.", [link("La salle", "room")]);
    }
    if (name === "entretien.preparer") {
      const profile = profiles.requireProfile(profileId),
        sessions = deps.interviews.list(profileId).sessions,
        next = deps.allJobs().find((j) => j.status === "Entretien" && !sessions.some((x) => x.job?.id === j.id));
      const current = sessions.find((x) => x.status === "active");
      if (!next && current)
        return ok(
          "Ta séance " +
            (current.job ? "pour « " + current.job.title + " » " : "") +
            "est prête, il te reste " +
            (current.questionCount - current.answered) +
            " questions.",
          [link("Reprendre la séance", "interviews")],
        );
      const made = deps.interviews.create(profileId, {
        expectedProfileVersion: profile.version,
        mode: "mixte",
        ...(next ? { jobId: next.id } : {}),
      });
      return ok(
        "Séance prête : " +
          made.questions.length +
          " questions" +
          (next ? " pour « " + next.title + " » chez " + next.company : " sur ton métier") +
          ".",
        [link("Commencer", "interviews")],
      );
    }
    if (name === "memoire.retenir") {
      repo.remember(profileId, args.text);
      return ok("C’est noté : " + args.text + ".");
    }
    if (name === "memoire.oublier") return ok("Oublié : " + repo.forget(profileId, { text: args.text }).text + ".");
    fail("Action inconnue.", 404);
  }

  const speech = createSpeech({ TEAM });
  const turns = assistantTurns(repo, {
    facts,
    act,
    say: speech.say,
    // Même contrôle que pour les autres agents : Reporting a le droit de parler au modèle de ce PC, et à lui seul.
    model: (messages, options) =>
      deps.asReporting("converse", () => deps.inference.converse(messages, profiles.active(), options)),
    engine: () => deps.engineState("reporting"),
    nameOf,
    contextOf: () => deps.inference.forAgent("reporting").context,
  });
  /** Ce que Reporting signale de lui-même : seulement ce qui attend vraiment le candidat. */
  function attention(profileId) {
    const { agents } = deps.team.view(profileId);
    return [
      ...waitingFor(profileId).map(({ nombre, quoi, route }) => ({
        level: "todo",
        text: nombre + " " + quoi + ".",
        route,
      })),
      ...agents
        .filter((a) => a.task?.state === "waiting")
        .map((a) => ({
          level: "blocked",
          text: a.name + " t’attend : " + (a.task.reason ?? "une action est nécessaire") + " " + (a.task.action ?? ""),
          route: "queue",
        })),
      ...agents
        .filter((a) => a.task?.state === "deferred" && a.task.kind !== "spacing")
        .map((a) => ({
          level: "info",
          text:
            a.name + " reprendra " + local(a.task.resumeAt) + (a.task.source ? " (" + a.task.source + ")" : "") + ".",
          route: "queue",
        })),
      ...deps.browsers
        .list(profileId)
        .filter((x) => x.state === "waiting")
        .map((x) => ({
          level: "blocked",
          text: x.source + " demande ton intervention dans la fenêtre ouverte.",
          route: "browser",
        })),
    ].slice(0, 12);
  }
  async function overview(profileId) {
    repo.purge(profileId, deps.reporting.settings(profileId).retentionDays);
    return {
      name: nameOf(profileId),
      conversations: repo.list(profileId),
      memories: repo.memories(profileId),
      attention: attention(profileId),
      engine: await deps.engineState("reporting"),
      settings: deps.reporting.settings(profileId),
      starters: [
        "Qu’est-ce que mes agents ont fait aujourd’hui ?",
        "Qu’est-ce que je dois faire maintenant ?",
        "Lance toute l’équipe.",
        "Quelles compétences dois-je apprendre en priorité ?",
      ],
    };
  }
  return { repo, turns, overview, attention };
}
