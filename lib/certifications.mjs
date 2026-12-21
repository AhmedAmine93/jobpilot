import {randomUUID} from "node:crypto";
import {CATEGORIES,extractSkills,normalize,safeUrl} from "../public/core.mjs";

// Official program pages checked on 2026-12-20. Prices and exam availability
// are intentionally not inferred; the candidate can record a verified euro price.
const seed=(id,name,issuer,url,skills,aliases,family,kind="Certification",publicPrice=null)=>({id,name,issuer,url,skills,aliases,family,kind,publicPrice,checkedOn:"2026-12-20",custom:false});
export const CERT_CATALOG=[
 seed("itil-foundation","ITIL Foundation (Version 5)","PeopleCert","https://www.peoplecert.org/fr/browse-certifications/it-governance-and-service-management/itil-1/itil-5-foundation-version-50-4154/",["ITIL","ITSM / RUN","SLA / KPI"],["itil foundation","certification itil","certifie itil","itil 4 foundation"],"Support / SI"),
 seed("istqb-ctfl","ISTQB Certified Tester Foundation Level (CTFL)","ISTQB","https://istqb.org/certifications/certified-tester-foundation-level-ctfl-v4-0/",["Recette / tests"],["istqb","ctfl"],"QA / Test / DevOps"),
 seed("oracle-sql","Oracle Database SQL (1Z0-071)","Oracle","https://academy.oracle.com/fr/resources-oracle-certifications.html",["Oracle","SQL"],["1z0 071","oracle database sql certified associate","certification oracle sql"],"Bases de données"),
 seed("redis-university","Redis University — attestations de cours","Redis","https://redis.io/tutorials/university/",["Redis"],[], "Bases de données","Attestation de formation"),
 seed("azure-az900","Microsoft Certified: Azure Fundamentals (AZ-900)","Microsoft","https://learn.microsoft.com/en-us/credentials/certifications/azure-fundamentals/",["Azure"],["az 900","azure fundamentals"],"QA / Test / DevOps"),
 seed("powerbi-pl300","Microsoft Certified: Power BI Data Analyst Associate (PL-300)","Microsoft","https://learn.microsoft.com/en-us/credentials/certifications/exams/PL-300",["Power BI","Reporting"],["pl 300","power bi data analyst associate"],"Data / BI"),
 seed("aws-cloud","AWS Certified Cloud Practitioner","AWS","https://aws.amazon.com/certification/certified-cloud-practitioner/",["AWS"],["aws certified cloud practitioner","cloud practitioner","clf c02"],"QA / Test / DevOps"),
 seed("terraform","HashiCorp Certified: Terraform Associate","HashiCorp","https://developer.hashicorp.com/certifications/terraform-associate",["Terraform"],["terraform associate","certification terraform"],"QA / Test / DevOps","Certification",{amount:70.50,currency:"USD",scope:"Examen, frais et taxes locaux en sus"}),
 seed("cka","Certified Kubernetes Administrator (CKA)","Linux Foundation","https://training.linuxfoundation.org/certification/certified-kubernetes-administrator-cka/",["Kubernetes"],["cka","certified kubernetes administrator"],"QA / Test / DevOps","Certification",{amount:445,currency:"USD",scope:"Examen seul"}),
 seed("lfcs","Linux Foundation Certified System Administrator (LFCS)","Linux Foundation","https://training.linuxfoundation.org/course/linux-foundation-certified-sysadmin-lfcs/",["Linux"],["lfcs","linux foundation certified system administrator"],"Support / SI"),
 seed("aws-ai","AWS Certified AI Practitioner","AWS","https://aws.amazon.com/certification/certified-ai-practitioner/",["IA / ML","LLM / agents","AWS"],["aws certified ai practitioner","ai practitioner","aif c01"],"Data / BI","Certification",{amount:100,currency:"USD",scope:"Exam pricing, tarif local à contrôler"}),
 seed("edb-postgresql","EDB Essentials for PostgreSQL","EDB","https://www.enterprisedb.com/training/certification-exams",["PostgreSQL"],["edb essentials for postgresql","certification postgresql edb"],"Bases de données"),
 seed("servicenow-csa","ServiceNow Certified System Administrator (CSA)","ServiceNow","https://learning.servicenow.com/kb?id=kb_article_view&sys_kb_id=aea18704977bb294e7b47b70f053af01",["ServiceNow"],["servicenow csa","servicenow certified system administrator","certification servicenow"],"Support / SI"),
 seed("databricks-data-engineer","Databricks Certified Data Engineer Associate","Databricks","https://www.databricks.com/learn/certification/data-engineer-associate",["Databricks","Spark","ETL / migration"],["databricks certified data engineer associate","databricks data engineer associate"],"Data / BI")
];
export const CERT_STATUSES=["À évaluer","À préparer","En cours","Examen planifié","Obtenue","Écartée"];
const clean=(v,n)=>String(v??"").trim().slice(0,n);
const stamp=()=>new Date().toISOString();
function fail(message,status=400){throw Object.assign(Error(message),{status});}
const defaultProgress={status:"À évaluer",progress:0,plannedDate:"",obtainedDate:"",expiryDate:"",costEur:null,priceCheckedOn:"",notes:""};
function date(value){if(value==="")return "";if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)fail("Date invalide.");return value;}
const mentions=(text,aliases)=>aliases.some(a=>normalize(a)&&text.includes(" "+normalize(a)+" "));
export function marketSkills(jobs,profile,family=""){
 const sample=jobs.filter(j=>!["Refus","Archivée"].includes(j.status)&&(!family||j.category===family));
 const cv=String(profile?.cv||""),cvSkills=new Set(extractSkills(cv)),declared=new Set((profile?.candidate?.skills||[]).filter(s=>s.level>0).flatMap(s=>extractSkills(s.name))),known=new Set([...cvSkills,...declared]),hasCv=!!cv.trim(),hasProfileData=hasCv||declared.size>0,counts=new Map();
 const rows=sample.map(j=>{const text=" "+normalize([j.title,j.skills,j.description].filter(Boolean).join(" "))+" ",skills=extractSkills([j.title,j.skills,j.description].filter(Boolean).join(" "));for(const skill of skills)counts.set(skill,(counts.get(skill)||0)+1);return {job:j,text,skills};});
 const skills=[...counts.entries()].map(([skill,count])=>({skill,count,present:hasProfileData?known.has(skill):null,source:cvSkills.has(skill)?"cv":declared.has(skill)?"profile":null})).sort((a,b)=>b.count-a.count||a.skill.localeCompare(b.skill,"fr"));
 return {rows,skills,known,hasCv,hasProfileData,total:sample.length,described:sample.filter(j=>j.description).length,profileId:profile?.id||"",profileLabel:profile?.label||"CV actif"};
}
export function scoreCertifications(catalog,jobs,profile,family=""){
 const market=marketSkills(jobs,profile,family);
 const results=catalog.map(c=>{
  const direct=[],related=[],gapRows=[];
  for(const row of market.rows){
   const exact=mentions(row.text,c.aliases||[]),linked=row.skills.filter(s=>c.skills.includes(s));
   if(exact)direct.push(row.job);
   if(linked.length)related.push(row.job);
   if(market.hasProfileData&&linked.some(s=>!market.known.has(s)))gapRows.push(row.job);
  }
  const missing=market.hasProfileData?market.skills.filter(s=>c.skills.includes(s.skill)&&!s.present):[];
  return {...c,directCount:direct.length,relatedCount:related.length,gapCount:market.hasProfileData?gapRows.length:null,missingSkills:missing,priority:direct.length*5+(market.hasProfileData?gapRows.length:0),examples:direct.slice(0,3).map(j=>({id:j.id,title:j.title,company:j.company}))};
 }).sort((a,b)=>(["Obtenue","Écartée"].includes(a.status)?1:0)-(["Obtenue","Écartée"].includes(b.status)?1:0)||b.priority-a.priority||b.relatedCount-a.relatedCount||a.name.localeCompare(b.name,"fr"));
 return {certifications:results,skills:market.skills,total:market.total,described:market.described,hasCv:market.hasCv,hasProfileData:market.hasProfileData,profileId:market.profileId,profileLabel:market.profileLabel,family};
}
export function certificationRepository(db){
 db.exec("CREATE TABLE IF NOT EXISTS certifications(id TEXT PRIMARY KEY,payload TEXT NOT NULL)");
 const records=()=>db.prepare("SELECT payload FROM certifications").all().map(row=>JSON.parse(row.payload));
 const write=c=>db.prepare("INSERT INTO certifications VALUES(?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload").run(c.id,JSON.stringify(c));
 function all(){
  const stored=new Map(records().map(c=>[c.id,c]));
  return [...CERT_CATALOG.map(c=>({...c,...defaultProgress,...stored.get(c.id),...c})),...records().filter(c=>c.custom).map(c=>({...defaultProgress,...c}))];
 }
 function requireCert(id){if(typeof id!=="string")fail("Identifiant de certification invalide.");const c=all().find(c=>c.id===id);if(!c)fail("Certification introuvable.",404);return c;}
 function create(b={}){
  if(records().filter(c=>c.custom).length>=100)fail("Maximum de 100 certifications personnalisées.");
  const name=clean(b.name,180),issuer=clean(b.issuer,100),url=safeUrl(b.url);
  if(!name||!issuer||!url||!url.startsWith("https:"))fail("Nom, organisme et lien HTTPS officiel requis.");
  if(!CATEGORIES.includes(b.family))fail("Famille de métier invalide.");
  const knownSkills=extractSkills(clean(b.skillText,500));
  const aliases=clean(b.aliasText,500).split(",").map(x=>x.trim()).filter(x=>x.length>=3).slice(0,15);
  const item={id:randomUUID(),name,issuer,url,skills:knownSkills,aliases,family:b.family,kind:b.kind==="Attestation de formation"?"Attestation de formation":"Certification",custom:true,checkedOn:"",...defaultProgress,updatedAt:stamp()};write(item);return item;
 }
 function update(id,b={}){
  const old=requireCert(id),next={...old};
  if(Object.hasOwn(b,"status")){if(!CERT_STATUSES.includes(b.status))fail("Statut invalide.");next.status=b.status;}
  if(Object.hasOwn(b,"progress")){if(!Number.isFinite(b.progress)||b.progress<0||b.progress>100)fail("Progression invalide.");next.progress=Math.round(b.progress);}
  if(Object.hasOwn(b,"costEur")){if(b.costEur!==null&&(!Number.isFinite(b.costEur)||b.costEur<0||b.costEur>50000))fail("Prix invalide.");next.costEur=b.costEur;}
  for(const key of ["plannedDate","obtainedDate","expiryDate","priceCheckedOn"])if(Object.hasOwn(b,key))next[key]=date(b[key]);
  if(Object.hasOwn(b,"notes"))next.notes=clean(b.notes,4000);
  if(next.status==="Obtenue"){if(!next.obtainedDate)fail("Date d'obtention requise pour marquer la certification obtenue.");next.progress=100;}
  if(next.expiryDate&&next.obtainedDate&&next.expiryDate<next.obtainedDate)fail("Date d'expiration antérieure à l'obtention.");
  if(next.costEur!==null&&!next.priceCheckedOn)fail("Indique la date de vérification du prix.");
  next.updatedAt=stamp();write(next);return next;
 }
 return {all,requireCert,create,update,records};
}
