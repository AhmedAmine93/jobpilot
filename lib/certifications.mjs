import {MULTI_SECTOR_CATALOG} from "./cert-catalog.mjs";
import {randomUUID} from "node:crypto";
import {CATEGORIES,extractSkills,normalize,safeUrl,skillInCv} from "../public/core.mjs";

// Official program pages checked on 2026-12-20. Prices and exam availability
// are intentionally not inferred; the candidate can record a verified euro price.
const seed=(id,name,issuer,url,skills,aliases,family,kind="Certification",publicPrice=null)=>({id,name,issuer,url,skills,aliases,family,kind,publicPrice,officialHours:null,requiresCheck:true,access:"Vérifier l’accès individuel, les conditions, le coût total et la disponibilité auprès de l’organisme.",checkedOn:"2026-12-20",custom:false});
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
 seed("databricks-data-engineer","Databricks Certified Data Engineer Associate","Databricks","https://www.databricks.com/learn/certification/data-engineer-associate",["Databricks","Spark","ETL / migration"],["databricks certified data engineer associate","databricks data engineer associate"],"Data / BI"),
 ...MULTI_SECTOR_CATALOG
];
export const CERT_STATUSES=["À évaluer","À préparer","En cours","Examen planifié","Obtenue","Écartée"];
export const CERT_KINDS=["Certification","Certification éditeur","Attestation de formation","Badge numérique","Titre professionnel","Certificat de formation","Test de langue"];
const clean=(v,n)=>String(v??"").trim().slice(0,n);
function fail(message,status=400){throw Object.assign(Error(message),{status});}
const defaultProgress={status:"À évaluer",progress:0,plannedDate:"",obtainedDate:"",expiryDate:"",costEur:null,priceCheckedOn:"",estimatedHours:null,requirementsConfirmed:false,notes:"",progressRevision:0};
const validDate=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
function date(value){if(value==="")return "";if(!validDate(value))fail("Date invalide.");return value;}
const mentions=(text,aliases)=>aliases.some(a=>normalize(a)&&text.includes(" "+normalize(a)+" "));
const skillsIn=(text,extra)=>{const normalized=" "+normalize(text)+" ";return [...new Set([...extractSkills(String(text??"")),...extra.filter(s=>mentions(normalized,[s]))])];};
const certKey=(c)=>normalize(c.name||c.title)+"|"+normalize(c.issuer||c.organization);
export function marketSkills(jobs,profile,family="",extraSkills=[]){
 const sample=jobs.filter(j=>!["Refus","Archivée"].includes(j.status)&&(!family||j.category===family));
 const cv=String(profile?.cv||""),cvSkills=new Set(skillsIn(cv,extraSkills).filter(s=>skillInCv(cv,s).state!=="denied")),declaredSkills=new Map();
 for(const s of profile?.candidate?.skills||[])if(Number.isInteger(s.level)&&s.level>0){for(const k of skillsIn(s.name,extraSkills))declaredSkills.set(k,Math.max(declaredSkills.get(k)||0,s.level));}
 const declared=new Set(declaredSkills.keys()),known=new Set([...cvSkills,...declared]),hasCv=!!cv.trim(),hasProfileData=hasCv||declared.size>0,counts=new Map();
 const rows=sample.map(j=>{const value=[j.title,j.skills,j.description].filter(Boolean).join(" "),text=" "+normalize(value)+" ",skills=skillsIn(value,extraSkills);for(const skill of skills)counts.set(skill,(counts.get(skill)||0)+1);return {job:j,text,skills};});
 const skills=[...counts.entries()].map(([skill,count])=>({skill,count,present:hasProfileData?known.has(skill):null,source:cvSkills.has(skill)?"cv":declared.has(skill)?"profile":null,level:declaredSkills.get(skill)??null})).sort((a,b)=>b.count-a.count||a.skill.localeCompare(b.skill,"fr"));
 return {rows,skills,known,hasCv,hasProfileData,total:sample.length,described:sample.filter(j=>j.description).length,profileId:profile?.id||"",profileLabel:profile?.label||"CV actif"};
}
// Ownership is a declared fact, never inferred from keywords in a CV or from
// the fact that a course covers the same skill as another qualification.
export function ownership(c,profile,today=new Date().toISOString().slice(0,10)){
 const entries=(profile?.candidate?.certifications||[]).filter(q=>certKey(q)===certKey(c)&&["obtenue","expirée"].includes(q.status));
 const valid=(obtained,expiry)=>validDate(obtained)&&obtained<=today&&(!expiry||validDate(expiry)&&expiry>=today);
 if(c.status==="Obtenue"&&valid(c.obtainedDate,c.expiryDate))return {state:"held",source:"tracking"};
 const held=entries.find(q=>q.status==="obtenue"&&valid(q.obtained,q.expiry));
 if(held)return {state:"held",source:"profile"};
 if(c.status==="Obtenue"&&c.expiryDate&&c.expiryDate<today||entries.some(q=>q.status==="expirée"||q.expiry&&q.expiry<today))return {state:"expired",source:c.status==="Obtenue"?"tracking":"profile"};
 return {state:"not_declared",source:null};
}
export function scoreCertifications(catalog,jobs,profile,family="",today=new Date().toISOString().slice(0,10)){
 const extra=[...new Set(catalog.flatMap(c=>c.skills||[]))],market=marketSkills(jobs,profile,family,extra);
 const results=catalog.map(c=>{
  const direct=[],related=[],gapRows=[];
  for(const row of market.rows){
   const exact=mentions(row.text,c.aliases||[]),linked=row.skills.filter(s=>c.skills.includes(s));
   if(exact)direct.push(row.job);
   if(linked.length)related.push(row.job);
   if(market.hasProfileData&&linked.some(s=>!market.known.has(s)))gapRows.push(row.job);
  }
  const missing=market.hasProfileData?market.skills.filter(s=>c.skills.includes(s.skill)&&!s.present):[];
  const developmentSkills=market.skills.filter(s=>c.skills.includes(s.skill)&&s.level!==null&&s.level<3);
  const own=ownership(c,profile,today);
  return {...c,ownership:own,directCount:direct.length,relatedCount:related.length,gapCount:market.hasProfileData?gapRows.length:null,missingSkills:missing,developmentSkills,priority:direct.length*5+(market.hasProfileData?gapRows.length:0),examples:direct.slice(0,3).map(j=>({id:j.id,title:j.title,company:j.company})),relatedExamples:related.slice(0,3).map(j=>({id:j.id,title:j.title,company:j.company}))};
 }).sort((a,b)=>(a.ownership.state==="held"||a.status==="Écartée"?1:0)-(b.ownership.state==="held"||b.status==="Écartée"?1:0)||b.priority-a.priority||b.relatedCount-a.relatedCount||a.name.localeCompare(b.name,"fr"));
 return {certifications:results,skills:market.skills,total:market.total,described:market.described,hasCv:market.hasCv,hasProfileData:market.hasProfileData,profileId:market.profileId,profileLabel:market.profileLabel,profileVersion:profile?.version??1,family};
}
export function certificationRepository(db,{legacyProfileId="principal",clock=()=>Date.now(),activity=null}={}){
 db.exec(`CREATE TABLE IF NOT EXISTS certifications(id TEXT PRIMARY KEY,payload TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS certification_profile_progress(profile_id TEXT NOT NULL,cert_id TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(profile_id,cert_id));
 CREATE TABLE IF NOT EXISTS certification_migrations(name TEXT PRIMARY KEY);`);
 const now=()=>new Date(clock()).toISOString(),today=()=>now().slice(0,10);
 const records=()=>db.prepare("SELECT payload FROM certifications").all().map(row=>JSON.parse(row.payload));
 const rawProgress=(profileId,certId)=>JSON.parse(db.prepare("SELECT payload FROM certification_profile_progress WHERE profile_id=? AND cert_id=?").get(profileId,certId)?.payload||"{}");
 const progressOnly=c=>Object.fromEntries(Object.keys(defaultProgress).filter(k=>Object.hasOwn(c,k)).map(k=>[k,c[k]]));
 const writeProgress=(profileId,certId,p)=>db.prepare("INSERT INTO certification_profile_progress VALUES(?,?,?) ON CONFLICT(profile_id,cert_id) DO UPDATE SET payload=excluded.payload").run(profileId,certId,JSON.stringify(p));
 const tx=fn=>{db.exec("SAVEPOINT certification_change");try{const r=fn();db.exec("RELEASE certification_change");return r;}catch(e){db.exec("ROLLBACK TO certification_change; RELEASE certification_change");throw e;}};
 tx(()=>{if(!db.prepare("SELECT name FROM certification_migrations WHERE name='profile-progress-v1'").get()){
  for(const c of records())if(c.id&&Object.keys(progressOnly(c)).length){writeProgress(legacyProfileId,c.id,{...defaultProgress,...progressOnly(c),progressRevision:1,updatedAt:c.updatedAt||now()});}
  db.prepare("INSERT INTO certification_migrations VALUES('profile-progress-v1')").run();
 }});
 db.exec("CREATE TABLE IF NOT EXISTS certification_link_reviews(profile_id TEXT NOT NULL,cert_id TEXT NOT NULL,checked_on TEXT NOT NULL,url TEXT NOT NULL,status TEXT NOT NULL,PRIMARY KEY(profile_id,cert_id))");
 function reviewLink(id,b,profileId=legacyProfileId){const c=requireCert(id,profileId),checked=date(b.checkedOn);if(b.confirm!==true||!checked||checked>today()||b.url!==c.url||!["accessible","unavailable","changed"].includes(b.status))fail("Confirme la référence exacte et la date réelle.");
  db.prepare("INSERT INTO certification_link_reviews VALUES(?,?,?,?,?) ON CONFLICT(profile_id,cert_id) DO UPDATE SET checked_on=excluded.checked_on,url=excluded.url,status=excluded.status").run(profileId,id,checked,c.url,b.status);return {checkedOn:checked,status:b.status,url:c.url,source:"déclaration du candidat"};}
 function catalog(){return [...CERT_CATALOG,...records().filter(c=>c.custom).map(c=>{const {status,progress,plannedDate,obtainedDate,expiryDate,costEur,priceCheckedOn,estimatedHours,requirementsConfirmed,notes,progressRevision,updatedAt,...meta}=c;return meta;})];}
 function all(profileId=legacyProfileId){const progress=new Map(db.prepare("SELECT cert_id,payload FROM certification_profile_progress WHERE profile_id=?").all(profileId).map(row=>[row.cert_id,JSON.parse(row.payload)]));const reviews=new Map(db.prepare("SELECT cert_id,checked_on,url,status FROM certification_link_reviews WHERE profile_id=?").all(profileId).map(r=>[r.cert_id,r]));return catalog().map(c=>({...c,...defaultProgress,...progress.get(c.id),linkReview:reviews.get(c.id)||null}));}
 function requireCert(id,profileId=legacyProfileId){if(typeof id!=="string")fail("Identifiant de certification invalide.");const c=catalog().find(c=>c.id===id);if(!c)fail("Certification introuvable.",404);return {...c,...defaultProgress,...rawProgress(profileId,id)};}
 function create(b={},profileId=legacyProfileId){
  if(records().filter(c=>c.custom).length>=100)fail("Maximum de 100 certifications personnalisées.");
  const name=clean(b.name,180),issuer=clean(b.issuer,100),url=safeUrl(b.url);
  if(!name||!issuer||!url||!url.startsWith("https:")||new URL(url).username||new URL(url).password)fail("Nom, organisme et lien HTTPS officiel sans identifiants requis.");
  if(!CATEGORIES.includes(b.family))fail("Famille de métier invalide.");
  if(catalog().some(c=>certKey(c)===certKey({name,issuer})))fail("Ce programme figure déjà au catalogue.",409);
  const raw=clean(b.skillText,500).split(/[,;\n]/).map(s=>s.trim()).filter(x=>x.length>=3&&x.length<=60);
  const knownSkills=[...new Set(raw.flatMap(x=>{const known=extractSkills(x);return known.length?known:[x];}))].slice(0,20);
  const aliases=clean(b.aliasText,500).split(",").map(x=>x.trim()).filter(x=>x.length>=3).slice(0,15);
  const item={id:randomUUID(),name,issuer,url,skills:knownSkills,aliases,family:b.family,kind:CERT_KINDS.includes(b.kind)?b.kind:"Certification",custom:true,checkedOn:"",publicPrice:null,officialHours:null,requiresCheck:true,access:"Lien déclaré par le candidat. Vérifier l’organisme, l’accès et le coût complet."};
  db.prepare("INSERT INTO certifications VALUES(?,?)").run(item.id,JSON.stringify(item));return requireCert(item.id,profileId);
 }
 function update(id,b={},profileId=legacyProfileId){
  const old=requireCert(id,profileId),next={...defaultProgress,...progressOnly(old)};
  if(b.expectedRevision!==undefined&&b.expectedRevision!==old.progressRevision)fail("Suivi modifié : recharge-le.",409);
  if(Object.hasOwn(b,"status")){if(!CERT_STATUSES.includes(b.status))fail("Statut invalide.");next.status=b.status;}
  if(Object.hasOwn(b,"progress")){if(!Number.isFinite(b.progress)||b.progress<0||b.progress>100)fail("Progression invalide.");next.progress=Math.round(b.progress);}
  if(Object.hasOwn(b,"costEur")){if(b.costEur!==null&&(!Number.isFinite(b.costEur)||b.costEur<0||b.costEur>50000))fail("Prix invalide.");next.costEur=b.costEur===null?null:Math.round(b.costEur*100)/100;}
  if(Object.hasOwn(b,"estimatedHours")){if(b.estimatedHours!==null&&(!Number.isFinite(b.estimatedHours)||b.estimatedHours<0.5||b.estimatedHours>3000))fail("Temps estimé invalide (0,5 à 3000 h).");next.estimatedHours=b.estimatedHours===null?null:Math.round(b.estimatedHours*2)/2;}
  if(Object.hasOwn(b,"requirementsConfirmed")){if(typeof b.requirementsConfirmed!=="boolean")fail("Confirmation des conditions invalide.");next.requirementsConfirmed=b.requirementsConfirmed;}
  for(const key of ["plannedDate","obtainedDate","expiryDate","priceCheckedOn"])if(Object.hasOwn(b,key))next[key]=date(b[key]);
  if(Object.hasOwn(b,"notes"))next.notes=clean(b.notes,4000);
  if(next.status==="Obtenue"){if(!next.obtainedDate||next.obtainedDate>today())fail("Date d'obtention réelle requise pour marquer la certification obtenue.");next.progress=100;}
  if(next.expiryDate&&next.obtainedDate&&next.expiryDate<next.obtainedDate)fail("Date d'expiration antérieure à l'obtention.");
  if(next.costEur!==null&&(!next.priceCheckedOn||next.priceCheckedOn>today()))fail("Indique la date de vérification du prix (non future).");
  const changed=Object.keys(defaultProgress).filter(k=>k!=="progressRevision").some(k=>next[k]!==old[k]);if(!changed)return old;
  next.progressRevision=old.progressRevision+1;next.updatedAt=now();
  return tx(()=>{writeProgress(profileId,id,next);
   activity?.emit(next.status==="Obtenue"&&old.status!=="Obtenue"?"certification.obtained":"learning.progress.updated",{actor:"candidate",profileId,entityKind:"certification",entityId:id,dedup:String(next.progressRevision)});
   return requireCert(id,profileId);});
 }
 function mobileProgress(id,b,profileId){
  if(!b||Object.keys(b).some(k=>!["expectedRevision","progress"].includes(k))||!Number.isInteger(b.expectedRevision)||!Number.isInteger(b.progress)||b.progress<0||b.progress>100)fail("Progression mobile invalide.");
  const c=requireCert(id,profileId);
  if(["Obtenue","Écartée"].includes(c.status))fail("Programme non modifiable depuis le compagnon.",409);
  return update(id,{expectedRevision:b.expectedRevision,progress:b.progress,status:c.status==="Examen planifié"?"Examen planifié":"En cours"},profileId);
 }
 const progressRecords=()=>db.prepare("SELECT profile_id,cert_id,payload FROM certification_profile_progress").all().map(r=>({profileId:r.profile_id,certId:r.cert_id,...JSON.parse(r.payload)}));
 return {all,requireCert,create,update,reviewLink,mobileProgress,records,progressRecords};
}
