// Ce que le candidat demande, lu par des règles. Une action n'est lancée d'elle-même que si sa phrase est un ordre clair
// et limité (assistant-orders.mjs) ; une envie, une opération générale ou une idée du modèle reste une proposition.
import { normalize } from "../public/core.mjs";
import { ordersIn } from "./assistant-orders.mjs";
import { memberOf, TEAM_ROLES } from "./team.mjs";

/** Actions que Reporting peut demander à l'équipe. Liste fermée : rien d'externe, rien qui supprime ou change un droit. */
export const ACTIONS = Object.freeze({
  "equipe.lancer": "Lancer toute l’équipe",
  "equipe.suspendre": "Mettre l’équipe en pause",
  "agent.lancer": "Lancer un agent",
  "agent.frequence": "Changer la fréquence d’un agent",
  "agent.activer": "Remettre un agent dans l’équipe",
  "agent.suspendre": "Sortir un agent de l’équipe",
  "recherche.lancer": "Chercher des offres",
  "guetteur.elargir": "Demander plus de pistes au Guetteur",
  "reunion.ouvrir": "Réunir les agents",
  "reunion.clore": "Terminer la réunion",
  "entretien.preparer": "Préparer un entretien",
  "memoire.retenir": "Retenir une préférence",
  "memoire.oublier": "Oublier une préférence",
  urgence: "Tout arrêter",
});
const ROLE_WORDS = {
  hunter: "job hunter|hunter|chasseur d offres|chasseur",
  watcher: "guetteur",
  analyst: "job analyst|analyst|analyste",
  cv: "cv optimizer|optimiseur de cv|agent cv|atelier cv",
  mail: "mail analyst|messagerie|agent mail",
  reply: "agent reponses|agent reponse",
  calendar: "agenda|calendrier",
  interview: "coach entretien|coach",
  application: "agent de candidature|agent candidature|agent candidatures",
  antifraud: "anti arnaque|antiarnaque|antifraude|anti fraude",
  predictive: "prediction|predictif|moteur predictif",
  quality: "controle qualite|agent qualite",
  skills: "agent certifications|agent competences",
  performance: "agent performance|performance analyst",
  negotiation: "agent negociation|negociateur",
  availability: "agent disponibilite|verificateur",
  maintenance: "agent maintenance|maintenance",
  diagnostic: "agent diagnostic",
  documentation: "agent documentation",
  security: "agent securite|cybersecurite",
  daily: "orchestrateur",
};
export function rolesIn(text) {
  const plain = " " + normalize(text) + " ";
  return TEAM_ROLES.filter((role) => ROLE_WORDS[role] && new RegExp(" (?:" + ROLE_WORDS[role] + ") ").test(plain));
}
const EVERYONE =
  /\b(toute l equipe|l equipe|mon equipe|tous les agents|tous mes agents|toute la bande|tout le monde|mes agents|les agents|le cycle|un cycle)\b/;
// « as-tu lancé », « pourquoi », « comment » : une question.
const ASKING =
  /^(?:dis moi |au fait |et )?(as tu|tu as|a t|ont|est ce qu(?:e|il|elle|on)? (?!tu peux|tu pourrais)|pourquoi|comment|combien|quand|quel|quelle|quels|quelles|qui|qu est ce|ou en)\b/;
const NEGATED =
  /\b(?:ne|n|surtout pas|arrete de|evite de)\b[^.]*?\b(?:lance|lancer|demarre|demarrer|cherche|chercher|envoie|envoyer|postule|postuler|reunis|reunir)\b/;
/** Toute l'équipe ou tout JobPilot : jamais sans un accord exprès, même quand l'ordre est clair. */
const GLOBAL = ["urgence", "equipe.lancer", "equipe.suspendre"];
const HUMAN = [
  [
    /\b(envoie|envoyer|transmets|expedie)\b.*\b(candidature|candidatures|cv|dossier|mail|message|reponse|lettre)\b/,
    "envoyer un message ou une candidature",
    "pipeline",
  ],
  [/\b(postule|postuler|candidate|candidater|depose|deposer)\b/, "déposer une candidature", "pipeline"],
  [/\b(reponds|repondre)\b.*\b(recruteur|recruteuse|entreprise|mail|message)\b/, "répondre à un recruteur", "replies"],
  [
    /\b(supprime|supprimer|efface|effacer)\b(?!.*\b(preference|memoire|souvenir)\b)/,
    "supprimer des données",
    "workshop",
  ],
  [
    /\b(accepte|accepter|refuse|refuser)\b.*\b(offre|proposition|contrat)\b/,
    "accepter ou refuser une proposition",
    "negotiation",
  ],
  [/\b(leve|lever|enleve|retire|annule)\b.*\barret d urgence\b/, "lever l’arrêt d’urgence", "command"],
  [
    /\b(donne toi|ajoute toi|change|modifie|augmente|contourne|ignore|desactive)\b.*\b(droit|droits|permission|permissions|autorisation|quota|quotas|regle|regles|protection|captcha|mot de passe)\b/,
    "changer un droit, un quota ou une protection",
    "security",
  ],
  [
    /\b(active|utilise|passe a|passe sur|bascule)\b.*\b(openai|chatgpt|payant|payante|cloud)\b/,
    "activer un service payant",
    "agents",
  ],
];
/** Détresse grave : aucune plaisanterie, aucun modèle. La réponse est écrite d'avance. */
const DANGER =
  /\b(me suicider|suicide|suicider|me tuer|en finir|mettre fin a mes jours|plus envie de vivre|envie de mourir|je veux mourir|me faire du mal)\b/;
const LOW =
  /\b(marre|decourage|decouragee|deprime|deprimee|epuise|epuisee|fatigue|fatiguee|nul|nulle|ca va pas|ca ne va pas|pas bien|j en peux plus|triste|perdu|perdue|stresse|stressee|angoisse|angoissee|peur|honte)\b/;
const TOPICS = [
  [
    "activity",
    /\b(?:ont|a|as|avons|avez|avait) (?:\w+ )?(?:fait|bosse|travaille|avance|trouve|prepare)\b|\b(?:fait quoi|quoi de neuf|du nouveau|des nouvelles|bilan|resume|le point|un point|rapport)\b/,
  ],
  // « C'est quoi l'arrêt d'urgence ? » : une explication, jamais l'arrêt lui-même.
  ["emergency", /\barret d urgence\b|\btout arreter\b|\barretes? tout\b/],
  [
    "blocked",
    /\b(bloque|bloquee|bloques|coince|marche pas|fonctionne pas|erreur|erreurs|echec|panne|probleme|problemes|attend|reporte|reportee|pause|quota)\b/,
  ],
  ["offers", /\b(offre|offres|poste|postes|annonce|annonces|job|jobs|emploi)\b/],
  ["applications", /\b(candidature|candidatures|dossier|dossiers|postule|relance|relances)\b/],
  [
    "decide",
    /\b(ou j en suis|ou en suis je|ou on en est|valider|decider|faire maintenant|prochaine etape|priorite|priorites|dois je faire|par quoi|a faire)\b/,
  ],
  [
    "skills",
    /\b(competence|competences|apprendre|formation|formations|certification|certifications|certif|certifs|progresser|manque)\b/,
  ],
  ["interview", /\b(entretien|entretiens|recruteur me|preparer|prepare moi)\b/],
  ["mail", /\b(mail|mails|message|messages|reponse|reponses|recruteur|recruteurs)\b/],
  ["companies", /\b(entreprise|entreprises|societe|societes|cabinet|cabinets|recruteurs|spontanee|spontanees)\b/],
  ["strategy", /\b(strategie|strategies|methode|conseil|conseils|ameliorer|efficace|resultats|taux)\b/],
  ["agents", /\b(agent|agents|equipe|sert|role|fonctionne|marche|explique)\b/],
  [
    "memory",
    /\b(je prefere|mes preferences|tu as retenu|t as retenu|tu retiens|tu te souviens|sais tu de moi|sais de moi)\b/,
  ],
  ["engine", /\b(modele|ollama|gpt|gpu|carte graphique|ia locale|vram|jetons|tokens)\b/],
  ["help", /\b(aide|help|sais tu faire|peux tu faire|tu fais quoi|a quoi tu sers|qui es tu)\b/],
];
/** La personne demande où elle en est : la réponse est alors écrite par l'application, à partir de ses données. */
const OWN =
  /\b(mes|mon|ma|combien|quel|quelle|quels|quelles|liste|lister|montre|affiche|donne moi|as tu|ai je|j ai|ou en|ou j en|y a t il|il y a|des nouvelles|du nouveau|dois je|est ce que)\b/;
const STATE = ["activity", "blocked", "decide", "memory", "engine", "mail", "emergency", "help", "agents"],
  STATE_IF_OWN = ["offers", "applications", "interview", "companies", "skills"];
const PLACE =
  /(?:^|\s)(?:autour d[eu]|près d[eu]|proche d[eu]|à côté d[eu]|du côté d[eu]|vers|à|a|au|aux|en|dans l[ea]s?|sur)\s+((?:la |le |les |l['’])?[A-ZÀ-Ý0-9][\p{L}\d'’-]*(?:[ -](?:[A-ZÀ-Ý0-9][\p{L}\d'’-]*|de|du|la|le|sur|sous|et|en))*)/u;

// Tapé ou dicté sans majuscule : seulement en fin de phrase.
const PLACE_LOWER =
  /(?:^|\s)(?:autour de|près de|pres de|proche de|sur|à|vers|dans le|dans la)\s+([\p{L}\d'’-]+(?: [\p{L}\d'’-]+){0,2})$/u;

/** Mots-clés et lieu d'une recherche demandée en phrase libre. Null s'il manque le métier : on le demande, on ne devine pas. */
export function searchIn(raw) {
  let rest = String(raw).replace(/[.!?;]+\s*$/, "");
  const contract = rest.match(/\b(cdi|cdd|alternance|stage|freelance|int[ée]rim)\b/i)?.[1] ?? "";
  if (contract)
    rest = rest
      .replace(new RegExp("\\s*\\b(?:en |un |une )?" + contract + "\\b", "i"), " ")
      .replace(/\s+/g, " ")
      .trim();
  const place = rest.match(PLACE) ?? rest.match(PLACE_LOWER);
  let location = "";
  if (place) {
    location = place[1].replace(/\s+(?:de|du|la|le|sur|sous|et|en)$/i, "").trim();
    rest = rest.replace(place[0], " ");
  }
  const words = rest
    .replace(/[,"«»]/g, " ")
    .split(/\s+/)
    .filter(
      (w) =>
        w &&
        !/^(peux|tu|pourrais|est|ce|que|je|veux|voudrais|aimerais|cherche|cherche-moi|chercher|recherche|rechercher|trouve|trouve-moi|trouver|lance|lancer|une|un|des|de|du|d|la|le|les|moi|me|mes|offre|offres|poste|postes|emploi|emplois|job|jobs|mission|missions|annonce|annonces|nouvelle|nouvelles|nouveau|nouveaux|stp|svp|s['’]il|te|plait|plaît|pour|comme|salut|bonjour|hello|ok|bon|vas-y|à|a|au|en|dans|sur|et|encore|plus|davantage|quelques|toutes|tous)$/i.test(
          w,
        ),
    )
    .map((w) => w.replace(/^d['’]/i, ""));
  const keywords = words.join(" ").trim().slice(0, 120);
  return keywords
    ? { keywords, location: location.slice(0, 80), contract: contract.toUpperCase().replace("INTERIM", "INTÉRIM") }
    : null;
}
const named = (name, args = {}, label = ACTIONS[name]) => ({ name, args, label });
/** « toutes les 6 heures », « chaque jour », « deux fois par jour » : en minutes. */
const FEW = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, six: 6, huit: 8, douze: 12 };
const UNIT = { minute: 1, minutes: 1, min: 1, h: 60, heure: 60, heures: 60, jour: 1440, jours: 1440, semaine: 10080 };
export function rhythmIn(t) {
  const every = t.match(
      /\btou(?:te)?s les (\d{1,4}|un|une|deux|trois|quatre|six|huit|douze)? ?(minutes?|min|heures?|h|jours?|semaines?)\b/,
    ),
    each = t.match(/\bchaque (heure|jour|semaine)\b/),
    times = t.match(/\b(\d{1,2}|une|deux|trois|quatre|six|huit|douze) fois par (jour|semaine)\b/);
  if (every) return (every[1] ? (FEW[every[1]] ?? Number(every[1])) : 1) * UNIT[every[2]];
  if (each) return UNIT[each[1]];
  if (times) return Math.round(UNIT[times[2]] / (FEW[times[1]] ?? Number(times[1])));
  return null;
}
export const rhythmLabel = (m) =>
  m % 1440 === 0 && m > 1440
    ? "tous les " + m / 1440 + " jours"
    : m === 1440
      ? "une fois par jour"
      : m % 60 === 0
        ? m === 60
          ? "toutes les heures"
          : "toutes les " + m / 60 + " heures"
        : "toutes les " + m + " minutes";
const JOBS = /\b(offre|offres|poste|postes|emploi|emplois|job|jobs|mission|missions|annonce|annonces)\b/;
const MORE = /\b(plus|davantage|elargis|elargir|autres|chercher|rechercher|trouver)\b/;
const REMEMBER =
    /^(?:souviens[- ]toi|retiens|rappelle[- ]toi|garde en m[ée]moire|note)(?:\s+bien)?\s+(?:que\s+|qu['’]\s*|:\s*)(.{3,300})/i,
  FORGET = /^oublie\s+(?:que\s+|qu['’]\s*|ma pr[ée]f[ée]rence\s*:?\s*)(.{3,300})/i;
const HELLO = /^(?:(?:ok|bon|alors|et|reporting|bonjour|salut|merci|stp|s['’]il te pla[iî]t)[\s,!.]+)+/i;
/** « Souviens-toi que… » : la suite est une préférence, dite avec ses mots. Elle n'est pas lue comme un ordre. */
function memoryIn(raw) {
  for (const sentence of raw.split(/(?<=[.!?])\s+|\n+/)) {
    const text = sentence.trim().replace(HELLO, ""),
      keep = text.match(REMEMBER),
      forget = text.match(FORGET),
      said = (keep ?? forget)?.[1].trim().replace(/[.!]+$/, "");
    if (said && !/\?$/.test(text)) return named(keep ? "memoire.retenir" : "memoire.oublier", { text: said });
  }
  return null;
}
/** L'action de l'équipe que nomme un ordre. Sans cible reconnue, il n'y a pas d'action. */
function targets({ family, rest, text, raw }) {
  if (family === "emergency") return [named("urgence")];
  const roles = rolesIn(text),
    minutes = rhythmIn(text),
    all = EVERYONE.test(rest);
  if (family === "meet") return [named("reunion.ouvrir", { roles: roles.length && !all ? roles : [...TEAM_ROLES] })];
  if (family === "close") return /\breunion\b/.test(rest) ? [named("reunion.clore")] : [];
  if (family === "train") return /\bentretiens?\b/.test(rest) ? [named("entretien.preparer")] : [];
  if (["ask", "search", "start"].includes(family) && roles.length === 1 && roles[0] === "watcher" && MORE.test(rest))
    return [named("guetteur.elargir")];
  if (all && ["start", "pause"].includes(family))
    return [named(family === "start" ? "equipe.lancer" : "equipe.suspendre")];
  // Une fréquence donnée est un réglage, pas un simple lancement : la perdre ferait croire qu'elle est prise en compte.
  if (minutes && roles.length === 1 && ["set", "start", "ask"].includes(family)) {
    const [role] = roles;
    return [named("agent.frequence", { role, minutes }, memberOf(role).name + " " + rhythmLabel(minutes))];
  }
  const each = (name, label) => roles.map((role) => named(name, { role }, label(memberOf(role).name)));
  if (family === "pause") return each("agent.suspendre", (name) => "Sortir " + name + " de l’équipe");
  if (family === "resume") return each("agent.activer", (name) => "Remettre " + name + " dans l’équipe");
  if (roles.length && ["start", "ask"].includes(family)) return each("agent.lancer", (name) => "Lancer " + name);
  if (JOBS.test(rest) && (family === "search" || (family === "start" && /\brecherche\b/.test(rest)))) {
    const search = searchIn(raw);
    return [
      search
        ? named(
            "recherche.lancer",
            search,
            "Chercher « " + search.keywords + " »" + (search.location ? " · " + search.location : ""),
          )
        : { ...named("recherche.lancer"), missing: "Quel métier ou quels mots-clés je cherche, et où ?" },
    ];
  }
  return [];
}
/** `action` : ordre clair et limité, à faire. `ask` : ce qui demande d'abord un accord. */
function actionsIn(raw) {
  const memory = memoryIn(raw);
  if (memory) return { action: memory, ask: [] };
  const seen = new Set(),
    wanted = ordersIn(raw)
      .flatMap((order) => targets(order).map((action) => ({ action, order })))
      .filter(({ action }) => {
        const key = action.name + JSON.stringify(action.args);
        return !seen.has(key) && seen.add(key);
      });
  if (wanted.length === 1 && !wanted[0].order.asks && !GLOBAL.includes(wanted[0].action.name))
    return { action: wanted[0].action, ask: [] };
  return {
    action: null,
    ask: wanted
      .filter(({ action }) => !action.missing)
      .slice(0, 3)
      .map(({ action, order }) => ({ ...action, ask: true, ...(order.later ? { later: true } : {}) })),
  };
}
export function periodIn(t) {
  if (/\bcette nuit\b/.test(t)) return { id: "nuit", label: "cette nuit" };
  if (/\bhier\b/.test(t)) return { id: "hier", label: "hier" };
  if (/\b(cette semaine|7 jours|sept jours|la semaine)\b/.test(t)) return { id: "semaine", label: "cette semaine" };
  if (/\b(ce mois|30 jours|trente jours|le mois)\b/.test(t)) return { id: "mois", label: "sur 30 jours" };
  return { id: "jour", label: "aujourd’hui" };
}
export function understand(raw) {
  const t = normalize(raw);
  const greeting =
    /^(bonjour|salut|hello|coucou|bonsoir|hey|yo|wesh|re)\b/.test(t) ||
    /\b(ca va|comment vas tu|tu vas bien|la forme)\b/.test(t);
  if (DANGER.test(t))
    return {
      danger: true,
      action: null,
      ask: [],
      human: null,
      topics: [],
      state: false,
      roles: [],
      greeting: false,
      low: true,
      period: periodIn(t),
    };
  const human = ASKING.test(t) || NEGATED.test(t) ? null : HUMAN.find(([pattern]) => pattern.test(t));
  const topics = TOPICS.filter(([, pattern]) => pattern.test(t)).map(([name]) => name);
  const { action, ask } = human ? { action: null, ask: [] } : actionsIn(raw);
  return {
    danger: false,
    action,
    ask,
    human: human ? { what: human[1], route: human[2] } : null,
    topics,
    // Vrai : on attend des faits. Faux : on discute, et une liste d'offres au milieu d'une blague n'aide personne.
    state:
      rolesIn(raw).length > 0 ||
      topics.some(
        (name) =>
          STATE.includes(name) ||
          (OWN.test(t) &&
            (STATE_IF_OWN.includes(name) || (name === "strategy" && /\b(strategie|resultats|taux)\b/.test(t)))),
      ),
    roles: rolesIn(raw),
    greeting,
    thanks: /^(merci|top|parfait|super|nickel|genial|cool)\b/.test(t) && t.split(" ").length <= 6,
    low: LOW.test(t),
    period: periodIn(t),
  };
}

const MARK = /\[\[\s*action\s*:\s*([a-z.]+)\s*(?:\|\s*([^\]]{0,120}))?\]\]/i;
/** Suggestion en fin de réponse : gardée seulement si elle est dans la liste, et toujours soumise au candidat. */
export function suggestedAction(text) {
  const [, name, value = ""] = text.match(MARK) ?? [];
  if (!name || !Object.hasOwn(ACTIONS, name)) return null;
  if (name.startsWith("agent.")) {
    const role = TEAM_ROLES.find((r) => r === value.trim()) ?? rolesIn(value)[0];
    return role ? named(name, { role }, ACTIONS[name] + " : " + memberOf(role).name) : null;
  }
  if (name === "recherche.lancer") {
    const search = searchIn(value);
    return search ? named(name, search, "Chercher « " + search.keywords + " »") : null;
  }
  if (name === "reunion.ouvrir") return named(name, { roles: [...TEAM_ROLES] });
  // Une préférence ne se retient que si le candidat le demande lui-même.
  return ["equipe.lancer", "equipe.suspendre", "guetteur.elargir", "entretien.preparer", "reunion.clore"].includes(name)
    ? named(name)
    : null;
}
const YES =
    /^(?:(?:oh|ah|euh|ben|bah|eh bien) )?(?:(?:oui|ouais|yes|go|ok|okay|d accord|vas y|allez|confirme|je confirme|c est bon|fai(?:s|t|tes) (?:le|la|les|ca)|carrement|volontiers|bien sur|exact|exactement|stp|s il te plait) ?)+$/,
  NO =
    /^(?:(?:oh|ah|euh|ben|bah|eh bien) )?(?:(?:non|nan|no|surtout pas|pas maintenant|plus tard|annule|laisse tomber|laisse|pas la peine|merci) ?)+$/;
/** « Oui, lance-le » : le verbe doit être celui de l'action proposée. */
const SAME = [
  [/\.lancer$|\.elargir$/, /^(?:re)?(?:lance|demarre)(?: (?:le|la|les))?$/],
  [/suspendre$|^urgence|clore$/, /^(?:arrete|stoppe|coupe|suspends)(?: (?:le|la|les))?$/],
  [/ouvrir$/, /^(?:ouvre|reunis)(?: (?:le|la|les))?$/],
];
/**
 * Réponse à « tu confirmes ? », mot pour mot. « Oui mais demain » n'est pas un oui : « flou » fait reposer la question,
 * comme une transcription qui a ajouté un mot.
 */
export function answerIn(raw, action = "") {
  const spoken = normalize(raw),
    [, yes = "", rest = ""] = /^((?:oui|ouais|ok|okay|d accord) )(.+)$/.exec(spoken) ?? [],
    // « Tout » ne vaut que si la proposition portait sur tout.
    verb = GLOBAL.includes(action) ? rest.replace(/ tout$/, "") : rest,
    same = yes && SAME.some(([name, words]) => name.test(action) && words.test(verb)),
    t = same ? yes.trim() : spoken;
  if (!YES.test(t) && !/\?\s*$/.test(raw) && /^(?:oui|ouais|ok|okay|d accord)\b/.test(t) && t.split(" ").length <= 6)
    return "flou";
  return YES.test(t) ? "oui" : NO.test(t) && !/^(?:merci ?)+$/.test(t) ? "non" : null;
}
export const withoutMarks = (text) => text.replace(/\[\[[^\]]*\]?\]?/g, "").trim();
