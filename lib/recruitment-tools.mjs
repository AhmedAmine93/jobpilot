import {normalize,extractSkills,analyze,makeCV,safeUrl,CATEGORIES} from "../public/core.mjs";
const fail=message=>{throw Object.assign(Error(message),{status:400});};
export const SOURCE_REGISTRY=Object.freeze([
 {name:"France Travail",url:"https://www.francetravail.fr/",methods:["navigateur autorisé","API autorisée","import"],status:"adaptateurs présents, recette réelle non faite"},
 {name:"HelloWork",url:"https://www.hellowork.com/",methods:["navigateur autorisé","alertes","import"],status:"adaptateur expérimental"},
 {name:"Welcome to the Jungle",url:"https://www.welcometothejungle.com/",methods:["navigateur autorisé","alertes","import"],status:"adaptateur expérimental"},
 {name:"APEC",url:"https://www.apec.fr/",methods:["alertes","import manuel"],status:"accès automatisé non validé"},
 {name:"LinkedIn",url:"https://www.linkedin.com/jobs/",methods:["alertes","import manuel"],status:"aucun scraping automatique autorisé par JobPilot"},
 {name:"Indeed",url:"https://fr.indeed.com/",methods:["alertes","import manuel"],status:"aucun adaptateur automatique"},
 {name:"Adzuna",url:"https://www.adzuna.fr/",methods:["API autorisée","import"],status:"connecteur facultatif non recetté"},
 {name:"Greenhouse / Lever",url:"https://www.greenhouse.com/",methods:["API/tableau public selon autorisation","import"],status:"connecteurs facultatifs non recettés"},
 {name:"Sites carrières / secteur public / associations",url:"",methods:["import depuis une page visible"],status:"au cas par cas, vérification des conditions nécessaire"}
]);
const MUST=/obligatoire|requis|exig[eé]|indispensable|mandatory|required/i;
// « non requis », « pas obligatoire », « not required » : l'inverse d'une exigence.
const NOT_MUST=/(?:\bnon|\bpas|\bnot|\bni|n[’']est pas)\s+(?:\p{L}+\s+)?(?:obligatoire|requis|exig[eé]|indispensable|mandatory|required)/iu;
export function requirements(job,profile){
 const a=analyze(job,profile.cv||""),segments=String(job.description||"").split(/[\n.;]+/).filter(Boolean).slice(0,200);
 const skills=a.wanted.map(skill=>{
  const matches=segments.filter(s=>extractSkills(s).includes(skill)||(" "+normalize(s)+" ").includes(" "+normalize(skill)+" "));
  const must=matches.filter(s=>MUST.test(s)&&!NOT_MUST.test(s)),preferred=matches.filter(s=>/souhait[eé]|appr[eé]ci[eé]|un plus|preferred|nice.to.have/i.test(s));
  const evidence=String(profile.cv||"").split(/\r?\n/).filter(s=>extractSkills(s).includes(skill)||(" "+normalize(s)+" ").includes(" "+normalize(skill)+" ")).slice(0,3);
  return {skill,importance:must.length&&preferred.length?"ambigu":must.length?"obligatoire déclaré":preferred.length?"souhaité":"non précisé",state:a.matched.includes(skill)?"reconnu dans le CV":"à confirmer / écart",source:matches[0]?.trim().slice(0,350)||"",cvEvidence:evidence};
 });
 return {skills,requiredGaps:skills.filter(s=>s.importance==="obligatoire déclaré"&&s.state!=="reconnu dans le CV"),note:"Heuristique textuelle : une mention n’est pas une preuve de niveau, et l’absence n’est pas une absence de compétence."};
}
export function factualDraft(job,profile){
 const r=requirements(job,profile);
 const evidence=r.skills.filter(s=>s.cvEvidence.length).flatMap(s=>s.cvEvidence.map(line=>({claim:line,source:"CV source",skill:s.skill})));
 return {draft:makeCV(job,profile.cv||""),facts:[...new Map(evidence.map(e=>[e.claim,e])).values()].slice(0,30),unconfirmed:r.skills.filter(s=>!s.cvEvidence.length).map(s=>s.skill),profileVersion:profile.version,notes:"Ne pas ajouter les écarts aux compétences acquises ; toute modification humaine doit être vérifiée."};
}
export function spontaneousDraft(input,profile){
 const company=String(input.company||"").trim().slice(0,150),role=String(input.role||"").trim().slice(0,150),contact=String(input.contact||"").trim(),reason=String(input.reason||"").trim().slice(0,600),url=safeUrl(input.url);
 if(!company||!role||!reason||contact.length>250||contact&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact))fail("Entreprise, métier, raison de la prise de contact et adresse valide si fournie.");
 const sample=String(profile.cv||"").split(/\r?\n/).filter(s=>s.trim().length>30&&s.length<250).slice(0,2).join("\n");
 return {company,role,contact,url: url||"",reason,subject:"Candidature spontanée – "+role,body:"Bonjour,\n\nJe souhaite vous proposer ma candidature pour des missions de "+role+".\n\n"+(sample?sample+"\n\n":"")+"Je serais heureux d’échanger sur vos besoins et de vous transmettre mon CV.\n\nCordialement,\n"+profile.name,profileVersion:profile.version,note:"Brouillon individuel à relire. Aucun envoi ni collecte d’adresses."};
}
const groups=[
 ["Support / SI",["ITSM / RUN","ITIL","RCA","SLA / KPI","ServiceNow","Jira","Réseaux","Cybersécurité"]],
 ["Bases de données",["Oracle","SQL","PL/SQL","PostgreSQL","MongoDB","Redis"]],
 ["Développement",["JavaScript","TypeScript","Node.js","React","Angular","Java","Python","API REST"]],
 ["QA / Test / DevOps",["Recette / tests","Selenium","Cypress","Playwright","Docker","Kubernetes","Git / CI-CD","Linux"]],
 ["Data / BI",["Power BI","ETL / migration","Kafka","Airflow","Spark","Qualité des données","IA / ML","LLM / agents"]],
 ["Hôtellerie / restauration",["PMS / hôtellerie","Gouvernance hôtelière","HACCP","Relation client"]],
 ["Finance / gestion",["Comptabilité","Contrôle de gestion","Excel","Paiements"]],
 ["Logistique / transport",["Gestion des stocks","Préparation de commandes","CACES"]],
 ["RH / administration",["Administration RH","Paie","RGPD"]],
 ["Industrie / BTP",["Maintenance industrielle","QHSE","GMAO","SST"]],
 ["Commerce / vente",["Vente","CRM","Marketing digital"]],
 ["Autres métiers",["Anglais","Allemand","Espagnol","Management","Gestion de projet"]]
];
export function skillReference(query=""){const q=normalize(query);return groups.flatMap(([family,skills])=>skills.map(name=>({name,family,aliases:extractSkills(name)}))).filter(s=>!q||normalize(s.name).includes(q)||s.aliases.some(a=>normalize(a).includes(q))).slice(0,80);}
