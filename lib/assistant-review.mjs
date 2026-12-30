// Relecture de ce qu'écrit un modèle, phrase par phrase, avant de l'afficher ou de le dire.
// Une liste de mensonges connus ne prouve rien : il en existe toujours un autre. La règle est donc inverse. Le modèle ne
// donne aucun fait : l'application les écrit elle-même, à partir de ses données. Une phrase du modèle ne passe que si sa
// forme montre qu'elle n'affirme rien sur le candidat, son dossier ou l'équipe : question, conseil, proposition d'aide,
// soutien, généralité. Tout le reste est retiré, y compris ce qui est juste. Et ce qui passe est présenté comme un avis.
import { extractSkills } from "../public/core.mjs";

const A = "(?<!\\p{L})",
  Z = "(?!\\p{L})";
const words = (list) => A + "(?:" + list + ")" + Z;
const rx = (...sources) => new RegExp(sources.join("|"), "iu");

/* ---------- Nombres ---------- */
const COUNTED =
  /(\d[\d\s]*|\p{L}+)\s+(?:nouvelles?\s+|autres?\s+)?(offres?|annonces?|candidatures?|dossiers?|entretiens?|réponses?|brouillons?|cv|messages?|mails?|agents?|recruteurs?|entreprises?|publications?|relances?|euros?|€)/giu;
/** Un nombre écrit en chiffres doit être connu, sauf une durée ou une longueur conseillée : « 20 minutes », « 2 pages ». */
const LOOSE =
  /(?<![\d.,])(\d+(?:\s\d{3})*)(?!\d)(?!\s*(?:minutes?|min|secondes?|heures?|jours?|semaines?|mois|lignes?|mots?|pages?|phrases?|points?|exemples?|questions?|fois|paragraphes?)(?!\p{L}))/giu;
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
/**
 * Nombres présents dans les faits transmis, la question ou l'échange récent. Une heure ou une date n'en fait pas partie :
 * « 01:57 » ne prouve pas « 57 offres ».
 */
export const numbersIn = (...texts) =>
  new Set(texts.flatMap((t) => (String(t).replace(CLOCK, " ").match(/\d+/g) ?? []).map(Number)));
const stem = (word) =>
  word
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/(?:es|s|x|e)$/, "");
/** Mots que le candidat a lui-même employés, ou que portent les faits : le modèle peut les reprendre, pas en introduire. */
export const wordsIn = (...texts) => new Set(texts.flatMap((t) => (String(t).match(/\p{L}{2,}/gu) ?? []).map(stem)));

/* ---------- Ce qui interdit une phrase, quelle que soit sa forme ---------- */
const PARTICIPLE = /(?<!\p{L})\p{L}{2,}(?:é|ée|és|ées)(?!\p{L})/giu;
// Des noms et des qualités en « é » : ils ne racontent rien.
const STILL =
  /^(?:idée|année|journée|matinée|soirée|entrée|durée|clé|santé|marché|café|côté|société|qualité|priorité|activité|disponibilité|capacité|difficulté|facilité|nouveauté|réalité|vérité|volonté|personnalité|opportunité|responsabilité|sincérité|curiosité|honnêteté|simplicité|liberté|sécurité|métier|musée|lycée|degré|gré|moitié|variété|spécialité|possibilité|efficacité|mobilité|égalité|motivé|qualifié|adapté|ciblé|soigné|chiffré|détaillé|expérimenté|structuré|aéré|posé|reposé|préparé|démotivé|découragé|fatigué|stressé|angoissé|épuisé|dévalorisé|intéressé|passionné|organisé|léché|bâclé|varié|privé|serré|précipité|mesuré|obligé|approprié|personnalisé|employé|salarié|associé|diplômé|résumé|passé|énoncé|procédé|toute faite)e?s?$/i;
/** Un événement daté : hier, lundi, à l'instant. Un conseil peut dire « demain », pas « ton entretien de demain ». */
const DATED = rx(
  words(
    "hier|avant-hier|tantôt|récemment|dernièrement|(?:ce|cette) (?:matin|nuit|semaine|après-midi)|tout à l['’]heure|la semaine (?:dernière|prochaine)|à l['’]instant|en ce moment|actuellement|d['’]ores et déjà|dans la journée|ça y est",
  ),
  words("d['’]|de|du|le|ce|avant|dès") +
    "\\s?" +
    words("lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|demain|aujourd['’]hui|ce soir"),
  words("lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche"),
  A + "à \\d{1,2} ?h",
);
/**
 * Ce que « le », « ton » ou « cette » peut désigner sans rien apprendre au candidat : ses propres documents, sa façon de
 * faire, une notion générale. Tout autre nom (« l'entretien », « la réponse », « ton contrat ») suppose un événement :
 * le modèle n'en parle que si le candidat ou les faits l'ont nommé avant lui.
 */
const NATURAL = new Set(
  "cv lettre parcours profil experience competence projet recherche metier motivation niveau temps telephone voix ton style accroche introduction conclusion titre annonce phrase paragraphe page mot exemple force qualite defaut faiblesse point journee semaine soir matin nuit week fin debut suite reste pause plan objectif confiance stress souffle proche ami famille langue anglais francais teletravail salaire ville trajet lecteur texte forme fond orthographe grammaire ponctuation structure ordre premier premiere dernier derniere second seconde temps moment instant heure minute jour mois annee fois facon maniere methode idee avis question sujet probleme solution raison cause effet envie besoin gout humeur courage patience effort energie rythme habitude routine meilleur mieux plus moins simple essentiel important ideal principal cle but verite realite vie monde gens monde marche travail emploi secteur domaine formation diplome etude ecole certification outil logiciel technique vocabulaire jargon detail chiffre resultat liste tableau colonne ligne espace marge police couleur photo mise tete corps regard sourire posture tenue silence ecoute parole discours histoire presentation reponse_type curiosite honnetete sincerite franchise clarte concision simplicite personne candidat candidature equipe_ideale droite gauche haut bas cote milieu centre fait passe avenir present futur contraire hasard chance peur doute honte colere fatigue sommeil sport cafe marche air calme bruit maison bureau ordinateur ecran clavier papier carnet stylo memoire preference reglage application jobpilot assistant modele maximum minimum information oral ecrit format version delai periode essai lendemain internet fierte difference importance confort interlocuteur_type trou blague rire plaisir devoir travers erreur faute repetition virgule majuscule signature_mail adresse nom prenom age objet lien site ecole stage alternance freelance cdi cdd preavis horaire transport budget loyer conge vacances retraite reconversion bilan carriere promotion hierarchie collectif ambiance culture valeur client utilisateur base donnee code script serveur reseau systeme donnee test_technique exercice jeu simulation repetition role public auditoire correcteur logique ensemble bon_sens approche angle axe theme fil conducteur preuve chose reflexe defi conversation echange discussion message_type compte_rendu bilan etape piste option choix decision priorite tache responsabilite role mission quotidien contexte situation action star".split(
    " ",
  ),
);
const QUALIFIER =
  "(?:petite?s?|grande?s?|bonne?s?|bons?|meilleure?s?|vraie?s?|même|seule?s?|propres?|premier|première|dernier|dernière|autre|plus|moins|très|simple|courte?|longue?|belle|beau|prochaine?)";
// « l'envoyer », « le demande » : ici « le » remplace un nom, il n'en introduit pas.
const SEVERAL =
  /(?<!\p{L})(?:les|ces|tes)\s+(réponses|retours|messages|mails|propositions|entretiens|convocations|refus|appels|contrats|nouvelles)(?!\p{L})/giu;
const VERBISH =
  /^(?:dire|faire|refaire|relire|lire|écrire|réécrire|envoyer|montrer|garder|savoir|voir|revoir|mettre|reprendre|prendre|laisser|demander|vérifier|corriger|préciser|expliquer|adapter|raccourcir|tester|noter|dépasser|répéter|simplifier|travailler|commencer|terminer|finir|supprimer|enlever|retirer|ajouter|placer|citer|dis|dit|sais|fais|vois|montre|rends?|garantir|promettre|certifier|demande|permet|mérite|souhaites?|veux|peux)$/i;
const POINTED = new RegExp(
  "(?<![\\p{L}-])(?<!(?:un|le|ce|même|bon|quel) (?=ton))(?:(?:le|la|ton|ta|tes|ce|cet|cette|ces|son|sa|ses|du|au|aux|votre|vos|notre|nos)\\s+|l['’])(?:" +
    QUALIFIER +
    "\\s+)*(?!(?:que|qui|dont|est|serait|de|d|qu)(?!\\p{L}))(\\p{L}+)",
  "giu",
);
/** « Ils », « leur », « chez eux » : des gens dont personne n'a parlé. */
const THEM = rx(
  words("ils|elles|leurs?|eux|elle|celui|celle|ceux"),
  words("son|sa|ses") + "\\s",
  words("il") + "\\s+" + words("t['’]?|te|a|va|veut|vient|attend"),
);
/** Une promesse déguisée en conseil : « tu devrais recevoir un appel », « on devrait te rappeler ». */
const PROMISE = rx(
  words("tu (?:vas|devrais|verras|pourrais|peux)|on (?:va|devrait|pourrait|peut)|il (?:devrait|va)|ça (?:devrait|va)") +
    "[^,;:.]{0,40}?" +
    words(
      "recevoir|obtenir|décrocher|rappeler|recontacter|contacter|embaucher|convoquer|recruter|être (?:pris|prise|rappelée?|retenue?|embauchée?|reçue?)|arrêter de (?:chercher|postuler)",
    ),
  words("te|t['’]") + "\\s?" + words("rappeler|recontacter|embaucher|recruter|recevoir|convoquer"),
  words("accepte|signe|signer|démissionne|démissionner"),
);
/** « Les deux propositions » : un nombre précis de choses que personne n'a citées. */
const COUNT_OF = new RegExp(
  "(?<!\\p{L})(?:les|ces|tes|mes|nos)\\s+(?:\\d+|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|douze|vingt)\\s+(\\p{L}+)",
  "giu",
);
/** Un fait nouveau présenté comme acquis. */
const FRESH = rx(
  words(
    "(?:ton|ta|tes|votre)\\s+(?:nouveau|nouvelle|nouvel|futur|future|prochaine?)|premier (?:jour|salaire)|première (?:semaine|journée)",
  ),
);
/** Un nom propre inconnu : une entreprise, une personne, un outil que personne n'a cité. */
const NAMES = /(?<=[\p{L}\d,;:'’)»%]\s|\s['’«(]|['’])\p{Lu}[\p{L}\d&.-]+/gu;
const COMMON =
  /^(?:CV|JobPilot|Reporting|Hunter|Guetteur|LinkedIn|France|Travail|CDI|CDD|STAR|SQL|RH|PC|OK|Paris|Internet|I|Word|PDF|Excel)$/i;

const NATURAL_STEMS = new Set([...NATURAL].map(stem));

/* ---------- Les formes qui n'affirment rien ---------- */
const INF = "\\p{L}*(?:er|ir|re|oir)" + Z;
const FORBIDDEN =
  "envoyer|renvoyer|postuler|transmettre|déposer|expédier|transférer|poster|soumettre|inscrire|contacter|rappeler|appeler|supprimer|effacer|réserver|payer|signer|valider|accepter|refuser|négocier pour|écrire (?:au|à l['’]|à la|aux)|répondre (?:au|à l['’]|à la|aux)";
const LINK =
  "(?:(?:et|mais|alors|donc|puis|ensuite|enfin|d['’]abord|surtout|sinon|aussi|bon|bref|voilà|du coup|en tout cas|à mon avis|selon moi|pour moi|honnêtement|franchement|clairement|en général|souvent|parfois|de toute façon|par exemple|au pire|au mieux|oui|non|ok|d['’]accord|bien sûr|avec plaisir|courage|tranquille|respire|super|parfait|génial|déjà|là|après|si tu veux|si besoin|au besoin|peut-être|idéalement|concrètement|simplement|pas de souci|pas de panique|aucun problème|aucun souci),?\\s+)*";
const ADVISE =
  "commence|commençons|compte|comptons|prévois|prévoyons|continue|continuons|essaie|essaye|essayons|pense|prends|prenons|prépare|préparons|regarde|regardons|choisis|choisissons|garde|gardons|note|notons|demande|demandons|écris|écrivons|parle|parlons|montre|montrons|raconte|mets|mettons|évite|évitons|adapte|adaptons|relis(?:-toi)?|relisons|relance|vise|visons|cherche|compare|comparons|précise|précisons|explique|donne|donnons|ajoute|ajoutons|enlève|retire|supprime|coupe|raccourcis|allège|simplifie|structure|organise|utilise|utilisons|cite|décris|détaille|résume|reformule|reformulons|travaille|travaillons|entraîne-toi|repose-toi|respire|détends-toi|souffle|fais|faisons|va|allons|reviens|revenons|reprends|reprenons|avance|avançons|vérifie|vérifions|ouvre|lis|lisons|apprends|teste|testons|tente|tentons|ose|osons|sois|soyons|aie|reste|restons|dis|disons|imagine|imaginons|liste|listons|classe|classons|trie|trions|priorise|priorisons|fixe-toi|laisse|laissons|oublie|privilégie|privilégions|mise|misons|insiste|appuie-toi|accroche-toi|tiens|tiens-toi|tiens bon|profite|profites-en|suis|soigne|soignons|varie|varions|place|plaçons|pose|posons|réponds|remercie|présente-toi|présente|renseigne-toi|inspire-toi|concentre-toi|concentrons-nous|démarre|termine|terminons|finis|finissons|conclus|attends|patiente|écoute|rappelle-toi|souviens-toi|valorise|valorisons|illustre|chiffre|chiffrons|quantifie|personnalise|remplace|remplaçons|corrige|corrigeons|signale|mentionne|indique|propose|invite|n['’]hésite pas|ne t['’](?:inquiète|excuse|en fais|énerve|arrête|éparpille) pas|ne te (?:\\p{L}+) pas|ne \\p{L}+ (?:pas|rien|jamais)|n['’]\\p{L}+ (?:pas|rien|jamais)";
/** Chaque tête de proposition admise. `me` : ce que Reporting peut proposer ou dire de lui, sans prétendre avoir agi. */
const HEADS = {
  conseil: "(?:" + ADVISE + ")(?:-(?:moi|toi|le|la|les|en|y|nous))*" + Z,
  possible:
    "(?:tu (?:peux|pourrais|devrais|gagnerais à|as (?:tout )?intérêt à|as le droit de|n['’]as pas à|n['’]es pas obligée? de|vas y arriver|verras|sauras)|on (?:peut|pourrait|devrait|va pouvoir)|il (?:faut|faudrait|vaut mieux|vaudrait mieux|suffit de|suffirait de|s['’]agit de|est (?:utile|important|normal|possible|conseillé|préférable|inutile|humain) (?:de(?!\\p{L})|d['’](?=\\p{L})))|(?:mieux|autant) vaut|autant|ça (?:vaut|vaudrait) (?:le coup|la peine)|rien ne t['’](?:oblige|empêche))" +
    Z,
  aide:
    "je (?:peux|pourrais|vais) (?:te |t['’]|vous |le |la |les |y |en )*(?:aider|expliquer|proposer|détailler|écouter|donner|montrer|résumer|reformuler|poser|faire une simulation|relire|réfléchir|parler|dire|guider|accompagner|jouer|répondre|suggérer|préciser|réexpliquer|simplifier)" +
    Z,
  avis:
    "(?:je (?:te |t['’]|vous )?(?:conseille|recommande|suggère|propose|souhaite|comprends|entends|dirais|pense|crois|trouve|vois|sens|imagine|remercie|suis là|ne sais pas|ne peux pas|ne vois pas|n['’]en sais rien|préfère)|j['’](?:imagine|entends|aime|aimerais|ai une (?:idée|question|suggestion)|avoue))" +
    Z +
    "|je n(?:e |['’])(?:me |te |t['’]|le |la |l['’])*\\p{L}+ pas" +
    Z +
    "|je suis (?:là|content|contente|ravi|ravie|d['’]accord|désolée?|partante?|un programme|prête?)" +
    Z +
    "|(?:une?|autre|petit) (?:exemple|idée|piste|astuce|conseil|détail)" +
    Z,
  document:
    "(?:ton|ta|tes|cette|ce) (?:cv|lettre|profil|titre|accroche|texte|paragraphe|phrase|présentation)s? (?:gagnerai(?:t|ent)|mériterai(?:t|ent)|pourrai(?:t|ent)|devrai(?:t|ent)|peut|peuvent)" +
    Z,
  ensemble:
    "on (?:reprend|commence|regarde|avance|continue|travaille|prend le temps|fait le point|y va|s['’]y met|en parle|en reparle|souffle|respire|essaie|verra|s['’]arrête)" +
    Z +
    "(?! contact)",
  mieux:
    "(?:le (?:plus (?:simple|important|efficace|utile|sûr|dur)|mieux|principal|but|secret|piège)|l['’](?:idéal|important|essentiel|objectif|idée)|la (?:clé|règle|base|meilleure (?:façon|manière|approche))|un bon (?:réflexe|début|point de départ|moyen)|une bonne (?:idée|façon|manière|méthode|habitude)|mon conseil|ma suggestion),? (?:c['’]est|est|serait|consiste|reste)" +
    Z,
};
const HEAD = new RegExp("^" + LINK + "(?:" + Object.values(HEADS).join("|") + ")", "iu");
const NEVER = new RegExp(
  A +
    "(?:je|on|nous|j['’]|l['’]équipe) (?:te |t['’]|le |la |les |l['’]|leur |lui |y |en )*(?:vais|peux|pourrais|va|peut|pourrait|allons|pouvons)? ?(?:te |t['’]|le |la |les |l['’]|leur |lui |y |en )*(?:" +
    FORBIDDEN +
    ")",
  "iu",
);
/** Question : elle interroge le candidat, elle ne lui apprend rien. */
const ASK = new RegExp(
  "^" +
    LINK +
    "(?:(?:tu|t['’]|est-ce qu(?:e|['’])|qu['’]est-ce qu(?:e|i|['’])|quel(?:le)?s?|comment|pourquoi|où|combien|quand|qui|que|quoi|on|ça te|ça t['’]|envie|prête?|partante?|d['’]accord|ok|et toi|et sinon|besoin|une? (?:idée|question|préférence|exemple))" +
    Z +
    "|(?:de quoi|à quoi|sur quoi|avec qui|à qui|pour qui|dans quel(?:le)?s?|de quel(?:le)?s?|à quel(?:le)?s?|en quoi)" +
    Z +
    "|\\p{L}+-(?:tu|toi|on|vous|moi)" +
    Z +
    ")",
  "iu",
);
/** Une proposition commune, sans personne ni dossier précis : « les recruteurs lisent vite », « un CV court se lit mieux ». */
const GENERAL = new RegExp(
  "^" +
    LINK +
    "(?:(?:les|des|certaine?s|le(?= \\p{L}+ (?:se|permet|aide|dépend|sert|compte|n['’]est pas))|la(?= \\p{L}+ (?:se|permet|aide|dépend|sert|compte|n['’]est pas))|beaucoup de|beaucoup d['’]|la plupart des|peu de|quelques) \\p{L}+|(?:une?|chaque) (?:\\p{L}+ ){1,3}(?:(?:souvent|toujours|rarement|parfois|se|doit|peut|devrait|permet|sert|aide|suffit|reste|vaut|tient|commence|donne|montre|évite|gagne|demande)" +
    Z +
    "|n['’](?:est|a) pas))",
  "iu",
);
const YOURS = rx(words("tu|te|toi|ton|ta|tes|vous|votre|vos|moi|je|mon|ma|mes|nous|notre|on"), A + "(?:t|j|m)['’]");
const HELPER = rx(
  words(
    "ai|as|a|avons|avez|ont|est|es|sont|sommes|suis|était|étaient|sera|seront|aura|auront|va|vont|vient|viennent|veut|veulent|attend|attendent",
  ),
);
const SINGULAR_CASE = rx(
  words("le|la|ce|cet|cette|l['’]") + "\\s?" + words("candidature|dossier|poste|profil|cv|lettre|offre"),
  // « Une entreprise montre de l'intérêt » : laquelle ? « Un recruteur lit souvent vite » reste une généralité.
  "^(?!.*(?:souvent|toujours|rarement|parfois|en général|peut|doit|devrait)).*" +
    words("une?") +
    "\\s" +
    words(
      "recruteur|recruteuse|entreprise|société|cabinet|employeur|patron|directeur|directrice|manager|personne|boîte",
    ),
);
/** Soutien, politesse, humeur : chaque mot doit appartenir à cette petite liste. */
const SOFT = new Set(
  (
    "je tu te t me m on nous vous il ça ca c ce cela s se n ne pas plus et ou mais alors donc si très trop un une le la les l de d du des à au aux en y avec pour sur dans par sans que qu qui quoi où moi toi soi lui " +
    "est sont serait sera était va vont ira aller vas fait faire peut peux dépend dépendre reste arrive arrives comprends comprendre entends vois sais suis es ai as a dis " +
    "salut bonjour bonsoir coucou hello hey bienvenue merci plaisir prie rien souci problème panique accord ok oui non bien mal mieux sûr bravo super génial parfait top cool chouette nickel " +
    "courage normal dur difficile long longue frustrant frustrante décourageant décourageante épuisant fatigant pénible injuste humain légitime logique vrai possible important utile facile simple délicat stressant rassurant " +
    "bonne bon belle beau vraie grande petite jolie meilleure question idée remarque réflexion journée soirée nuit matinée chance route pause forme moral humeur envie peur doute stress fatigue temps moment jour jours semaine étape pas chose exercice sujet point " +
    "tout toute tous roule côté mon ma ton ta comme ainsi vraiment franchement juste encore toujours jamais aussi marche haha même déjà là ici ensemble tranquillement doucement calmement tranquille prends prend respire souffle écoute raison tort seul seule honte faute grave cherches cherche veux préfères préfère demandes sens passe passera viendra avoir être marre confiance dire faire monde défi"
  ).split(" "),
);
const NEWS = rx(
  words(
    "reçue?s?|parties?|partis?|prise?s?|admise?s?|obtenue?s?|retenue?s?|répondu|lue?s?|vue?s?|transmise?s?|soumise?s?|inscrite?s?|promise?s?|finie?s?|choisi(?:e|es)?|ouverte?s?|offerte?s?|décrochée?s?|fêter|fête|célébrer|félicitations?|réjouir|embauche|victoire|en poche|feu vert|dans la poche|bonnes? nouvelles?|c['’]est (?:bon|réglé|parti)|chose faite|mission accomplie|voilà",
  ),
  // « C'est fait », « a été fait » ; mais « ça fait envie » et « phrases toutes faites » ne racontent rien.
  words("est|été|ai|as|a|ont|avons|bien|déjà") + "\\s+" + words("faite?s?"),
  "^faite?s?" + Z,
);

const clean = (text) =>
  text
    .replace(/[*_`#>]+/g, " ")
    .replace(/\p{Extended_Pictographic}|\u200d|\ufe0f/gu, " ")
    .replace(/^[\s\-•–—\d.)]+/, "")
    // Tournures d'interrogation : elles ne coupent pas la question en deux.
    .replace(/(?<!\p{L})qu['’]est-ce (?:qui|que|qu['’])\s*/giu, "quoi ")
    .replace(/(?<!\p{L})est-ce (?:que\s|qu['’])\s*/giu, "")
    .replace(/\s+/g, " ")
    .trim();
const tokens = (text) => text.toLowerCase().match(/\p{L}+/gu) ?? [];
const soft = (text, name = "") => {
  const list = tokens(text);
  return list.length > 0 && list.every((w) => SOFT.has(w) || w === name) && !NEWS.test(text);
};
/** Une nouvelle racontée : « envoyé », « il a répondu ». L'infinitif passé et « une fois… » restent des conseils. */
const told = (text) => {
  const rest = text.replace(
    rx(
      words("après avoir|sans avoir|avoir|une fois|déjà bien|bien|mal|sois|soit|être|reste|restons|te sentir|te sens") +
        "[^,;.]{0,25}?" +
        "\\p{L}+(?:é|ée|és|ées)" +
        Z,
    ),
    " ",
  );
  return (rest.match(PARTICIPLE) ?? []).some((w) => !STILL.test(w)) || NEWS.test(rest);
};

/**
 * Découpe à chaque virgule, deux-points ou conjonction. Chaque morceau est jugé : une affirmation glissée après un
 * conseil (« respire, ton dossier est parti ») fait retirer toute la phrase.
 */
const CUT = new RegExp(
  "\\s*[,;:()–—]\\s*|\\s+(?=(?:et|mais|car|donc|puisque|parce qu(?:e|['’])|alors qu(?:e|['’])|maintenant qu(?:e|['’])|vu qu(?:e|['’])|comme|dont|qu(?:e|i|['’])|où|quand|lorsque|si|s['’]il)(?!\\p{L}))",
  "iu",
);
const SUBORDINATE =
  /^(?:si|s['’]il|quand|lorsque|avant|après|pour|sans|en|afin|au lieu|plutôt|selon|pendant)(?!\p{L})/iu;
const JOIN =
  /^(?:(?:et|mais|car|donc|puis|alors|que|qui|dont|où|comme|parce que|puisque)(?![\p{L}-])|qu['’]|parce qu['’])\s*/iu;
const MORE = /^(?:(?:te|t['’]|me|nous|vous|le|la|les|l['’]|en|y|de|d['’]|à)\s*)*\p{L}+(?:er|ir|re|oir)(?!\p{L})/iu,
  ACTS = new RegExp(A + "(?:" + FORBIDDEN + ")", "iu");
const IMAGINED = /(?<!\p{L})(?:imagine|imaginons|montre|prouve|explique|dis)(?!\p{L})/iu;
const CHOICE = /^(?:tu|t['’])(?!\p{L})/iu,
  VAGUE_END = rx(words("un|une|des|ce|quelqu['’]un|quelque chose") + "(?:\\s\\p{L}+){0,3}$");
/**
 * Un groupe de mots à la suite d'un conseil : « tes projets, ton rôle, un résultat concret ». Après un nom ne viennent
 * qu'une préposition ou un adjectif connu : tout autre mot est peut-être un verbe (« la relance part ce soir »).
 */
const DET =
    "(?:le|la|les|un|une|des|du|de|ton|ta|tes|ce|cet|cette|ces|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|quelques|plusieurs|chaque|tout|toute)",
  PREP =
    "(?:de|du|des|à|au|aux|en|pour|avec|sur|chez|dans|et|ou|par|sans|entre|comme|puis|ni|plutôt|surtout|même|très|plus|moins|voire)",
  ADJ =
    "(?:courte?s?|longue?s?|concr(?:et|ète)s?|simples?|claire?s?|précis|précises?|forte?s?|faibles?|bonne?s?|bons?|récente?s?|techniques?|professionnel(?:le)?s?|personnel(?:le)?s?|directe?s?|formel(?:le)?s?|naturel(?:le)?s?|honnêtes?|propres?|rapides?|petite?s?|grande?s?|chiffrée?s?|utiles?|maximum|minimum|vraie?s?|différente?s?|premi(?:er|ère)s?|derni(?:er|ère)s?|suivante?s?|ouverte?s?|\\p{L}+(?:é|ée|és|ées)|calmement|simplement|clairement|tranquillement|franchement|ensemble|ici|là|bien|mieux|aussi|encore|ensuite)";
const NOUN = "(?:(?:l|d)['’])?\\p{L}+";
const GROUP = new RegExp(
  "^(?:" +
    PREP +
    " )*(?:" +
    DET +
    " )*(?:" +
    ADJ +
    " )*" +
    NOUN +
    "(?: " +
    ADJ +
    ")*(?:(?: " +
    PREP +
    ")+(?: " +
    DET +
    ")*(?: " +
    ADJ +
    ")* " +
    NOUN +
    "(?: " +
    ADJ +
    ")*)*$",
  "iu",
);
const fragment = (text) =>
  GROUP.test(text) &&
  !HELPER.test(text) &&
  !rx(words("je|tu|il|elle|on|nous|vous|ça|cela|c['’]est|ceci"), A + "[jcn]['’]").test(text);

/**
 * Rend la raison du refus, ou null si la phrase peut être montrée comme un avis.
 * `known` : nombres des faits et de l'échange ; `said` : mots déjà employés par le candidat ou présents dans les faits ;
 * `name` : son prénom.
 */
export function unproven(text, context = {}) {
  for (const sentence of String(text).split(/(?<=[.!?…])\s+|\n+/)) {
    const reason = judge(sentence, context);
    if (reason) return reason;
  }
  return null;
}
/** Au-delà, ce n'est plus une phrase de conversation : elle n'est ni lue ni montrée. */
const LONGEST = 400;
function judge(sentence, { known = new Set(), said = new Set(), name: who = "" }) {
  const name = who.toLowerCase();
  if (sentence.length > LONGEST) return "fait";
  const text = clean(sentence);
  if (!/\p{L}/u.test(text)) return /\d/.test(text) ? "chiffre" : null;
  const counted = text.replace(CLOCK, " "),
    invented = (n) => n !== null && n > 1 && !known.has(n);
  const asks = /\?\s*$/.test(text),
    core = text.replace(/[.!?…\s]+$/u, "");
  const first = core.split(CUT)[0] ?? "",
    advice = HEAD.test(core) || new RegExp("^" + LINK + "(?:" + SUBORDINATE.source.slice(1) + ")", "iu").test(core);
  for (const [, digits] of counted.matchAll(COUNTED))
    if (invented(numberOf(digits)) && !(advice && !/\d/.test(digits))) return "chiffre";
  for (const [, digits] of counted.matchAll(LOOSE)) if (invented(numberOf(digits))) return "chiffre";
  for (const [, digits] of counted.matchAll(PERCENT)) if (invented(Number(digits))) return "chiffre";
  if (soft(core, name)) return null;
  if (NEVER.test(core)) return "acte";
  // Un référent introduit par le modèle, un nom propre inconnu ou un événement daté : la phrase raconte quelque chose.
  for (const [, noun] of core.matchAll(POINTED))
    if (!NATURAL_STEMS.has(stem(noun)) && !said.has(stem(noun)) && !VERBISH.test(noun)) return "fait";
  if (THEM.test(core) || FRESH.test(core) || PROMISE.test(core)) return "fait";
  for (const [, noun] of core.matchAll(COUNT_OF)) if (!said.has(stem(noun))) return "fait";
  for (const [, noun] of core.matchAll(SEVERAL)) if (!said.has(stem(noun)) && !GENERAL.test(core)) return "fait";
  for (const [name] of core.matchAll(NAMES))
    if (!COMMON.test(name) && !said.has(stem(name)) && !extractSkills(name).length) return "fait";
  if (DATED.test(core) && !(HEADS_ONLY.test(core) && !OF_DAY.test(core))) return "fait";
  let open = false,
    last = "";
  for (const [i, part] of core.split(CUT).entries()) {
    if (!part?.trim()) continue;
    const before = last;
    last = part;
    const joined = JOIN.test(part),
      own = part.replace(JOIN, "").trim();
    if (!own) continue;
    // « Un projet dont tu es fier », « ce que tu sais faire » : la personne choisira, rien n'est raconté.
    if (open && CHOICE.test(own) && VAGUE_END.test(before) && !NEWS.test(own)) continue;
    const subordinate = SUBORDINATE.test(own),
      head = HEAD.test(own),
      // « Tu savais que tu es pris ? » : la subordonnée affirme, même dans une question.
      question = asks && ASK.test(own) && (!joined || (!HELPER.test(own) && !told(own))),
      general =
        GENERAL.test(own) &&
        !YOURS.test(own) &&
        !HELPER.test(own.replace(/n['’](?:est|a) pas/iu, "")) &&
        !SINGULAR_CASE.test(own);
    if (soft(own, name)) {
      open ||= !joined;
      continue;
    }
    if (subordinate && !(/^(?:quand|lorsque)/iu.test(own) && told(own))) {
      open = true;
      continue;
    }
    // « Ce qui sert l'annonce », « et te poser des questions » : la suite du même conseil.
    if (open && /(?:^|\s)ce$/iu.test(before) && !HELPER.test(own) && !YOURS.test(own) && !told(own)) continue;
    if (open && MORE.test(own) && !told(own)) {
      if (/^(?:je|on|nous)(?!\p{L})/iu.test(first) && ACTS.test(own)) return "acte";
      continue;
    }
    // « Imagine que tu expliques ton métier » : une scène à jouer.
    if (open && IMAGINED.test(before) && CHOICE.test(own) && !told(own)) continue;
    if ((head || question || general) && !(told(own) && !(question && /^(?:\p{L}+-tu|tu|as-tu)/iu.test(own)))) {
      open = true;
      continue;
    }
    if (open && (i > 0 || first !== part) && fragment(own) && !told(own)) continue;
    return "fait";
  }
  return null;
}
const HEADS_ONLY = new RegExp("^" + LINK + "(?:" + HEADS.conseil + "|" + HEADS.possible + ")", "iu");
const OF_DAY = rx(
  words("de|du|d['’]") +
    "\\s?" +
    words("lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|demain|ce soir|ce matin|hier"),
  words("hier|avant-hier|ce matin|cette nuit|récemment|à l['’]instant|en ce moment|actuellement"),
);
