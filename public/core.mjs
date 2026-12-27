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
// [expression, étendue] : « après » jusqu'à la fin de la phrase, « juste après » jusqu'à la virgule, « avant », « autour ».
const DENIED=[
 [/\b(?:aucune?|sans|pas (?:encore )?d(?:e |')|jamais eu d(?:e |'))\s*(?:\w+ ){0,2}?(?:connaissances?|experiences?|pratique|competences?|notions?|maitrise)\b/,"après"],
 [/\bne (?:connais|maitrise|pratique|possede) (?:pas|plus)\b|\bn'(?:ai|a) (?:pas|jamais) (?:encore )?(?:utilise|pratique|travaille|appris|manipule|administre|touche|developpe)|\bjamais (?:utilise|pratique|travaille|manipule|administre)/,"après"],
 [/\bpas (?:encore )?d(?:e |u |es |')/,"juste après"],
 [/\b(?:no|without(?: any)?) (?:\w+ )?(?:experience|knowledge|skills?|practice)\b|\b(?:never|not) (?:yet )?(?:used|worked|practi[cs]ed|learned|learnt|familiar|proficient|administered)\b|\b(?:do not|don't) (?:know|use|master)\b/,"après"],
 [/[(:]?\s*\b(?:non|pas|jamais|not|never) (?:encore |yet )?(?:maitris|pratiqu|utilis|used|known|practi[cs]ed|mastered)\w*/,"avant"],
];
const RESERVED=[
 [/\b(?:souhait\w*|aimerais|voudrais|envie|desir\w*|je compte|prevois)\b[^,]{0,40}?\b(?:appren\w*|form(?:er|ation)|decouvr\w*|acquer\w*|progress\w*|monter en competence\w*|certifi\w*|evoluer)/,"après"],
 [/\b(?:notions?|initiation|sensibilisation|debutante?)\b|\bbases (?:en|sur)\b|\b(?:basic|some) (?:knowledge|understanding) of\b|\bbeginner (?:in|at)\b/,"après"],
 [/\b(?:willing|eager|want|wish|looking|like|hoping|plan\w*) to (?:learn|discover|train|grow)\b|\b(?:currently|still|now) learning\b/,"après"],
 [/\ben (?:cours|phase) d(?:e |')(?:apprentissage|acquisition|formation|decouverte)/,"autour"],
 [/[(:–-]\s*(?:notions?|bases(?! de donnees)|debutant\w*|scolaire|basics?|beginner)\b/,"avant"],
];
const WISHED=/^[\s•*-]*(?:(?:competences?|connaissances?|technologies|skills?) )?(?:souhaite\w*|a acquerir|a apprendre|a developper|visee?s?|notions?|en cours d(?:e |')\w+|to learn|desired(?: skills?)?)\s*(:|$)/i;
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
  for(const [kind,rules] of [["denied",DENIED],["reserved",RESERVED]])for(const [pattern,reach] of rules){
   const m=pattern.exec(clause);if(!m)continue;
   const after=m.index+m[0].length,comma=clause.indexOf(",",after),before=/^\s*:/.test(m[0])?0:clause.lastIndexOf(",",m.index)+1;
   ranges.push([start+(reach==="après"||reach==="juste après"?m.index:before),start+(reach==="avant"?after:reach==="juste après"&&comma>=0?comma:clause.length),kind]);
  }
  start=end;
 }
 // « Compétences souhaitées : … » vaut pour la ligne ; seul sur sa ligne, le titre vaut jusqu'à la rubrique suivante.
 let at=0,section=false;
 for(const line of flat.split("\n")){
  const text=source.slice(at,at+line.length).trim(),title=WISHED.exec(line);
  if(title){section=!line.slice(title[0].length).trim();ranges.push([at,at+line.length,"reserved"]);}
  else if(!text||/:$/.test(text)||/\p{L}{3}/u.test(text)&&text===text.toUpperCase()&&!/^[•*-]/.test(text))section=false;
  else if(section)ranges.push([at,at+line.length,"reserved"]);
  at+=line.length+1;
 }
 // Chaque mot avec sa place : une expression du CV se cherche mot à mot, sans construire de motif à partir d'un texte.
 const words=[...flat.matchAll(/[a-z0-9+#]+/g)].map(m=>({text:m[0],from:m.index,to:m.index+m[0].length})),places=new Map();
 words.forEach((w,i)=>{if(!places.has(w.text))places.set(w.text,[]);places.get(w.text).push(i);});
 context={source,flat,ranges,words,places,known:new Map()};
 if(cvContexts.size>100)cvContexts.clear();cvContexts.set(cv,context);return context;
}
/**
 * Ce que le CV dit d'une compétence, avec ses propres mots : « declared », « suggested » (un mot voisin, à confirmer),
 * « reserved » (souhaitée, en cours, notions), « denied » ou « absent ». Seules les deux premières peuvent être citées.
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
   if(kinds.length){if(state!=="reserved")state=kinds.includes("denied")?"denied":"reserved";continue;}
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
/** Compétences reconnues dans un texte, sans celles qu'il nie. */
export const heldSkills=cv=>extractSkills(cv).filter(s=>skillInCv(cv,s).state!=="denied");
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
 const matched=wanted.filter(s=>(actual.includes(s)||text.includes(" "+normalize(s)+" "))&&skillInCv(cv,s).state!=="denied");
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
