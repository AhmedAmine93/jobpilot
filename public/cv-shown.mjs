// Un savoir nommé dans un CV n'est cité que si la phrase MONTRE que le candidat s'en sert : un travail (« Développement
// Python »), une voix (« j'ai écrit »), un métier, une liste de compétences. Tout le reste est « à confirmer » : oublier un
// mot ici coûte une question au candidat, jamais une phrase fausse. `cv-owner.mjs` dit ce qui est clairement à un autre.
import { NOT_AUTHOR } from "./cv-owner.mjs";
const word = (list) => new RegExp("^(?:" + list + ")$");
const FILL = word(
    "l|la|le|les|une?|son|sa|ses|leurs?|ce|cette|ces|cet|the|an?|this|\\d+\\w*|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|douze|one|two|three|four|five|six|ten|quelques|plusieurs|divers\\w*|nombreu\\w+|tous|toutes?|tout|" +
      "ans?|annees?|mois|semaines?|jours?|years?|months?|depuis|since|over|plus|environ|pendant|avant|apres|durant|janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|" +
      "tres|bien|bons?|bonnes?|solides?|forte?s?|good|strong|solid|excellente?s?|nouveau\\w*|nouvel\\w*|petite?s?|grande?s?|gros\\w*|simples?|complexes?|internes?|externes?|quotidien\\w*|daily|regulier\\w*|regulierement|notamment|principalement|egalement|aussi|also|surtout|actuellement|toujours|seule?|ensemble|entiere?ment|complete?s?|avance\\w*|advanced|expert|senior|junior|confirme\\w*|courante?s?|autonom\\w*|professionnel\\w*|personnel\\w*|propres?|main|principale?s?|automatiques?|critiques?|fictive?s?|existante?s?|agee?s?|rapides?|rapidement|longtemps|aucune?|zero|unitaires?|correctives?|evolutives?|preventives?|applicati(?:f|fs|ve|ves)|specifiques?|continue?s?|fonctionnel\\w*|metiers?|recurrente?s?|legere?s?|robustes?|reutilisables?|sur|mesure|sans|faille|y|il|lui|me|m|se|s|ne|n",
  ),
  BY = word("en|dans|avec|sous|via|in|with|using|under|through"),
  OF = word("de|du|des|d|of|sur|a|au|aux|on|to|vers|into|from|entre|qu|que|par|by"),
  FOR = word("pour|chez|aupres|sein|for|at|within"),
  AND = word("et|ou|puis|mais|car|and|or|then|but|ainsi"),
  I = word("je|j|nous|i|we|moi"),
  MY = word("mon|ma|mes|notre|nos|my|our"),
  RELATIVE = word("que|qu|qui|dont|ou|that|which|who");
/** Enseigner ou aider : les personnes citées reçoivent ce savoir, elles ne l'apportent pas. */
const TEACH =
  /^(?:form(?:e[rs]?|ee?s?|ais|ant|ation|ateur|atrice)|enseign|accompagn|support|assist(?:ance|er|e)$|aide[rs]?$|anim|encadr|initi|teach|taught|train|coach|help)/;
const DOING = new RegExp(
  "^(?:re)?(?:develop|programm(?!eu)|cod(?:er?|es|ee?s?|ais|ant|ing|age|ages|ed)$|conc(?:u|ev|ep|oi)|cre(?:e|at|er|ai)|realis|automat|industrialis|utilis|use[ds]?$|using|usage|maitris|master|administr(?!ati(?:f|v))|ger(?:e|er|ee?s?|ais|ant|es)$|gestion$|manag(?!e(?:r|rs|use)$)|maint(?!enant)|corrig|correct|optimis|deplo|integr|test(?:e|er|ee?s?|s|ing|ed)?$|migr|mise?s?$|install|configur|parametr|depann|troubleshoot|debug|debog|resol|resou|solv|fix|trait(?:e|er|ee?s?|ais|ant|ement|ements)$|diagnos|analys|travail|travaux|work|pratiqu|practi|manipul|interrog|quer(?:y|ied)|redig|redact|ecri(?!vain)|writ|wrote|construi|construct|buil|livr(?:e|er|ee?s?|ais|ant|aison|aisons)$|deliver|refon|refact|refai|repri|repren|port(?:e|er|ee?s?|age|ais|ait|ant|ed|ing)$|modelis|document|contribu|fai[st]?$|fait|pilot|lead$|led$|assur|exploit|run$|running|ran$|operat|supervis|surveill|monitor|extrac|extrai|import|export|charge[rs]?$|chargee?$|prepar|verifi|control|valid|recett|qualif|audit|revue|review|script(?:e|er|ee?s?|ing)$|passage|conver|calcul|mesur|nettoy|agreg|crois|consolid|suiv|suivi|evolu|amelior|improv|sauvegard|backup|restaur|securis|secur|interv|etabli|elabor|repar|lanc|relanc|respons|charge|pris(?:e|es)?$|mont(?:e|er|ee?s?|age)$|design|implement|implant|adapt|ajout|execut|trac|report|alimen|orchestr|connect|consomm|expos|publi|transform|centralis|harmonis|standardis|structur|normalis|enrichi|virtualis|conteneuris|apport|garde$|occup|fourni$|produ|proto|pense|etude$|stage|alternance|mission|poste|role|exercice|pratique|experience|certifi|diplom|specialis|perfection|architect(?:er|ur|ure|ee)$|connai|connu|sai[st]$|know|own|handl|tourn|respect|tradu|relis$|relu$|relire$|pose[rs]?$|repass(?:e|er|ee?s?)$|appri[st]|learn(?:ed|t)$|obten|obtain|acqui|deliv|donnee?s?$|remplac|remise$|men(?:e|er|ee?s?|ant|ais|ait)$|predi|mentionn|matur|lea(?:d|ds)$)",
);
const THING = word(
  "scripts?|codes?|programmes?|modules?|api|apis|applications?|applis?|apps?|outils?|tools?|outillage|logiciels?|softwares?|sites?|web|portails?|plateformes?|services?|microservices?|micro|jobs?|taches?|batchs?|batches|traitements?|flux|pipelines?|chaines?|requetes?|queries|procedures?|fonctions?|functions?|vues?|triggers?|packages?|bibliotheques?|librairies?|librar(?:y|ies)|paquets?|extensions?|plugins?|connecteurs?|interfaces?|robots?|bots?|chatbots?|notebooks?|macros?|tableaux?|tableau|rapports?|dashboards?|modeles?|models?|algorithmes?|donnees|data|bases?|databases?|serveurs?|servers?|clusters?|images?|conteneurs?|containers?|environnements?|infrastructures?|infra|systemes?|reseaux?|postes|parcs?|tickets?|incidents?|anomalies|bugs?|projets?|projects?|solutions?|produits?|parties?|lots?|back|backend|front|frontend|end|full|stack|fullstack|cv|catalogues?|dossiers?|documents?|fichiers?|files?|journaux|logs?|tests|suites?|scenarios?|campagnes?|developpements?|integrations?|migrations?|evolutions?|corrections?|langages?|languages?|perimetre|activites?|objets?|classes|composants?|components?|ecrans?|pages?|formulaires?|versions?|instances?|schemas?|tables?|cubes?|entrepots?|echanges|alertes?|sondes?|commandes?|stocks?|paies?|dossier|planning|plannings|ventes|comptes?|caisses?|reservations?|sejours?|chambres?|blogs?|boutiques?|commerce|e|verrous?|index|jeux|sauvegardes?|calculateurs?|parseurs?|parsers?|simulateurs?|generateurs?|connecteurs?|moteurs?|compteurs?|ordonnanceurs?|planificateurs?|navigateurs?|capteurs?|indicateurs?|objectifs?|reclamations?|factures?|releves?|statistiques?|etats?|metriques?|specifications?|specs?|lignes?|parc|surveillances?|chantiers?|caches?|rest|soap|graphql|bulletins?|fiches?|retards?|pannes?|pertes?|interruptions?|livraisons?",
);
const LABEL = word(
  "competences?|connaissances?|savoir|savoirs|faire|technologies|technos?|technical|techniques?|informatiques?|langues?|languages?|langages?|frameworks?|sgbd|sgbdr|os|cloud|devops|bureautique|methodes?|normes?|skills?|knowledge|proficien\\w+|skilled|fluent|familiar|familier\\w*|aise|aisance|cours|ateliers?|sessions?|pret|prete|niveau|level|notes?|atouts?|domaines?|expertises?|profil|maitrise|certifications?|certificats?|formation|licence|master|mastere|bts|dut|but|titre|diplome|mots|cles|offre|lien|annonce",
);
/** Des tâches autour d'un sujet : elles montrent ce qu'elles font, pas ce dont elles parlent (« facturation d'un site »). */
const OFFICE =
  /^(?:particip|coordin|organis|planif|tenue?$|tenir$|saisi|accueil|vend(?:re|u|ais|s)?$|vente|conseil$|encaiss|negoci|prospect|factur|repon|recept|recherch|cherch|command|achat|achet)/;
const USE =
    /^(?:re)?(?:utilis|use|usage|lanc|execut|test|install|configur|exploit|consult|heberg|consomm|support|deplo)/,
  MADE = /^(?:cod|ecrit|developp|programm|realis|built|written|made|concu|fait)/;
/** Regarder le travail d'un autre. */
const OVERSEE =
  /^(?:suiv|control|supervis|surveill|pilot|audit|valid|verifi|coordin|coordonn|recett|review|monitor|oversaw|oversee)/;
/** Métiers : au candidat en tête de ligne, à un autre partout ailleurs. */
const TITLE =
  /^(?:(?:develop|programm|administrat|format|test|integrat|concept|exploitat|audit|instruct|coordinat|coordonnat|supervis|operat|preparat|vend|cod|automatic|anim|encadr|enseign|redact|control|aut)(?:p?eurs?|p?euses?|rices?|ants?|antes?|iens?|iennes?)|analystes?|analysts?|ingenieure?s?|consultante?s?|technicien(?:ne)?s?|technicians?|architecte?s?|gestionnaires?|pilotes?|referente?s?|leads?|tech|responsables?|chargee?s?|experte?s?|specialistes?|specialists?|assistante?s?|stagiaires?|alternante?s?|apprentie?s?|freelances?|independante?s?|engineers?|scientists?|developers?|testers?|trainers?|teachers?|dba|admins?|devops|qa|chefs?|cheffes?|managers?|membres?|members?|conseill(?:er|ere)s?|commercia(?:l|le|ux)|comptables?|receptionnistes?|gouvernante?s?|magasinie?re?s?|agents?|employee?s?|secretaires?|auxiliaires?|garante?s?)$/;
const PERSON =
  /^(?!(?:serv|ordinat|mot|compt|conten|sect|val|err|indicat|capt|connect|process|navigat|plusi|meill|heur|haut|valeur|coul|local|curs|ingenierie)\w*)(?:collegues?|homologues?|mentors?|pairs?|autres|confreres?|binomes?|(?:co)?equip(?:es?|iere?s?)|managers?|chefs?|cheffes?|patrons?|associee?s?|amie?s?|freres?|soeurs?|conjointe?s?|personnes?|gens|tiers|candidate?s?|professeurs?|profs?|etudiante?s?|tut(?:eur|rice)s?|clients?|clientes?|teams?|squads?|cellules?|poles?|dsi|esn|ssii|sieges?|filiales?|editeurs?|vendors?|suppliers?|contractors?|partners?|partenaires?|fournisseurs?|prestataires?|customers?|colleagues?|coworkers?|directions?|eleves?|enfants?|adultes?|jeunes|gars|profils?|patients?|usagers?|intervenants?|participants?|adherents?|residents?|(?:presta|manda|no|secre|volon)taires?|(?:parte|gestion|fonction|action|sta)n?aires?|stagiaires?|\w{3,}(?:eurs?|euses?|rices?|istes?|iciens?|iciennes?|ards?))$/;
const EMPLOYER =
  /^(?:entreprises?|societes?|banques?|groupes?|agences?|cabinets?|hotels?|ecoles?|universites?|laboratoires?|start|startups?|compan(?:y|ies)|departements?|offshore|communautes?|mairies?|hopita(?:l|ux)|associations?|ministeres?)$/;
/** Une forme verbale ou un participe que rien ne rattache au candidat : « étant réservé », « appartenait », « hérités ». */
const ACTS = /(?:é|ée|és|ées|ant|ait|aient|èrent)$/iu;
const STOP = /[,():|;•[\]–—]|\s-+\s|^\s*-/;

const kindOf = (w) => {
  const t = w.text;
  if (w.skill) return "skill";
  if (I.test(t)) return "i";
  if (MY.test(t)) return "my";
  if (AND.test(t)) return "and";
  if (BY.test(t)) return "by";
  if (OF.test(t)) return "of";
  if (FOR.test(t)) return "for";
  if (FILL.test(t)) return "fill";
  if (TITLE.test(t)) return "title";
  // Au singulier, « développement » ou « traitement » est un travail ; au pluriel, un objet.
  if (/(?:ment|tion|age)$/.test(t) && (TEACH.test(t) || DOING.test(t))) return TEACH.test(t) ? "teach" : "doing";
  if (/(?:ions|ments|ages)$/.test(t) && DOING.test(t)) return "thing";
  if (OFFICE.test(t) && !THING.test(t)) return "office";
  if (THING.test(t)) return "thing";
  if (LABEL.test(t)) return "label";
  if (TEACH.test(t)) return "teach";
  if (DOING.test(t) && !/(?:eurs?|rices?|euses?)$/.test(t)) return "doing";
  if (EMPLOYER.test(t)) return "employer";
  return PERSON.test(t) ? "person" : "other";
};
const DOES = ["doing", "teach"],
  KNOWN = ["doing", "teach", "thing", "label", "skill"];

/**
 * Lit une phrase une fois. `words` : ses mots ({ text, from, to, skill }), `gap(i)` : ce qui sépare le mot i du suivant,
 * `raw(i)` : le mot avec ses accents. Rend `shown(i, last)` : le mot i, où commence un savoir, est-il montré au candidat ?
 */
export function reader(words, gap, raw) {
  const kinds = words.map(kindOf),
    begin = [];
  // « fichiers clients », « portail fournisseurs » : le nom d'un groupe y qualifie l'objet.
  kinds.forEach((k, i) => {
    if (
      k === "person" &&
      i &&
      /^(?:thing|skill)$/.test(kinds[i - 1]) &&
      /^(?:clients?|clientes|fournisseurs|partenaires|editeurs)$/.test(words[i].text) &&
      !STOP.test(gap(i - 1))
    )
      kinds[i] = "thing";
  });
  kinds.forEach((k, i) => {
    const t = words[i].text,
      next = (n) => words[i + n]?.text ?? "";
    // « mise en place », « remise à jour » : une seule action.
    if (/^(?:re)?mise?s?$/.test(t) && /^(?:en|a)$/.test(next(1)) && i + 2 < words.length)
      kinds[i + 1] = kinds[i + 2] = "fill";
    if (/^prise?s?$/.test(t) && next(1) === "en" && /^(?:main|charge)$/.test(next(2)))
      kinds[i + 1] = kinds[i + 2] = "fill";
    // « un livre Python » n'est pas « livré », ni « port de charges » une personne chargée de quelque chose.
    if (/^(?:livres?|charges?)$/i.test(raw(i))) kinds[i] = "other";
    // « objectifs commerciaux », « portail agents ».
    if (k === "title" && /^commercia/.test(t) && i && kinds[i - 1] === "thing") kinds[i] = "fill";
    // « je pilote », « j'assiste » : un verbe, pas un métier.
    if (k === "title" && i && kinds[i - 1] === "i") kinds[i] = "doing";
    // « on m'a confié », « il m'a demandé » : le travail est à lui.
    if (t === "m" && /^(?:a|ont|avait|avaient)$/.test(next(1)) && /^(?:confi|demand|charg)/.test(next(2)))
      kinds[i] = "i";
  });
  const known = new Map();
  let from = 0;
  words.forEach((w, i) => {
    begin.push(from);
    if (i + 1 < words.length && STOP.test(gap(i))) from = i + 1;
  });
  const ends = begin.map(() => 0);
  for (let i = words.length - 1; i >= 0; i--)
    ends[i] = i + 1 < words.length && begin[i + 1] === begin[i] ? ends[i + 1] : i;
  /** Une ligne de CV tient en quelques dizaines de mots : au-delà, rien n'est affirmé, et la lecture reste courte. */
  const FAR = 80,
    endOf = (i) => Math.min(ends[i], i + FAR);
  const is = (i, ...list) => list.includes(kinds[i]);
  const people = (a, b) => {
    for (let k = a; k <= b; k++) if (is(k, "person", "title", "employer")) return true;
    return false;
  };
  /** Un mot inconnu, sauf un nom propre et sauf celui qui précise un objet (« application météo »). */
  const strange = (a, b) => {
    for (let k = a; k <= b; k++)
      if (is(k, "other") && !/^\p{Lu}/u.test(raw(k)) && !is(k - 1, "thing", "skill")) return true;
    return false;
  };
  const backOver = (i, low, ...list) => {
    while (i > low && is(i, ...list)) i--;
    return i;
  };
  /** Du travail (h) au savoir (i) : qui gouverne ce savoir ? */
  const path = (h, i) => {
    let p = backOver(i - 1, h, "fill", "and", "my");
    // « sous Sage et Excel » : un nom propre dans une énumération d'outils.
    while (p > h + 1 && is(p, "other") && is(p + 1, "and") && /^\p{Lu}/u.test(raw(p)))
      p = backOver(p - 1, h, "fill", "and");
    if (p <= h) return true;
    // « Analyse de risques et cybersécurité » : le savoir est un membre à part entière.
    if (is(p, "other") && is(backOver(i - 1, h, "fill"), "and")) return !people(h + 1, p);
    const someone = people(h + 1, p);
    // « remplacé les macros du prestataire par du Python »
    if (is(h, ...DOES))
      for (let k = p; k > h; k--)
        if (words[k].text === "par") {
          if (!people(k, p) && !strange(k + 1, p - 1)) return true;
          break;
        }
    // « J'ai utilisé un logiciel codé en Python » : se servir d'un outil ne dit rien du langage dont il est fait.
    if (is(p, "by") && USE.test(words[h].text) && MADE.test(words[p - 1].text) && p - 1 > h) return false;
    if (is(p, "by")) return !someone || is(h, "teach");
    if (is(p, "of", "for")) {
      let q = backOver(p, h, "fill", "of", "for", "my");
      // « des interfaces Angular reliées à une API » : ce mot précise l'objet qui le précède.
      if (is(q, "other") && q > h + 1 && is(q - 1, "thing", "skill")) q--;
      if (q <= h) return true;
      if (is(q, "person", "title", "employer")) return is(h, "teach");
      // « Passage de Bash à Python » : un nom propre, souvent un autre outil.
      if (is(q, "other") && /^\p{Lu}/u.test(raw(q)) && is(h, ...DOES)) return !someone;
      return !someone && !is(h, "office") && is(q, ...KNOWN) && (is(h, "teach") || !strange(h + 1, q - 1));
    }
    // « Vente de formations Python », « salle pour l'atelier Python » : le savoir est celui du cours.
    if (/^(?:formations|trainings|courses?|cours|ateliers?|sessions?)$/.test(words[p].text)) return is(h, "teach");
    // « Facturation des développements Python » : autour du sujet ; « participation au développement Python » : dedans.
    if (is(h, "office") || (is(h, "skill") && OFFICE.test(words[h].text))) return !someone && is(p, ...DOES, "skill");
    // Un mot inconnu entre les deux peut tout changer : « correction orthographique d'une notice Python ».
    if (is(p, ...KNOWN)) return !someone && (is(h, "teach") || !strange(h + 1, p - 1));
    if (is(p, "person")) {
      // « Développeur dans l'équipe Python », « membre de l'équipe Python ».
      return (
        is(h, "title") && /^(?:equipes?|teams?|squads?|poles?|cellules?)$/.test(words[p].text) && !people(h + 1, p - 1)
      );
    }
    if (!is(p, "other") || someone) return false;
    // « application météo Python », « application de paie Python » ; jamais « rédaction d'un manuel Python ».
    const r = backOver(p - 1, h, "fill");
    // « Le poste demandait Python tous les jours ».
    if (
      r <= h &&
      /^(?:poste|mission|stage|role)$/.test(words[h].text) &&
      words.some((w) => /^(?:jours|quotidien\w*|daily)$/.test(w.text))
    )
      return true;
    if (r <= h || is(r, ...KNOWN)) return !ACTS.test(raw(p)) && (is(r, "thing", "skill") || !is(p - 1, "fill"));
    return is(r, "of") && is(backOver(r, h - 1, "of", "fill"), "thing");
  };
  /**
   * Ce qui suit le savoir le rend à un autre : « écrit en Python par Sopra », « suivi des travaux Python du prestataire ».
   * Entretenir les scripts d'un client reste un travail ; les contrôler ou les suivre ne prouve pas qu'on sait les écrire.
   */
  const returned = (a, last) => {
    // « J'ai repris les scripts Python laissés par un prestataire » : depuis, c'est lui.
    if (
      words
        .slice(a, last)
        .some((w) =>
          /^(?:repris|reprise|reprend|refait|refon|corrig|mainten|maintien|ameliore|reecri|migr)/.test(w.text),
        )
    )
      return false;
    const end = endOf(last),
      watching = words.slice(a, last).some((w) => OVERSEE.test(w.text));
    for (let k = last + 1; k < end; k++) {
      let who = k + 1;
      while (who < end && is(who, "fill")) who++;
      const named = is(who, "person", "employer", "title") || (is(who, "other") && /^\p{Lu}/u.test(raw(who)));
      if (/^(?:par|by)$/.test(words[k].text) && named) {
        const v = backOver(k - 1, a, "skill", "by", "of", "fill", "thing");
        if (!NOT_AUTHOR.test(words[v].text)) return true;
      }
      if (watching && k === last + 1 && /^(?:du|de|des|d)$/.test(words[k].text) && named) return true;
    }
    return false;
  };
  /** Une liste ou un objet ne prouve rien si la suite l'attribue à quelqu'un, ou lui fait faire autre chose. */
  const free = (last) => {
    const i = last + 1,
      // « Encadrement d'équipe de quatre personnes », « accueil des clients » : ce savoir porte sur ces personnes.
      about = [TEACH, OFFICE, DOING].some((r) => r.test(words[firstOf(last)].text));
    let end = endOf(last);
    const next = end + 1 < words.length ? endOf(end + 1) : end;
    // « Python : domaine de Karim », « Python, spécialité de ma collègue » : la suite dit à qui.
    if (
      next > end &&
      (/[:(]/.test(gap(end)) ||
        (/,/.test(gap(end)) &&
          is(end + 1, "other", "label") &&
          !words.slice(end + 1, next + 1).some((w) => w.skill || /\d/.test(w.text))))
    )
      end = next;
    for (let k = i; k <= end; k++) {
      if (is(k, "i", "my") && !is(k + 1, "person", "employer", "title")) return true;
      // « Python (Sofiane), SQL (moi) » : la parenthèse dit qui.
      if (
        is(k, "other") &&
        k === i &&
        k === end &&
        words.some((w, n) => w.text === "moi" && begin[n] === n && ends[n] === n)
      )
        return false;
      if (!about && is(k, "person", "title", "employer")) {
        // Pour qui, vers qui, relu ou validé par qui : ces personnes ne sont pas l'auteur.
        let led = false;
        for (let p = i; p < k && !led; p++)
          led = /^(?:pour|for|vers|chez|aupres|avec|with|par|by|a|au|aux|to)$/.test(words[p].text);
        if (!led) return false;
      }
      if (is(k, "other") && ACTS.test(raw(k))) return false;
      // « Python et Java : domaine de Karim ».
      if (k > i && is(k, "other") && /^\p{Lu}/u.test(raw(k)) && /^(?:de|d|a)$/.test(words[k - 1].text)) return false;
    }
    return true;
  };
  /** « j'ai écrit », « mes scripts », « par mes soins » : la voix du candidat, avec un travail ou un savoir. */
  const voice = (a, i, last) => {
    let spoke = false;
    for (let s = i - 1; s >= a && !spoke; s--) {
      if (!is(s, "i", "my") || (is(s, "my") && is(s + 1, "person", "employer", "title"))) continue;
      const link = s > a + 1 ? words[s - 2].text : "";
      if (
        s > a &&
        RELATIVE.test(words[s - 1].text) &&
        !/^(?:pendant|alors|tandis|parce|lors|puis|afin|ainsi|et|mais)$/.test(link) &&
        people(a, s - 1)
      )
        return false;
      spoke = true;
      let met = false;
      // « moi SQL », « j'étais sur SQL », « mon SQL ».
      if (
        backOver(i - 1, s, "fill") === s ||
        (words[s].text === "moi" && backOver(i - 1, s, "fill", "of", "by") === s) ||
        (is(backOver(i - 1, s, "fill"), "of", "by") && backOver(i - 1, s, "fill", "of", "by") === s + 1)
      )
        return true;
      for (let h = s + 1; h < i; h++) {
        if (is(h, "title") && /^(?:suis|am|m|etais|was|sommes|reste)$/.test(words[backOver(h - 1, s, "fill")].text))
          return path(h, i);
        // Le premier mot connu, puis un travail relié par « et », « à » ou « de » ; pas « un logiciel codé en Python ».
        if (!is(h, ...KNOWN, "office") || (met && !(is(h, ...DOES) && is(h - 1, "and", "of")))) continue;
        met = true;
        if (path(h, i)) return true;
      }
    }
    // « Outil Python que j'ai conçu », « Python : mon langage principal », « SQL géré par moi ».
    const end = endOf(last);
    for (let s = last + 1; s <= end; s++)
      if (is(s, "i", "my") && !is(s + 1, "person", "employer", "title"))
        for (let h = s; h <= end; h++) {
          if (is(h, "skill")) break;
          if (is(h, ...DOES, "thing", "label") || /^(?:soins|charge|moi)$/.test(words[h].text)) return true;
        }
    return spoke ? false : null;
  };
  let depth = 0;
  const shown = (i, last = i) => {
    if (known.has(i)) return known.get(i);
    if (depth > 100) return false;
    known.set(i, false);
    depth++;
    if (i - begin[i] > FAR) return false;
    const a = begin[i],
      said = voice(a, i, last),
      answer = (said ?? alone(a, i, last)) && !returned(a, last);
    known.set(i, answer);
    depth--;
    return answer;
  };
  /** « Fournisseur Alteo : … » ; pas « Chez un éditeur : … », ni « Équipe de 4 développeurs : … ». */
  const foreign = (a, b) => {
    let k = a;
    while (k < b && is(k, "fill")) k++;
    if (is(k, "by", "of", "for", "i", "my") || /^(?:pas|non|not)$/.test(words[k].text)) return false;
    if (!kinds.slice(a, b + 1).includes("person")) return false;
    if (is(k, "title", "employer")) return false;
    return !words
      .slice(a, b + 1)
      .some((w) => /^(?:\d+|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|two|three|four|five)$/.test(w.text));
  };
  /** Mots placés après un tel titre. */
  let after = null;
  const tainted = () => {
    if (after) return after;
    let under = false;
    after = words.map((_, i) => {
      if (i && !under && begin[i] === i && /:/.test(gap(i - 1))) under = foreign(begin[i - 1], i - 1);
      return under;
    });
    return after;
  };
  /** Sans « je » : la ligne vaut par son premier mot. */
  const alone = (a, i, last) => {
    // « Fournisseur Alteo : Python », « Équipe data : Python, SQL ».
    if (tainted()[a]) return false;
    let h = a;
    const article = /^(?:l|la|le|les|une?|ce|cet|cette|ces|des|the)$/.test(words[a].text);
    while (h < i && is(h, "fill", "and")) h++;
    // Un nom ou un lieu en capitales avant le métier : « Camille Test Développeur Python ».
    let t = h;
    while (t < i && is(t, "other") && /^\p{Lu}/u.test(raw(t))) t++;
    if (t > h && (t === i || (is(t, "title", ...DOES, "skill") && /^\p{Lu}/u.test(raw(t))))) h = t;
    // « Encadrement de deux stagiaires et développement Python » : le dernier travail nommé.
    for (let k = i - 1; k > h; k--)
      if (
        is(k, ...DOES, "title", "thing") &&
        is(backOver(k - 1, h, "fill"), "and") &&
        !(is(k, "thing") && !is(h, ...DOES))
      ) {
        h = k;
        break;
      }
    const before = a > 0 ? a - 1 : -1,
      comma = before >= 0 && /,/.test(gap(before));
    const previous = () => {
      // Dans une même énumération, ce qui précède a déjà été jugé.
      for (let k = before; k >= 0 && begin[k] === begin[before]; k--) if (is(k, "skill")) return shown(firstOf(k));
      return null;
    };
    if (h >= i || is(h, "skill", "thing", "label")) {
      if (article && h < i && !is(h, "label") && !/^projets?$/.test(words[h].text)) return false;
      const bare = backOver(endOf(last), last, "skill", "and") === last;
      if (h >= i && bare && comma && previous() === false) return false;
      return (h >= i || path(h, i)) && free(last);
    }
    if (is(h, ...DOES, "office")) return path(h, i);
    // « Prestataire Python pour une société » : son statut, en tête de ligne.
    if (h === a && a === 0 && /^prestataire$/.test(words[h].text) && is(last + 1, "for")) return path(h, i);
    if (is(h, "title")) {
      // « Remplacement d'un collègue, spécialiste Python » : le métier est celui de la personne d'avant.
      if (article || (comma && people(Math.max(begin[before], before - 3), before))) return false;
      // « Alternant développeur Python » : deux métiers qui se suivent sont le même.
      while (h + 1 < i && is(h + 1, "title") && !/s$/.test(words[h + 1].text)) h++;
      return path(h, i);
    }
    if (is(h, "by", "of", "for")) {
      for (let k = h + 1; k < i; k++) if (is(k, ...DOES, "title", "label")) return path(k, i);
      // « Cinq ans de SQL », « En Python depuis 2019 ».
      const years = words.slice(a, h).some((w) => /^(?:ans?|annees?|mois|years?|months?)$/.test(w.text));
      if (years || before < 0 || !comma) return backOver(i - 1, h, "fill", "and", "skill") <= h && free(last);
      const judged = previous();
      if (judged !== null) return judged;
      // « Automatisation des relevés, en Python » : la suite de ce qui précède.
      let k = begin[before];
      while (k < before && is(k, "fill")) k++;
      return is(k, ...DOES, "title", "thing", "i", "my") && !people(h, i - 1);
    }
    // « Projet personnel : jeu d'échecs en Python ».
    const under =
      a > 0 && /:/.test(gap(a - 1)) && /^(?:projets?|projects?|realisations?)$/.test(words[begin[a - 1]].text);
    if (under && is(backOver(i - 1, h, "fill"), "by")) return path(h, i);
    // « Prédiction en Python », « rapprochements avec Excel » : une action faite avec cet outil.
    return (
      /(?:tion|sion|ment|age|ure|ance)s?$/.test(words[h].text) && is(backOver(i - 1, h, "fill"), "by") && path(h, i)
    );
  };
  const firstOf = (k) => {
    while (k > 0 && is(k - 1, "skill") && words[k - 1].span === words[k].span) k--;
    return k;
  };
  return shown;
}
