// A08 : dans une lettre ou une réponse, sépare ce que le candidat affirme de ce qu'il rapporte de l'offre.
// Dans le doute, un passage reste une affirmation : le candidat peut lever le constat, avec un motif.
import { AFFIRMED, extractSkills, skillInCv } from "../public/core.mjs";

/** Compétences qu'un texte affirme : ni niées, ni souhaitées, ni dites avec réserve. */
export const affirmed = (text) => extractSkills(text).filter((s) => AFFIRMED.includes(skillInCv(text, s).state));
/** Compétences à justifier : une tournure inconnue compte aussi, sauf si le CV source l'emploie déjà. */
export const claimed = (text, source) =>
  extractSkills(text).filter((s) => {
    const { state } = skillInCv(text, s);
    return AFFIRMED.includes(state) || (state === "unclear" && skillInCv(source, s).state !== "unclear");
  });

const plain = (text) =>
  text
    .replace(/[’‘]/g, "'")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const OFFER =
  /\b(?:votre|vos|your)\b|\b(?:l'|cette |this |the )(?:offre|annonce|offer|advert|posting|job|role|position|description)\b|\b(?:le|ce) (?:poste|besoin)\b|\b(?:notre|nos|our) (?:\w+ )?(?:echange|entretien|discussion|conversation|call|talk)|\bla (?:mission|fiche)\b|\b(?:vous|you) (?:\w+ )?(?:(?:re)?cherch|demand|utilis|souhait|exig|attend|propos|mentionn|indiqu|avez besoin|need|use|run|look|seek|want|require|ask|mention)/;
// Première personne sans revendication : « je vous contacte », « a retenu mon attention », « j'ai lu ».
const NEUTRAL =
  /\b(?:toute )?(?:mon|ma|mes|my) (?:\w+ )?(?:attention|interet|candidature|motivation|curiosite|envie|enthousiasme|interest|application|enthusiasm|curiosity)\b|\b(?:notre|nos|our) (?:\w+ )?(?:echange|entretien|discussion|conversation|call|talk)s?\b|\bm'(?:interess|attir|plai|motiv|intrigu)\w*|\b(?:j'|je |i |i'm |i'd )(?:me |vous |suis |serais |would |am |was |very )*(?:contact|confirm|ecri|adress|postul|candidat|souhait|propos|permet|repond|remerci|reste|sollicit|aimerai|voudrai|esper|heureu|ravi|interess|attire|ai (?:bien )?(?:lu|vu|decouvert|note|hate|pris connaissance|trouve)\b|writ|wrot|appl|hop|read|saw|notic|look|interest|like|love|pleas|happy)\w*/g;
const PERSONAL = /\b(?:je|moi|mon|ma|mes|nous|notre|nos|i|my|mine|me|we|our)\b|\b(?:j|i|m)'/;
const NEGATIVE = /\b(?:ne|pas|jamais|aucune?|sans|not|never|no|don't|haven't)\b|\bn'/;
// « …, qui demande Docker » ou « …, SQL et Linux » continuent ce qui est dit de l'offre.
const CONTINUES = /^\s*(?:qui|dont|which|that|et|and|ou|or)\b/;
const LASTING = /\b(?:depuis|ans|quotidien|daily|years?|experte?|certifi\w*|senior|since)\b/;
const PIECES = /(,\s|:\s|\?\s|\s(?=(?:et|and|que|dont|which|that|mais|but) (?:je|j'|j’|i|mon|ma|mes|my)\b))/i;

/** Efface la signature, puis l'intitulé et l'entreprise là où la phrase les cite comme tels : « au poste de … ». */
function withoutNames(text, job, person) {
  let out = String(person || "").trim().length > 1 ? text.replaceAll(person.trim(), "…") : text;
  for (const [name, before] of [
    [job?.title, /(?:poste|offre|annonce|candidature|mission|position|role|job|opening)\b[^.\n]{0,40}$/i],
    [job?.company, /(?:chez|pour|avec|rejoindre|[eé]quipe|soci[eé]t[eé]|entreprise|at|with|join|for)\s+$/i],
  ]) {
    const wanted = String(name || "").trim();
    if (wanted.length < 2) continue;
    for (let at = out.indexOf(wanted); at >= 0; at = out.indexOf(wanted, at + 1))
      if (before.test(out.slice(Math.max(0, at - 60), at)))
        out = out.slice(0, at) + "…" + out.slice(at + wanted.length);
  }
  return out;
}

/** Ce que le texte dit du candidat, sans ce qu'il rapporte de l'offre ni les citations de l'annonce. */
export function personalText(text, job, person = "") {
  return withoutNames(String(text || ""), job, person)
    .replace(/https?:\/\/\S+/g, " ")
    .split(/(?<=[.!;])\s+|\n+/)
    .map((sentence) => {
      let offered = false;
      const read = sentence
        .split(PIECES)
        .filter((piece) => /[^\s,:?]/.test(piece || ""))
        .map((piece) => {
          const flat = plain(piece),
            said = flat.replace(NEUTRAL, " "),
            personal = PERSONAL.test(said);
          const follows =
            offered && !LASTING.test(flat) && (CONTINUES.test(flat) || flat.trim().split(/\s+/).length <= 4);
          offered = !personal && (OFFER.test(flat) || follows);
          return { piece, offered, claims: personal && !NEGATIVE.test(said) };
        });
      // « Vous utilisez X : j'ai travaillé avec » : la phrase personnelle sans compétence reprend celle de l'offre.
      if (read.some((r) => r.claims && !extractSkills(r.piece).length)) return sentence;
      if (!read.some((r) => r.offered)) return sentence;
      return read
        .filter((r) => !r.offered)
        .map((r) => r.piece)
        .join(", ");
    })
    .join("\n");
}

const LEVEL =
  /\b(?:maitris|conna|experience|utilis|pratiqu|niveau|competen|know|used?\b|level|proficien|familiar|annees|years)/;
/** Une réponse « Oui » reprend la compétence nommée dans la question. */
export function answeredText({ question = "", answer = "" }, job, person = "") {
  const said = plain(answer).trim(),
    own = personalText(answer, job, person);
  if (!said || !LEVEL.test(plain(question)) || /^(?:non|no|pas|aucune?|jamais|not|never|none)\b/.test(said)) return own;
  // La question nomme la compétence, la réponse peut encore la nier ou la dire avec réserve.
  const taken = extractSkills(question).filter((s) => affirmed(answer.trim() + " " + s).includes(s));
  return [own, ...taken].filter(Boolean).join("\n");
}
