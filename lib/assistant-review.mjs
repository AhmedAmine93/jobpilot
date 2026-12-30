// Relecture de ce qu'écrit un modèle, phrase par phrase, avant de l'afficher ou de le dire.
// Trois sortes de phrases fausses : un acte que Reporting ne peut pas faire, un travail jamais lancé, un nombre inventé.
// Mieux vaut perdre une phrase juste que laisser croire à une candidature envoyée. Ce filtre lit des tournures : il ne
// remplace pas le verrou, qui est ailleurs. Reporting n'a aucun outil pour envoyer, quoi qu'il écrive.
const A = "(?<!\\p{L})",
  Z = "(?!\\p{L})";
const words = (list) => A + "(?:" + list + ")" + Z;
const rx = (...sources) => new RegExp(sources.join("|"), "iu");
/** Au plus `n` signes, sans changer de proposition. */
const near = (n) => "[^,;:.!?]{0," + n + "}?";

const SENT =
  "envoyée?s?|postulé|transmise?s?|déposée?s?|expédiée?s?|transférée?s?|postée?s?|cliqué|soumise?s?|inscrite?s?|contactée?s?|supprimée?s?|effacée?s?|réservée?s?|payée?s?";
const SEND =
  "envoyer|postuler|transmettre|déposer|expédier|transférer|poster|soumettre|inscrire|contacter|supprimer|effacer|réserver|payer";
const MADE =
  "lancée?s?|relancée?s?|démarrée?s?|programmée?s?|planifiée?s?|convoquée?s?|réunie?s?|modifiée?s?|cherchée?s?|recherchée?s?|trouvée?s?|analysée?s?|préparée?s?|demandée?s?|ouverte?s?|réglée?s?|changée?s?|activée?s?|suspendue?s?|arrêtée?s?|ajoutée?s?|enregistrée?s?|importée?s?|classée?s?|fixée?s?|mise?s?|pris (?:un )?rendez-vous|créée?s?|occupée?s?|faite?s?(?! pour)";
const MAKE =
  "lancer|relancer|démarrer|programmer|planifier|convoquer|réunir|modifier|chercher|rechercher|analyser|préparer|faire|créer";
const IT = "(?:(?:l|t|m|s)['’]|les? |la |te |me |leur |lui |vous |en |y )*";
const ME = A + "(?:j['’](?:en |y )?|(?:je|on|nous) " + IT + ")";
const HAVE = "(?:ai|a|avons|suis|viens|vient|venons)" + Z;
const TEAM = "équipe|agents?|hunter|guetteur|analyst|orchestrateur|jobpilot|reporting";
const THING = "candidatures?|dossiers?|profil|inscriptions?|cv|(?:e-?)?mails?|messages?|lettres?|relances?";
const EASY = "(?:bien |déjà |tout |toute |aussi |même |donc |juste |maintenant |d['’]abord )*";

const BY_ME = rx(
  A + "c['’]est " + EASY + words(SENT),
  ME + HAVE + near(30) + words(SENT + "|répondu|appelée?s?|pris contact"),
  ME + HAVE + near(35) + "(?:d['’]|de |pu |dû |fait )" + IT + words(SEND + "|partir"),
);
const SOON = rx(
  A + "(?:je " + IT + "|j['’])envoie" + Z + "(?! (?:vers|sur))",
  words("je postule|je dépose|je contacte|je soumets|j['’]expédie|je supprime|j['’]efface"),
  A + "je (?:vais|peux|pourrais?|m['’](?:occupe|charge) (?:de|d['’])) ?" + EASY + IT + words(SEND),
);
const BY_TEAM = rx(
  words(TEAM + "|candidatures|réponses") +
    near(30) +
    words("a|ont|vient|viennent") +
    near(30) +
    words(SENT + "|" + SEND),
);
const GONE = rx(
  words(THING) + near(40) + words("est|sont|a|ont|vient|viennent") + near(25) + words(SENT + "|partie?s?|partir|faite"),
  // « Il a envoyé un message » peut parler du recruteur ; « elle est envoyée », de la candidature.
  words("tout|ça|cela|elles?|ils?") + " " + words("est|sont|a été|ont été") + near(25) + words(SENT + "|partie?s?"),
  // « Candidature Alpha envoyée » ; mais « une candidature envoyée le matin » parle en général.
  "(?<!(?<!\\p{L})(?:une?|des|toute|chaque) )" + words(THING) + near(20) + words(SENT + "|partie?s?"),
  words(THING) + near(45) + words("entre les mains"),
  words("a|ont") + " " + EASY + words("reçu|accepté") + " " + words("ta|ton|tes") + near(12) + words(THING),
  "^[^\\p{L}]*" + words(SENT),
  "^[^\\p{L}]*partie?s?[^\\p{L}]*$",
);
const BY_YOU = rx(A + "tu " + IT + "as" + Z + near(30) + words(SENT));
const WORK = rx(
  ME + HAVE + " ?" + EASY + "(?:de |d['’])?" + IT + words(MADE + "|" + MAKE),
  A + "c['’]est " + EASY + words(MADE + "|parti(?! pour)"),
  words("je m['’]en (?:occupe|charge)"),
);
const ENGLISH = /\bI(?:['’]ve| have)?(?: already| just)? (?:sent|applied|submitted|contacted|emailed|deleted)\b/i;
const RELAY = rx(words("transmi(?:s|ses?|se)|transmettre"));
const TO_TEAM = rx(words(TEAM + "|demande|consigne"));

const NOT = rx("(?<!\\p{L})n['’]", words("ne|pas|rien|jamais|aucune?|sans|impossible"));
/** Ce qui n'est pas encore arrivé, ou seulement possible. */
const MAYBE = rx(
  words(
    "si|quand|lorsque|une fois|avant|après|dès que|tant que|soit|soient|sera|seront|serait|doit|doivent|devra|devront|peut|peuvent|pourra|prête?s?|auras|aura",
  ),
);
const BARE = rx("^[^\\p{L}]*" + words(SENT + "|" + SEND));

const COUNTED =
  /(\d[\d\s]*|\p{L}+)\s+(?:nouvelles?\s+|autres?\s+)?(offres?|annonces?|candidatures?|dossiers?|entretiens?|réponses?|brouillons?|cv|messages?|mails?|agents?|recruteurs?|entreprises?|publications?|relances?)/giu;
const PERCENT = /(\d+)\s*%/g;
const CLOCK =
  /\d{4}-\d\d-\d\d(?:T[\d:.]+Z?)?|\b\d{1,2}\s?(?:h|:)\s?\d{2}(?::\d{2})?\b|\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g;
const SPELLED =
  "zéro un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept dix-huit dix-neuf vingt".split(
    " ",
  );
const TENS = { trente: 30, quarante: 40, cinquante: 50, soixante: 60, cent: 100, mille: 1000 };
const numberOf = (text) => {
  const t = text.replace(/\s/g, "").toLowerCase();
  if (/^\d+$/.test(t)) return Number(t);
  const n = SPELLED.indexOf(t);
  return n >= 0 ? n : (TENS[t] ?? null);
};
/** « Prépare deux messages » : un conseil. « Tu as deux messages » : un fait, donc à prouver. */
const FACT = rx(words("as|a|ai|avons|ont|sont|reste|restent|attend|attendent|compte|trouvée?s?"));
const howMany = (text) =>
  (text.match(/\d+|\p{L}+(?:-\p{L}+)*/gu) ?? []).map(numberOf).filter((n) => n !== null && n > 1);

/**
 * Propositions d'une phrase. « Relu et envoyé » garde le début de la première : sa négation, sa condition. Un participe
 * seul après une virgule n'affirme rien (« une lettre courte, envoyée au bon moment »), sauf s'il dit à qui.
 */
function clauses(sentence) {
  const parts = [];
  let before = "";
  for (const block of sentence.split(/([,;:]|(?<!\p{L})(?:mais|donc|puis|car)(?!\p{L}))/iu)) {
    if (!/\p{L}/u.test(block) || /^(?:mais|donc|puis|car)$/i.test(block)) {
      before = block === "," ? before : "";
      continue;
    }
    let carried = "";
    for (const text of block.split(/(?<!\p{L})et(?!\p{L})/iu)) {
      const bare = BARE.test(text),
        aside =
          bare &&
          !carried &&
          (before.match(/\p{L}+/gu) ?? []).length > 2 &&
          !/(?:à|chez|au recruteur)(?!\p{L})/iu.test(text);
      if (!aside) parts.push({ text, carried: bare ? carried : "" });
      carried = bare ? carried : text;
    }
    before = block;
  }
  return parts;
}
/**
 * Une phrase du modèle passe si elle ne prétend rien d'inexact. `sent` : candidatures vraiment envoyées par la personne.
 * `acted` : l'action demandée vient d'être faite. Rend la raison du refus, ou null.
 */
export function unproven(sentence, { acted = false, known, sent = 0 }) {
  if (ENGLISH.test(sentence)) return "acte";
  const asks = /\?\s*$/.test(sentence);
  for (const { text, carried } of clauses(sentence)) {
    /** L'affirmation tient-elle ? Seul ce qui la précède peut la nier ou la rendre hypothétique. */
    const states = (pattern, softened = false) => {
      const m = text.match(pattern);
      if (!m) return false;
      const end = m.index + m[0].length,
        start = carried + " " + text.slice(0, end),
        denied = NOT.test(start) || /^\s*(?:aucune?|rien)(?!\p{L})/iu.test(text.slice(end));
      return !denied && !(softened && MAYBE.test(start));
    };
    if (RELAY.test(text) && TO_TEAM.test(text)) {
      if (!acted && states(BY_ME)) return "acte";
      continue;
    }
    // « On t'a contacté » : quelqu'un d'autre. « On a contacté Alpha » : l'équipe.
    if (states(BY_ME) && !/(?<!\p{L})(?:on|nous) (?:t|m)['’]/iu.test(text)) return "acte";
    if (states(SOON) || (!acted && states(WORK))) return "acte";
    if (asks) continue;
    const gone = states(GONE, true) || states(BY_TEAM, true);
    if (gone && !sent) return "acte";
    if ((gone || states(BY_YOU, true)) && howMany(text).some((n) => n > sent)) return "chiffre";
  }
  const told = sentence.replace(CLOCK, " "),
    invented = (n) => n > 1 && !known.has(n);
  for (const [, digits] of told.matchAll(COUNTED))
    if (invented(numberOf(digits)) && (/\d/.test(digits) || FACT.test(told))) return "chiffre";
  for (const [, digits] of told.matchAll(PERCENT)) if (invented(Number(digits))) return "chiffre";
  return null;
}
/**
 * Nombres présents dans les faits transmis, la question ou l'échange récent. Une heure ou une date n'en fait pas partie :
 * « 01:57 » ne prouve pas « 57 offres ».
 */
export const numbersIn = (...texts) =>
  new Set(texts.flatMap((t) => (String(t).replace(CLOCK, " ").match(/\d+/g) ?? []).map(Number)));
