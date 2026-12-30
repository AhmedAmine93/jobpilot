// Ordre, demande floue ou simple conversation ? Une phrase n'agit que si elle EST un ordre : verbe en tête, adressé à
// Reporting, sans condition, négation, récit ni question. Tout ce qui n'est pas reconnu comme un ordre ne fait rien.
// Une envie, un ordre pour plus tard ou une opération générale devient une proposition, que le candidat valide.
import { normalize } from "../public/core.mjs";

const POLITE =
  "reporting|bonjour|bonsoir|salut|hello|hey|coucou|ok|okay|d accord|bon|bien|allez|allo|vas y|et|alors|maintenant|du coup|donc|stp|svp|s il te plait|s il vous plait|merci|oui|parfait|super|tiens|ensuite|puis|tout de suite|immediatement|vite|si possible|si tu peux|si tu veux|si ca te va|d abord|euh|hum";
const LEAD = new RegExp("^(?:(?:" + POLITE + ")(?: |$))+"),
  TRAIL = new RegExp("(?:(?:^| )(?:" + POLITE + "))+$");
const bare = (t) => t.replace(LEAD, "").replace(TRAIL, "").trim();

// Impératif, infinitif et subjonctif de chaque verbe d'ordre. Les verbes en -er se conjuguent seuls.
const IRREGULAR = {
  fais: "fais|faites faire fasses",
  mets: "mets|met|mettez mettre mettes",
  remets: "remets|remettez remettre remettes",
  reprends: "reprends|reprenez reprendre reprennes",
  suspends: "suspends|suspendez suspendre suspendes",
  eteins: "eteins|eteignez eteindre eteignes",
  reunis: "reunis|reunissez reunir reunisses",
  elargis: "elargis|elargissez elargir elargisses",
  clos: "clos clore closes",
  finis: "finis|finissez finir finisses",
  dis: "dis|dites dire dises",
};
const forms = (verb) => {
  const [first, ...rest] = verb.split(" "),
    [imperative, infinitive, subjunctive] = IRREGULAR[first]?.split(" ") ?? [
      first + "|" + first + "z",
      first + "r",
      first + "s",
    ];
  const more = rest.length ? " " + rest.join(" ") : "";
  return [imperative, infinitive, subjunctive].map((f) => "(?:" + f + ")" + more);
};
const FAMILIES = {
  start: [
    "lance",
    "relance",
    "demarre",
    "redemarre",
    "execute",
    "reveille",
    "fais tourner",
    "fais travailler",
    "fais bosser",
    "mets au travail",
    "remets au travail",
    "envoie bosser",
  ],
  pause: ["mets en pause", "stoppe", "arrete", "desactive", "suspends", "eteins", "coupe"],
  resume: ["reactive", "active", "remets", "reprends"],
  search: ["cherche", "recherche", "trouve"],
  meet: ["reunis", "convoque", "rassemble", "organise une reunion", "fais une reunion"],
  close: ["termine", "finis", "ferme", "cloture", "clos"],
  train: ["prepare", "entraine", "simule"],
  ask: ["demande a", "demande au", "dis a", "dis au", "elargis"],
  set: ["mets", "regle", "fais passer", "passe", "programme"],
};
const VERBS = Object.entries(FAMILIES).flatMap(([family, verbs]) =>
  verbs.map((verb) => ({ family, verb, forms: forms(verb) })),
);
const OBJECT = "(?: (?:moi|nous|le|la|les|lui|me|m))?";
/** Le verbe en tête et ce qui le suit. « Mets … en pause » se lit avec sa fin. */
function headed(text, index, before = "^") {
  let best = null;
  for (const v of VERBS) {
    const m = new RegExp(before + "(" + v.forms[index] + ")" + OBJECT + "(?= |$)").exec(text);
    if (m && (!best || m[1].length > best.length))
      best = { family: v.family, verb: v.verb, length: m[1].length, rest: text.slice(m.index + m[0].length).trim() };
  }
  if (best && ["set", "resume"].includes(best.family) && / en pause\b/.test(" " + best.rest)) best.family = "pause";
  return best;
}
// « Tu peux lancer… ? » est une demande polie ; « je voudrais lancer… », une envie.
const REQUEST =
    "^(?:est ce que )?(?:tu peux|tu pourrais|peux tu|pourrais tu|tu veux bien|veux tu bien|veux tu|vous pouvez|pouvez vous|pourriez vous|merci de|je te demande de|n oublie pas de|pense a)(?: (?:me|m|nous|juste|vite|maintenant|stp|svp|s il te plait))* ?(?:l )?",
  THAT = "^(?:je veux|je voudrais|j aimerais|je souhaite|je demande|il faut|faut) que tu (?:me |m |nous |l )?",
  WISH =
    /^(?:je (?:cherche|recherche|veux|voudrais|pense a|compte|souhaite|souhaiterais|prefere|prefererais|vais)|j (?:aimerais|ai envie de|ai besoin de)|il (?:faut|faudrait)|faut|faudrait|on (?:peut|pourrait|devrait|va)|(?:ce|ca) serait (?:bien|mieux|pas mal|cool|top|utile) (?:de|d)|pourquoi pas|autant|mieux vaut)\b/,
  // « Je veux que le Guetteur passe toutes les 6 heures ».
  THEY =
    /^(?:je veux|je voudrais|j aimerais|je souhaite|il faut|faut) que (?!tu\b).{2,40}? (?:tourne|passe|travaille|cherche|bosse)\b/;

const NOT = /\b(?:ne|n|pas|jamais|aucune?|rien|non|sans|(?:arreter?|evite|eviter|cesser?) de)\b/,
  IF = /\b(?:si|sinon|au cas ou|imagine|imaginons|suppose|supposons|admettons|a moins|sauf si|hypothese)\b/,
  /** On parle de l'ordre au lieu de le donner : question, définition, conséquence, parole rapportée. */
  ABOUT =
    /\b(?:signifie|veut dire|veulent dire|expliquer?|definition|difference|fait quoi|sert a|servent a|a quoi|c est quoi|quoi|que se passe|passe t il|consequences?|risques?|pourquoi|comment|combien|couts?|coute|couterait|la commande|la phrase|le mot|l expression|le bouton|bonne idee|conseilles?|conseillez|tu en penses|penses tu|par exemple|il parait|disait|disent|(?:m|t|nous|lui) (?:a|ont) (?:dit|demande|conseille)|a dit)\b/,
  PAST =
    /\b(?:j ai|tu as|il a|elle a|on a|nous avons|ils ont|elles ont|avais|avait|avaient|aurais|aurait|voulais|voulait|devais|devait|pensais|etait|hier|depuis)\b/,
  LATER =
    /\b(?:demain|ce soir|cet apres midi|plus tard|tout a l heure|bientot|(?:la semaine|le mois) prochaine?|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|dans (?:\d+|une?|deux|trois|quelques) (?:minutes?|min|h|heures?|jours?|semaines?)|a \d{1,2} ?h(?:eures?)?|quand|lorsque|des que|une fois que|apres|avant de)\b/,
  CAPABLE = /\b(?:toi meme|tout seul|toute seule|seul|seule|automatiquement|capable|possible|vraiment|normalement)\b/,
  /** Repris dans le même message : l'ordre n'est plus donné. */
  TAKEN_BACK =
    /\b(?:laisse tomber|oublie ca|annule|non merci|attends?|je (?:plaisante|rigole|deconne|blague)|pour rire|c est une blague|ou pas|reflexion faite|tout compte fait|finalement (?:non|pas|je|on)|en fait non|mais non)\b/;
const EMERGENCY = [
  /^(?:arret d urgence|urgence arret)$/,
  /^(?:arrete|arretez|stoppe|stoppez|stop|coupe|coupez|eteins|eteignez) (?:tout|absolument tout)$/,
  /^(?:declenche|declenchez|active|activez|lance|lancez|enclenche|enclenchez|appuie sur|mets) (?:l |le |un )?arret d urgence$/,
];

/** Une proposition : « ordre », « envie » (à confirmer), ou null. `whole` : la phrase d'où elle vient. */
function read(clause, whole, asks, first) {
  const text = bare(clause);
  if (!text) return null;
  if (EMERGENCY.some((p) => p.test(text)))
    return { order: true, family: "emergency", rest: "", text, asks: asks || !first };
  const order = headed(text, 0),
    request = order ? null : (headed(text, 1, REQUEST) ?? headed(text, 2, THAT)),
    they = !order && !request && THEY.test(text);
  const head = order ?? request ?? (they ? { family: "set", rest: text } : null);
  if (head) {
    const { rest } = head,
      // « Pas trop loin », dans une recherche, est un critère : l'accord est demandé. Ailleurs, un « pas » annule.
      soft = head.family === "search" && !/^(?:pas|rien|jamais|plus)\b/.test(rest);
    if (IF.test(rest) || (ABOUT.test(rest) && (asks || request)) || (NOT.test(rest) && !soft)) return null;
    // Après une virgule, l'ordre peut être cité ou raconté : on demande, sauf si la phrase entière parle d'autre chose.
    if (!first && (ABOUT.test(whole) || IF.test(whole) || NOT.test(whole.slice(0, whole.indexOf(text))))) return null;
    const later = LATER.test(rest) && !["train", "meet", "close"].includes(head.family);
    return {
      order: true,
      family: head.family,
      rest,
      text,
      later,
      asks: later || !first || ABOUT.test(rest) || (soft && NOT.test(rest)) || (order ? asks : CAPABLE.test(rest)),
    };
  }
  if (!first || (!WISH.test(text) && !headed(text, 1))) return null;
  const wished = headed(text, 1) ?? headed(text, 1, "^.*? (?:d )?") ?? headed(text, 0, "^je ");
  // « , non ? » en fin de phrase attend une réponse, ce n'est pas un refus.
  const open = asks ? whole.replace(/ non$/, "") : whole;
  if (!wished || [NOT, IF, ABOUT, PAST, LATER].some((p) => p.test(open.replace(/^j ai (?:envie|besoin)/, ""))))
    return null;
  return { order: false, family: wished.family, rest: wished.rest, text, asks: true };
}
/** Les ordres et les envies d'un message, dans l'ordre où ils sont écrits. */
export function ordersIn(raw) {
  const all = normalize(raw);
  if (TAKEN_BACK.test(all)) return [];
  const found = [];
  for (const sentence of String(raw).split(/(?<=[.!?…;])\s+|\n+|(?<=[!?;])/)) {
    // Ce qui est entre guillemets est cité, sauf les mots d'une recherche.
    const spoken = sentence.replace(/[«“"][^»”"]*[»”"]/g, " "),
      asks = /\?\s*$/.test(sentence),
      whole = normalize(spoken);
    if (!whole) continue;
    const more = VERBS.map((v) => v.forms[0]).join("|"),
      split = new RegExp(" (?:et|puis|ensuite) (?=(?:" + more + ") )");
    let first = true;
    for (const part of spoken.split(/,/))
      for (const clause of normalize(part).split(split)) {
        const got = read(clause, whole, asks, first);
        if (got) found.push({ ...got, raw: sentence });
        if (bare(clause)) first = first && !!got;
      }
  }
  return found;
}
