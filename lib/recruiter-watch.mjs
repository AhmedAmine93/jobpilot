import { checkAutomaticSource } from "./source-policy.mjs";
import { isRefusal } from "./deferral.mjs";
import {atomically} from "./audit.mjs";
import {fetchPublicFeed} from "./public-feeds.mjs";
// Guetteur: explicit professional/public evidence, no automated social-account access.
import {createHash,randomUUID} from "node:crypto";
import {normalize,CATEGORIES} from "../public/core.mjs";
import {inspectMailText} from "./mail-security.mjs";
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const hash=x=>createHash("sha256").update(String(x)).digest("hex");
const fields=(b,allowed)=>{if(!b||typeof b!=="object"||Array.isArray(b)||Object.keys(b).some(k=>!allowed.includes(k)))fail("Champ hors contrat.");};
const text=(v,max,required=false)=>{if(v===undefined&&!required)return "";if(typeof v!=="string"||v.length>max||required&&!v.trim()||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(v))fail("Texte invalide.");return v.trim();};
const safeText=(v,max,required=false)=>{const s=text(v,max,required),r=inspectMailText(s);if(r.blocked)fail("Contenu suspect : ne pas transmettre aux agents.",422);return r.text;};
const publicUrl=v=>{let u;try{u=new URL(v);}catch{fail("Lien HTTPS public requis.");}if(u.protocol!=="https:"||u.username||u.password||!u.hostname.includes(".")||/^(?:localhost|\d+\.|\[)/i.test(u.hostname)||/\.(?:local|internal|test|localhost)$/i.test(u.hostname)||u.href.length>1000)fail("Lien HTTPS public requis.");u.hash="";for(const k of [...u.searchParams.keys()])if(/^utm_|^trk$|^trackingId$/i.test(k))u.searchParams.delete(k);return u.href;};
const email=v=>/^[^\s@<>;,]+@[^\s@<>;,]+\.[^\s@<>;,]+$/.test(v)&&v.length<=250;
const phone=v=>/^\+[1-9]\d{7,14}$/.test(v);
const STALE_DAYS=60;
/** État d’un flux dont le site a refusé la lecture : il dure jusqu’à la vérification du candidat. */
const REFUSED="refused";
const CHANNELS=["email","phone","platform"];
const states=["replied","declined","no_response"];
export function discoveryLinks(keywords,location=""){
 const q=safeText(keywords,120,true)+" "+safeText(location,100)+" (recrutement OR hiring OR recrute)";
 return [
  {platform:"LinkedIn – publications",url:"https://www.linkedin.com/search/results/content/?"+new URLSearchParams({keywords:q})},
  {platform:"Publications indexées – LinkedIn",url:"https://www.google.com/search?"+new URLSearchParams({q:"site:linkedin.com/posts/ "+q})},
  {platform:"Publications – autres réseaux",url:"https://www.google.com/search?"+new URLSearchParams({q:"(site:linkedin.com/posts/ OR site:facebook.com OR site:mastodon.social OR site:bsky.app) "+q})},
  {platform:"Recruteurs et cabinets",url:"https://www.google.com/search?"+new URLSearchParams({q:"recruteur cabinet chasse de tête "+q})}
 ];
}
export function classifyPublication(value,keywords=""){
 const checked=inspectMailText(value);if(checked.blocked)return {state:"quarantine",signals:[]};
 const t=normalize(checked.text),terms=normalize(keywords).split(" ").filter(Boolean);
 const signals=[];
 if(/\b(?:recrutons|recrute|recrutement|hiring|job opening|poste a pourvoir|offre d emploi|cherche un|cherche une|looking for|recherche un|recherche une)\b/.test(t))signals.push("recruitment");
 if(/\b(?:candidature|cv|postuler|apply|contactez|contact me|dm|envoyer)\b/.test(t))signals.push("call-to-action");
 if(terms.length&&terms.some(k=>(" "+t+" ").includes(" "+k+" ")))signals.push("keyword");
 return {state:signals.includes("recruitment")&&(signals.includes("keyword")||!terms.length||signals.includes("call-to-action"))?"lead":"review",signals};
}
export function recruiterWatch(db,{seal,unseal,activity,importOffer,accounts,profile,clock=Date.now,fetchFeed=fetchPublicFeed,external=true,companyOpposed=()=>false}){
 const now=()=>new Date(clock()).toISOString(),emit=(p,type,id)=>activity?.emit(type,{profileId:p,actor:"watcher",entityKind:"recruiter",entityId:id,dedup:id});
 db.exec(`CREATE TABLE IF NOT EXISTS recruiter_publications(id TEXT PRIMARY KEY,profile_id TEXT NOT NULL,source_hash TEXT NOT NULL,payload TEXT NOT NULL,state TEXT NOT NULL,created TEXT NOT NULL,UNIQUE(profile_id,source_hash));
 CREATE TABLE IF NOT EXISTS recruiter_contacts(id TEXT PRIMARY KEY,profile_id TEXT NOT NULL,company_key TEXT NOT NULL,channel_key TEXT NOT NULL,payload TEXT NOT NULL,blocked INTEGER NOT NULL DEFAULT 0,verified TEXT NOT NULL,UNIQUE(profile_id,channel_key));
 CREATE INDEX IF NOT EXISTS recruiter_company ON recruiter_contacts(profile_id,company_key);
 CREATE TABLE IF NOT EXISTS recruiter_outreach(id TEXT PRIMARY KEY,profile_id TEXT NOT NULL,contact_id TEXT NOT NULL,account_id TEXT,intent_id TEXT,state TEXT NOT NULL,outcome TEXT,created TEXT NOT NULL,updated TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS recruiter_outreach_profile ON recruiter_outreach(profile_id,created);
 CREATE INDEX IF NOT EXISTS recruiter_outreach_contact ON recruiter_outreach(profile_id,contact_id,created);
 CREATE TABLE IF NOT EXISTS recruiter_feeds(id TEXT PRIMARY KEY,profile_id TEXT NOT NULL,source_hash TEXT NOT NULL,payload TEXT NOT NULL,auto INTEGER NOT NULL DEFAULT 0,last_attempt TEXT,last_state TEXT,UNIQUE(profile_id,source_hash));
 CREATE TABLE IF NOT EXISTS recruiter_watch_settings(profile_id TEXT PRIMARY KEY,keywords TEXT NOT NULL,location TEXT NOT NULL);`);
 if(!db.prepare("PRAGMA table_info(recruiter_feeds)").all().some(c=>c.name==="paused_until"))db.exec("ALTER TABLE recruiter_feeds ADD COLUMN paused_until TEXT");
 atomically(db,()=>{for(const r of db.prepare("SELECT id,profile_id FROM recruiter_outreach WHERE state='sending'").all()){db.prepare("UPDATE recruiter_outreach SET state='uncertain' WHERE id=?").run(r.id);emit(r.profile_id,"watcher.outreach.uncertain",r.id);}});
 const cfg=p=>db.prepare("SELECT keywords,location FROM recruiter_watch_settings WHERE profile_id=?").get(p)||{keywords:"",location:""};
 const list=p=>({settings:cfg(p),feeds:db.prepare("SELECT * FROM recruiter_feeds WHERE profile_id=?").all(p).map(r=>({id:r.id,auto:!!r.auto,lastAttempt:r.last_attempt,lastState:r.last_state,refused:r.last_state===REFUSED,...unseal(r.payload)})),publications:db.prepare("SELECT * FROM recruiter_publications WHERE profile_id=? ORDER BY created DESC LIMIT 100").all(p).map(r=>({id:r.id,state:r.state,created:r.created,...unseal(r.payload)})),contacts:db.prepare("SELECT * FROM recruiter_contacts WHERE profile_id=? ORDER BY verified DESC LIMIT 300").all(p).map(r=>({id:r.id,blocked:!!r.blocked,verified:r.verified,...unseal(r.payload)})).filter(c=>!c.erased),outreach:db.prepare("SELECT id,contact_id,state,outcome,created,updated FROM recruiter_outreach WHERE profile_id=? ORDER BY created DESC LIMIT 100").all(p)});
 const getContact=(p,id,erasedToo=false)=>{const r=typeof id==="string"&&db.prepare("SELECT * FROM recruiter_contacts WHERE id=? AND profile_id=?").get(id,p);const data=r&&unseal(r.payload);if(!data||data.erased&&!erasedToo)fail("Contact introuvable.",404);return {...r,data};};
 function config(p,b){fields(b,["keywords","location"]);const keywords=safeText(b.keywords,120,true),location=safeText(b.location,100);db.prepare("INSERT INTO recruiter_watch_settings VALUES(?,?,?) ON CONFLICT(profile_id) DO UPDATE SET keywords=excluded.keywords,location=excluded.location").run(p,keywords,location);return {keywords,location,links:discoveryLinks(keywords,location)};}
 function capture(p,b){fields(b,["url","company","author","text","published","confirmPublic"]);if(b.confirmPublic!==true)fail("Confirme la provenance publique autorisée.",403);const url=publicUrl(b.url),company=safeText(b.company,200),author=safeText(b.author,150),raw=text(b.text,12000,true),checked=inspectMailText(raw),published=text(b.published,40);if(published&&!Number.isFinite(Date.parse(published)))fail("Date invalide.");
  if(db.prepare("SELECT COUNT(*) AS n FROM recruiter_publications WHERE profile_id=?").get(p).n>=500)fail("Limite de 500 publications. Supprime les éléments obsolètes.",429);
  const old=db.prepare("SELECT id,state FROM recruiter_publications WHERE profile_id=? AND source_hash=?").get(p,hash(url));if(old)return {...old,duplicate:true};
  const id=randomUUID(),state=checked.blocked?"quarantine":"pending";db.prepare("INSERT INTO recruiter_publications VALUES(?,?,?,?,?,?)").run(id,p,hash(url),seal({url,company,author,text:checked.blocked?"":checked.text,published,signals:[],flags:checked.flags}),state,now());if(state==="quarantine")emit(p,"watcher.quarantined",id);return {id,state};
 }
 function addFeed(p,b){fields(b,["url","company","auto","confirmAuthorized"]);if(b.confirmAuthorized!==true||typeof b.auto!=="boolean")fail("Confirme la collecte autorisée du flux.",403);const url=publicUrl(b.url),company=safeText(b.company,200,true);checkAutomaticSource(url);if(new URL(url).port&&new URL(url).port!=="443")fail("Flux HTTPS port 443 requis.");const old=db.prepare("SELECT id FROM recruiter_feeds WHERE profile_id=? AND source_hash=?").get(p,hash(url));if(old){db.prepare("UPDATE recruiter_feeds SET auto=?,payload=? WHERE id=? AND profile_id=?").run(Number(b.auto),seal({url,company}),old.id,p);return old;}if(db.prepare("SELECT COUNT(*) AS n FROM recruiter_feeds WHERE profile_id=?").get(p).n>=5)fail("Maximum cinq flux autorisés.",429);const id=randomUUID();db.prepare("INSERT INTO recruiter_feeds(id,profile_id,source_hash,payload,auto,last_attempt,last_state) VALUES(?,?,?,?,?,NULL,NULL)").run(id,p,hash(url),seal({url,company}),Number(b.auto));return {id};}
 function delFeed(p,id,b){fields(b,["confirm"]);if(b.confirm!==true)fail("Confirme la suppression.");return {removed:!!db.prepare("DELETE FROM recruiter_feeds WHERE profile_id=? AND id=?").run(p,id).changes};}
 const cutoff=()=>new Date(clock()-6*3600000).toISOString();
 // Planifié ou à la main, un flux ne se lit que par ici. Un refus n'a pas d'heure de fin : il attend `reopenFeed`.
 const READABLE="profile_id=? AND (last_attempt IS NULL OR last_attempt<=?) AND (paused_until IS NULL OR paused_until<=?) AND COALESCE(last_state,'')<>'"+REFUSED+"'";
 const due=p=>external&&!!db.prepare("SELECT 1 FROM recruiter_feeds WHERE "+READABLE+" AND auto=1 LIMIT 1").get(p,cutoff(),now());
 /** Geste du candidat : il a vérifié que ce flux lui est ouvert. Un quota demandé par le site se respecte. */
 function reopenFeed(p,id,b){
  fields(b,["confirm"]);if(b.confirm!==true)fail("Confirme que tu as vérifié l’accès à ce flux.");
  const r=typeof id==="string"&&db.prepare("SELECT last_state FROM recruiter_feeds WHERE id=? AND profile_id=?").get(id,p);if(!r)fail("Flux introuvable.",404);
  if(r.last_state!==REFUSED)fail("Ce flux n’est pas refusé : il repart seul à son heure.",409);
  db.prepare("UPDATE recruiter_feeds SET last_state=NULL,last_attempt=NULL,paused_until=NULL WHERE id=? AND profile_id=?").run(id,p);
  return {reopened:true};
 }
 // Un flux en pause ou en panne n'arrête que lui. `report` : une ligne par flux, avec sa raison et l'heure de reprise.
 async function collect(p,scheduled=false){
  if(!external)return {collected:0,sources:0,report:[]};
  let collected=0,sources=0;const report=[];
  for(const row of db.prepare("SELECT * FROM recruiter_feeds WHERE profile_id=? AND paused_until>? ORDER BY last_attempt").all(p,now()))report.push({key:"feed:"+row.id,name:unseal(row.payload).company+" · Flux",state:"paused",kind:"quota",found:0,reason:"Pause demandée par le site.",resumeAt:row.paused_until});
  for(const row of db.prepare("SELECT * FROM recruiter_feeds WHERE profile_id=? AND last_state=? ORDER BY last_attempt").all(p,REFUSED))report.push({key:"feed:"+row.id,name:unseal(row.payload).company+" · Flux",state:"refused",kind:"access",found:0,reason:"Le site a refusé la lecture. Vérifie l’accès, puis réactive ce flux.",resumeAt:null});
  const rows=db.prepare("SELECT * FROM recruiter_feeds WHERE "+READABLE+" AND (?=0 OR auto=1) ORDER BY last_attempt LIMIT 5").all(p,cutoff(),now(),Number(scheduled));
  const mark=(id,state,until=null)=>db.prepare("UPDATE recruiter_feeds SET last_state=?,paused_until=? WHERE id=? AND profile_id=?").run(state,until,id,p);
  for(const row of rows){
   const d=unseal(row.payload),line={key:"feed:"+row.id,name:d.company+" · Flux",state:"ok",kind:null,found:0,reason:null,resumeAt:null};report.push(line);
   db.prepare("UPDATE recruiter_feeds SET last_attempt=?,last_state='pending' WHERE id=? AND profile_id=?").run(now(),row.id,p);
   try{
    checkAutomaticSource(d.url);
    for(const x of await fetchFeed(d.url)){try{const r=capture(p,{url:x.url,company:d.company,text:(x.title+"\n"+x.summary).slice(0,12000),published:x.published,confirmPublic:true});if(!r.duplicate){collected++;line.found++;}}catch{/* une entrée illisible n'arrête pas le flux */}}
    sources++;mark(row.id,"ok");
   }catch(e){
    if(e.code==="stopped"||e.code==="emergency"||e.code==="profile_changed")throw e;
    const quota=e.status===429,refused=isRefusal(e),until=quota?new Date(Number.isFinite(e.retryAt)?e.retryAt:clock()+24*3600000).toISOString():null;
    mark(row.id,refused?REFUSED:"blocked",until);
    Object.assign(line,{state:quota?"paused":refused?"refused":"failed",kind:quota?"quota":refused?"access":"outage",reason:String(e.message||"Flux indisponible.").slice(0,200),resumeAt:until??(refused?null:new Date(clock()+6*3600000).toISOString())});
   }
  }
  return {collected,sources,report};
 }
 function scan(p){const rows=db.prepare("SELECT * FROM recruiter_publications WHERE profile_id=? AND state='pending' ORDER BY created LIMIT 30").all(p);let leads=0,review=0;for(const row of rows){const data=unseal(row.payload),result=classifyPublication(data.text,cfg(p).keywords);
   // Une vieille publication n'est pas annoncée comme une piste : le candidat vérifie d'abord qu'elle tient toujours.
   if(result.state==="lead"&&Date.parse(data.published)<clock()-STALE_DAYS*86400000)Object.assign(result,{state:"review",signals:[...result.signals,"old"]});
   db.prepare("UPDATE recruiter_publications SET state=?,payload=? WHERE id=? AND profile_id=? AND state='pending'").run(result.state,seal({...data,text:result.state==="quarantine"?"":data.text,signals:result.signals}),row.id,p);if(result.state==="lead"){leads++;emit(p,"watcher.lead.detected",row.id);}else if(result.state==="quarantine")emit(p,"watcher.quarantined",row.id);else review++;}
  return {processed:rows.length,leads,review,remaining:db.prepare("SELECT COUNT(*) AS n FROM recruiter_publications WHERE profile_id=? AND state='pending'").get(p).n};
 }
 function promote(p,id,b){fields(b,["title","company","location","category","description","confirm"]);if(b.confirm!==true)fail("Confirme les faits de la publication.",403);const r=db.prepare("SELECT * FROM recruiter_publications WHERE id=? AND profile_id=?").get(id,p);if(!r||!["lead","review"].includes(r.state))fail("Publication non éligible.",409);const d=unseal(r.payload);if(!CATEGORIES.includes(b.category))fail("Famille invalide.");const row={title:safeText(b.title,300,true),company:safeText(b.company,200,true),location:safeText(b.location,200),category:b.category,description:safeText(b.description,10000,true),published:d.published,url:d.url,source:"Guetteur · publication vérifiée manuellement",sourceId:"publication:"+id};const out=importOffer([row],p);if(out.added||out.duplicates){db.prepare("UPDATE recruiter_publications SET state='promoted' WHERE id=? AND profile_id=?").run(id,p);emit(p,"watcher.lead.promoted",id);}return out;}
 /** L'annonce est décrite par le site de l'entreprise : elle est déjà une offre, il n'y a plus rien à confirmer. */
 function markImported(p,id){return !!db.prepare("UPDATE recruiter_publications SET state='promoted' WHERE id=? AND profile_id=? AND state IN ('pending','lead','review')").run(id,p).changes;}
 function addContact(p,b){fields(b,["company","name","role","sourceUrl","channel","destination","confirmProfessional"]);if(b.confirmProfessional!==true)fail("Confirme que ce canal est publié pour un contact professionnel.",403);const company=safeText(b.company,200,true),name=safeText(b.name,150),role=safeText(b.role,120,true);if(companyOpposed(p,company))fail("Cabinet opposé : aucun contact.",403);const sourceUrl=publicUrl(b.sourceUrl),channel=b.channel;if(!CHANNELS.includes(channel))fail("Canal invalide.");let destination=safeText(b.destination,1000,true);
  if(channel==="email"){destination=destination.toLowerCase();if(!email(destination))fail("Adresse professionnelle unique requise.");}else if(channel==="phone"){destination=destination.replace(/[\s()-]/g,"");if(!phone(destination))fail("Numéro professionnel au format international requis.");}else destination=publicUrl(destination);
  const key=hash(channel+"|"+destination),old=db.prepare("SELECT id,blocked FROM recruiter_contacts WHERE profile_id=? AND channel_key=?").get(p,key);if(old){const entry=getContact(p,old.id,true);
   // Un contact effacé puis publié à nouveau reprend sa place ; une opposition, elle, reste.
   if(entry.data.erased&&!old.blocked){db.prepare("UPDATE recruiter_contacts SET company_key=?,payload=?,verified=? WHERE id=? AND profile_id=?").run(hash(normalize(company)),seal({company,name,role,sourceUrl,channel,destination}),now(),old.id,p);emit(p,"watcher.contact.saved",old.id);return {id:old.id};}
   return {...old,duplicate:true};}
  if(db.prepare("SELECT COUNT(*) AS n FROM recruiter_contacts WHERE profile_id=?").get(p).n>=300)fail("Carnet plein (300 canaux).",429);
  const id=randomUUID();db.prepare("INSERT INTO recruiter_contacts VALUES(?,?,?,?,?,0,?)").run(id,p,hash(normalize(company)),key,seal({company,name,role,sourceUrl,channel,destination}),now());emit(p,"watcher.contact.saved",id);return {id};
 }
 function block(p,id,b){fields(b,["confirm"]);if(b.confirm!==true)fail("Confirme l’opposition au contact.");getContact(p,id);if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='mailbox_send_intents'").get())db.prepare("UPDATE mailbox_send_intents SET state='cancelled',updated=? WHERE profile_id=? AND state='pending' AND id IN (SELECT intent_id FROM recruiter_outreach WHERE profile_id=? AND contact_id=?)").run(now(),p,p,id);db.prepare("UPDATE recruiter_contacts SET blocked=1 WHERE profile_id=? AND id=?").run(p,id);db.prepare("UPDATE recruiter_outreach SET state='cancelled',updated=? WHERE profile_id=? AND contact_id=? AND state='pending'").run(now(),p,id);return {blocked:true};}
 function reverify(p,id,b){fields(b,["confirmProfessional","sourceUrl"]);if(b.confirmProfessional!==true)fail("Confirme la vérification professionnelle.",403);const c=getContact(p,id);if(c.blocked)fail("Contact opposé.",403);db.prepare("UPDATE recruiter_contacts SET verified=?,payload=? WHERE profile_id=? AND id=?").run(now(),seal({...c.data,sourceUrl:publicUrl(b.sourceUrl)}),p,id);return {verified:true};}
 // Le canal ne se corrige pas : une autre adresse est un autre contact, sinon une opposition se contournerait.
 function editContact(p,id,b){
  fields(b,["company","name","role","sourceUrl","confirmProfessional"]);
  if(b.confirmProfessional!==true)fail("Confirme la vérification professionnelle.",403);
  const c=getContact(p,id),company=safeText(b.company,200,true);
  if(c.blocked||companyOpposed(p,company))fail("Contact opposé.",403);
  const data={...c.data,company,name:safeText(b.name,150),role:safeText(b.role,120,true),sourceUrl:publicUrl(b.sourceUrl)};
  db.prepare("UPDATE recruiter_contacts SET company_key=?,payload=?,verified=? WHERE id=? AND profile_id=?").run(hash(normalize(company)),seal(data),now(),id,p);
  return {id,...data};
 }
 // Effacer retire le nom, la fonction, l'adresse et la source. Une opposition ou une prise de contact laisse l'empreinte
 // du canal, sans donnée lisible : sans elle, la même personne pourrait être recontactée.
 function eraseContact(p,id,b){
  fields(b,["confirm"]);if(b.confirm!==true)fail("Confirme la suppression.");
  const c=getContact(p,id),used=db.prepare("SELECT state FROM recruiter_outreach WHERE profile_id=? AND contact_id=?").all(p,id);
  if(used.some(r=>["pending","sending"].includes(r.state)))fail("Un message à ce contact est en attente : annule-le ou termine-le d’abord.",409);
  if(!c.blocked&&!used.length)db.prepare("DELETE FROM recruiter_contacts WHERE id=? AND profile_id=?").run(id,p);
  else db.prepare("UPDATE recruiter_contacts SET company_key='',payload=? WHERE id=? AND profile_id=?").run(seal({erased:true,company:"Contact effacé",name:"",role:"",sourceUrl:"",channel:c.data.channel,destination:""}),id,p);
  return {removed:true,kept:c.blocked?"opposition":used.length?"historique":null};
 }
 function erasePublication(p,id,b){fields(b,["confirm"]);if(b.confirm!==true)fail("Confirme la suppression.");return {removed:!!db.prepare("DELETE FROM recruiter_publications WHERE profile_id=? AND id=?").run(p,id).changes};}
 function contactAllowed(p,c,exclude=null){if(c.blocked||companyOpposed(p,c.data.company))fail("Contact opposé : aucun envoi.",403);if(clock()-Date.parse(c.verified)>90*86400000)fail("Contact ancien : revérifie sa provenance avant une prise de contact.",409);
  if(db.prepare("SELECT 1 FROM recruiter_outreach WHERE profile_id=? AND contact_id=? AND id<>? AND created>=? AND state IN ('pending','sending','accepted','uncertain','declared')").get(p,c.id,exclude||"",new Date(clock()-7*86400000).toISOString()))fail("Une prise de contact est déjà enregistrée dans les sept derniers jours.",409);
  if(db.prepare("SELECT COUNT(*) AS n FROM recruiter_outreach WHERE profile_id=? AND id<>? AND created>=? AND state IN ('pending','sending','accepted','uncertain','declared')").get(p,exclude||"",new Date(clock()-86400000).toISOString()).n>=3)fail("Maximum de trois prises de contact spontanées par 24 h.",429);
 }
 function draft(p,id){const c=getContact(p,id);contactAllowed(p,c);const q=profile(p);return {contactId:id,channel:c.data.channel,destination:c.data.destination,subject:"Candidature spontanée",body:"Bonjour"+(c.data.name?" "+c.data.name:"")+",\n\nJe me permets de vous contacter au sujet de possibles opportunités au sein de "+c.data.company+". Seriez-vous disponible pour un échange sur les postes correspondant à mon profil ?\n\nBien cordialement,\n"+(q.name||"")};}
 function prepareEmail(p,id,b){fields(b,["accountId","expectedVersion","subject","body","versionId","confirm"]);const c=getContact(p,id);contactAllowed(p,c);if(c.data.channel!=="email"||b.confirm!==true)fail("Canal email et validation explicite requis.",403);
  const subject=safeText(b.subject,150,true),body=safeText(b.body,12000,true),intent=accounts.prepare(p,b.accountId,{to:c.data.destination,subject,body,versionId:b.versionId,expectedVersion:b.expectedVersion,confirm:true});const local=randomUUID();db.prepare("INSERT INTO recruiter_outreach VALUES(?,?,?,?,?,'pending',NULL,?,?)").run(local,p,id,b.accountId,intent.id,now(),now());return {id:local,intent};
 }
 async function executeEmail(p,id,b){fields(b,["digest","confirm"]);if(b.confirm!==true)fail("Validation finale requise.",403);const r=db.prepare("SELECT * FROM recruiter_outreach WHERE id=? AND profile_id=? AND state='pending'").get(id,p);if(!r)fail("Prise de contact absente ou déjà traitée.",409);const c=getContact(p,r.contact_id);contactAllowed(p,c,id);if(!db.prepare("UPDATE recruiter_outreach SET state='sending',updated=? WHERE id=? AND state='pending'").run(now(),id).changes)fail("Déjà traité.",409);try{const result=await accounts.execute(p,r.account_id,r.intent_id,b);const state=result.state==="accepted"?"accepted":"uncertain";atomically(db,()=>{db.prepare("UPDATE recruiter_outreach SET state=?,updated=? WHERE id=?").run(state,now(),id);emit(p,"watcher.outreach."+state,id);});return {state};}catch(e){atomically(db,()=>{db.prepare("UPDATE recruiter_outreach SET state='uncertain',updated=? WHERE id=?").run(now(),id);emit(p,"watcher.outreach.uncertain",id);});throw e;}}
 function record(p,id,b){fields(b,["confirm"]);if(b.confirm!==true)fail("Confirme que tu as effectué le contact toi-même.");const c=getContact(p,id);contactAllowed(p,c);const outreach=randomUUID();atomically(db,()=>{db.prepare("INSERT INTO recruiter_outreach VALUES(?,?,?,NULL,NULL,'declared',NULL,?,?)").run(outreach,p,id,now(),now());emit(p,"watcher.outreach.declared",outreach);});return {id:outreach,state:"declared"};}
 function outcome(p,id,b){fields(b,["outcome","confirm"]);if(b.confirm!==true||!states.includes(b.outcome))fail("Confirme le résultat observé.");if(!db.prepare("UPDATE recruiter_outreach SET outcome=?,updated=? WHERE id=? AND profile_id=? AND state IN ('accepted','declared')").run(b.outcome,now(),id,p).changes)fail("Contact non déclaré ou non accepté.",409);return {outcome:b.outcome};}
 function features(p,company){const cutoff=new Date(clock()-90*86400000).toISOString(),key=hash(normalize(company));const rows=db.prepare("SELECT blocked,verified FROM recruiter_contacts WHERE profile_id=? AND company_key=?").all(p,key);const available=rows.filter(r=>!r.blocked&&r.verified>=cutoff).length;const history=db.prepare("SELECT o.outcome FROM recruiter_outreach o JOIN recruiter_contacts c ON c.id=o.contact_id AND c.profile_id=o.profile_id WHERE o.profile_id=? AND c.company_key=? AND o.state IN ('accepted','declared') AND o.outcome IS NOT NULL AND o.created>=?").all(p,key,cutoff);return {contactAvailability:rows.length?Number(available>0):null,responseHistory:history.length>=5?(history.filter(r=>r.outcome==="replied").length+1)/(history.length+2):null,contactSample:history.length};}
 // Propose un rapprochement si l'adresse de l'expéditeur est exactement celle du contact. Le candidat confirme.
 function replies(p,messages){const rows=db.prepare("SELECT id,contact_id,created,outcome FROM recruiter_outreach WHERE profile_id=? AND state IN ('accepted','declared','uncertain') ORDER BY created DESC LIMIT 100").all(p);
  return rows.map(o=>{const c=getContact(p,o.contact_id,true),to=c.data.channel==="email"&&!c.data.erased?String(c.data.destination).toLowerCase():null;
   const found=to?messages.filter(m=>String(m.address||"").toLowerCase()===to&&m.received>o.created&&m.security?.state!=="quarantine").sort((a,b)=>a.received.localeCompare(b.received))[0]:null;
   return {id:o.id,company:c.data.company,sentAt:o.created,outcome:o.outcome,suggestion:found?(found.category==="Refus"?"declined":"replied"):null,message:found?{id:found.id,received:found.received,category:found.category}:null,reason:!to?"Canal sans adresse électronique : à déclarer à la main.":found?"Même adresse que le contact, message reçu après ton envoi.":"Aucun message de cette adresse. L’absence de réponse n’est jamais déduite."};});}
 return {reopenFeed,markImported,replies,list,config,capture,scan,collect,due,addFeed,delFeed,promote,addContact,editContact,eraseContact,block,reverify,erasePublication,draft,prepareEmail,executeEmail,record,outcome,features};
}
