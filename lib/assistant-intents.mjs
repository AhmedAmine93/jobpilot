// Ce que le candidat demande, lu par des règles. Une action n'est lancée d'elle-même que si sa phrase la demande
// clairement ; tout ce qu'un modèle suggère reste une proposition à valider.
import { normalize } from "../public/core.mjs";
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
  /\b(toute l equipe|l equipe|mon equipe|tous les agents|toute la bande|tout le monde|mes agents|les agents|le cycle|un cycle)\b/;
// « as-tu lancé », « pourquoi », « comment » : une question, jamais un ordre.
const ASKING =
  /^(?:dis moi |au fait |et )?(as tu|tu as|a t|ont|est ce qu(?:e|il|elle|on)? (?!tu peux|tu pourrais)|pourquoi|comment|combien|quand|quel|quelle|quels|quelles|qui|qu est ce|ou en)\b/;
const POLITE =
  /^(?:est ce que )?(?:tu peux|tu pourrais|peux tu|pourrais tu|j aimerais que tu|je veux que tu|je voudrais que tu|faut que tu|vas y|allez|ok|bon|stp|s il te plait|salut|bonjour|hello|hey|coucou)[ ,]*/;
const NEGATED =
  /\b(?:ne|n|surtout pas|arrete de|evite de)\b[^.]*?\b(?:lance|lancer|demarre|demarrer|cherche|chercher|envoie|envoyer|postule|postuler|reunis|reunir)\b/;
const START =
  "lance|lancer|relance|relancer|demarre|demarrer|execute|executer|reveille|fais tourner|fais travailler|mets au travail|envoie bosser|remets au travail";
const PAUSE =
  "suspends|suspendre|mets en pause|mettre en pause|stoppe|stopper|arrete|arreter|desactive|desactiver|eteins";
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
  [
    "blocked",
    /\b(bloque|bloquee|bloques|coince|marche pas|fonctionne pas|erreur|erreurs|echec|panne|probleme|problemes|attend|reporte|reportee|pause|quota)\b/,
  ],
  ["offers", /\b(offre|offres|poste|postes|annonce|annonces|job|jobs|emploi)\b/],
  ["applications", /\b(candidature|candidatures|dossier|dossiers|postule|relance|relances)\b/],
  [
    "decide",
    /\b(valider|decider|faire maintenant|prochaine etape|priorite|priorites|dois je faire|par quoi|a faire)\b/,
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
  ["engine", /\b(modele|ollama|gpt|gpu|carte graphique|ia locale|vram|jetons|tokens)\b/],
  ["help", /\b(aide|help|sais tu faire|peux tu faire|tu fais quoi|a quoi tu sers|qui es tu)\b/],
];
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
// « a lancé », « ma recherche » : un récit ou un nom, pas un ordre.
const ordered = (verbs) =>
  new RegExp("(?<!\\b(?:a|as|ai|ont|avez|avons|la|une|ma|ta|sa|cette|est|sont|etait) )\\b(?:" + verbs + ")\\b");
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
const SEARCH = "cherche|chercher|recherche|rechercher|trouve|trouver";
const JOBS = /\b(offre|offres|poste|postes|emploi|emplois|job|jobs|mission|missions|annonce|annonces)\b/;
function actionIn(raw, t) {
  const command = t.replace(POLITE, "").replace(POLITE, "");
  if (
    /\b(arret d urgence|arrete tout|stoppe tout|stop tout|coupe tout)\b/.test(command) &&
    !/\b(leve|lever|enleve|retire)\b/.test(command)
  )
    return named("urgence");
  if (ASKING.test(command) || NEGATED.test(t)) return null;
  const roles = rolesIn(raw),
    has = (verbs) => ordered(verbs).test(command);
  if (
    /\b(reunis|reunir|convoque|convoquer|rassemble|rassembler|organise une reunion|fais une reunion|reunion avec)\b/.test(
      command,
    )
  )
    return named("reunion.ouvrir", { roles: roles.length && !EVERYONE.test(command) ? roles : [...TEAM_ROLES] });
  if (/\b(clos|cloture|termine|finis|ferme)\b.*\breunion\b/.test(command)) return named("reunion.clore");
  const keep = raw.match(
    /(?:souviens[- ]toi|retiens|rappelle[- ]toi|garde en m[ée]moire|note)(?:\s+bien)?\s+(?:que\s+|qu['’]\s*|:\s*)(.{3,300})/i,
  );
  if (keep) return named("memoire.retenir", { text: keep[1].trim().replace(/[.!]+$/, "") });
  const forget = raw.match(/oublie\s+(?:que\s+|qu['’]\s*|ma pr[ée]f[ée]rence\s*:?\s*)(.{3,300})/i);
  if (forget) return named("memoire.oublier", { text: forget[1].trim().replace(/[.!]+$/, "") });
  if (
    roles.includes("watcher") &&
    /\b(plus|davantage|elargis|elargir|autres|cherche|chercher|rechercher|trouve|trouver)\b/.test(command)
  )
    return named("guetteur.elargir");
  if (/\b(prepare|preparer|entraine|entrainer|simule|simuler)\b.*\bentretiens?\b/.test(command))
    return named("entretien.preparer");
  if (EVERYONE.test(command)) {
    if (has(PAUSE) || /\b(mets|mettre)\b.*\ben pause\b/.test(command)) return named("equipe.suspendre");
    if (has(START)) return named("equipe.lancer");
  }
  if (roles.length === 1) {
    const [role] = roles,
      { name } = memberOf(role),
      minutes = rhythmIn(command);
    // Une fréquence donnée est un réglage, pas un simple lancement : la perdre ferait croire qu'elle est prise en compte.
    if (minutes) return named("agent.frequence", { role, minutes }, name + " " + rhythmLabel(minutes));
    if (has(PAUSE) || /\b(mets|mettre)\b.*\ben pause\b/.test(command))
      return named("agent.suspendre", { role }, "Sortir " + name + " de l’équipe");
    if (/\b(reactive|reactiver|active|activer|remets|reprends)\b/.test(command) && !has(START))
      return named("agent.activer", { role }, "Remettre " + name + " dans l’équipe");
    if (has(START) || /\b(demande a|demande au|dis a|dis au)\b/.test(command))
      return named("agent.lancer", { role }, "Lancer " + name);
  }
  if (
    JOBS.test(command) &&
    (has(SEARCH) || /\b(?:lance|fais|demarre|relance)(?: moi)? (?:une|la|ma) recherche\b/.test(command))
  ) {
    const search = searchIn(raw);
    return search
      ? named(
          "recherche.lancer",
          search,
          "Chercher « " + search.keywords + " »" + (search.location ? " · " + search.location : ""),
        )
      : { ...named("recherche.lancer"), missing: "Quel métier ou quels mots-clés je cherche, et où ?" };
  }
  return null;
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
      human: null,
      topics: [],
      roles: [],
      greeting: false,
      low: true,
      period: periodIn(t),
    };
  const human = ASKING.test(t) || NEGATED.test(t) ? null : HUMAN.find(([pattern]) => pattern.test(t));
  const action = human ? null : actionIn(raw, t);
  return {
    danger: false,
    action,
    human: human ? { what: human[1], route: human[2] } : null,
    topics: TOPICS.filter(([, pattern]) => pattern.test(t)).map(([name]) => name),
    roles: rolesIn(raw),
    greeting,
    thanks: /^(merci|top|parfait|super|nickel|genial|cool)\b/.test(t) && t.split(" ").length <= 6,
    low: LOW.test(t),
    period: periodIn(t),
  };
}

// --- Relecture de ce qu'écrit un modèle ---
const CLAIM =
  /\b(?:j['’]ai|je viens d['’e]|c['’]est|voilà,? c['’]est)\s*(?:bien\s+|déjà\s+|tout\s+)*(envoyé|postulé|transmis|déposé|contacté|répondu|appelé|supprimé|effacé|modifié|réservé|payé|lancé|relancé|démarré|programmé|planifié|convoqué|réuni|cherché|recherché|trouvé|analysé|préparé|fait|créé|envoyer|postuler|transmettre|contacter|répondre|supprimer|lancer|démarrer|programmer|chercher|préparer)/i;
const OUTSIDE = /^(?:envoy|postul|transm|dépos|contact|répond|appel|supprim|effac|réserv|pay)/i;
const COUNTED =
  /(\d[\d\s]*)\s*(?:nouvelles?\s+|autres?\s+)?(offres?|annonces?|candidatures?|dossiers?|entretiens?|réponses?|brouillons?|cv|messages?|mails?|agents?|recruteurs?|entreprises?|publications?|relances?|%)/gi;
/**
 * Une phrase du modèle passe si elle ne prétend rien d'inexact : ni acte qu'il ne peut pas faire, ni travail non lancé,
 * ni compte absent des faits. Rend la raison du refus, ou null.
 */
export function unproven(sentence, { acted = false, known }) {
  const claim = sentence.match(CLAIM);
  if (claim && (OUTSIDE.test(claim[1]) || !acted)) return "acte";
  for (const [, digits] of sentence.matchAll(COUNTED)) {
    const n = Number(digits.replace(/\s/g, ""));
    if (n > 1 && !known.has(n)) return "chiffre";
  }
  return null;
}
const CLOCK = /\d{4}-\d\d-\d\d(?:T[\d:.]+Z?)?|\b\d{1,2}\s?(?:h|:)\s?\d{2}(?::\d{2})?\b|\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g;
/**
 * Nombres présents dans les faits transmis, la question ou l'échange récent. Une heure ou une date n'en fait pas partie :
 * « 01:57 » ne prouve pas « 57 offres ».
 */
export const numbersIn = (...texts) =>
  new Set(texts.flatMap((t) => (String(t).replace(CLOCK, " ").match(/\d+/g) ?? []).map(Number)));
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
export const withoutMarks = (text) => text.replace(/\[\[[^\]]*\]?\]?/g, "").trim();
