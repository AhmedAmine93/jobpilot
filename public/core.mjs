export const STATUSES = ["À étudier","À reprendre","À préparer","Candidature envoyée","Réponse reçue","Entretien","Offre reçue","Refus","Archivée"];
export const CATEGORIES = ["Support / SI","QA / Test / DevOps","Bases de données","Développement","Data / BI","Hôtellerie / restauration","Finance / gestion","Commerce / vente","Logistique / transport","RH / administration","Santé / social","Industrie / BTP","Autres métiers"];
export const normalize = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9+#]+/g," ").trim();
const dict = [
 ["Oracle",["oracle"]],["SQL",["sql","pl/sql","plsql"]],["PL/SQL",["pl/sql","plsql"]],["PostgreSQL",["postgresql","postgres"]],["MongoDB",["mongodb"]],["Redis",["redis"]],["Node.js",["node.js","nodejs","node js"]],["Express",["express"]],["JavaScript",["javascript"]],["TypeScript",["typescript"]],["Angular",["angular"]],["React",["react","reactjs"]],["Python",["python"]],["Java",["java"]],["C#",["c#",".net"]],["API REST",["api rest","apis rest","api","http","restful"]],["Postman",["postman"]],["Swagger",["swagger","openapi"]],["JWT",["jwt"]],["Jira",["jira"]],["ServiceNow",["servicenow"]],["ITSM / RUN",["itsm","run","mco","support applicatif","support n2","support n3","exploitation","production it","incidents","incident"]],["RCA",["rca","cause racine"]],["ITIL",["itil"]],["SLA / KPI",["sla","kpi"]],["Recette / tests",["recette","test","tests","qa","testeur","non regression","validation fonctionnelle"]],["Selenium",["selenium"]],["Cypress",["cypress"]],["Playwright",["playwright"]],["Docker",["docker"]],["Kubernetes",["kubernetes","k8s"]],["AWS",["aws"]],["Azure",["azure"]],["GCP",["gcp","google cloud"]],["Terraform",["terraform"]],["Ansible",["ansible"]],["Git / CI-CD",["git","gitlab","ci cd","ci/cd","devops"]],["Grafana",["grafana"]],["Prometheus",["prometheus"]],["Linux",["linux"]],["PM2",["pm2"]],["CloudWatch",["cloudwatch"]],["ETL / migration",["etl","migration","integration de donnees","reprise de donnees"]],["Qualité des données",["qualite des donnees","integrite","controle de coherence","rapprochement"]],["Reporting",["reporting","tableaux de bord","bi","indicateurs"]],["Power BI",["power bi","powerbi","pbi"]],["Tableau",["tableau software","tableau desktop"]],["Kafka",["kafka"]],["Airflow",["airflow"]],["Spark",["spark","pyspark"]],["Databricks",["databricks"]],["SAP",["sap"]],["GMAO",["gmao","maintenance applicative","maintenance industrielle"]],["PMS / hôtellerie",["pms","protel","d edge","hotellerie","hotelier","reservation","channel manager","hotel"]],["Paiements",["paiement","facturation","encaissement","payments"]],["ERP",["erp"]],["CRM",["crm"]],["Anglais",["anglais","english"]]
];
dict.push(["IA / ML",["intelligence artificielle","machine learning","deep learning","artificial intelligence","ia generative","generative ai"]],["LLM / agents",["llm","llms","agentic ai","agents ia","langchain","langgraph","rag"]]);
dict.push(["Excel",["excel"]],["Comptabilité",["comptabilite","comptable"]],["Contrôle de gestion",["controle de gestion","controleur de gestion"]],["Paie",["paie","payroll"]],["Relation client",["relation client","service client","accueil client"]],["Vente",["vente","ventes","commercial","prospection"]],["Gestion des stocks",["gestion des stocks","inventaire","stockage"]],["QHSE",["qhse","hse","qse"]],["HACCP",["haccp"]],["CACES",["caces"]],["Gestion de projet",["gestion de projet","project management"]],["Management",["management","encadrement d equipe"]],["Allemand",["allemand","german"]],["Espagnol",["espagnol","spanish"]],["Maintenance industrielle",["maintenance industrielle","maintenance preventive","maintenance corrective"]]);
dict.push(["RGPD",["rgpd","gdpr","protection des donnees personnelles"]],["Numérique / bureautique",["bureautique","competences numeriques","outils bureautiques"]],["SST",["sst","sauveteur secouriste du travail"]],["Marketing digital",["marketing digital","marketing numerique","inbound marketing","marketing automation"]],["Administration RH",["administration du personnel","administration rh","gestion administrative du personnel","ressources humaines"]],["Préparation de commandes",["preparateur de commandes","preparation de commandes","preparation des commandes"]],["Accompagnement à domicile",["assistant de vie aux familles","aide a domicile","auxiliaire de vie","accompagnement a domicile"]],["Gouvernance hôtelière",["gouvernant en hotellerie","gouvernante hoteliere","gouvernant hotelier","housekeeping","gouvernante d hotel"]],["Lean / amélioration continue",["lean six sigma","lean management","amelioration continue","six sigma"]],["Réseaux",["administration reseau","technicien reseau","technicien reseaux","tcp ip","ccna","configuration reseau"]],["Cybersécurité",["cybersecurite","cybersecurity","securite informatique","securite des systemes d information"]]);
const normalizedDict=dict.map(([label,terms])=>[label,terms.map(normalize).filter(Boolean)]);
const skillCache=new Map();
export function extractSkills(text){if(skillCache.has(text))return skillCache.get(text).slice();const t=" "+normalize(text)+" ";const skills=normalizedDict.filter(([,terms])=>terms.some(s=>t.includes(" "+s+" "))).map(([label])=>label);if(skillCache.size>1000)skillCache.clear();skillCache.set(text,skills);return skills.slice();}
const termsOf=new Map(dict);
// Autres graphies de la même compétence. Tout autre mot déclencheur la suggère seulement : « incidents » n'est pas ITSM.
const SPELLINGS=new Set(["plsql","postgres","node js","nodejs","reactjs","k8s","google cloud","apis rest","restful","powerbi","pbi","gdpr","payroll","english","german","spanish","cybersecurity","machine learning","project management","comptable"]);
// Un nom plus long désigne un autre produit : « React Native » n'est pas « React », « Oracle JET » n'est pas la base Oracle.
const LONGER=/^(?:react[\s-]+native|oracle[\s-]+jet)(?![a-z0-9])/i;
const BUT=/[.;!?](?=\s|$)|[\n•]|,?\s(?:mais|en revanche|par contre|cependant|toutefois|but|however|although)\s/gi;
// [expression, étendue] : « après » jusqu'à la fin de la phrase, « juste après » jusqu'à la virgule, « avant » depuis la
// virgule, « autour » de la virgule à la fin, « proposition » d'une virgule à l'autre, « liste » avec les noms énumérés juste avant (« Docker, Python : non maîtrisés »).
// Une proposition qui commence par « que je » reprend aussi ce qui la précède.
const DENIED=[
 [/\b(?:aucune?|sans|zero|pas (?:encore )?d(?:e |')|jamais eu d(?:e |'))\s*(?:\w+ ){0,2}?(?:connaissances?|experiences?|pratique|competences?|notions?|maitrise|acquis|bagage)\b/g,"après"],
 [/\b(?:je |j')n(?:e |')(?:\S+ ){1,3}?(?:pas|rien|jamais|guere|aucune?|nullement|ni)\b(?! (?:seulement|que|uniquement))|\bn(?:e |'y |'en )(?:connai[st]|maitrise|pratique|possede|comprends?|sai[st]) (?:\w+ )?(?:pas|plus|rien|guere|aucune?)\b|\bconnai[st] (?:pas|rien)\b|\bn'(?:ai|a) (?:pas|jamais) (?:encore )?(?:utilise|pratique|travaille|appris|manipule|administre|touche|developpe)|\bjamais (?:utilise|pratique|travaille|manipule|administre)/g,"après"],
 [/\bpas (?:encore )?(?:d(?:e |u |es |')|a l'aise|familie[rs]|forme|habitue)/g,"juste après"],
 [/\b(?:no|zero|without(?: any)?) (?:\w+ )?(?:experience|knowledge|skills?|practice|idea)\b|\b(?:never|not) (?:yet )?(?:used|worked|practi[cs]ed|learned|learnt|familiar|proficient|comfortable|administered)\b|\b(?:do|did|have|am|can|could)(?: not|n't)\b|\b(?:not an?|know nothing|connais pas)\b|\bunfamiliar\b|\bi (?:still )?lack\b|\bhave yet to\b/g,"après"],
 [/[(:]?\s*\b(?:non|pas|jamais|not|never) (?:encore |yet )?(?:maitris|pratiqu|utilis|acquis|connu|used|known|practi[cs]ed|mastered)\w*|[:,(–-]\s*(?:non|no|none|n ?\/ ?a|connais pas|aucune?|nulle?|jamais|never|pas encore|not yet|zero|0)\s*\)?\s*$|\b(?:niveau )?0 ?\/ ?(?:5|10|20|100)\b|\bniveau 0\b/g,"liste"],
 [/\bne (?:fait|font) pas partie\b|\bne figure\w* pas\b|\bn'a jamais ete\b|\btrop (?:complique|complexe|difficile)|\bne m'est pas\b|^[\s•*-]*no \w+\s*$|\bm'est (?:inconnue?|etrangere?)\b/g,"liste"],
];
// Un souhait n'est pas un acquis : la compétence reste un écart à combler.
const WISHED=[
 [/\b(?:souhait\w*|aimerais|voudrais|veux|envie|desir\w*|volonte|besoin|espere|compte|prevois|envisage|vise|projet|projette|recherche|cherche|motivee?|prete?|would like)\b[^,]{0,40}?\b(?:appren\w*|form(?:er|ation)|decouvr\w*|acquer\w*|progress\w*|monter en competence\w*|perfectionner|certifi\w*|evoluer|initi(?:er|ation)|learn|study)\b/g,"après"],
 [/\b(?:formation|cours|certification|apprentissage|initiation|training|course|bootcamp)\b[^,]{0,60}?\b(?:(?:souhaite|envisage|prevu|planifie|programme|desire)(?:e|s|es)?|desired|wanted|planned|scheduled|a (?:venir|prevoir|suivre))\b|\binscrite?s? a\b/g,"autour"],
 [/\b(?:willing|eager|want|wish|looking|like|hoping|plan\w*|keen|ready|going) to (?:learn|discover|train|grow|study|master|get (?:trained|certified))\b/g,"après"],
 [/\b(?:objectifs?|but|ambition|goals?|aims?|objectives?)\b[^,:]{0,30}:\s*(?:d'|de |me |m'|se |s'|to )?\s*(?:apprendre|former|initier|decouvrir|acquerir|progresser|monter en competence|perfectionner|maitriser|certifier|devenir|evoluer|learn|become|study|master|discover)\b/g,"après"],
 [/^[\s•*-]*(?:prochaines? etapes?|next steps?)\b/g,"après"],
 [/\b(?:axes?|points?|pistes?|domaines?|marges?) (?:d(?:e |')(?:amelioration|progres(?:sion)?|developpement)|a (?:ameliorer|travailler|renforcer))\b/g,"proposition"],
 [/^[\s•*-]*(?:apprendre|me former|m'initier|decouvrir|learn|learning|study)\b/g,"après"],
 [/[(:–-]?\s*\ba (?:apprendre|acquerir|decouvrir|etudier|maitriser)\b|[:(–-]\s*(?:souhaitee?s?|visee?s?|envisagee?s?|desired|wanted|planned|to learn)\s*\)?\s*$/g,"liste"],
 [/\b(?:en reconversion|reconversion (?:vers|dans|en)|(?:m'orienter|me reorienter|evoluer) (?:vers|dans|en))\b/g,"après"],
];
const RESERVED=[
 [/\b(?:notions?|initiation|sensibilisation|decouverte|lacunes?|rudiments?)(?=\s*:|\s+[a-z])|\bdebutante? (?:en|sur|avec)\b|\bbases (?:en|sur)\b|\b(?:quelques|bonnes|petites) bases d(?:e |u |')(?!donnees)|\bje debute\b|\b(?:basic|some|little|limited) (?:knowledge|understanding|experience)\b|\bbeginner (?:in|at)\b|\bnew to\b/g,"après"],
 [/\b(?:tres |trop )?peu (?:d(?:e |')|pratique|utilise)|\b(?:faible|petit)e? (?:niveau|experience|connaissance|pratique)\b|\bniveau (?:faible|moyen|elementaire|basique|scolaire|debutant) (?:en|sur)\b/g,"après"],
 [/\b(?:je |j')(?:souhait\w*|aimerais|voudrais|desire|espere|(?:re)?cherche|reve)\b(?![^.]{0,80}\b(?:mon|ma|mes)\b)|\brecherche (?:actuellement )?(?:d(?:e |'))?(?:une? |mon )?(?:poste|emploi|alternance|stage|cdi|cdd|mission|contrat|apprentissage|formation|opportunites?)\b/g,"après"],
 [/\binteressee?s? par\b|\battiree?s? par\b|\bcurieu(?:x|ses?) d(?:e |')|\binterested in\b|\bcurious about\b/g,"après"],
 [/(?:^|,)[\s•*-]*(?:les )?bases d(?:e |u |')(?!donnees)|\bmanque\w* (?:encore )?(?:d(?:e |')|en )|\b(?:hormis|sauf|excepte|a l'exception d(?:e |')|except|apart from)/g,"juste après"],
 [/\b(?:je |j')(?:apprends|decouvre)\b|\ben train d(?:e |')(?:\w+ )?(?:apprendre|decouvrir|former)|\bi(?:'m| am) (?:\w+ )?learning\b|\b(?:currently|still|now) learning\b|\b(?:peux|pourrais|pourrai|saurai|can|could|will) (?:rapidement |vite |quickly )?(?:apprendre|me former|learn)\b|\b(?:me|se) former (?:a|au|aux|en|sur)\b/g,"juste après"],
 [/\b(?:objectifs?|ambition|goals?|aims?)(?: (?:professionnel|personnel|principal|de carriere|vise|(?:19|20)\d\d))?s?\s*:|\b(?:mon reve|but|en reconversion)\s*:|\bobjectif (?:19|20)\d\d\b|^[\s•*-]*(?:souhaits?|recherche)\s*:|\b(?:postes?|metiers?|emplois?|fonctions?|certifications?) (?:vise|recherche|souhaite|cible|envisage)e?s?\b|\b(?:target|desired) (?:role|job|position)\b|\b(?:seeking|looking for) (?:an? |my )?(?:\S+ ){0,3}?(?:role|job|position|internship)\b|\bprojets? professionnels?\b/g,"après"],
 [/\ben (?:cours|phase) d(?:e |')(?:apprentissage|acquisition|formation|decouverte)|\b(?:autoformation|formation|certification|cours|apprentissage|training)\b[^,]{0,60}?\b(?:en cours|in progress|ongoing)\b/g,"autour"],
 [/\((?:[^()]{0,40}[ ,])?(?:debutant\w*|notions?|beginner|en (?:apprentissage|formation|cours)|a venir)\b|[(:–-]\s*(?:notions?|bases(?! de donnees)|debutant\w*|scolaire|initiation|decouverte|en cours|basics?|beginner|learning)\b|,?\s*\b(?:niveau|level)\s*:?\s*(?:debutante?|notions?|scolaire|faible|initiation|beginner|basic|elementaire)\b/g,"avant"],
 [/\bn'est pas (?:ma|mon|mes|le|la)\b|\b(?:beginner|debutante?)\s*$|\ba (?:approfondir|consolider|renforcer|revoir|voir|perfectionner|terminer)\s*(?:[:.)]|$)|\bm'(?:interesse|attire|intrigue)\w*\b|\b(?:nouveau|nouvelle|new) (?:pour|to|for) (?:moi|me)\b/g,"liste"],
 [/\baucune? (?!regression|incident|interruption|perte|dependance|anomalie|erreur|retard|arret|panne|reclamation|downtime)/g,"juste après"],
];
// Un seul de ces mots suffit à douter de sa proposition, sauf si elle dit aussi un travail accompli.
const DOUBT=/\b(?:novices?|inexperi\w*|inexperienced|ignoran\w*|incompeten\w*|enrolled|taking an? \w+ course|limited|to be acquired|reste a|me manque|i'd (?:like|love)|tentee? par|inconnue?|nulle?s?|serait utile|entendu parler|a construire|aspirante?s?|aspiring|futurs?|futures?|prochaine?(?:s|ment)?|bientot|soon|upcoming|prevue?s?|scheduled|planned|envisagee?s?|voulu|hate|intention|envie|interessee?s?|interested|survolee?s?|exposure|absente?s?|manquante?s?|missing|non remplie?s?|to-do|besoin de pratique\w*|would (?:love|like)|hoping|etudie|studying|to be trained|jamais|never|not (?:yet|my)|pas encore|apprendre|decouvrir|me former|sans connaitre|en apprentissage|en formation|a venir|beginner|debutante?|rarement|rarely|started learning)\b|\b(?:notions?|scolaire|basique|basic)\s*$|^\s*(?:ouverte? a|open to)\b/;
const DONE=/\b(?:permis d'apprendre|fait (?:apprendre|decouvrir)|livre|obtenu|reussi|valide|suivie?s?|en production|depuis|ans|annees|years|built|taught)\b/;
// Rien ne dit une pratique : un goût, l'outil d'une autre équipe, une formation dont on ignore l'issue, une note inconnue.
const VAGUE=/\b(?:passionnee?s?|curiosite|attrait|appetence|gout|allergi\w*|refuse|exclue?s?|would be|mes collegues|my colleagues|(?:autre|equipe) (?:equipe|voisine)|another team|self-study|autodidacte)\b/;
const TRAINING=/\b(?:(?:auto)?formation|certification|mooc|(?<!en )cours|tutoriels?|tutos?|bootcamp|training|course|apprentissage)\b/;
const GIVEN=/\b(?:suivie?s?|validee?s?|obtenue?s?|obtained|completed|passed|reussie?s?|acquise?s?|terminee?s?|donnee?s?|dispensee?s?|animee?s?|animation|format(?:eur|rice)|en production|quotidien\w*|ans|taught|given|(?:19|20)\d\d|\d+ ?h|de debutants?|des utilisateurs|interne)\b/;
const NOT_GIVEN=/\bnon (?:suivi|valid|obtenu|termin|acquis)/;
const GRADE=/^\s*(?:(?:tres )?bon\w*|avance\w*|expert\w*|confirme\w*|courant\w*|maitris\w*|pratiqu\w*|operationnel\w*|autonom\w*|intermediaire|professionnel\w*|natif|oui|yes|advanced|good|strong|fluent|intermediate|proficient|native|[abc][12]\b|\d)/;
// « Ma collègue développe en Python » : le savoir d'une autre personne. Son équipe ou son entreprise laisse un doute.
const VERB="(?:s'|se |l'|la |le |les |y |en |lui |nous |m'|me )?(?:(?:developp|travaill|cod|utilis|maitris|programm|administr|pratiqu|ger|gerai|realis|configur|deploi|deploy|automatis|test|analys|exploit|assur|enseign|occup|manipul|form|pilot|anim|supervis|jongl|aid)(?:e|ent|ait|aient|era|eront|eait|eaient)|connai(?:t|ssent|ssait)|s(?:ait|avent|avait)|f(?:ait|ont|aisait)|(?:e|s)(?:st|ont)|etai(?:t|ent)|av(?:ait|aient)|a|ont|ecri(?:t|vent)|apprend|apprennent|prend|possed(?:e|ent)|(?:inter|main)?(?:tien|vien)(?:t|nent)|uses?|develops?|codes?|works?|knows?|masters?|writes?|manages?|runs?|is|are|has|have|built|does|teaches)\\b";
const WHO="(?:ma|mon|mes|notre|nos|un|une|des|le|la|les|certains|plusieurs|d'autres|un autre|une autre|\\d+|deux|trois|my|our|the|a|an|some) (?:[a-z-]+ ){0,2}?";
const PERSON="(?:collegues?|collaborat(?:eur|rice)s?|confreres?|binomes?|equipier(?:e)?s?|coequipiere?s?|managers?|chefs?|cheffes?|patrons?|direct(?:eur|rice)|tut(?:eur|rice)s?|associee?s?|amie?s?|freres?|soeurs?|conjointe?|epou(?:x|se)|mari|femme|compagnon|compagne|stagiaires?|alternante?s?|apprentie?s?|prestataires?|developpeu(?:r|rs|se|ses)|consultante?s?|colleagues?|coworkers?|teammates?|boss|friends?|brother|sister|wife|husband|interns?|developers?)";
const GROUP="(?:equipes?|entreprise|societe|service|clients?|cliente?s?|departement|team|company|department|customers?)";
const START="^[\\s•*-]*(?:(?:et|mais|car|or|tandis que|alors que|pendant que|puisque|comme|while|whereas|and|but) )*";
const OTHER_PERSON=new RegExp(START+"(?:"+WHO+PERSON+"[^,]{0,60}? |(?:il|elle|ils|elles|he|she|they) )"+VERB);
const OTHER_GROUP=new RegExp(START+"(?:l'|"+WHO+")"+GROUP+"[^,]{0,60}? "+VERB);
/** Le candidat reprend la parole : ce qui suit est de nouveau à lui. */
const SELF=/(?:^|[\s,(])(?:(?:et|mais|and|but) )?(?:moi,? )?(?:je |j'|i |i'm |i've )|[\s,]moi\b/g;
const CLAUSE=/,|\b(?:tandis que|alors que|pendant que|whereas|while)\b/g;
// Une phrase à la première personne n'affirme que si ses mots le disent (« Je jongle avec … ») ; une question n'affirme rien.
const FIRST=/\b(?:je |j'|i |i'm|i've)/;
const ASSERTS=/\b(?:j'ai|je suis|i am|i'm|i've|i have|mon|ma|mes|my|experience|expert|specialist|certifi|diplom|maitris|connai|pratiqu|utilis|develop|ger|administr|realis|travaill|cod|programm|configur|deploi|deploy|exploit|anim|assur|redig|ecri|conc|cree|encadr|pilot|mainten|maintien|enseign|install|optimis|automatis|test|analys|trait|support|use|know|work|buil|manag|led |writ|wrote|run |ran |teach|interv|particip|contribu)/;
const HEADER=/^[\s•*-]*(?:(?:competences?|connaissances?|technologies|formations?|skills?) )?(?:(souhaite\w*|manquante?s?|a acquerir|a apprendre|a developper|visee?s?|missing|to learn|desired(?: skills?)?)|notions?|en cours d(?:e |')\w+|centres? d'interets?|loisirs|hobbies|interests)\s*(:|$)/i;
const BARE=new Set(normalizedDict.flatMap(([,terms])=>terms));
/** Début de l'énumération qui précède : seulement des noms seuls, « SQL au quotidien » l'arrête. */
function listStart(clause,index){
 let start=index>0?clause.lastIndexOf(",",index-1):-1;
 while(start>0){
  const previous=clause.lastIndexOf(",",start-1),item=normalize(clause.slice(previous+1,start));
  if(item.includes(" ")&&!BARE.has(item))break;
  start=previous;
 }
 return start+1;
}
// Entre deux mots d'une même expression : quelques signes, jamais une fin de phrase. Le point de « Node.js » passe.
const GAP=/^(?:[^a-z0-9+#.;!?•]{1,8}|\.)$/;
const cvContexts=new Map();
/** Prépare un CV une fois : texte sans accents mais de même longueur, et passages niés ou dits avec réserve. */
function cvContext(cv){
 let context=cvContexts.get(cv);if(context)return context;
 const source=String(cv??"").normalize("NFC");
 const flat=source.replace(/[^\x00-\x7f]/g,c=>{if(c==="’")return "'";const plain=c.normalize("NFD").replace(/[\u0300-\u036f]/g,"");return plain.length===1?plain:" ";}).toLowerCase();
 const ranges=[];let start=0;
 for(const end of [...[...flat.matchAll(BUT)].map(m=>m.index),flat.length]){
  const clause=flat.slice(start,end);
  for(const [kind,rules] of [["denied",DENIED],["wished",WISHED],["reserved",RESERVED]])for(const [pattern,reach] of rules)for(const m of clause.matchAll(pattern)){
   const after=m.index+m[0].length,comma=clause.indexOf(",",after),segment=m.index>0?clause.lastIndexOf(",",m.index-1)+1:0;
   const colon=reach==="liste"&&/^\s*:/.test(clause.slice(after)); // « à apprendre : Python »
   let begin=colon?m.index:reach==="liste"?listStart(clause,m.index):["avant","autour","proposition"].includes(reach)?segment:m.index;
   if(segment>1&&/^\s*(?:et |mais )?(?:que|dont|which|that)\b/.test(clause.slice(segment)))begin=clause.lastIndexOf(",",segment-2)+1;
   else if(reach==="après"&&/[:(–-]\s*$/.test(clause.slice(0,m.index)))begin=listStart(clause,m.index); // « Python : aucune expérience »
   const to=reach==="avant"||reach==="liste"&&!colon?after:["juste après","proposition"].includes(reach)&&comma>=0?comma:clause.length;
   ranges.push([start+begin,start+to,kind]);
  }
  let from=start;
  for(const part of clause.split(",")){
   if(DOUBT.test(part)&&!DONE.test(part))ranges.push([from,from+part.length,"reserved"]);
   if(VAGUE.test(part))ranges.push([from,from+part.length,"unclear"]);
   from+=part.length+1;
  }
  // Une proposition commence au début, après une virgule ou après « tandis que » ; elle dure jusqu'à ce que « je » revienne.
  for(let at=0;at>=0;){
   const rest=clause.slice(at,at+400),kind=OTHER_PERSON.test(rest)?"others":OTHER_GROUP.test(rest)?"unclear":null;let from=at;
   if(kind){SELF.lastIndex=at;const back=SELF.exec(clause);ranges.push([start+at,back?start+back.index:end,kind]);if(!back)break;from=back.index;}
   CLAUSE.lastIndex=from+1;at=CLAUSE.exec(clause)?.index??-1;if(at>=0&&clause[at]===",")at++;
  }
  if(TRAINING.test(clause)&&(!GIVEN.test(clause)||NOT_GIVEN.test(clause)))ranges.push([start,end,"unclear"]);
  // « Python : bof » : après un nom seul, une note courte doit être reconnue pour compter.
  const note=/^([^:,]{1,40}):([^:,]*)$/.exec(clause);
  if(note&&BARE.has(normalize(note[1]))&&!GRADE.test(note[2])&&normalize(note[2]).split(" ").length<3&&!normalizedDict.some(([,terms])=>terms.some(t=>(" "+normalize(note[2])+" ").includes(" "+t+" "))))ranges.push([start,end,"unclear"]);
  if(flat[end]==="?"||FIRST.test(clause)&&!ASSERTS.test(clause))ranges.push([start,end,"unclear"]);
  start=end;
 }
 // Une croix ou des étoiles vides : ce qui précède, jusqu'à la marque d'avant.
 for(const m of source.matchAll(/[❌✗✘✖]|(?<![★☆])☆/g)){let from=m.index;while(from>0&&!/[\n✅✔✓★☆❌✗✘✖]/.test(source[from-1]))from--;ranges.push([from,m.index,"denied"]);}
 // « Compétences souhaitées : … » vaut pour la ligne ; seul sur sa ligne, le titre vaut jusqu'à la rubrique suivante.
 let at=0,section="";
 for(const line of flat.split("\n")){
  const text=source.slice(at,at+line.length).trim(),title=HEADER.exec(line);
  if(title){const kind=title[1]?"wished":"reserved";section=line.slice(title[0].length).trim()?"":kind;ranges.push([at,at+line.length,kind]);}
  else if(!text||/:$/.test(text)||/\p{L}{3}/u.test(text)&&text===text.toUpperCase()&&!/^[•*-]/.test(text))section="";
  else if(section)ranges.push([at,at+line.length,section]);
  at+=line.length+1;
 }
 // Chaque mot avec sa place : une expression du CV se cherche mot à mot, sans construire de motif à partir d'un texte.
 const words=[...flat.matchAll(/[a-z0-9+#]+/g)].map(m=>({text:m[0],from:m.index,to:m.index+m[0].length})),places=new Map();
 words.forEach((w,i)=>{if(!places.has(w.text))places.set(w.text,[]);places.get(w.text).push(i);});
 context={source,flat,ranges,words,places,known:new Map()};
 if(cvContexts.size>100)cvContexts.clear();cvContexts.set(cv,context);return context;
}
const CAUTION=["absent","others","denied","wished","reserved","unclear"];
/** Les deux états qu'un texte affirme vraiment. */
export const AFFIRMED=["declared","suggested"];
/**
 * Ce que le CV dit d'une compétence, avec ses propres mots : « declared », « suggested » (un mot voisin, à confirmer),
 * « unclear » (une phrase qui n'affirme rien), « reserved » (en cours, notions, intérêt), « wished » (souhaitée,
 * à apprendre), « denied », « others » (le savoir de quelqu'un d'autre) ou « absent ». Seules les deux premières peuvent être citées.
 */
export function skillInCv(cv,skill){
 const {source,flat,ranges,words,places,known}=cvContext(cv);if(known.has(skill))return known.get(skill);
 const label=normalize(skill),parts=skill.split("/").map(normalize),said=[];let state="absent";
 for(const term of new Set([label,...(termsOf.get(skill)||[]).map(normalize)])){
  if(!term)continue;
  const wanted=term.split(" ");
  for(const i of places.get(wanted[0])||[]){
   const found=words.slice(i,i+wanted.length);
   if(found.length<wanted.length||!found.every((w,k)=>w.text===wanted[k]&&(!k||GAP.test(flat.slice(found[k-1].to,w.from)))))continue;
   const at=found[0].from,kinds=ranges.filter(([from,to])=>at>=from&&at<to).map(r=>r[2]);
   if(kinds.length){const kind=CAUTION.find(k=>kinds.includes(k));if(CAUTION.indexOf(kind)>CAUTION.indexOf(state))state=kind;continue;}
   const longer=LONGER.exec(flat.slice(at,at+40)),begin=/(?:^|[^a-z0-9+#])\.$/.test(flat.slice(Math.max(0,at-2),at))?at-1:at; // « .NET »
   said.push({words:source.slice(begin,longer?at+longer[0].length:found.at(-1).to).replace(/\s+/g," "),same:!longer&&(term===label||parts.includes(term)||SPELLINGS.has(term)),exact:!longer&&term===label});
  }
 }
 // D'abord le nom même, puis l'expression la plus longue ; un titre en capitales seulement à défaut d'une phrase.
 const shout=x=>x.words.length>5&&x.words===x.words.toUpperCase();
 const best=said.sort((a,b)=>b.exact-a.exact||shout(a)-shout(b)||b.words.length-a.words.length)[0];
 const result=best?{state:said.some(x=>x.same)?"declared":"suggested",words:best.words}:{state,words:""};
 known.set(skill,result);return result;
}
/** Ni niée, ni seulement souhaitée : la compétence peut compter dans un rapprochement. */
export const isHeld=(cv,skill)=>!["denied","wished","others"].includes(skillInCv(cv,skill).state);
/** Compétences reconnues dans un texte, sans celles qu'il nie ou ne fait que souhaiter. */
export const heldSkills=cv=>extractSkills(cv).filter(s=>isHeld(cv,s));
/**
 * Dit des compétences avec les mots du CV. « ITSM / RUN » ou « GMAO » sont nos catégories : les écrire dans un CV
 * ou une lettre ferait dire au candidat ce qu'il n'a pas écrit. Une compétence niée ou dite avec réserve est omise.
 */
export function cvWording(cv,skills){
 const said=skills.map(skill=>skillInCv(cv,skill).words).filter(Boolean);
 return [...new Map(said.map(s=>[normalize(s),s])).values()];
}
export function analyze(job,cv){
 const context=[job.title,job.skills,job.description].filter(Boolean).join(" ");
 const known=extractSkills(context),actual=extractSkills(cv),text=" "+normalize(cv)+" ";
 const explicit=String(job.skills||"").split(/[,;\n]/).map(s=>s.trim()).filter(s=>s.length>=2&&s.length<=60&&normalize(s)&&!extractSkills(s).length).slice(0,30);
 const wanted=[...new Map([...known,...explicit].map(s=>[normalize(s),s])).values()];
 const matched=wanted.filter(s=>(actual.includes(s)||text.includes(" "+normalize(s)+" "))&&isHeld(cv,s));
 const gaps=wanted.filter(s=>!matched.includes(s));
 const experience=normalize(job.experience);
 const unknown=/verifier|non precise|inconnue|non indique/.test(experience)||!experience;
 const open=normalize(job.availability)==="consultable";
 const coverage=wanted.length?matched.length/wanted.length:0;
 // Indice de tri, jamais probabilité de recrutement.
 const denominator=Math.max(3,wanted.length);
 const index=cv.trim()?Math.max(0,Math.min(100,Math.round(20+65*matched.length/denominator+(open?10:0)+(unknown?0:5)))):0;
 return {index,coverage:Math.round(coverage*100),matched,gaps,wanted,unknown,open,limited:!job.description};
}
export function evidenceLines(cv,skills){
 const lines=cv.replace(/\n\s+(?=[^•\n])/g," ").split("\n").map(x=>x.trim()).filter(x=>x.length>35);
 return lines.map(line=>({line,count:extractSkills(line).filter(s=>skills.includes(s)).length})).filter(x=>x.count).sort((a,b)=>b.count-a.count).slice(0,5).map(x=>x.line);
}
export function recommend(job,cv){
 const a=analyze(job,cv);
 const evidence=evidenceLines(cv,a.matched);
 const advice=[
   a.matched.length ? "Remonter dans l’accroche et les compétences : "+cvWording(cv,a.matched).join(", ")+".":"Relire l’annonce complète avant de modifier le CV.",
   ...a.gaps.map(s=>"Vérifier l’exigence « "+s+" » : ne l’ajouter que si tu peux la justifier."),
   "Conserver les dates, les employeurs, les résultats et le diplôme du CV source."
 ];
 if(job.hint)advice.unshift(job.hint);
 if(!job.description)advice.push("Analyse indicative à partir du titre et des données importées. Colle le descriptif complet pour affiner.");
 return {...a,evidence,advice};
}
function targetTitle(job){
 const titles={"Support / SI":"Analyste support applicatif N2/N3 · Technico-fonctionnel","QA / Test / DevOps":/devops|production|exploitation/i.test(job.title)?"Ingénierie applicative · RUN/MCO & CI/CD":"Analyste technico-fonctionnel · Recette et tests API/SQL","Bases de données":"Ingénierie données · Oracle SQL / PL/SQL","Développement":"Développeur backend · API REST & SQL","Data / BI":"Analyste applicatif · Intégration et qualité des données"};
 return titles[job.category]||"Ingénierie applicative & données";
}
export function makeCV(job,cv){
 if(!cv.trim())return "Ajoute ton CV source dans CV & documents avant de générer une version ciblée.";
 const a=analyze(job,cv);
 const content=cv.split("\n"),said=cvWording(cv,a.matched);
 // L’objectif est explicitement distingué du profil réel ; aucune ligne source n'est perdue.
 return [content[0],"OBJECTIF : "+job.title,"","SYNTHÈSE CIBLÉE",said.length?"En lien avec l’offre : "+said.join(", ")+".":"Profil et expériences ci-dessous.","",...content.slice(1)].join("\n");
}
export function makeLetter(job,cv,kind="candidature",name="Candidat"){
 const a=analyze(job,cv);
 if(!cv.trim()){const subject=(kind==="relance"?"Relance candidature – ":"Candidature – ")+job.title;return {subject,body:"Bonjour,\n\nJe souhaite échanger au sujet du poste de "+job.title+" chez "+job.company+".\n\n[Ajoute tes compétences et expériences pertinentes avant l’envoi.]\n\nBien cordialement,\n"+name};}
 const focus=cvWording(cv,a.matched).slice(0,6).join(", ");
 const subject=(kind==="relance"?"Relance candidature – ":"Candidature – ")+job.title;
 const body=kind==="relance"?`Bonjour,\n\nJe me permets de revenir vers vous au sujet de ma candidature au poste de ${job.title} chez ${job.company}. Mon intérêt demeure entier et je serais ravi d'échanger sur les besoins de votre équipe.\n\nJe reste à votre disposition pour tout complément.\n\nBien cordialement,\n${name}`:`Bonjour,\n\nJe souhaite vous présenter ma candidature au poste de ${job.title} chez ${job.company}.${focus?" Mon CV mentionne notamment, en lien avec votre annonce : "+focus+".":" Je serais heureux de vous présenter mon parcours et d'étudier son adéquation avec vos besoins."}\n\nJe serais ravi d'échanger avec vous sur les missions et les attentes du poste.\n\nBien cordialement,\n${name}`;
 return {subject,body};
}
// Formules de refus, sur un texte sans accents ni ponctuation. « Sans réponse sous trois semaines, considérez que votre
// candidature n'a pas été retenue » accompagne un accusé de réception : une condition n'est pas une décision.
const REJECTION=[
 /\bne (?:pouvons|pourrons|pouvoir|donnerons|donnons|souhaitons) (?:\w+ ){0,3}(?:donner|suite)\b/,
 /\b(?:pas|plus) (?:\w+ ){0,3}(?:retenir|retenue?|donner suite)\b/,
 /\bcandidature non retenue\b|\bnegative a votre candidature\b|\bregret de (?:vous informer|ne)\b|\bprofil (?:\w+ ){0,3}ne correspond\w* pas\b/,
 /\bposte (?:est|a ete|a deja ete|vient d etre) (?:desormais |deja )?pourvu\b|\bretenu (?:un|une|d) autres? (?:candidat|profil|candidature)/,
 /\b(?:poursuivre|avancer|continuer|move forward|moving forward|proceed\w*) (?:\w+ ){0,5}(?:autres?|other) (?:candidat|profil|applicant)/,
 /\bnot selected\b|\b(?:not|won t) be (?:moving forward|proceeding|progressing)\b/
];
const CONDITION=/\b(?:sans (?:reponse|retour|nouvelles?)|si (?:vous n|votre candidature|nous ne)|consider(?:ez|er) que|if you (?:do not|don t) hear)\b/;
export function classifyMail(mail){
 const t=normalize((mail.subject||"")+" "+(mail.preview||""));
 const subject=normalize(mail.subject||"");
 if(/alerte (emploi|d emploi|d offres)|job alert|nouvelles offres|offres pour vous|offres d emploi pour|jobs for you|new jobs/.test(subject))return "Alerte d’offres";
 const moved=/(decal|report|deplac|avanc)\w* .{0,40}(entretien|rendez vous|creneau)|(entretien|rendez vous|creneau) .{0,40}(decal|report|deplac)/.test(t);
 if(!moved&&!CONDITION.test(t)&&REJECTION.some(r=>r.test(t)))return "Refus";
 // « Malheureusement, je dois décaler l’entretien » n’est pas un refus.
 if(/malheureusement/.test(t)&&!moved)return "Refus";
 if(/entretien|interview|creneau|rendez vous|disponibilites pour|exchange with you/.test(t))return "Entretien";
 if(/promesse d embauche|offre de contrat|job offer|proposition d embauche/.test(t))return "Offre reçue";
 if(/accuse de reception|reception de votre candidature|merci pour votre candidature|application received|thank you for applying|bien recu votre candidature/.test(t))return "Accusé de réception";
 if(/candidature|recrutement|recruteur|recruitment|recruiter|application|poste a pourvoir/.test(t))return "Réponse potentielle";
 return "Autre";
}
export function matchMail(mail,jobs){
 const t=normalize([mail.subject,mail.sender,mail.preview].join(" "));
 const items=jobs.filter(j=>!["Refus","Archivée"].includes(j.status)).map(j=>{
  const c=normalize(j.company).replace(/\b(france|group|groupe|consulting|services|sas|sa)\b/g,"").trim();
  const company=c.length>=4&&(" "+t+" ").includes(" "+c+" ");
  const words=normalize(j.title).split(" ").filter(w=>w.length>4&&!["ingenieur","consultant","support","applicatif","developpeur","analyste","fonctionnel"].includes(w));
  const titleHits=words.filter(w=>(" "+t+" ").includes(" "+w+" ")).length;
  return {id:j.id,title:j.title,company:j.company,score:(company?5:0)+Math.min(3,titleHits)+(company&&["Candidature envoyée","Réponse reçue","Entretien"].includes(j.status)?2:0)};
 }).filter(x=>x.score>=5).sort((a,b)=>b.score-a.score).slice(0,4);
 return items;
}
export function safeUrl(url){try{const u=new URL(url);return ["https:","http:"].includes(u.protocol)?u.href:"";}catch{return "";}}
