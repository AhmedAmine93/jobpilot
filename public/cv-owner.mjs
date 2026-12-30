// À qui appartient un savoir nommé dans un CV ? Au candidat seulement si la phrase le montre : une ligne sans sujet
// (« Développement Python »), un verbe en tête (« Développe en Python ») ou la première personne. Un autre sujet, un autre
// auteur, le métier d'une autre personne : ce savoir n'est pas repris, même si la tournure n'est dans aucune liste.
// `flat` : texte sans accents, en minuscules, de même longueur que `source`.
const DET_SUBJECT =
    "(?:(?:le|la|les|une?|des|ce|cet|cette|ces|mon|ma|mes|notre|nos|votre|vos|leurs?|certaine?s|plusieurs|chaque|quelques|\\d+|deux|trois|quatre|cinq|six|my|our|the|an?|another|other|some|two|three|their) (?:autres? )?|l'|d'autres |tous les |toutes les )",
  DET =
    "(?:" +
    DET_SUBJECT +
    "|au |aux |du |d'une? |d'autres |de (?:mon|ma|mes|notre|nos|cet|cette|ces?|plusieurs|deux|trois) )";
// Des objets dont le nom finit comme celui d'un métier, et des verbes en -iste.
const THING =
  "(?:(?:serv|ordinat|mot|compt|conten|sect|val|err|indicat|capt|connect|process|navigat|generat|simulat|calculat|ordonnanc|planificat|interpret|compilat|agregat|rout|vect|fact|larg|haut|long|profond|coul|ten|fav|rigu|vigu|maj|min|superi|inferi|interi|exteri|meill|plusi|aill|l|localisat|curs)eure?s?|heures?|(?:compos|mont|cour|suiv|import|const|vari|inst|pend|av|dur|rest|exist|perform)ante?s?|(?:formul|invent|question|comment|annu|sal|hor|exempl|diction|glos|itiner|honor|sommi)n?aires?|(?:l|b|quotid|anc|moy|maint|sout|entret|comb|r)iens?|(?:quotid|anc|moy)iennes?|(?:l|p|cons|ex|res|ass|ins|pers|subs)istes?|matrices?)";
const PEOPLE =
  "(?!" +
  THING +
  "\\b)(?:collegues?|homologues?|mentors?|parrains?|pairs?|juniors?|seniors?|autres|benevoles?|collaborat\\w+|confreres?|binomes?|(?:co)?equipiere?s?|managers?|leads?|chefs?|cheffes?|cto|dsi|cio|rssi|dba|devops|admins?|responsables?|patrons?|tut(?:eur|rice)s?|associee?s?|amie?s?|freres?|soeurs?|conjointe?s?|epou(?:x|se)|mari|femme|compagn(?:on|e)s?|stagiaires?|alternante?s?|apprentie?s?|freelances?|tiers|contacts?|personnes?|gens|experts?|architectes?|pilotes?|referente?s?|analysts?|scientists?|engineers?|boss|friends?|brother|sister|wife|husband|interns?|developers?|colleagues?|coworkers?|teammates?|vendors?|suppliers?|contractors?|subcontractors?|providers?|partners?|" +
  "equipes?|centres? de services?|entreprises?|societes?|esn|ssii|services?|clients?|clientes?|departements?|directions?|poles?|cellules?|squads?|tribus?|agences?|cabinets?|bureaux?|groupes?|filiales?|sieges?|ecoles?|universites?|laboratoires?|start-?ups?|banques?|communautes?|sous-traitants?|teams?|compan(?:y|ies)|departments?|customers?|agency|agencies|[a-z-]{3,}ards?|[a-z-]{2,}(?:eurs?|euses?|rices?|istes?|iciens?|iciennes?|taires?|naires?|ants?|antes?))\\b";
const LINKING = "(?:de|du|des|d|en|a|au|aux|pour|sur|par|avec|et|ou|que|qui|of|for|by|and)\\b";
/** « le nouveau collègue » ; jamais « les scripts du fournisseur », dont le sujet est « scripts ». */
const some = (det) => det + "(?:(?!" + LINKING + ")[a-z-]+ ){0,2}?" + PEOPLE;
const SOMEONE = some(DET);
const OPENING =
  "^[\\s•*-]*(?:(?:et|mais|car|or|puis|tandis que|alors que|pendant que|puisque|comme|while|whereas|and|but) )*(?:selon [^,]*, )?(?:(?:c'est|ce sont|c'etait|il y a) )?";
const SUBJECT = new RegExp(OPENING + "(?:" + some(DET_SUBJECT) + "|(?:il|elle|ils|elles|he|she|they)\\b)");

/* Un verbe conjugué à la troisième personne. Lu avec ses accents : « utilise » agit, « utilisé » qualifie. */
const THIRD = new RegExp(
  "(?<![\\p{L}'-])(?:(?:[slmnt]['’]|(?:en|se|les?|la|lui|nous|ne|y) ))?(?:" +
    "est|sont|était|étaient|sera|seront|a|ont|avait|avaient|aura|va|vont|fait|font|faisait|vient|viennent|veut|doit|peut|peuvent|sait|savent|dit|met|mettent|prend|prennent|tient|tiennent|maintient|maintiennent|connaît|connait|connaissent|connaissait|écrit(?= (?:le|la|les|des|du|une?|ses?|son) )|écrivent|produit(?= (?:le|la|les|des|du|une?|ses?|son) )|produisent|fournit|fournissent|suit|suivent|sert|servent|reste|restent|relève|relèvent|dépend|dépendent|gère|gèrent|" +
    "(?:développ|travaill|cod|utilis|maîtris|programm|administr|pratiqu|réalis|configur|déploi|déploy|automatis|test|analys(?!t\\b)|exploit|assur|enseign|occup|manipul|form|pilot|anim|supervis|héberg|livr|apport|impos|appuy|appui|relanc|entraîn|optimis|trait|dépann|demand|gard|pass|port|tourn|repos|appartenir|appartien|mèn|men|cré|pens|propos|choisi|intègr|aid|modifi|corrig|rédig|conçoi|conçoiv)(?:e|ent|ait|aient|t|a|èrent)" +
    // « arrivent », « tournent » : un pluriel en -ent, sauf les adjectifs et les noms qui finissent ainsi.
    "|(?!(?:réc|perman|pertin|différ|prés|ag|cli|pati|tal|acc|urg|excell|fréqu|adjac|évid|abs|cont|compét|équival|suffis|précéd|incid|expédi|référ|résid|ingrédi|serp|v|c|argent|sou|flu|effici|consist|depend|exig|effic)ents?(?!\\p{L}))\\p{L}{2,}[^\\Wm]ent" +
    "|is|are|was|were|has|have|had|does|uses?|develops?|codes?|works?|knows?|masters?|writes?|wrote|manages?|runs?|maintains?|handles?|owns?|teaches|builds?|built)(?![\\p{L}\\d'’])",
  "iu",
);
/** Sujets qui décrivent le travail du candidat : son poste, son projet, son environnement. */
const WORK =
  /\b(?:projets?|postes?|missions?|stages?|alternance|roles?|travail|travaux|quotidien|formation|environnement|stack|socle|applications?|outils?|plateformes?|contrat|cursus|perimetre|activite|taches?|objectifs?)\b(?! (?:voisins?|d'a cote|precedente?s?))/;
const ADVERBS =
  /^(?:(?:et|puis|ensuite|egalement|aussi|regulierement|quotidiennement|actuellement|principalement|notamment|toujours|parfois|souvent|depuis [^,]{1,20}|en \d{4}|and|then|also|daily) ?)+$/;
/** Voix du candidat : « je », « nous », « moi », « mes tâches », « notre outil » (mais pas « notre fournisseur »). */
const SELF = new RegExp(
  "(?:^|[\\s,(])(?:(?:et|mais|and|but) )?(?:moi,? )?(?:je |j'|m'(?:a|ont|avait|avaient) (?=(?:confi|demand|charg)e)|i |i'm |i've |we |(?:mon|ma|mes|notre|nos|my|our) (?!(?:[a-z-]+ )?" +
    PEOPLE +
    "))|(?:^|[,(] ?|\\b(?:et|mais|que|quand|ou) )nous |[\\s,]moi\\b|\\b(?:a ma charge|par mes soins|par nos soins|par moi|by me)\\b",
  "g",
);
/** « maintenu par le prestataire », « développé par Capgemini » : l'auteur est nommé. */
const BY = new RegExp(
    "([a-z]+) (?:par|by) (?!mes soins|nos soins|moi\\b|nous\\b|me\\b|us\\b)(?:" + some(DET + "?") + ")",
    "g",
  ),
  BY_NAME = /(\p{L}+(?:é|ée|és|ées|i|is|ie|ies|u|us|ue|ues|t|ts|te|tes)) par (?=\p{Lu})/gu;
/** Être lu, validé ou utilisé par d'autres ne change pas l'auteur. */
export const NOT_AUTHOR =
  /^(?:valid|approuv|utilis|certifi|delivr|financ|demand|command|recompens|prim|appreci|relu|not|salu|encadr|supervis|consult|adopt|organis|dispens|edit|form|reconn|propos|consomm|appel|partag|attend|heberg|used|consumed|shared|approved|reviewed|certified|requested)/;
const HANDED = new RegExp(
  "\\b(?:confi|delegu|laiss|attribu)\\w* (?:a|au|aux) (?!moi\\b)|\\b(?:sous-trait|externalis|infoger|outsourc|offshor)\\w*|\\b(?:releve(?:nt)?|depend(?:ent)?|a la charge|du ressort|de la responsabilite) (?:de |du |des |d')(?!ma |mon |mes |moi )|\\bin charge of\\b",
);
/** Remonter, transmettre, acheter : la compétence nommée est celle de l'autre bout. */
const PASSED = new RegExp(
  "\\b(?:transmission|transfert|escalade|remontee|signalement|transmets?|remonte|signale|envoi|voir|cf|explique|adresse|relai\\w*|redirig\\w*|rerout\\w*|oriente|dispatch\\w*)\\b[^,]*\\b(?:a|au|aux|vers|voir|cf) (?:" +
    DET +
    ")?" +
    PEOPLE +
    "|\\b(?:voir|cf) " +
    SOMEONE +
    "|\\b(?:achat|commande|budget|sourcing|recrutement|embauche|sous-traitance|appels? d'offres?|prestations?|contrat|tma|infogerance|regie)\\b|\\bcote (?:" +
    DET +
    ")?" +
    PEOPLE +
    "",
);
/** « les développeurs Python », « un alternant Python », « le prestataire en charge de Python ». */
const TRADE = new RegExp(
  "(?<!\\b(?:suis|etais|sein de|sein d'|dans|membre de|integre a|rejoint|devenu|en tant que|en tant qu') ?)(?<![a-z])" +
    SOMEONE +
    "(?:(?: (?:en charge|charge|responsable|expert|specialis\\w+|referent|competent\\w*|qui [a-z]+)(?: (?:de|du|des|en|sur|d'))?)? (?!(?:et|ou|pour|sur|en|dans|a|au|aux|avec|chez|afin|puis|qui|que|dont|to|for|on|in|and|with|while|je|moi|i|we|est|sont)\\b)[^\\s,;:()]+){1,3}",
  "g",
);
/** Le premier vrai verbe : « du code », « la demande » ou « en charge » sont des noms. */
function verbIn(said) {
  const all = new RegExp(THIRD.source, "giu");
  for (const m of said.matchAll(all))
    if (
      !/(?:^|[\s'’])(?:de|du|des|d['’]|le|la|les|l['’]|une?|en|à|au|aux|par|pour|sans|ce|cette|mon|ma|mes|et|ou|to|and|or|a|my|our)\s*$|[:–—|/]\s*$/iu.test(
        said.slice(0, m.index),
      )
    )
      if (!/^\s+(?:de\s|d['’])/iu.test(said.slice(m.index + m[0].length))) return m;
  return null;
}
/** Fins des passages qui nomment un auteur : « écrits par le prestataire ». */
const authors = (flat, said) => [
  ...[...flat.matchAll(BY)].filter((m) => !NOT_AUTHOR.test(m[1])).map((m) => m.index + m[0].length),
  ...[...said.matchAll(BY_NAME)]
    .filter((m) => !NOT_AUTHOR.test(flat.slice(m.index, m.index + m[1].length)))
    .map((m) => m.index + m[0].length),
];
/** Endroits où `pattern` (drapeau g) apparaît, du début à la fin. */
const places = (pattern, text) => [...text.matchAll(pattern)].map((m) => m.index);

/**
 * Passages d'une phrase dont le savoir n'est pas au candidat : [début, fin, "others" | "unclear"].
 * La parole passe d'un sujet à l'autre : elle revient au candidat dès qu'il dit « je », « nous » ou « mon ».
 */
export function notMine(flat, source) {
  const found = [],
    mine = places(SELF, flat);
  let turn = 0;
  const nextSelf = (from) => {
    while (turn < mine.length && mine[turn] < from) turn++;
    return mine[turn] ?? flat.length;
  };
  // Une parenthèse reste dans sa proposition : ses virgules ne coupent rien.
  const plain = flat.replace(/\([^()]*\)/g, (inside) => inside.replaceAll(",", " "));
  // Propositions : entre deux virgules, parenthèses ou « tandis que », puis coupées là où le candidat reprend la parole.
  const cuts = [
    0,
    ...[...plain.matchAll(/,|\b(?:tandis que|alors que|pendant que|whereas|while)\b/g)].map((m) => m.index),
  ];
  let owner = null;
  cuts.forEach((start, i) => {
    const end = cuts[i + 1] ?? flat.length,
      from = plain[start] === "," ? start + 1 : start,
      back = Math.min(Math.max(nextSelf(start), from), end),
      before = flat.slice(from, back),
      said = source.slice(from, back);
    // Partie dite sans « je ».
    if (before.trim()) {
      const verb = verbIn(said),
        lead = verb ? before.slice(0, verb.index).trim() : "",
        other = SUBJECT.test(before);
      const subject = verb && lead && !ADVERBS.test(lead) && !/^(?:qui|que|dont|ou)\b/.test(lead);
      if (other) owner = "others";
      else if (subject) owner = WORK.test(lead) ? null : "unclear";
      if (owner) found.push([from, back, owner]);
      if (authors(before, said).length) found.push([from, back, "others"]);
      // « Python, c'est l'affaire de l'équipe études » : la réponse porte sur ce qui précède la virgule.
      if (i && /^\s*(?:c'est|ce sont|c'etait) (?!moi\b|mon |ma |mes )/.test(before))
        found.push([cuts[i - 1], back, "unclear"]);
      if (HANDED.test(before)) found.push([from, back, "others"]);
      if (PASSED.test(before)) found.push([from, back, "unclear"]);
    }
    if (back >= end) return;
    // Partie dite par le candidat : « je transmets les anomalies Python à l'éditeur », « des scripts écrits par … ».
    owner = null;
    const own = flat.slice(back, end),
      ownSaid = source.slice(back, end);
    for (const piece of own.split(/(?= et (?:je |j'|i ))/)) {
      const at = back + own.indexOf(piece);
      if (PASSED.test(piece)) found.push([at, at + piece.length, "unclear"]);
    }
    if (!/\b(?:repris|reprends|refait|refondu|corrig|mainten|maintiens|fait evoluer|ameliore)/.test(own))
      for (const to of authors(own, ownSaid)) found.push([back, back + to, "unclear"]);
    // Après « je », un autre sujet peut revenir : « je gère SQL et la data scientist développe en Python ».
    for (const m of own.matchAll(/ (?:et|and) (?=\S)/g)) {
      const rest = own.slice(m.index + m[0].length),
        restSaid = ownSaid.slice(m.index + m[0].length),
        verb = verbIn(restSaid);
      if (places(SELF, " " + rest)[0] === 0 || !verb) continue;
      if (SUBJECT.test(rest.slice(0, verb.index + verb[0].length + 1))) found.push([back + m.index, end, "others"]);
    }
  });
  for (const m of flat.matchAll(TRADE)) found.push([m.index, m.index + m[0].length, "unclear"]);
  return found;
}
