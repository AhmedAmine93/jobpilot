// Les réponses de Reporting écrites par des règles : elles suffisent sans modèle, et servent de secours avec.
import { memberOf } from "../../../lib/team.mjs";

const join = (list) => (list.length > 1 ? list.slice(0, -1).join(", ") + " et " + list.at(-1) : (list[0] ?? ""));
const action = (name, label, args = {}) => ({ name, label, args });
const sentence = (text) => (/[.!?…]$/.test(text) ? text : text + ".");

export function createSpeech({ TEAM }) {
  const ACTIVE = /En cours|En file/;
  function greet(known, name) {
    const busy = known.agents.filter((a) => ACTIVE.test(a.etat)),
      stuck = known.agents.filter((a) => /attente de toi|Échec/.test(a.etat));
    const hour = new Date().getHours(),
      hello = hour < 5 ? "Encore debout" : hour < 18 ? "Salut" : "Bonsoir";
    const mood = busy.length
      ? "Ça tourne : " +
        join(busy.slice(0, 3).map((a) => a.agent)) +
        (busy.length > 1 ? " travaillent" : " travaille") +
        "."
      : known.equipe === "démarrée"
        ? "Tout est calme, l’équipe attend sa prochaine heure de passage."
        : "Je suis là, mais l’équipe dort encore.";
    const next = stuck.length
      ? " " + stuck[0].agent + " a besoin de toi."
      : known.en_attente_de_la_personne.length
        ? " Tu as " + join(known.en_attente_de_la_personne) + "."
        : "";
    return `${hello}${name ? " " + name : ""}${hour < 5 ? " ?" : " !"} ${mood}${next} Et toi, comment ça va ?`;
  }
  function activity(known, period) {
    const work = known["travail_" + period.id] ?? [];
    if (!work.length)
      return (
        "Aucun agent n’a travaillé " +
        period.label +
        "." +
        (known.equipe === "démarrée"
          ? " Leur prochain passage est prévu."
          : " L’équipe n’est pas démarrée : dis-moi « lance l’équipe » et je m’en occupe.")
      );
    const told = work.filter((w) => w.a_dire).slice(0, 10),
      quiet = work.length - told.length;
    if (!told.length)
      return work.length + " agents ont travaillé " + period.label + ", sans rien de nouveau à te signaler.";
    const lines = told.map(
      (w) =>
        w.agent +
        " : " +
        (w.dernier.resultat ?? w.dernier.etat) +
        (w.passages > 1 ? " (" + w.passages + " passages)" : "") +
        (w.dernier.sources_manquantes ? " — non lu : " + w.dernier.sources_manquantes.join(" ; ") : ""),
    );
    const failed = work.filter((w) => w.echecs).length;
    return (
      "Voici ce qui a été fait " +
      period.label +
      " :\n" +
      lines.map((l) => "• " + l).join("\n") +
      (quiet
        ? "\n" + (quiet > 1 ? quiet + " autres agents ont" : "Un autre agent a") + " terminé sans rien de nouveau."
        : "") +
      (failed ? "\n" + failed + " agent" + (failed > 1 ? "s ont" : " a") + " connu au moins un échec." : "")
    );
  }
  function status(a) {
    const why = a.raison ? " Raison : " + sentence(a.raison) : "";
    return (
      sentence(a.agent + (a.mission ? " — " + a.mission.replace(/\.$/, "") : "") + ". État : " + a.etat.toLowerCase()) +
      why +
      (a.reprise ? " Il reprendra seul " + a.reprise + (a.source ? " (" + a.source + ")" : "") + "." : "") +
      (a.a_faire ? " Ce qu’il attend : " + sentence(a.a_faire) : "") +
      (!a.reprise && !a.raison && a.prochain ? " Prochain passage : " + a.prochain + "." : "")
    );
  }
  function blocked(known) {
    const rows = known.agents.filter((a) => /attente de toi|Reportée|Échec|À configurer/.test(a.etat));
    if (known.arret_d_urgence)
      return "L’arrêt d’urgence est actif : tout est coupé. Tu peux le lever dans Commandement.";
    if (!rows.length)
      return (
        "Rien n’est bloqué en ce moment." +
        (known.pauses?.length
          ? " Source en pause : " +
            join(
              known.pauses.map((p) => p.service + (p.jusqu_a ? " jusqu’à " + p.jusqu_a : ", accès refusé à vérifier")),
            ) +
            "."
          : "")
      );
    return rows.slice(0, 5).map(status).join("\n");
  }
  function offers(known) {
    const { a_traiter, meilleures } = known.offres;
    if (!a_traiter) return "Tu n’as aucune offre à traiter. Donne-moi un métier et une ville, je lance une recherche.";
    return (
      "Tu as " +
      a_traiter +
      " offre" +
      (a_traiter > 1 ? "s" : "") +
      " à traiter. Les mieux placées :\n" +
      meilleures
        .map(
          (o) =>
            "• " +
            o.poste +
            " — " +
            o.entreprise +
            (o.lieu ? ", " + o.lieu : "") +
            (typeof o.indice_cv === "number" ? " · indice " + o.indice_cv + "/100" : ""),
        )
        .join("\n")
    );
  }
  function skills(known) {
    const k = known.competences;
    if (!k.les_plus_demandees?.length)
      return "Je n’ai pas encore étudié assez d’offres pour te répondre. Lance l’agent Certifications et je te dirai ce qui revient le plus.";
    const missing = k.les_plus_demandees.filter((x) => x.dans_le_cv === false),
      list = (missing.length ? missing : k.les_plus_demandees).slice(0, 3);
    return (
      "Sur " +
      k.offres_etudiees +
      " offre" +
      (k.offres_etudiees > 1 ? "s" : "") +
      " étudiée" +
      (k.offres_etudiees > 1 ? "s" : "") +
      ", ce qui revient le plus" +
      (missing.length ? " et ne se voit pas dans ton CV" : "") +
      " : " +
      join(list.map((x) => x.competence + (x.demandes ? " (" + x.demandes + ")" : ""))) +
      ". Commence par la première, c’est elle qui t’ouvrira le plus de portes."
    );
  }
  function strategy(known) {
    const s = known.strategie,
      steps = [];
    if (!s.sources_actives) steps.push("activer au moins une source dans Veille");
    if (s.offres && !s.candidatures)
      steps.push("valider un premier dossier : tu as des offres, mais aucune candidature enregistrée");
    if (s.candidatures >= 10 && !s.reponses)
      steps.push("revoir le CV et le type d’offres visées : " + s.candidatures + " candidatures sans réponse");
    if (s.relances_dues) steps.push("faire " + s.relances_dues + " relance" + (s.relances_dues > 1 ? "s" : ""));
    if (s.offres >= 5 && Object.keys(s.offres_par_source).length === 1)
      steps.push(
        "ajouter une deuxième source, toutes les offres viennent de la même (" +
          Object.keys(s.offres_par_source)[0] +
          ")",
      );
    return (
      "Où on en est : " +
      s.offres +
      " offre" +
      (s.offres > 1 ? "s" : "") +
      ", " +
      s.candidatures +
      " candidature" +
      (s.candidatures > 1 ? "s" : "") +
      ", " +
      s.reponses +
      " réponse" +
      (s.reponses > 1 ? "s" : "") +
      ". " +
      (steps.length
        ? "Ce que je propose, dans l’ordre : " + steps.map((x, i) => i + 1 + ") " + x).join(" ; ") + "."
        : "La méthode tient la route : on continue et on regarde les réponses.")
    );
  }
  function decide(known) {
    const list = known.en_attente_de_la_personne;
    return list.length
      ? "Commence par ça : " + join(list) + ". Le reste, je m’en occupe avec l’équipe."
      : "Rien n’attend ta décision. " +
          (known.equipe === "démarrée"
            ? "Profites-en pour souffler."
            : "Tu peux lancer l’équipe pour trouver de nouvelles offres.");
  }
  const HELP =
    "Tu peux me parler normalement. Par exemple : « qu’est-ce que mes agents ont fait cette nuit », « pourquoi le Hunter est bloqué », « cherche des offres DBA autour de Paris », « réunis tous les agents », « prépare-moi pour mon entretien », « souviens-toi que je préfère le télétravail ». Je lance l’équipe pour toi, mais je n’envoie jamais rien à ta place.";

  /** Avant d'agir : ce qui va se passer, en une phrase, et comment répondre. */
  const CONSEQUENCE = {
    urgence:
      "Tu veux vraiment tout arrêter ? Plus aucun envoi ni aucune sortie réseau, les tâches en attente sont annulées et les validations d’envoi seront à refaire.",
    "equipe.lancer": "Je lance toute l’équipe, soit " + TEAM.length + " agents ?",
    "equipe.suspendre": "Je mets toute l’équipe en pause ? Ses tâches en cours et en attente sont annulées.",
  };
  const YES = " Réponds « oui » ou touche le bouton. Sans réponse, je ne fais rien.";
  function confirm(asked) {
    if (asked.length > 1)
      return (
        "Tu m’en demandes plusieurs : " + join(asked.map((a) => a.label.toLowerCase())) + ". Touche ce que je lance."
      );
    const [one] = asked;
    return (
      (one.later ? "Je ne programme rien pour plus tard, je peux seulement le faire maintenant. " : "") +
      (CONSEQUENCE[one.name] ?? one.label + " : je le fais ?") +
      YES
    );
  }
  const EMERGENCY =
    "L’arrêt d’urgence coupe tout d’un coup : plus aucun envoi, plus aucune sortie réseau, les tâches en attente sont annulées et la file s’arrête. Tes données restent. Tu l’actives et tu le lèves dans Commandement ; le lever ne relance rien.";

  function say(intent, known, done, { name }) {
    const has = (t) => intent.topics.includes(t),
      suggestions = [],
      links = [...(done?.links ?? [])];
    const link = (label, route) => links.some((l) => l.route === route) || links.push({ label, route });
    const parts = [];
    if (intent.action?.missing) parts.push(intent.action.missing);
    else if (done) {
      parts.push(done.ok ? done.result : "Je n’ai pas pu le faire : " + sentence(done.result));
      if (done.ok && done.name === "reunion.ouvrir" && known.strategie) parts.push(strategy(known));
    } else if (intent.ask?.length) {
      parts.push(confirm(intent.ask));
      suggestions.push(...intent.ask);
    } else if (intent.human) {
      parts.push(
        "Ça, c’est à toi de le faire : je ne peux pas " +
          intent.human.what +
          ". Tout est prêt à l’écran, tu gardes la main.",
      );
      link("Ouvrir l’écran", intent.human.route);
    } else {
      if (intent.low)
        parts.push(
          "Je t’entends. Chercher un emploi use, et les silences des recruteurs ne disent rien de ta valeur. On avance d’un seul petit pas aujourd’hui, à ton rythme. Tu veux m’en parler, ou tu préfères qu’on regarde ensemble la suite ?",
        );
      if (intent.greeting && !intent.topics.length && !intent.low) parts.push(greet(known, name));
      if (intent.thanks) parts.push("Avec plaisir" + (name ? ", " + name : "") + ". Je garde l’œil sur l’équipe.");
      if (intent.roles.length) {
        parts.push(known.agents.map(status).join("\n"));
        for (const a of known.agents) if (a.ecran) link(a.a_faire, a.ecran);
        for (const role of intent.roles.slice(0, 2).filter((_, i) => !known.agents[i]?.ecran))
          suggestions.push(action("agent.lancer", "Lancer " + memberOf(role).name, { role }));
        link("La file", "queue");
      } else if (has("blocked")) {
        parts.push(blocked(known));
        link("La file", "queue");
      }
      if (has("emergency")) {
        parts.push(EMERGENCY + (known.arret_d_urgence ? " Il est actif en ce moment." : ""));
        link("Commandement", "command");
      }
      if (has("activity") && !intent.roles.length) {
        parts.push(activity(known, intent.period));
        if (known.equipe !== "démarrée") suggestions.push(action("equipe.lancer", "Lancer toute l’équipe"));
        link("L’équipe", "team");
      }
      if (has("decide") && !has("skills")) (parts.push(decide(known)), link("Dossiers", "pipeline"));
      else if (has("strategy")) (parts.push(strategy(known)), link("Indicateurs", "report"));
      if (has("skills")) (parts.push(skills(known)), link("Certifications", "certifications"));
      else if (has("offers")) (parts.push(offers(known)), link("Offres", "jobs"));
      if (has("applications") && !has("decide")) {
        const n = Object.entries(known.chiffres ?? {}).map(([k, v]) => v + " " + k),
          sent = known.candidatures_envoyees;
        parts.push(
          (sent > 1
            ? sent + " candidatures envoyées par toi. "
            : sent
              ? "Une candidature envoyée par toi. "
              : "Aucune candidature envoyée ; moi, je n’en envoie jamais. ") +
            (n.length
              ? "Chiffres " + intent.period.label + " : " + join(n) + ". "
              : "Aucune activité comptée " + intent.period.label + ". ") +
            (known.en_attente_de_la_personne.length
              ? "En attente de toi : " + join(known.en_attente_de_la_personne) + "."
              : ""),
        );
        link("Dossiers", "pipeline");
      }
      if (has("memory"))
        parts.push(
          known.retenu.length
            ? "Tu m’as demandé de retenir : " + join(known.retenu.map((text) => "« " + text + " »")) + "."
            : "Tu ne m’as encore rien demandé de retenir. Dis par exemple : « souviens-toi que je préfère le télétravail ».",
        );
      if (has("interview")) {
        const e = known.entretiens;
        parts.push(
          e.a_preparer.length
            ? "Entretien à préparer : " + join(e.a_preparer) + "."
            : "Aucun entretien n’est noté dans tes offres. On peut quand même s’entraîner sur ton métier.",
        );
        suggestions.push(action("entretien.preparer", "Préparer une séance"));
      }
      if (has("companies") && !has("offers")) {
        const list = known.entreprises_qui_recrutent;
        parts.push(
          list.length
            ? "Entreprises qui recrutent, d’après ce que l’équipe a lu : " +
                join(list.slice(0, 5).map((c) => c.entreprise)) +
                "."
            : "Je n’ai encore repéré aucune entreprise. Ajoute une source au Guetteur.",
        );
        link("Guetteur", "watcher");
      }
      if (has("mail") && typeof known.messagerie === "object")
        parts.push(
          known.messagerie.messages
            ? known.messagerie.messages +
                " message(s) lus, dont " +
                known.messagerie.relevant +
                " en lien avec tes candidatures."
            : "Aucun message lu : relie ta boîte dans Comptes mail.",
        );
      if (has("engine"))
        (parts.push(known.modele.message + (known.modele.action ? " " + known.modele.action : "")),
          link("Moteur local", "engine"));
      if (has("help") || (has("agents") && !parts.length))
        parts.push(
          has("agents") && !has("help")
            ? "Ton équipe compte " +
                TEAM.length +
                " agents : ils cherchent, vérifient, classent, préparent et suivent. Demande-moi ce que fait l’un d’eux, par son nom."
            : HELP,
        );
      if (!parts.length)
        (parts.push(
          "Je n’ai pas de réponse toute faite à ça. " +
            (known.en_attente_de_la_personne.length
              ? "Ce que je peux te dire : tu as " + join(known.en_attente_de_la_personne) + ". "
              : "") +
            "Demande-moi ce que l’équipe a fait, ce qui bloque, ou une recherche d’offres. Avec un modèle local, on pourra discuter librement.",
        ),
          link("Moteur local", "engine"));
    }
    return {
      text: parts.join("\n\n"),
      suggestions,
      links: links.slice(0, 4),
      sources: Object.keys(known).filter((k) => k !== "maintenant"),
    };
  }
  return { say };
}
