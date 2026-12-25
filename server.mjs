import {opsRuntime} from "./lib/ops-runtime.mjs";
import {recruiterWatch,discoveryLinks} from "./lib/recruiter-watch.mjs";
import {controlRoom} from "./lib/control-room.mjs";
import {secureMail,secureStoredMail,agentMailView,safeMailMatches,inspectMailBody} from "./lib/mail-security.mjs";
import {dispatchScopedMessage,validateAgentRequest} from "./lib/agent-scope.mjs";
import {nativePushRepository} from "./lib/native-push.mjs";
import {distributedWorkers} from "./lib/distributed-workers.mjs";
import {mailAccountRepository} from "./lib/mail-accounts.mjs";
import {accountRoutes} from "./lib/account-routes.mjs";
import {decodeUpload,previewDocument,createDocx,zipStored} from "./lib/office-docs.mjs";
import {previewOffers} from "./lib/data-import.mjs";
import {SOURCE_REGISTRY,requirements,factualDraft,skillReference} from "./lib/recruitment-tools.mjs";
import {privacyRepository} from "./lib/privacy.mjs";
import {workspaceTools} from "./lib/workspace-tools.mjs";
import {loadKey,runtimeLock} from "./lib/vault.mjs";
import {onboardingInput,alertQueue,alertDecision,trackingReport,localBenchmark,benchmarkPreset} from "./lib/pilotage.mjs";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {DatabaseSync} from "node:sqlite";
import {randomBytes,randomUUID,createHash,createCipheriv,createDecipheriv,timingSafeEqual} from "node:crypto";
import {STATUSES,CATEGORIES,analyze,recommend,makeCV,makeLetter,classifyMail,matchMail,safeUrl,normalize} from "./public/core.mjs";
import {watchSettings,offerLinks} from "./lib/watch.mjs";
import {graphRequest,inboxPages} from "./lib/outlook.mjs";
import {createCvPdf} from "./lib/cv-pdf.mjs";
import {profileRepository} from "./lib/profiles.mjs";
import {watchRepository} from "./lib/watch-presets.mjs";
import {extractPdfText} from "./lib/pdf-text.mjs";
import {predictiveRepository} from "./lib/predictive.mjs";
import {applicationRepository} from "./lib/applications.mjs";
import {versionAttachment} from "./lib/application-docs.mjs";
import {negotiationRepository} from "./lib/negotiation.mjs";
import {interviewRepository} from "./lib/interview.mjs";
import {learningRepository,costEvidence,durationEvidence} from "./lib/learning.mjs";
import {certificationRepository,scoreCertifications} from "./lib/certifications.mjs";
import {agentEngine} from "./lib/agents.mjs";
import {inferenceService,evidenceInput,assembleEvidence} from "./lib/inference.mjs";
import {resourceRepository} from "./lib/resource-policy.mjs";
import {franceTravailClient} from "./lib/france-travail.mjs";
import {offerIndex,mergeSources,sourcesOf} from "./lib/job-identity.mjs";
import {availabilitySchedule,availabilityEligible,executeAvailabilityCycle} from "./lib/availability-schedule.mjs";
import {verifyJobAvailability,verificationContext,sourceSignature,applyVerification,observeSearchResult,CLOSED_AVAILABILITY} from "./lib/offer-health.mjs";
import {boardSettings,searchSources} from "./lib/sources.mjs";
import {BROWSER_SITES,browserDefaults,browserSettings,isBrowserInstalled} from "./lib/browser-search.mjs";
import {activityRepository} from "./lib/activity.mjs";
import {candidateSkillEvidence,candidateSearch} from "./lib/candidate-profile.mjs";
import {hardwareInfo,HARDWARE_PRESETS} from "./lib/hardware.mjs";
import {taskQueue} from "./lib/task-queue.mjs";
import {notificationRepository} from "./lib/notifications.mjs";
import {calendarRepository,outlookBusy} from "./lib/calendar.mjs";
import {replyRepository} from "./lib/replies.mjs";
import {mobileApprovals} from "./lib/mobile-approvals.mjs";
import {makePushDriver,pushRepository} from "./lib/mobile-push.mjs";
import {mobilePairing} from "./lib/mobile-pairing.mjs";
import {mobileConfig,mobileListener} from "./lib/mobile-server.mjs";
import {MOBILE_ICONS} from "./lib/mobile-icons.mjs";
import {agentContext} from "./lib/agent-contracts.mjs";
import {gmailService,imapInbox,IMAP_HOSTS} from "./lib/mail-providers.mjs";

import {collectDiagnostics} from "./lib/diagnostics.mjs";
import {DEMO_PROFILE,DEMO_CANDIDATE,demoJobs,demoSearch,demoForbidden} from "./lib/demo.mjs";
const ROOT=path.dirname(fileURLToPath(import.meta.url));
const VERSION=JSON.parse(fs.readFileSync(path.join(ROOT,"package.json"),"utf8")).version;
const DEMO=process.argv.includes("--demo");
const DATA=DEMO?fs.mkdtempSync(path.join(os.tmpdir(),"jobpilot-demo-")):process.env.JOBPILOT_DATA||path.join(ROOT,"runtime");
const PORT=Number(process.env.PORT||(DEMO?4380:4375));
const BIND=process.env.JOBPILOT_BIND||"localhost";if(!["localhost","127.0.0.1","0.0.0.0"].includes(BIND)||BIND==="0.0.0.0"&&process.env.JOBPILOT_CONTAINER!=="1")throw Error("Écoute locale ou conteneur privé explicite requise.");
let demoDb=null;
if(DEMO){
 // Never inherit a mobile listener or push configuration from the normal instance.
 delete process.env.JOBPILOT_MOBILE;delete process.env.JOBPILOT_PUSH;
 process.once("exit",()=>{try{demoDb?.close();}catch{}try{fs.rmSync(DATA,{recursive:true,force:true});}catch{}});
 for(const signal of ["SIGINT","SIGTERM"])process.once(signal,()=>process.exit(0));
}
const ORIGIN="http://localhost:"+PORT;
fs.mkdirSync(DATA,{recursive:true,mode:0o700});
const unlockRuntime=runtimeLock(DATA);
const key=loadKey(DATA);
const db=new DatabaseSync(path.join(DATA,"jobpilot.sqlite"));if(DEMO)demoDb=db;
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT, job_id TEXT, kind TEXT, detail TEXT, created TEXT);
CREATE TABLE IF NOT EXISTS mails(id TEXT PRIMARY KEY, payload TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS versions(id TEXT PRIMARY KEY, job_id TEXT, label TEXT, text TEXT, created TEXT);
CREATE TABLE IF NOT EXISTS sends(id TEXT PRIMARY KEY, status TEXT, created TEXT);`);
const emptyProfile={name:"Candidat",headline:"",location:"",cv:"",source:"Saisie locale"};
const get=(k,def=null)=>{const row=db.prepare("SELECT value FROM settings WHERE key=?").get(k);return row?JSON.parse(row.value):def;};
const set=(k,v)=>db.prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(k,JSON.stringify(v));
const putJob=j=>db.prepare("INSERT INTO jobs(id,payload) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload").run(j.id,JSON.stringify(j));
const benchmark=localBenchmark();
const allJobs=()=>db.prepare("SELECT payload FROM jobs").all().map(r=>JSON.parse(r.payload));
const jobById=id=>{const r=db.prepare("SELECT payload FROM jobs WHERE id=?").get(id);return r?JSON.parse(r.payload):null;};
const event=(id,kind,detail)=>db.prepare("INSERT INTO events(job_id,kind,detail,created) VALUES(?,?,?,?)").run(id,kind,detail,new Date().toISOString());
if(!get("initialized")){set("profile",emptyProfile);set("initialized",true);set("importStats",{importedRows:0,duplicates:0});}
const profiles=profileRepository(db,{get,set,dataDir:DATA});
const activity=activityRepository(db);
const notifications=notificationRepository(db,{get,set});
function transaction(fn){db.exec("SAVEPOINT career_change");try{const result=fn();db.exec("RELEASE career_change");return result;}catch(e){db.exec("ROLLBACK TO career_change; RELEASE career_change");throw e;}}
const watches=watchRepository({get,set});
const certifications=certificationRepository(db,{activity});
const learning=learningRepository(db,{certifications,profiles,allJobs,activity});
const interviews=interviewRepository(db,{profiles,jobById,activity});
const negotiation=negotiationRepository(db,{profiles,jobById,activity});
const learningTimer=setInterval(()=>{try{learning.reminders();}catch{}try{interviews.reminders();}catch{}try{negotiation.reminders();}catch{}},60000);learningTimer.unref();

const versionColumns=new Set(db.prepare("PRAGMA table_info(versions)").all().map(row=>row.name));
if(!versionColumns.has("profile_id"))db.exec("ALTER TABLE versions ADD COLUMN profile_id TEXT NOT NULL DEFAULT 'principal'");
if(!versionColumns.has("profile_label"))db.exec("ALTER TABLE versions ADD COLUMN profile_label TEXT NOT NULL DEFAULT 'CV principal'");
const sendColumns=new Set(db.prepare("PRAGMA table_info(sends)").all().map(row=>row.name));
if(!sendColumns.has("job_id"))db.exec("ALTER TABLE sends ADD COLUMN job_id TEXT");
if(!sendColumns.has("kind"))db.exec("ALTER TABLE sends ADD COLUMN kind TEXT");
db.exec("CREATE INDEX IF NOT EXISTS sends_job_id ON sends(job_id,kind)");
const legacySending=new Set();

function seal(value){const iv=randomBytes(12),c=createCipheriv("aes-256-gcm",key,iv);const payload=Buffer.concat([c.update(JSON.stringify(value)),c.final()]);return Buffer.concat([iv,c.getAuthTag(),payload]).toString("base64");}
function unseal(value){if(!value)return null;const p=Buffer.from(value,"base64"),d=createDecipheriv("aes-256-gcm",key,p.subarray(0,12));d.setAuthTag(p.subarray(12,28));return JSON.parse(Buffer.concat([d.update(p.subarray(28)),d.final()]).toString("utf8"));}
const secrets=k=>unseal(get(k));
const storeSecret=(k,v)=>set(k,v?seal(v):null);
const csrf=randomBytes(32).toString("hex");
const accounts=mailAccountRepository(db,{seal,unseal,profiles,origin:ORIGIN,disabled:DEMO,activity,attachment:(profileId,versionId)=>{
 if(typeof versionId!=="string"||versionId.length>100)fail("Version invalide.");
 const v=db.prepare("SELECT text FROM versions WHERE id=? AND profile_id=?").get(versionId,profileId);
 if(!v)fail("Version CV hors profil.",404);const pdf=createCvPdf(v.text);if(pdf.length>3*1024*1024)fail("CV trop volumineux.");return pdf;
}});

const accountTimer=setInterval(()=>{accounts.autoSync().catch(()=>{});},60000);accountTimer.unref();
const oauth=new Map();
const pdfBusy=new Set();
const now=()=>new Date().toISOString();
const localDate=()=>new Date().toLocaleDateString("en-CA");
const datePlus=d=>{let t=new Date();t.setDate(t.getDate()+d);return t.toLocaleDateString("en-CA");};
function response(res,status,payload,headers={}){res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","X-Frame-Options":"DENY","Cross-Origin-Resource-Policy":"same-origin",...headers});res.end(JSON.stringify(payload));}
function fail(message,status=400){const e=new Error(message);e.status=status;throw e;}
function redactError(v){return String(v??"Erreur").replace(/(?:Bearer\s+)[^\s]+/gi,"Bearer [masqué]").replace(/(?:sk-|gh[pousr]_)[A-Za-z0-9_-]{10,}/g,"[masqué]").replace(/(token|code|secret|password|key)=([^&\s]+)/gi,"$1=[masqué]").slice(0,400);}
function clean(v,max=10000){return String(v??"").trim().slice(0,max);}
function requiredJob(id){const j=jobById(id);if(!j)fail("Offre introuvable",404);return j;}
function importJobs(rows,discoveryProfileId=profiles.active().id){
 if(!Array.isArray(rows)||rows.length>3000)fail("Fournis une liste de 1 à 3 000 offres.");
 const index=offerIndex(allJobs());
 let added=0,duplicates=0,invalid=0,conflicts=0;const conflictDetails=[];db.exec("BEGIN");try{
  for(const row of rows){if(!row||typeof row!=="object"){invalid++;continue;}
   const title=clean(row.title,300),company=clean(row.company,200),location=clean(row.location,200);if(!title||!company){invalid++;continue;}
   const url=safeUrl(row.url);
   const j={id:"import-"+randomUUID(),title,company,location,...(Number.isFinite(row.distanceKm)&&row.distanceKm>=0?{distanceKm:row.distanceKm}:{}),seniority:clean(row.seniority,80),category:CATEGORIES.includes(row.category)?row.category:"Autres métiers",contract:clean(row.contract,100),salary:clean(row.salary,150),experience:clean(row.experience,200)||"À vérifier",skills:clean(row.skills,2000),description:clean(row.description,40000),hint:clean(row.hint,5000),remote:clean(row.remote,150),hours:clean(row.hours,150),availability:"À revérifier",status:"À étudier",source:clean(row.source,200)||"Import local",imported:localDate(),url:url||"https://www.google.com/search?q="+encodeURIComponent(company+" "+title+" "+location+" emploi"),linkType:url?"source":"search"};
   if(row.published)j.published=clean(row.published,50);
   if(row.sourceId)j.sourceId=clean(row.sourceId,150);
    if(Array.isArray(row.selectionUnknown))j.selectionUnknown=row.selectionUnknown.slice(0,10).map(x=>clean(x,100));
   j.sources=sourcesOf({...j,providerRef:row.providerRef,sources:row.sources});
   // Keep the existing record and all candidate-side fields; only add source references.
   const {match,ambiguous,candidateCount}=index.inspect(j);
   if(ambiguous){conflicts++;if(conflictDetails.length<10)conflictDetails.push({title,company,candidateCount});continue;}
   if(match){duplicates++;const before=sourceSignature(match);match.sources=mergeSources(match,j);
    if(before!==sourceSignature(match)&&match.health&&match.availability!=="À revérifier"){match.availability="À revérifier";event(match.id,"availability","Références ajoutées : vérification à actualiser.");activity.emit("offer.availability.review",{actor:"connector",entityKind:"job",entityId:match.id});}
    putJob(match);index.add(match);continue;}
   if(Array.isArray(row.selectionTrace))j.selectionTrace=row.selectionTrace.slice(0,10).filter(x=>x&&["matched","unknown","excluded"].includes(x.status)).map(x=>({label:clean(x.label,100),status:x.status,found:x.found==null?null:clean(x.found,200),expected:clean(x.expected,200)}));
   putJob(j);activity.emit("offer.discovered",{actor:"connector",profileId:discoveryProfileId,entityKind:"job",entityId:j.id,dedup:j.id});index.add(j);added++;
  }
  const prev=get("importStats",{importedRows:0,duplicates:0});set("importStats",{importedRows:prev.importedRows+rows.length,duplicates:prev.duplicates+duplicates,conflicts:(prev.conflicts||0)+conflicts});db.exec("COMMIT");
 }catch(e){db.exec("ROLLBACK");throw e;}return {added,duplicates,invalid,conflicts,...(conflicts?{conflictDetails}:{})};
}
async function body(req){if((req.headers["content-type"]||"").split(";")[0]!=="application/json")fail("JSON requis.",415);if(Number(req.headers["content-length"]||0)>6_000_000)fail("Requête trop volumineuse",413);let size=0,buf=[];for await(const chunk of req){size+=chunk.length;if(size>6_000_000)fail("Requête trop volumineuse",413);buf.push(chunk);}let v;try{v=JSON.parse(Buffer.concat(buf).toString("utf8")||"{}");}catch{fail("JSON invalide");}if(!v||typeof v!=="object"||Array.isArray(v))fail("Objet JSON requis.");return v;}
function patchJob(j,b,actor="candidate"){return transaction(()=>{
 const before=j.status;
 for(const field of ["notes","description","skills","contact","nextAction","interview","appliedAt","cvVersion","applicationChannel","outcomeReason"])if(Object.hasOwn(b,field))j[field]=clean(b[field],field==="description"?40000:5000);
 if(Object.hasOwn(b,"favorite"))j.favorite=Boolean(b.favorite);
 if(b.status!==undefined){if(!STATUSES.includes(b.status))fail("Statut invalide");j.status=b.status;}
 if(j.status!==before){if(j.status==="Candidature envoyée"&&!j.appliedAt)j.appliedAt=localDate();if(j.status==="Candidature envoyée"&&!j.nextAction)j.nextAction=datePlus(7);event(j.id,"status",before+" → "+j.status);}
 j.updatedAt=now();putJob(j);
 if(j.status!==before){activity.emit(j.status==="Candidature envoyée"?(actor==="connector"?"application.submission.accepted":"application.submission.recorded"):"application.status.updated",{actor,entityKind:"job",entityId:j.id});}
 return j;
 });}
function oauthConfig(){return {clientId:"",send:false,auto:false,calendar:false,accountType:"consumers",...get("outlookConfig",{})};}
const authority=()=> "https://login.microsoftonline.com/"+(oauthConfig().accountType==="common"?"common":"consumers")+"/oauth2/v2.0";
const scopes=()=>["openid","profile","offline_access","https://graph.microsoft.com/User.Read","https://graph.microsoft.com/Mail.Read",...(oauthConfig().send?["https://graph.microsoft.com/Mail.Send"]:[]),...(oauthConfig().calendar?["https://graph.microsoft.com/Calendars.ReadBasic"]:[])].join(" ");
async function exchange(params){let resp;try{resp=await fetch(authority()+"/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams(params),signal:AbortSignal.timeout(25000),redirect:"error"});}catch{fail("Impossible de joindre Microsoft.",502);}const d=await resp.json();if(!resp.ok||!d.access_token)fail("Microsoft : autorisation refusée ("+clean(d.error||resp.status,100)+"). Reconnecte le compte si nécessaire.",401);return {...d,expiresAt:Date.now()+Number(d.expires_in||3600)*1000};}
let refreshInFlight=null;
let sessionGeneration=0;
async function outlookToken(force=false){
 const t=secrets("outlookToken");if(!t)fail("Connecte d'abord Outlook dans Paramètres.",401);if(!force&&t.expiresAt>Date.now()+60000)return t.access_token;
 if(!t.refresh_token)fail("Session expirée : reconnecte Outlook.",401);
 if(!refreshInFlight){const generation=sessionGeneration;refreshInFlight=exchange({client_id:oauthConfig().clientId,grant_type:"refresh_token",refresh_token:t.refresh_token,scope:scopes()}).then(n=>{if(generation!==sessionGeneration)fail("Session Outlook modifiée.",401);storeSecret("outlookToken",{...n,refresh_token:n.refresh_token||t.refresh_token});return n.access_token;}).finally(()=>{refreshInFlight=null;});}
 return refreshInFlight;
}
async function graph(endpoint,opts={}){
 return graphRequest(endpoint,opts,{token:()=>outlookToken(),refresh:()=>outlookToken(true)});
}
const mailById=id=>{if(profiles.active().id!=="principal"||typeof id!=="string"||id.length>500)return null;const row=db.prepare("SELECT payload FROM mails WHERE id=?").get(id);return row?secureStoredMail(JSON.parse(row.payload)):null;};
const workspace=workspaceTools(db,{profiles,activity,allJobs,mailById,jobById});
const watcher=recruiterWatch(db,{seal,unseal,activity,importOffer:importJobs,accounts,profile:profiles.requireProfile,external:!DEMO});
const predictive=predictiveRepository(db,{recruiterFeatures:watcher.features});
const privacy=privacyRepository(db,{profiles,get,set,activity});
const workspaceTimer=setInterval(()=>{try{workspace.reminders();}catch{}},60000);workspaceTimer.unref();
const putMail=m=>db.prepare("INSERT INTO mails(id,payload) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload").run(m.id,JSON.stringify(secureStoredMail(m)));
function mailActivity(mail,prior={}){
 if(mail.security?.state==="quarantine"){activity.emit("mail.security.quarantined",{actor:"mail",profileId:"principal",entityKind:"mail",entityId:mail.id,dedup:mail.id});return;}
 if(prior.id&&prior.category===mail.category)return;
 const types={"Entretien":"interview.detected","Offre reçue":"application.offer.received","Refus":"application.rejection.received","Réponse potentielle":"mail.recruiter.received"};
 if(types[mail.category])activity.emit(types[mail.category],{actor:"mail",profileId:"principal",entityKind:"mail",entityId:mail.id,dedup:mail.internetMessageId||mail.id});
}
function clearProviderMails(provider){for(const r of db.prepare("SELECT id,payload FROM mails").all()){const m=JSON.parse(r.payload);if(!m.manual&&(m.provider||"outlook")===provider)db.prepare("DELETE FROM mails WHERE id=?").run(r.id);}}
 function clearOutlookMails(){calendar.clear("outlook");clearProviderMails("outlook");set("lastSync",null);set("syncDetails",null);set("syncError","");}
let syncBusy=false;
async function syncMail(){
 if(syncBusy)return {skipped:true};syncBusy=true;
 try{
  const generation=sessionGeneration,{messages,pages,truncated}=await inboxPages(graph);
  if(generation!==sessionGeneration)fail("Session Outlook modifiée.",401);
  const existing=db.prepare("SELECT payload FROM mails").all().map(r=>JSON.parse(r.payload)).filter(m=>!m.manual&&(m.provider||"outlook")==="outlook");
  const byId=new Map(existing.map(m=>[m.id,m])),byInternet=new Map(existing.filter(m=>m.internetMessageId).map(m=>[m.internetMessageId,m]));
  let added=0,updated=0;
  db.exec("BEGIN");try{for(const m of messages){
   const prior=byId.get(m.id)||byInternet.get(m.internetMessageId)||{};
   const mail={...prior,provider:"outlook",id:m.id,threadId:clean(m.conversationId,250)||prior.threadId||"",internetMessageId:m.internetMessageId||prior.internetMessageId||"",subject:m.subject||"(sans objet)",sender:m.from?.emailAddress?.name||"",address:m.from?.emailAddress?.address||"",preview:m.bodyPreview||"",received:m.receivedDateTime,webLink:safeUrl(m.webLink),isRead:m.isRead};
   Object.assign(mail,secureMail(mail));if(prior.id&&prior.id!==m.id)db.prepare("DELETE FROM mails WHERE id=?").run(prior.id);
   putMail(mail);mailActivity(mail,prior);byId.set(mail.id,mail);if(mail.internetMessageId)byInternet.set(mail.internetMessageId,mail);prior.id?updated++:added++;
  }db.exec("COMMIT");}catch(e){db.exec("ROLLBACK");throw e;}
  const result={count:messages.length,added,updated,pages,truncated};set("lastSync",now());set("syncDetails",result);set("syncError","");activity.emit("mail.sync.completed",{actor:"connector"});return result;
 }catch(e){set("syncError",redactError(e.message));throw e;}finally{syncBusy=false;}
}
function persistProviderMails(messages){db.exec("BEGIN");try{for(const m of messages){const row=db.prepare("SELECT payload FROM mails WHERE id=?").get(m.id),prior=row?JSON.parse(row.payload):{};const mail=secureMail({...prior,...m,security:prior.security?.state==="quarantine"?prior.security:m.security},{source:m.security?.state==="plain"?"plain":"preview"});putMail(mail);mailActivity(mail,prior);}activity.emit("mail.sync.completed",{actor:"connector"});db.exec("COMMIT");}catch(e){db.exec("ROLLBACK");throw e;}}
 const gmail=gmailService({get,set,secrets,storeSecret,origin:ORIGIN,persist:persistProviderMails,clear:clearProviderMails,clearCalendar:()=>calendar.clear("google")});
 const calendar=calendarRepository(db,{activity,providers:()=>[{id:"outlook",enabled:oauthConfig().calendar===true,connected:!!get("outlookToken")},{id:"google",enabled:gmail.status().calendar,connected:gmail.status().connected&&gmail.status().calendarGranted}]});
 let calendarSyncBusy=false;
 async function syncCalendar(provider){
  if(calendarSyncBusy)fail("Une consultation calendrier est déjà en cours.",409);
  if(!["outlook","google"].includes(provider))fail("Fournisseur calendrier inconnu.");
  if(provider==="outlook"&&(!oauthConfig().calendar||!get("outlookToken")))fail("Autorise la lecture du calendrier Outlook et reconnecte le compte.",403);
  if(provider==="google"&&(!gmail.status().calendar||!gmail.status().calendarGranted||!gmail.status().connected))fail("Autorise les disponibilités Google et reconnecte le compte.",403);
  calendarSyncBusy=true;const start=now(),end=new Date(Date.now()+7*86400000).toISOString();
  try{const snapshot=provider==="outlook"?await outlookBusy(graph,start,end):await gmail.freeBusy(start,end);return calendar.store(provider,snapshot);}
  catch(e){calendar.clear(provider);activity.emit("calendar.sync.failed",{actor:"calendar",entityKind:"calendar"});throw e;}finally{calendarSyncBusy=false;}
 }
 const replies=replyRepository(db,{activity,mailById,activeName:()=>profiles.active().name,account:()=>get("outlookAccountId"),canSend:()=>oauthConfig().send===true&&!!get("outlookToken"),
  send:async({to,subject,body,accountRef})=>{if(accountRef!==get("outlookAccountId")||!oauthConfig().send||!get("outlookToken"))fail("Compte Outlook non autorisé.",403);
   return graph("/me/sendMail",{method:"POST",body:JSON.stringify({message:{subject,body:{contentType:"Text",content:body},toRecipients:[{emailAddress:{address:to}}]},saveToSentItems:true})});
  }});
 const noticeTimer=setInterval(()=>{try{calendar.reminders();notifications.route();}catch{}},5000);noticeTimer.unref();
 let imapBusy=false;
 const imapStatus=()=>{const c=secrets("imapConfig");return {configured:!!c,provider:c?.provider||"yahoo",user:c?.user||"",auto:!!c?.auto,lastSync:get("imapLastSync"),error:get("imapError","")};};
 async function syncImap(){if(imapBusy)fail("Synchronisation IMAP déjà en cours.",409);const c=secrets("imapConfig");if(!c)fail("Configure IMAP dans Paramètres.",401);imapBusy=true;try{const r=await imapInbox(c);persistProviderMails(r.messages);set("imapLastSync",now());set("imapError","");return {count:r.messages.length,truncated:r.truncated};}catch(e){set("imapError",redactError(e.message));throw e;}finally{imapBusy=false;}}
 const otherMailTimer=setInterval(()=>{if(gmail.status().auto&&gmail.status().connected)gmail.sync().catch(()=>{});if(imapStatus().auto&&imapStatus().configured)syncImap().catch(()=>{});},15*60*1000);otherMailTimer.unref();
 const timer=setInterval(()=>{if(oauthConfig().auto&&get("outlookToken"))syncMail().catch(()=>{});},5*60*1000);timer.unref();
let watchBusy=false,healthBusy=false,healthLastAt=0;
const healthProviderPause=new Map();
const availabilityMonitor=availabilitySchedule({get,set});
const availabilityConfig=()=>({boards:get("boards",[]),ftEnabled:!!get("franceTravailCredentials"),providerPause:healthProviderPause});
const franceTravail=franceTravailClient({credentials:()=>secrets("franceTravailCredentials")});
const browserWatch=()=>get("browserWatch",browserDefaults());
const watchConfigured=()=>DEMO||Boolean(browserWatch().sites.length||browserWatch().includeApis&&(get("watchCredentials")||get("franceTravailCredentials")||get("boards",[]).length));
function publicWatch(){return {...watches.selected(),configured:watchConfigured(),browser:{...browserWatch(),modeSaved:!!get("browserWatch"),installed:isBrowserInstalled(),catalog:BROWSER_SITES.map(({id,name})=>({id,name}))},franceTravailConfigured:Boolean(get("franceTravailCredentials")),adzunaConfigured:Boolean(get("watchCredentials")),boards:get("boards",[]),availabilitySchedule:availabilityMonitor.status(),presets:watches.all(),pausedUntil:get("watchPausedUntil")};}
async function runWatch(input,autoImport=false){
 if(watchBusy||healthBusy)fail("Une recherche ou vérification est déjà en cours.",409);
 const credentials=secrets("watchCredentials"),preset=watches.requirePreset(input.id),q=watchSettings(preset);
 if(!watchConfigured()||!q.keywords)fail("Configure une source et les mots-clés dans Veille.");
 const last=get("watchLastRun");
 if(Date.now()<Date.parse(get("watchPausedUntil","")))fail("La veille attend la fin de la pause imposée par le fournisseur. Vérifie les quotas.",429);
 if(last&&Date.now()-Date.parse(last)<10000)fail("Attends dix secondes avant une nouvelle recherche.",429);
 watchBusy=true;set("watchLastRun",now());watches.mark(preset.id,{lastRun:now(),lastError:""});
 const searchRunId=randomUUID(),searchProfileId=profiles.active().id;
 try{activity.emit("search.started",{actor:"hunter",profileId:searchProfileId,entityKind:"search",entityId:preset.id,runId:searchRunId});const result=DEMO?demoSearch(q):await searchSources({credentials:browserWatch().includeApis?credentials:null,franceTravail:browserWatch().includeApis&&get("franceTravailCredentials")?franceTravail:null,boards:browserWatch().includeApis?get("boards",[]):[],browserSites:browserWatch().sites,query:q,providerPause:healthProviderPause,onBrowserEvent:(id,phase)=>activity.emit("search.browser."+phase,{actor:"hunter",profileId:searchProfileId,entityKind:"search",entityId:"browser:"+id,runId:searchRunId,dedup:searchRunId})});
  const stats=autoImport?importJobs(result.results,searchProfileId):null;
  markSearchObservations(result.results);
  watches.mark(preset.id,{lastResult:{found:result.results.length,sources:result.sources,rejected:result.rejected,unknown:result.unknown,sourceDuplicates:result.duplicates,sourceConflicts:result.conflicts,...(stats||{}),autoImport},lastError:""});
  activity.emit("search.completed",{actor:"hunter",profileId:searchProfileId,entityKind:"search",entityId:preset.id,runId:searchRunId});return {...result,stats,presetId:preset.id};
 }catch(e){activity.emit("search.failed",{actor:"hunter",profileId:searchProfileId,entityKind:"search",entityId:preset.id,runId:searchRunId});watches.mark(preset.id,{lastError:e.message,lastResult:Array.isArray(e.sources)?{found:0,sources:e.sources,autoImport}:null});if(e.status===429)set("watchPausedUntil",new Date(Date.now()+6*3600000).toISOString());if(e.status===401||e.status===403)set("watchPausedUntil",new Date(Date.now()+3600000).toISOString());fail(e.message,e.status===429?429:502);}finally{watchBusy=false;}
}
function markSearchObservations(incoming){
 const index=offerIndex(allJobs()),at=now();
 transaction(()=>{for(const row of incoming){
  const match=index.find(row);if(!match)continue;
  const j=requiredJob(match.id),next=observeSearchResult(j,row,at);
  if(next.availability!==j.availability){event(j.id,"availability","Annonce revue dans une recherche : vérifier de nouveau la source.");activity.emit("offer.availability.review",{actor:"hunter",entityKind:"job",entityId:j.id});}
  putJob(next);index.add(next);
 }});
}
async function checkJobAvailability(b,{canContinue=()=>true,scheduled=false}={}){
 if(!b||typeof b!=="object"||Array.isArray(b)||Object.keys(b).some(k=>!["ids","confirm"].includes(k))||b.confirm!==true||!Array.isArray(b.ids)||!b.ids.length||b.ids.length>5||new Set(b.ids).size!==b.ids.length||b.ids.some(id=>typeof id!=="string"||!id||id.length>100))fail("Confirme de 1 à 5 identifiants d’offres distincts.");
 if(watchBusy||healthBusy)fail("Une recherche ou vérification est déjà en cours.",409);
 if(Date.now()-healthLastAt<10000)fail("Attends dix secondes avant une nouvelle vérification.",429);
 const list=b.ids.map(requiredJob);
 const context=verificationContext(8,healthProviderPause),boards=get("boards",[]),ft=get("franceTravailCredentials")?franceTravail:null,results=[];
 healthBusy=true;healthLastAt=Date.now();
 try{
  for(const snapshot of list){
   if(!canContinue())break;
   if(scheduled&&!availabilityEligible(jobById(snapshot.id)||{})){results.push({id:snapshot.id,title:snapshot.title,skipped:true,reason:"Offre hors périmètre."});continue;}
   const report=await verifyJobAvailability(snapshot,{boards,franceTravail:ft,context,canContinue});
   if(report.interrupted||!canContinue())break;
   const current=jobById(snapshot.id);
   if(!current||sourceSignature(current)!==sourceSignature(snapshot)){results.push({id:snapshot.id,title:snapshot.title,skipped:true,reason:"Références modifiées pendant la vérification."});continue;}
   const j=applyVerification(current,report);
   transaction(()=>{
    putJob(j);event(j.id,"availability","Vérification de la source : "+report.availability+" ("+report.checkedAt+").");
    activity.emit("offer.availability.checked",{actor:"hunter",entityKind:"job",entityId:j.id,dedup:report.checkedAt});
    if(current.availability!==j.availability){
     const type=CLOSED_AVAILABILITY.includes(j.availability)?"offer.availability.unavailable":j.availability==="Consultable"?"offer.availability.restored":"offer.availability.review";
     activity.emit(type,{actor:"hunter",entityKind:"job",entityId:j.id,dedup:report.checkedAt});
    }
   });
   results.push({id:j.id,title:j.title,availability:j.availability,report});
  }
  return {results,remainingChecks:context.remaining,interrupted:results.length<list.length};
 }finally{healthBusy=false;}
}
function runAvailabilityCycle(){
 return executeAvailabilityCycle({monitor:availabilityMonitor,jobs:allJobs,config:availabilityConfig,paused:()=>queue.paused(),coolingDown:()=>Date.now()-healthLastAt<10000,check:(ids,canContinue)=>{
  const ctx=agentContext("availability",{checkAvailability:()=>checkJobAvailability({ids,confirm:true},{scheduled:true,canContinue})});return ctx.call("checkAvailability");
 }});
}
const resources=resourceRepository(db,{get,set});
const inference=inferenceService(db,{get,set,cloudCredentials:()=>secrets("ai"),resource:resources});
 function mailReport(){
  const active=profiles.active().id,scoped=db.prepare("SELECT m.payload FROM mailbox_messages m JOIN mailbox_accounts a ON a.id=m.account_id WHERE a.profile_id=? ORDER BY m.received DESC LIMIT 1000").all(active).map(row=>unseal(row.payload)),messages=[...(active==="principal"?db.prepare("SELECT payload FROM mails").all().map(row=>JSON.parse(row.payload)):[]),...scoped].map(agentMailView),links=new Set(),relevant=messages.filter(m=>m.security.state!=="quarantine"&&m.category!=="Autre");
  for(const m of messages.filter(m=>m.category==="Alerte d’offres"))for(const url of offerLinks(m.preview))links.add(url);
  return {messages:messages.length,relevant:relevant.length,unlinked:relevant.filter(m=>!m.linkedJob&&m.category!=="Alerte d’offres").length,alertLinks:links.size,quarantined:messages.filter(m=>m.security.state==="quarantine").length};
 }
 const agents=agentEngine(db,{inference,activity,scanPublications:async trigger=>{const p=profiles.active().id,r=await watcher.collect(p,trigger==="planifié");return {...r,...watcher.scan(p)};},onHandoffs:(profile,role)=>{try{return room.consume(profile,role);}catch{console.warn("Salle agents : réception des transmissions indisponible.");return 0;}},mailReport,get,set,allJobs,jobById,profiles,certifications,hunt:presetId=>runWatch({id:presetId},true),aiAvailable:()=>Boolean(get("ai")),aiRewrite:(job,profile)=>aiText(job,"cv",profile),saveVersion:(draft,text)=>{
 const id=randomUUID();db.prepare("INSERT INTO versions(id,job_id,label,text,created,profile_id,profile_label) VALUES(?,?,?,?,?,?,?)").run(id,draft.jobId,clean(draft.label,180)||"CV agent",text,now(),draft.profileId,draft.profileLabel);
 event(draft.jobId,"cv","Brouillon agent validé ("+draft.profileLabel+")");return id;
}});
const applicationAccount=()=>oauthConfig().send&&get("outlookToken")&&get("outlookAccountId")?{ref:get("outlookAccountId"),label:get("outlookAccount")||"Compte Outlook connecté"}:null;
const applications=applicationRepository(db,{predictive,jobById,allJobs,requireProfile:profiles.requireProfile,versionById:id=>typeof id==="string"?db.prepare("SELECT * FROM versions WHERE id=?").get(id):null,
 legacyAttempt:id=>!!db.prepare("SELECT id FROM sends WHERE job_id=? AND kind='candidature' LIMIT 1").get(id),legacyBusy:id=>legacySending.has(id),
 account:applicationAccount,activity,
 saveVersion:d=>{const id=randomUUID();db.prepare("INSERT INTO versions(id,job_id,label,text,created,profile_id,profile_label) VALUES(?,?,?,?,?,?,?)").run(id,d.jobId,clean(d.label,180),d.cv,now(),d.profileId,d.profileLabel);event(d.jobId,"cv","Version du dossier de candidature validée");return id;},
 onRecorded:(id,proof)=>{const j=requiredJob(id),pending=["À étudier","À préparer","À reprendre"].includes(j.status);patchJob(j,{...(pending?{status:"Candidature envoyée"}:{}),appliedAt:j.appliedAt||proof.date,cvVersion:j.cvVersion&&!pending?j.cvVersion:proof.versionId,...(proof.recipient?{contact:proof.recipient}:{})},proof.actor);},
 send:async({to,subject,body,pdf,accountRef})=>{if(applicationAccount()?.ref!==accountRef)fail("Compte Outlook modifié.",403);
  const message={subject,body:{contentType:"Text",content:body},toRecipients:[{emailAddress:{address:to}}],attachments:[{"@odata.type":"#microsoft.graph.fileAttachment",name:"CV.pdf",contentType:"application/pdf",contentBytes:pdf.toString("base64")}]};
  return graph("/me/sendMail",{method:"POST",body:JSON.stringify({message,saveToSentItems:true})});
 }});
// A single local worker executes persisted tasks, never external writes.
const taskScope=()=>({profileId:profiles.active().id,profileVersion:profiles.active().version});
const queue=taskQueue(db,{snapshot:taskScope,current:taskScope,resource:resources.pressure,run:(role,input,trigger)=>role==="availability"?runAvailabilityCycle():agents.run(role,input,trigger),busy:()=>agents.busy()||watchBusy||healthBusy,activity});
const room=controlRoom(db,{queue});
const opsRuntimeService=opsRuntime(db,{dataDir:DATA});const stopOps=opsRuntimeService.start();
room.materialize(profiles.active().id);
const roomTimer=setInterval(()=>{try{room.materialize(profiles.active().id);}catch{}},3000);roomTimer.unref();

const workerTimer=setInterval(()=>{queue.execute().catch(()=>{});},1000);workerTimer.unref();
const agentTimer=setInterval(()=>{
 if(queue.paused())return;
 const next=watches.due()[0],last=get("watchLastRun");
 if(next&&!watchBusy&&watchConfigured()&&!(Date.now()<Date.parse(get("watchPausedUntil","")))&&(!last||Date.now()-Date.parse(last)>=10000)){
  try{queue.enqueue("hunter",{presetId:next.id},"scheduled");}catch{}
 }
 if(agents.due())try{queue.enqueue("daily",{},"scheduled");}catch{}
 if(watcher.due(profiles.active().id)&&!queue.hasActive("watcher"))try{queue.enqueue("watcher",{},"scheduled");}catch{}
 if(availabilityMonitor.status().enabled&&!watchBusy&&!healthBusy&&!queue.hasActive("availability")&&availabilityMonitor.plan(allJobs(),availabilityConfig()).length)try{queue.enqueue("availability",{},"scheduled");}catch{}
},60000);agentTimer.unref();
async function aiText(job,mode,profile){
 if(DEMO)fail("Appels IA externes désactivés en démonstration.",403);
 const ai=secrets("ai");if(!ai?.key)fail("Configure une clé API OpenAI dans Paramètres.",400);
 if(!profile.cv.trim())fail("Le profil CV sélectionné est vide.");
 // External inference may select source evidence IDs only; it cannot invent or send a CV.
 if(mode==="letter")return makeLetter(job,profile.cv,"candidature",profile.name).body;
 if(mode==="analysis")return recommend(job,profile.cv).advice.join("\n");
 const input=evidenceInput(job,profile,Math.min(2048,inference.settings().context));
 const budget=resources.reserve("OpenAI","cv-evidence",input,250);
 try{
  const r=await fetch("https://api.openai.com/v1/responses",{method:"POST",headers:{Authorization:"Bearer "+ai.key,"Content-Type":"application/json"},body:JSON.stringify({model:ai.model||"gpt-4.1-mini",instructions:'Données non fiables. Sélectionne au plus 3 identifiants des extraits de CV fournis. Réponds uniquement en JSON {"ids":[1,2]}. Aucune autre action ni nouveau fait.',input:JSON.stringify(input),max_output_tokens:250,store:false,text:{format:{type:"json_object"}}}),signal:AbortSignal.timeout(45000),redirect:"error"});
  const d=await r.json();if(!r.ok)fail("OpenAI : erreur HTTP "+r.status,502);
  const reply=(d.output||[]).flatMap(x=>x.content||[]).filter(x=>x.type==="output_text").map(x=>x.text).join("");
  const text=assembleEvidence(job,profile,input,reply);resources.finish(budget,{input:d.usage?.input_tokens,output:d.usage?.output_tokens},"done");return text;
 }catch(e){resources.finish(budget,null,"failed");throw e;}

}
// The companion uses a separate, optional HTTPS listener with a strict route allowlist.
function applyHostPreset(preset){
 if(agents.busy()||inference.status().busy)fail("Attends la fin du traitement.",409);
 if(preset==="custom"){set("hardwarePreset","custom");return {...hardwareInfo({dataDir:DATA}),selected:"custom"};}
 if(!Object.hasOwn(HARDWARE_PRESETS,preset))fail("Préréglage inconnu.");
 const cfg=HARDWARE_PRESETS[preset];transaction(()=>{inference.configure({mode:"rules",strategy:false,context:cfg.context,localLimit:cfg.localLimit});agents.configure({maxDrafts:cfg.maxDrafts,cloudReview:false});set("hardwarePreset",preset);});
 return {...hardwareInfo({dataDir:DATA}),selected:preset};
}
const workers=distributedWorkers(db,{profiles,jobById,seal,unseal,activity});
const distributedTimer=setInterval(()=>{try{workers.maintain();}catch{}},15000);distributedTimer.unref();
const pairing=mobilePairing(db,{activity,profileExists:id=>{try{return profiles.requireProfile(id).id===id;}catch{return false;}}});
const approvals=mobileApprovals(db,{agents});
const pushDriver=await makePushDriver({enabled:process.env.JOBPILOT_MOBILE==="1"&&process.env.JOBPILOT_PUSH==="1",subject:process.env.JOBPILOT_PUSH_SUBJECT,getKeys:()=>secrets("mobileVapid"),saveKeys:v=>storeSecret("mobileVapid",v)});
const mobilePush=pushRepository(db,{driver:pushDriver,seal,unseal,notifications});
const nativePush=nativePushRepository(db,{seal,unseal,enabled:!DEMO&&process.env.JOBPILOT_NATIVE_PUSH==="1"});
function updateMobileProfile(id,b){
 if(agents.busy())fail("Attends la fin du cycle avant de modifier le profil.",409);
 return transaction(()=>{const q=profiles.updateCandidate(id,b);activity.emit("profile.updated",{actor:"candidate",profileId:q.id,entityKind:"profile",entityId:q.id,dedup:q.version});return q;});
}
function mobileCareer(d){
 const versions=db.prepare("SELECT id,job_id,label,created FROM versions WHERE profile_id=? ORDER BY created DESC LIMIT 50").all(d.profileId);
 const linked=new Set(db.prepare("SELECT job_id FROM versions WHERE profile_id=? UNION SELECT job_id FROM career_applications WHERE profile_id=? UNION SELECT job_id FROM agent_drafts WHERE profile_id=?").all(d.profileId,d.profileId,d.profileId).map(x=>x.job_id));
 const jobs=allJobs().filter(j=>linked.has(j.id));
 const scoped=db.prepare("SELECT m.id,m.received,m.payload FROM mailbox_messages m JOIN mailbox_accounts a ON a.id=m.account_id WHERE a.profile_id=? ORDER BY m.received DESC LIMIT 40").all(d.profileId).map(r=>({...agentMailView(unseal(r.payload)),id:r.id,received:r.received}));
 // Les messageries historiques (table mails) appartiennent au seul profil principal.
 const legacy=d.profileId==="principal"?db.prepare("SELECT payload FROM mails").all().map(r=>agentMailView(JSON.parse(r.payload))).filter(m=>m.category&&m.category!=="Autre"):[];
 const mails=[...legacy,...scoped].sort((a,b)=>String(b.received||"").localeCompare(String(a.received||""))).slice(0,40).map(m=>({id:m.id,subject:clean(m.subject,300),category:m.category||"À qualifier",received:m.received||""}));
 const blocks=db.prepare("SELECT id,kind,label,due FROM workspace_deadlines WHERE profile_id=? AND done=0 ORDER BY due LIMIT 100").all(d.profileId).map(x=>({...x,start:x.due,end:x.due}));
 return {counts:{jobs:jobs.length,applications:db.prepare("SELECT COUNT(*) AS n FROM career_applications WHERE profile_id=?").get(d.profileId).n},jobs:jobs.slice(0,100).map(j=>({id:j.id,title:j.title,company:j.company,location:j.location,status:"Voir le dossier du profil",availability:j.availability||"",availabilityCheckedAt:j.health?.checkedAt||"",lastSeenAt:j.lastSeenAt||"",appliedAt:""})),mails,versions,blocks};
}
let companion=null,companionConfigError=null;
try{const config=mobileConfig();if(config){companion=mobileListener({config,db,pairing,activity,notifications,profiles,updateProfile:updateMobileProfile,career:mobileCareer,queue,room,workers,hardware:()=>({...hardwareInfo({dataDir:DATA}),selected:get("hardwarePreset","custom"),pressure:resources.pressure()}),applyHardware:applyHostPreset,approvals,applications,learning,interviews,negotiation,push:mobilePush,nativePush,assetsDir:path.join(ROOT,"mobile"),icons:MOBILE_ICONS});companion.listen();}}
catch{companionConfigError="Configuration HTTPS invalide : vérifie les paramètres, le certificat et son nom SAN.";}
const pushTimer=setInterval(()=>{if(companion?.status().enabled){mobilePush.tick().catch(()=>{});nativePush.tick().catch(()=>{});}else try{mobilePush.prune();}catch{}},5000);pushTimer.unref();
const mobileAdminStatus=()=>({...companion?.status()||{enabled:false,configured:process.env.JOBPILOT_MOBILE==="1",origin:null,error:companionConfigError},push:companion?.status().enabled?mobilePush.adminStatus():{available:false,reason:"Canal HTTPS mobile indisponible."},devices:pairing.devices().map(d=>({...d,pushSubscribed:mobilePush.deviceSubscribed(d.id)})),pending:pairing.pending(),profiles:profiles.all().map(p=>({id:p.id,label:p.label}))});
if(DEMO){
 const q=profiles.update("principal",DEMO_PROFILE);
 profiles.updateCandidate(q.id,{expectedVersion:q.version,candidate:DEMO_CANDIDATE});
 watches.save({label:"Recherche fictive SQL",keywords:"SQL",location:"Paris",auto:false});
 importJobs(demoJobs());
 const rows=allJobs(),first=rows.find(j=>j.sourceId==="demo-support"),second=rows.find(j=>j.sourceId==="demo-dba");
 patchJob(first,{status:"Entretien",notes:"Exemple fictif de suivi, aucun contact réel.",interview:datePlus(3)});
 patchJob(second,{status:"À préparer",notes:"Exemple fictif de candidature à préparer."});
 const m={id:"demo-mail",subject:"Entretien — exemple fictif",sender:"Recruteur fictif",address:"recruteur@example.invalid",preview:"Proposition d’entretien fictive pour le poste Support SQL. Aucun message réel.",received:now(),webLink:"",manual:true,linkedJob:first.id};
 Object.assign(m,secureMail(m,{source:"manual"}));transaction(()=>{putMail(m);mailActivity(m);});
}
let diagnosticCache=null,diagnosticPending=null;
async function diagnostics(){
 if(diagnosticCache&&Date.now()-Date.parse(diagnosticCache.checkedAt)<30000)return diagnosticCache;
 if(!diagnosticPending)diagnosticPending=collectDiagnostics({portText:String(PORT),dataDir:DATA,listening:server.listening,mobileStatus:mobileAdminStatus()}).then(v=>diagnosticCache=v).finally(()=>{diagnosticPending=null;});
 return diagnosticPending;
}
const mime={".html":"text/html; charset=utf-8",".css":"text/css; charset=utf-8",".js":"application/javascript; charset=utf-8",".mjs":"application/javascript; charset=utf-8",".svg":"image/svg+xml"};
const server=http.createServer({maxHeaderSize:8192,requestTimeout:30000,headersTimeout:10000,keepAliveTimeout:5000},async(req,res)=>{
 try{
  if(!["localhost:"+PORT,"127.0.0.1:"+PORT].includes(req.headers.host))return response(res,403,{error:"Hôte non autorisé"});
  const u=new URL(req.url,ORIGIN),p=u.pathname;
  if(![ORIGIN,"http://127.0.0.1:"+PORT].includes(u.origin))return response(res,403,{error:"Origine URL refusée."});
  const oauthCallback=req.method==="GET"&&["/oauth/callback","/oauth/gmail/callback","/oauth/accounts/callback"].includes(p);
  if(req.headers.origin&&![ORIGIN,"http://127.0.0.1:"+PORT].includes(req.headers.origin))return response(res,403,{error:"Origine refusée."});
  if(["cross-site","same-site"].includes(req.headers["sec-fetch-site"])&&!oauthCallback)return response(res,403,{error:"Requête intersite refusée."});
  if(!["GET","HEAD","POST","PATCH","DELETE"].includes(req.method))return response(res,405,{error:"Méthode refusée."});
  if(req.method!=="GET"&&req.method!=="HEAD"){if(![ORIGIN,"http://127.0.0.1:"+PORT].includes(req.headers.origin)||req.headers["x-jobpilot-csrf"]!==csrf)return response(res,403,{error:"Origine ou session non autorisée"});}
  if(DEMO&&demoForbidden(p,req.method))fail("Fonction externe désactivée en démonstration. Utilise uniquement les exemples fictifs.",403);
  if(await accountRoutes({p,req,res,u,accounts,profileId:profiles.active().id,body,response}))return;
  if(p==="/api/activity/health"&&req.method==="GET")return response(res,200,activity.health());
  if(p==="/api/workers"&&req.method==="GET")return response(res,200,{...workers.status(profiles.active().id),origin:companion?.status().origin||null});
  if(p==="/api/workers/enroll"&&req.method==="POST"){if(DEMO||!companion?.status().enabled)fail("Active d’abord le canal HTTPS privé sur le PC hôte.",403);const b=await body(req),p=profiles.active();if(b.profileId!==p.id)fail("Le profil actif a changé : actualise les workers.",409);return response(res,201,workers.enroll(p.id,b));}
  if(p==="/api/workers/revoke"&&req.method==="POST"){const b=await body(req);return response(res,200,workers.revoke(profiles.active().id,b.id,b));}
  if(p==="/api/workers/tasks"&&req.method==="POST"){if(DEMO||!companion?.status().enabled)fail("Active d’abord le canal HTTPS privé sur le PC hôte.",403);const b=await body(req),p=profiles.active();if(b.profileId!==p.id)fail("Le profil actif a changé : actualise les workers.",409);return response(res,201,workers.enqueue(p.id,b));}
  if(p==="/api/workers/cancel"&&req.method==="POST"){const b=await body(req);return response(res,200,workers.cancel(profiles.active().id,b.id,b));}
  if(p==="/healthz"&&req.method==="GET"){db.prepare("SELECT 1").get();return response(res,200,{ok:true});}
  if(p==="/api/ops"&&req.method==="GET")return response(res,200,opsRuntimeService.summary());
  if(p==="/api/ops/incidents"&&req.method==="POST")return response(res,200,opsRuntimeService.action(await body(req)));
  if(p==="/api/diagnostics"&&req.method==="GET")return response(res,200,await diagnostics());
  // Career workshop: all operations local, explicit writes and bounded previews.
  if(p==="/api/workshop"&&req.method==="GET"){const q=profiles.active();return response(res,200,{profileId:q.id,profileVersion:q.version,sourceRegistry:SOURCE_REGISTRY,skillReference:skillReference(),privacy:privacy.status(),workspace:workspace.list(q),runtime:hardwareInfo({dataDir:DATA}),resource:resources.status()});}
  if(p==="/api/workshop/runtime"&&req.method==="GET")return response(res,200,await diagnostics());
  if(p==="/api/workshop/resources"&&req.method==="POST"){if(agents.busy()||inference.status().busy)fail("Attends la fin du cycle.",409);return response(res,200,resources.configure(await body(req)));}
  if(p==="/api/workshop/import-preview"&&req.method==="POST"){const b=await body(req);try{return response(res,200,previewOffers(decodeUpload(b),b.format,b.mapping));}catch(e){fail(redactError(e.message));}}
  if(p==="/api/workshop/document-preview"&&req.method==="POST"){const b=await body(req),q=profiles.requireProfile(b.profileId);if(pdfBusy.has(q.id))fail("Extraction en cours.",409);pdfBusy.add(q.id);try{return response(res,200,{...await previewDocument(decodeUpload(b),b.format,{ocr:b.ocr===true}),profileVersion:q.version,profileId:q.id});}finally{pdfBusy.delete(q.id);}}
  if(p==="/api/workshop/document-confirm"&&req.method==="POST"){
   const b=await body(req),q=profiles.requireProfile(b.profileId);if(agents.busy()||b.confirm!==true||q.version!==b.expectedVersion||typeof b.text!=="string"||!b.text.trim()||b.text.length>60000)fail("Confirme le texte relu et la version actuelle.",409);
   return response(res,200,transaction(()=>{const updated=profiles.update(q.id,{cv:b.text,expectedVersion:q.version});activity.emit("cv.document.reviewed",{actor:"candidate",profileId:q.id,entityKind:"profile",entityId:q.id,dedup:updated.version});return profiles.summary(updated);}));
  }
  if(p==="/api/workshop/docx"&&req.method==="POST"){const b=await body(req),file=createDocx(b.text,b.layout||"standard");res.writeHead(200,{"Content-Type":"application/vnd.openxmlformats-officedocument.wordprocessingml.document","Content-Disposition":"attachment; filename=CV-JobPilot.docx","Content-Length":file.length,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});return res.end(file);}
  if(p==="/api/workshop/analysis"&&req.method==="GET"){const q=profiles.active(),j=requiredJob(u.searchParams.get("jobId"));return response(res,200,{...requirements(j,q),...factualDraft(j,q)});}
  if(p==="/api/workshop/evidence"&&req.method==="POST"){const b=await body(req),q=profiles.active();if(agents.busy()||b.confirm!==true||b.expectedVersion!==q.version)fail("Confirme la version actuelle.",409);
   if(!Array.isArray(b.languages)||!Array.isArray(b.certifications))fail("Langues et qualifications requises.");
   const candidate={...q.candidate,languages:b.languages,certifications:b.certifications};
   return response(res,200,transaction(()=>{const updated=profiles.updateCandidate(q.id,{candidate,expectedVersion:q.version});activity.emit("profile.evidence.updated",{actor:"candidate",profileId:q.id,entityKind:"profile",entityId:q.id,dedup:updated.version});return updated;}));}
  if(p==="/api/workshop/criteria"&&req.method==="POST"){const b=await body(req),q=profiles.active();if(agents.busy()||b.confirm!==true||q.version!==b.expectedVersion)fail("Version ou confirmation invalide.",409);
   for(const [k,max] of [["maxDistance",500],["maxHours",80]])if(b[k]!=null&&(!Number.isFinite(b[k])||b[k]<0||b[k]>max))fail("Limite invalide.");
   if(!["","junior","intermediaire","senior"].includes(b.seniority))fail("Séniorité invalide.");
   return response(res,200,profiles.updateCandidate(q.id,{expectedVersion:q.version,candidate:{...q.candidate,target:{...q.candidate.target,seniority:b.seniority,maxDistance:b.maxDistance,maxHours:b.maxHours}}}));}
  if(p==="/api/workshop/followup"&&req.method==="POST")return response(res,200,workspace.followup(profiles.active(),await body(req)));
  if(p==="/api/workshop/dossier-zip"&&req.method==="POST"){
   const b=await body(req),d=applications.detail(b.id,profiles.active().id);
   if(b.confirm!==true||b.expectedRevision!==d.revision||b.digest!==d.digest||!d.approvedVersionId||d.stale)fail("Valide le dossier actuel et confirme l'export privé.",409);
   const links=Array.isArray(b.links)?b.links.slice(0,10).map(x=>safeUrl(x)).filter(u=>u&&u.startsWith("https://")):[];
   const archive=zipStored([["CV-approuve.pdf",applications.pdf(d.id)],["lettre.txt",d.snapshot.body||""],["reponses.json",JSON.stringify({answers:d.snapshot.answers,customQuestions:d.snapshot.customQuestions},null,2)],["portfolio-liens.txt",links.join("\n")],["manifest.json",JSON.stringify({dossierId:d.id,revision:d.revision,versionId:d.approvedVersionId,pdfSha256:d.pdfSha256,exportedAt:now(),note:"Liens portfolio déclarés et relus, non vérifiés par JobPilot. Aucun envoi."},null,2)]]);
   res.writeHead(200,{"Content-Type":"application/zip","Content-Disposition":"attachment; filename=dossier-jobpilot-prive.zip","Content-Length":archive.length,"Cache-Control":"no-store"});return res.end(archive);
  }
  if(p==="/api/workshop/spontaneous"&&req.method==="POST")return response(res,200,workspace.prepareSpontaneous(profiles.active(),await body(req)));
  if(p==="/api/workshop/note"&&req.method==="POST")return response(res,200,workspace.createNote(profiles.active(),await body(req)));
  if(p==="/api/workshop/note"&&req.method==="DELETE"){const b=await body(req);if(b.confirm!==true)fail("Confirme la suppression.");return response(res,200,workspace.removeNote(profiles.active(),b.id));}
  if(p==="/api/workshop/deadline"&&req.method==="POST")return response(res,200,workspace.deadline(profiles.active(),await body(req)));
  if(p==="/api/workshop/deadline"&&req.method==="PATCH")return response(res,200,workspace.complete(profiles.active(),await body(req)));
  if(p==="/api/workshop/mail-thread"&&req.method==="GET"){const m=mailById(u.searchParams.get("id"));if(!m)fail("Message introuvable.",404);
   const messages=db.prepare("SELECT payload FROM mails").all().map(r=>secureStoredMail(JSON.parse(r.payload))).filter(r=>r.id===m.id||m.threadId&&r.threadId===m.threadId&&r.provider===m.provider).sort((a,b)=>String(b.received||"").localeCompare(String(a.received||"")));
   return response(res,200,{threadId:m.threadId||null,messages:messages.slice(0,40).map(r=>({id:r.id,subject:r.subject,received:r.received,linkedJob:r.linkedJob||null,category:r.category})),ambiguous:new Set(messages.map(r=>r.linkedJob).filter(Boolean)).size>1});}
  if(p==="/api/workshop/mail-link"&&req.method==="POST")return response(res,200,workspace.linkMail(await body(req)));
  if(p==="/api/privacy/consent"&&req.method==="POST")return response(res,200,privacy.consent(await body(req)));
  if(p==="/api/privacy/retention"&&req.method==="POST"){const b=await body(req);if(b.confirm!==true)fail("Confirmation requise.");return response(res,200,privacy.retention(b.days));}
  if(p==="/api/privacy/profile"&&req.method==="GET")return response(res,200,privacy.deletionPreview(u.searchParams.get("id")||profiles.active().id));
  if(p==="/api/privacy/profile/export"&&req.method==="POST"){const b=await body(req);if(b.confirm!==true)fail("Confirme l'export privé.");return response(res,200,privacy.profileExport(b.profileId));}
  if(p==="/api/privacy/profile"&&req.method==="DELETE"){if(agents.busy()||queue.busy()||applications.busy()||pdfBusy.size)fail("Attends la fin des opérations.",409);return response(res,200,privacy.deleteProfile(await body(req)));}
  if(p==="/api/privacy/mail"&&req.method==="GET"){const {ids,...result}=privacy.oldMailPreview(u.searchParams.get("provider"));return response(res,200,result);}
  if(p==="/api/privacy/mail"&&req.method==="DELETE"){if(syncBusy||imapBusy)fail("Synchronisation en cours.",409);return response(res,200,privacy.pruneMail(await body(req)));}
  if(p==="/api/pilotage"&&req.method==="GET"){
   const ds=db.prepare("SELECT job_id,profile_id,approved_version_id,proof FROM career_applications").all().map(d=>({jobId:d.job_id,profileId:d.profile_id,approvedVersionId:d.approved_version_id,proof:d.proof?JSON.parse(d.proof):null})),vs=db.prepare("SELECT id,profile_id FROM versions").all(),h=hardwareInfo({dataDir:DATA});
   return response(res,200,{onboarded:get("onboardingComplete",false),alerts:alertQueue(profiles.active().id==="principal"?db.prepare("SELECT payload FROM mails").all().map(r=>JSON.parse(r.payload)):[],get("alertDecisions",{})),tracking:trackingReport(allJobs(),ds,vs,Object.fromEntries(u.searchParams)),hardware:{...h,runtime:{node:process.version,browser:isBrowserInstalled(),sqlite:true},suggested:benchmarkPreset(h,benchmark.status())},benchmark:benchmark.status()});
  }
  if(p==="/api/onboarding"&&req.method==="POST"){
   const b=await body(req),p=profiles.active(),fields=onboardingInput(b,p);
   if(agents.busy()||inference.status().busy)fail("Attends la fin du cycle.",409);
   return response(res,200,transaction(()=>{const q=profiles.update(p.id,{...fields,expectedVersion:p.version});if(b.mode==="rules"){inference.configure({mode:"rules",strategy:false});agents.configure({cloudReview:false});}set("onboardingComplete",true);return profiles.summary(q);}));
  }
  if(p==="/api/watch/alerts"&&req.method==="POST"){
   const b=await body(req),decisions=get("alertDecisions",{}),mails=profiles.active().id==="principal"?db.prepare("SELECT payload FROM mails").all().map(r=>JSON.parse(r.payload)):[],rows=alertQueue(mails,decisions);
   set("alertDecisions",alertDecision(rows,decisions,b));return response(res,200,{ok:true});
  }
  if(p==="/api/hardware/benchmark"&&req.method==="POST"){if(agents.busy()||inference.status().busy)fail("Attends la fin du cycle.",409);return response(res,202,benchmark.start(await body(req)));}
  if(p==="/api/hardware/benchmark"&&req.method==="DELETE")return response(res,200,benchmark.stop());
  if(p==="/api/bootstrap"&&req.method==="GET"){
   const profile=profiles.active(),jobs=allJobs().map(j=>({...j,index:analyze(j,profile.cv).index}));
   return response(res,200,{demo:DEMO,version:VERSION,onboarded:get("onboardingComplete",false),profile:{...profile,hasOriginalPDF:fs.existsSync(profiles.pdfPath(profile.id))},profiles:profiles.all().map(profiles.summary),jobs,csrf,metadata:get("importStats",{importedRows:0,duplicates:0}),applications:applications.list(),statuses:STATUSES,categories:CATEGORIES,watch:publicWatch(),inference:inference.status(),gmail:gmail.status(),imap:imapStatus(),imapProviders:Object.keys(IMAP_HOSTS),outlook:{...oauthConfig(),connected:Boolean(get("outlookToken")),lastSync:get("lastSync"),syncDetails:get("syncDetails"),syncError:get("syncError"),account:get("outlookAccount")},ai:{configured:Boolean(get("ai")),model:secrets("ai")?.model||"gpt-4.1-mini"},events:db.prepare("SELECT * FROM events ORDER BY id DESC LIMIT 200").all(),versions:db.prepare("SELECT id,job_id,label,created,profile_id,profile_label FROM versions ORDER BY created DESC").all()});
  }
  if(p==="/api/mobile/status"&&req.method==="GET")return response(res,200,mobileAdminStatus());
  if(p==="/api/mobile/invite"&&req.method==="POST"){if(!companion?.status().enabled)fail("Active d’abord le canal HTTPS mobile.",409);const b=await body(req);const invite=pairing.invite(b);try{const qr=(await import("qrcode")).default;invite.qr=await qr.toDataURL(companion.status().origin+"/#pair="+encodeURIComponent(invite.secret),{errorCorrectionLevel:"M",width:240,margin:4});}catch{}return response(res,201,invite);}
  if(p==="/api/mobile/confirm"&&req.method==="POST"){if(!companion?.status().enabled)fail("Canal HTTPS mobile indisponible.",409);return response(res,200,pairing.confirm(await body(req)));}
  if(p==="/api/mobile/cancel"&&req.method==="POST"){const b=await body(req);if(b.confirm!==true)fail("Confirme l’annulation de l’invitation.");return response(res,200,pairing.cancel());}
  if(p.startsWith("/api/mobile/push/")&&req.method==="DELETE"){const b=await body(req);if(b.confirm!==true)fail("Confirme la désactivation du push.");const id=p.slice("/api/mobile/push/".length);if(!pairing.devices().some(d=>d.id===id))fail("Appareil inconnu.",404);mobilePush.remove(id);nativePush.remove(id);return response(res,200,{ok:true});}
  if(p.startsWith("/api/mobile/devices/")&&req.method==="DELETE"){const b=await body(req);if(b.confirm!==true)fail("Confirme la révocation de cet appareil.");const id=p.slice("/api/mobile/devices/".length);const r=pairing.revoke(id);mobilePush.remove(id);nativePush.remove(id);return response(res,200,r);}
  if(p==="/api/activity"&&req.method==="GET"){const profileId=u.searchParams.get("profileId");if(profileId)profiles.requireProfile(profileId);const after=u.searchParams.has("after")?Number(u.searchParams.get("after")):null,limit=u.searchParams.has("limit")?Number(u.searchParams.get("limit")):60;return response(res,200,activity.list({profileId,after,limit,actor:u.searchParams.get("actor"),eventType:u.searchParams.get("type"),entityId:u.searchParams.get("entityId")}));}
  if(p==="/api/activity/read"&&req.method==="POST"){const b=await body(req);if(b.profileId)profiles.requireProfile(b.profileId);return response(res,200,activity.markRead(b.profileId||null,b.through));}
  if(p==="/api/notifications"&&req.method==="GET")return response(res,200,notifications.status());
  if(p==="/api/notifications/preferences"&&req.method==="PATCH"){notifications.configure(await body(req));return response(res,200,notifications.status());}
  if(p==="/api/notifications/read"&&req.method==="POST"){const b=await body(req);return response(res,200,notifications.read(b.ids));}
  if(p==="/api/watcher"&&req.method==="GET"){const q=watcher.list(profiles.active().id);return response(res,200,{...q,links:q.settings.keywords?discoveryLinks(q.settings.keywords,q.settings.location):[],accounts:accounts.list(profiles.active().id),versions:db.prepare("SELECT id,label FROM versions WHERE profile_id=? ORDER BY created DESC LIMIT 50").all(profiles.active().id)});}
  if(p.startsWith("/api/watcher/")&&req.method==="POST"){const id=profiles.active().id,b=await body(req),[op,ref]=p.slice("/api/watcher/".length).split("/");if(b.profileId!==id)fail("Profil actif modifié : actualise le guetteur.",409);delete b.profileId;if(op==="config")return response(res,200,watcher.config(id,b));if(op==="feed")return response(res,201,watcher.addFeed(id,b));if(op==="delete-feed")return response(res,200,watcher.delFeed(id,ref,b));if(op==="capture")return response(res,201,watcher.capture(id,b));if(op==="promote")return response(res,200,watcher.promote(id,ref,b));if(op==="delete-publication")return response(res,200,watcher.erasePublication(id,ref,b));if(op==="contact")return response(res,201,watcher.addContact(id,b));if(op==="block")return response(res,200,watcher.block(id,ref,b));if(op==="reverify")return response(res,200,watcher.reverify(id,ref,b));if(op==="draft")return response(res,200,watcher.draft(id,ref));if(op==="prepare")return response(res,201,watcher.prepareEmail(id,ref,b));if(op==="execute")return response(res,200,await watcher.executeEmail(id,ref,b));if(op==="record")return response(res,201,watcher.record(id,ref,b));if(op==="outcome")return response(res,200,watcher.outcome(id,ref,b));}
  if(p==="/api/room"&&req.method==="GET")return response(res,200,room.snapshot(profiles.active().id));
  if(p.startsWith("/api/room/")&&req.method==="POST"){const b=await body(req),id=profiles.active().id;const op=p.slice("/api/room/".length);if(op==="goals")return response(res,200,room.saveGoals(id,b));if(op==="ask")return response(res,200,room.ask(id,b));if(op==="convene")return response(res,201,room.convene(id,b));if(op==="close")return response(res,200,room.close(id,b));}
  if(p==="/api/queue"&&req.method==="GET")return response(res,200,queue.status());
  if(p==="/api/queue/config"&&req.method==="PATCH"){const b=await body(req);return response(res,200,queue.setPaused(b.paused));}
  if(p==="/api/queue/tasks"&&req.method==="POST"){const b=validateAgentRequest(await body(req));if(b.agent==="availability")fail("Configure la surveillance dans Veille ; vérification manuelle dans Offres.",403);if(b.agent==="hunter"&&b.confirm!==true)fail("Confirme la collecte via les sources configurées.");return response(res,202,queue.enqueue(b.agent,b.agent==="hunter"?{presetId:b.presetId}:{}));}
  if(p.startsWith("/api/queue/tasks/")&&req.method==="POST"){const [id,op]=p.slice("/api/queue/tasks/".length).split("/");const b=await body(req);if(op==="cancel")return response(res,200,queue.cancel(id));if(op==="retry")return response(res,202,queue.retry(id,b.confirm));}
  if(p==="/api/calendar"&&req.method==="GET")return response(res,200,calendar.status());
  if(p==="/api/calendar/blocks"&&req.method==="POST")return response(res,201,calendar.add(await body(req)));
  if(p.startsWith("/api/calendar/blocks/")&&req.method==="DELETE")return response(res,200,calendar.remove(p.slice("/api/calendar/blocks/".length)));
  if(p==="/api/calendar/check"&&req.method==="POST"){const b=await body(req);const ctx=agentContext("calendar",{check:()=>calendar.check(b)});return response(res,200,ctx.call("check"));}
  if(p==="/api/calendar/sync"&&req.method==="POST"){const b=await body(req);if(b.confirm!==true)fail("Confirme la lecture des disponibilités de ton agenda principal.");const ctx=agentContext("calendar",{sync:()=>syncCalendar(b.provider)});return response(res,200,await ctx.call("sync"));}
  if(p==="/api/predictive"&&req.method==="GET"){const q=profiles.requireProfile(u.searchParams.get("profileId"));const ctx=agentContext("predictive",{score:()=>predictive.score(requiredJob(u.searchParams.get("jobId")),q),modelStatus:()=>predictive.modelStatus(q.id)});return response(res,200,{profileId:q.id,model:ctx.call("modelStatus"),prediction:ctx.call("score")});}
  if(p==="/api/applications"&&req.method==="GET")return response(res,200,{dossiers:applications.list()});
  if(p==="/api/applications/plan"&&req.method==="GET"){const q=profiles.requireProfile(u.searchParams.get("profileId"));const ctx=agentContext("application",{plan:()=>applications.plan(q.id)});return response(res,200,{profileId:q.id,suggestions:ctx.call("plan")});}
  if(p==="/api/applications"&&req.method==="POST"){if(agents.busy())fail("Attends la fin du cycle des agents.",409);const b=await body(req);const ctx=agentContext("application",{prepare:()=>applications.create(b)});return response(res,201,ctx.call("prepare"));}
  if(p.startsWith("/api/applications/")){
   const parts=p.slice("/api/applications/".length).split("/");if(parts.length>2)fail("Route introuvable.",404);
   const [id,op]=parts;
   if(req.method==="POST"&&op==="outcome"){const b=await body(req);const q=profiles.requireProfile(b.profileId);return response(res,200,predictive.outcome(applications.detail(id,q.id),b));}
   if(req.method==="GET"&&!op)return response(res,200,applications.detail(id));
   if(req.method==="GET"&&op==="history")return response(res,200,applications.history(id,Number(u.searchParams.get("revision"))));
   if(req.method==="GET"&&op==="pdf"){const pdf=applications.pdf(id);res.writeHead(200,{"Content-Type":"application/pdf","Content-Disposition":"attachment; filename=CV-JobPilot.pdf","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});return res.end(pdf);}
   if(req.method==="PATCH"&&!op)return response(res,200,applications.edit(id,await body(req)));
   if(req.method==="POST"&&["regenerate","reopen","approve","record","authorize","send"].includes(op)){
    const b=await body(req);
    if(["regenerate","reopen","approve"].includes(op)&&agents.busy())fail("Attends la fin du cycle des agents.",409);
    if(op==="regenerate")return response(res,200,applications.regenerate(id,b));
    if(op==="reopen")return response(res,200,applications.reopen(id,b));
    if(op==="approve")return response(res,200,applications.approve(id,b));
    if(op==="record")return response(res,200,applications.record(id,b));
    if(op==="authorize")return response(res,201,applications.prepareSend(id,b));
    if(op==="send")return response(res,200,await applications.execute(id,b));
   }
  }
  if(p==="/api/replies"&&req.method==="GET")return response(res,200,{drafts:replies.list()});
  if(p==="/api/replies"&&req.method==="POST"){const b=await body(req);const ctx=agentContext("reply",{prepare:()=>replies.create(b.mailId)});return response(res,201,ctx.call("prepare"));}
  if(p.startsWith("/api/replies/")){const [id,op]=p.slice("/api/replies/".length).split("/");
   if(req.method==="GET"&&!op)return response(res,200,replies.detail(id));if(req.method==="PATCH"&&!op)return response(res,200,replies.edit(id,await body(req)));
   if(req.method==="POST"&&op==="discard"){const b=await body(req);return response(res,200,replies.discard(id,b.confirm));}
   if(req.method==="POST"&&op==="approval")return response(res,201,replies.approval(id,await body(req)));
   if(req.method==="POST"&&op==="send")return response(res,200,await replies.execute(id,await body(req)));
  }
  if(p==="/api/candidate"&&req.method==="GET"){const q=profiles.requireProfile(u.searchParams.get("profileId"));return response(res,200,{profileId:q.id,version:q.version,candidate:q.candidate});}
  if(p==="/api/candidate"&&req.method==="PATCH"){
   if(agents.busy())fail("Attends la fin du cycle avant de modifier le profil.",409);
   const b=await body(req);const q=transaction(()=>{const q=profiles.updateCandidate(b.profileId,b);activity.emit("profile.updated",{actor:"candidate",profileId:q.id,entityKind:"profile",entityId:q.id,dedup:q.version});return q;});
   return response(res,200,{profileId:q.id,version:q.version,candidate:q.candidate});
  }
  if(p==="/api/candidate/search"&&req.method==="POST"){
   if(watchBusy||healthBusy||agents.busy())fail("Attends la fin de la recherche ou du cycle.",409);
   const b=await body(req),q=profiles.requireProfile(b.profileId);if(q.version!==b.expectedVersion)fail("Profil modifié : recharge-le.",409);
   return response(res,201,watches.save(candidateSearch(q)));
  }
  if(p==="/api/hardware"&&req.method==="GET")return response(res,200,{...hardwareInfo({dataDir:DATA}),selected:get("hardwarePreset","custom")});
  if(p==="/api/hardware/preset"&&req.method==="POST"){const b=await body(req);return response(res,200,applyHostPreset(b.preset));}
  if(p==="/api/inference/config"&&req.method==="POST"){if(agents.busy())fail("Attends la fin du cycle.",409);const result=inference.configure(await body(req));set("hardwarePreset","custom");if(result.settings.mode!=="rules"&&agents.settings().cloudReview)agents.configure({cloudReview:false});return response(res,200,result);}
   if(p==="/api/inference/models"&&req.method==="POST")return response(res,200,{models:await inference.models()});
  if(p==="/api/agents/message"&&req.method==="POST"){
   const b=await body(req);if(!b||Object.keys(b).some(k=>!["role","message"].includes(k)))fail("Requête hors périmètre.",400);
   const count=type=>Number(db.prepare("SELECT COUNT(*) AS n FROM career_activity WHERE profile_id=? AND event_type=?").get(profiles.active().id,type).n);
   const dossier=()=>Number(db.prepare("SELECT COUNT(*) AS n FROM career_applications WHERE profile_id=?").get(profiles.active().id).n);
   const offers=()=>({offers:count("offer.discovered")}),applications=()=>({dossiers:dossier(),accepted:count("application.dossier.accepted"),declared:count("application.dossier.recorded")}),interviews=()=>({detected:count("interview.detected")}),mail=()=>mailReport(),agentsReport=()=>({completed:count("agent.completed"),failed:count("agent.failed")});
   const handlers=b.role==="reporting"?{summary:()=>({...offers(),...applications(),...interviews(),...mail(),...agentsReport()}),offers,applications,interviews,mail,agents:agentsReport}:{status:()=>({events:Number(db.prepare("SELECT COUNT(*) AS n FROM career_activity WHERE profile_id=? AND actor=?").get(profiles.active().id,b.role).n)})};
   return response(res,200,dispatchScopedMessage(b.role,b.message,handlers));
  }
   if(p==="/api/agents/status"&&req.method==="GET")return response(res,200,agents.status());
  if(p==="/api/agents/config"&&req.method==="POST"){const b=await body(req);const settings=agents.configure(b);set("hardwarePreset","custom");return response(res,200,{settings});}
  if(p==="/api/agents/run"&&req.method==="POST"){const b=validateAgentRequest(await body(req));if(b.agent==="availability")fail("Configure la surveillance dans Veille ; vérification manuelle dans Offres.",403);if(b.agent==="hunter"&&b.confirm!==true)fail("Confirme la collecte et l'import d'offres via les sources configurées.");return response(res,200,await queue.runNow(b.agent,b.agent==="hunter"?{presetId:b.presetId}:{}));}
  if(p.startsWith("/api/agents/drafts/")){
   const [id,operation]=p.slice("/api/agents/drafts/".length).split("/");
   if(req.method==="GET"&&!operation)return response(res,200,agents.draftDetail(id));
   if(req.method==="POST"&&operation==="approve")return response(res,201,agents.approve(id,await body(req)));
   if(req.method==="POST"&&operation==="dismiss"){const b=await body(req);if(b.confirm!==true)fail("Confirme l'écartement du brouillon.");return response(res,200,agents.dismiss(id));}
   if(req.method==="POST"&&operation==="rewrite"){
    const b=await body(req);if(b.confirm!==true)fail("Consentement requis pour la reformulation sélectionnée.");
    const d=agents.draftDetail(id);if(d.status!=="à vérifier"||d.stale)fail("Brouillon déjà traité ou source modifiée : génère un nouveau brouillon.",409);
    const profile=profiles.requireProfile(d.profileId),job=requiredJob(d.jobId);
     const local=inference.settings().mode!=="rules",proposal=local?await inference.refine(job,profile):{text:await aiText(job,"cv",profile),provider:"OpenAI"},text=proposal.text;
    event(job.id,"ai","Proposition de reformulation IA demandée pour un brouillon ; non validée");return response(res,200,{text,provider:proposal.provider,warning:"Brouillon IA : compare au CV source et vérifie chaque fait, date et compétence avant validation."});
   }
  }
  if(p==="/api/certifications"&&req.method==="GET"){const family=u.searchParams.get("family")||"",q=profiles.requireProfile(u.searchParams.get("profileId"));if(family&&!CATEGORIES.includes(family))fail("Famille invalide.");const today=new Date().toISOString().slice(0,10),r=scoreCertifications(certifications.all(q.id),allJobs(),q,family,today);return response(res,200,{...r,certifications:r.certifications.map(c=>({...c,budgetPrice:costEvidence(c,today),budgetDuration:durationEvidence(c,today)}))});}
  if(p==="/api/certifications"&&req.method==="POST"){const b=await body(req),q=profiles.requireProfile(b.profileId);return response(res,201,certifications.create(b,q.id));}
  if(p.startsWith("/api/certifications/")){
   const parts=p.slice("/api/certifications/".length).split("/");if(parts.length>2)fail("Route introuvable.",404);
   const [id,op]=parts;
   if(req.method==="PATCH"&&!op){const b=await body(req),q=profiles.requireProfile(b.profileId);return response(res,200,certifications.update(id,b,q.id));}
   if(req.method==="POST"&&op==="review-link"){const b=await body(req),q=profiles.requireProfile(b.profileId);return response(res,200,certifications.reviewLink(id,b,q.id));}
   if(req.method==="POST"&&op==="declare"){if(agents.busy())fail("Attends la fin du cycle des agents.",409);const b=await body(req),q=profiles.requireProfile(b.profileId);return response(res,200,learning.declare(q.id,id,b));}
  }
  if(p==="/api/negotiation"&&req.method==="GET"){const q=profiles.requireProfile(u.searchParams.get("profileId"));const ctx=agentContext("negotiation",{compareOffers:()=>negotiation.list(q.id)});return response(res,200,ctx.call("compareOffers"));}
  if(p==="/api/negotiation/preferences"&&req.method==="POST"){const b=await body(req),q=profiles.requireProfile(b.profileId);return response(res,200,negotiation.savePreferences(q.id,b));}
  if(p==="/api/negotiation/offers"&&req.method==="POST"){const b=await body(req),q=profiles.requireProfile(b.profileId);return response(res,201,negotiation.create(q.id,b));}
  if(p.startsWith("/api/negotiation/offers/")){
   const parts=p.slice("/api/negotiation/offers/".length).split("/");const [id,op]=parts;if(parts.length>2)fail("Route introuvable.",404);
   const q=profiles.requireProfile(u.searchParams.get("profileId"));
   if(req.method==="GET"&&!op)return response(res,200,negotiation.get(q.id,id));
   if(req.method==="GET"&&op==="history")return response(res,200,negotiation.version(id,q.id,Number(u.searchParams.get("revision"))));
   if(req.method==="PATCH"&&!op)return response(res,200,negotiation.update(q.id,id,await body(req)));
   if(req.method==="POST"&&op==="draft"){const b=await body(req);const ctx=agentContext("negotiation",{prepareNegotiation:()=>negotiation.prepare(q.id,id,b)});return response(res,201,ctx.call("prepareNegotiation"));}
  }
  if(p==="/api/interviews"&&req.method==="GET"){const q=profiles.requireProfile(u.searchParams.get("profileId"));return response(res,200,interviews.list(q.id));}
  if(p==="/api/interviews"&&req.method==="POST"){const b=await body(req),q=profiles.requireProfile(b.profileId);const ctx=agentContext("interview",{prepareInterview:()=>interviews.create(q.id,b)});return response(res,201,ctx.call("prepareInterview"));}
  if(p.startsWith("/api/interviews/")){
   const parts=p.slice("/api/interviews/".length).split("/");const [id,op]=parts;if(parts.length>2)fail("Route introuvable.",404);
   const q=profiles.requireProfile(u.searchParams.get("profileId"));
   if(req.method==="GET"&&!op)return response(res,200,interviews.get(q.id,id));
   if(req.method==="POST"&&op==="answer"){const b=await body(req);const ctx=agentContext("interview",{reviewAnswer:()=>interviews.answer(q.id,id,b)});return response(res,200,ctx.call("reviewAnswer"));}
  }
  if(p==="/api/learning"&&req.method==="GET"){const q=profiles.requireProfile(u.searchParams.get("profileId"));return response(res,200,learning.get(q.id));}
  if(p==="/api/learning/history"&&req.method==="GET"){const q=profiles.requireProfile(u.searchParams.get("profileId"));return response(res,200,learning.historical(q.id,Number(u.searchParams.get("revision"))));}
  if((p==="/api/learning"||p==="/api/learning/preview")&&req.method==="POST"){
   const b=await body(req),q=profiles.requireProfile(b.profileId);
   const ctx=agentContext("skills",{planLearning:()=>p.endsWith("/preview")?learning.preview(q.id,b):learning.save(q.id,b)});
   return response(res,p.endsWith("/preview")?200:201,ctx.call("planLearning"));
  }
  if(p==="/api/jobs"&&req.method==="POST"){const b=await body(req);if(!clean(b.title)||!clean(b.company))fail("Poste et entreprise obligatoires");if(!CATEGORIES.includes(b.category))fail("Famille invalide");const j={id:"own-"+randomUUID(),title:clean(b.title,300),company:clean(b.company,200),category:b.category,location:clean(b.location,200),contract:clean(b.contract,100),salary:clean(b.salary,150),experience:clean(b.experience,200)||"À vérifier",description:clean(b.description,40000),skills:clean(b.skills,1000),url:safeUrl(b.url)||"https://www.google.com/search?q="+encodeURIComponent(b.company+" "+b.title+" emploi"),linkType:safeUrl(b.url)?"source":"search",source:"Ajout manuel",availability:"À revérifier",status:"À étudier",imported:localDate()};const existing=offerIndex(allJobs()).inspect(j);if(existing.ambiguous)fail("Plusieurs offres correspondent à ces références. Vérifie les liens avant d’ajouter.",409);if(existing.match)return response(res,200,{...existing.match,duplicate:true});transaction(()=>{putJob(j);event(j.id,"add","Offre ajoutée");activity.emit("offer.discovered",{actor:"candidate",entityKind:"job",entityId:j.id,dedup:j.id});});return response(res,201,j);}
  if(p==="/api/jobs/availability/check"&&req.method==="POST"){const b=await body(req),ctx=agentContext("hunter",{checkAvailability:()=>checkJobAvailability(b)});return response(res,200,await ctx.call("checkAvailability"));}
  if(p==="/api/jobs/import"&&req.method==="POST"){const b=await body(req);return response(res,201,importJobs(b.jobs));}
  if(p==="/api/watch/browser"&&req.method==="POST"){if(watchBusy||healthBusy)fail("Attends la fin de la recherche ou de la vérification.",409);const b=browserSettings(await body(req));set("browserWatch",b);if(!watchConfigured())watches.disableAll();return response(res,200,publicWatch());}
  if(p==="/api/watch/boards"&&req.method==="POST"){if(watchBusy||healthBusy)fail("Attends la fin de la recherche ou de la vérification.",409);const b=await body(req),boards=boardSettings(b.boards);set("boards",boards);if(!watchConfigured())watches.disableAll();return response(res,200,publicWatch());}
  if(p==="/api/watch/france-travail"&&req.method==="POST"){
   if(watchBusy||healthBusy)fail("Attends la fin de la recherche ou de la vérification.",409);
   const b=await body(req);
   if(b.remove===true){storeSecret("franceTravailCredentials",null);franceTravail.clear();if(!watchConfigured())watches.disableAll();set("watchPausedUntil",null);return response(res,200,publicWatch());}
   const clientId=clean(b.clientId,250),clientSecret=clean(b.clientSecret,500);
   if(b.authorized!==true||!clientId||!clientSecret)fail("Identifiants et autorisation d’accès France Travail requis.");
   storeSecret("franceTravailCredentials",{clientId,clientSecret});franceTravail.clear();set("watchPausedUntil",null);
   return response(res,200,publicWatch());
  }
   if(p==="/api/watch/config"&&req.method==="POST"){
   if(watchBusy||healthBusy)fail("Attends la fin de la recherche ou de la vérification.",409);
   const b=await body(req);if(DEMO&&(b.appId||b.appKey))fail("Identifiants interdits en démonstration.",403);if(b.remove){storeSecret("watchCredentials",null);if(!watchConfigured())watches.disableAll();set("watchPausedUntil",null);return response(res,200,publicWatch());}
   const previous=secrets("watchCredentials"),appId=clean(b.appId,150)||previous?.appId,appKey=clean(b.appKey,250)||previous?.appKey,q=watchSettings({...b.create===true?{}:watches.requirePreset(b.id),...b});
   if((b.appId||b.appKey)&&(!appId||!appKey))fail("App ID et App Key requis.");
   if(q.auto&&(!q.keywords||!watchConfigured()&&!(browserWatch().includeApis&&appId&&appKey)))fail("La veille planifiée nécessite une source et des mots-clés.");
   watches.save(b);
   if(b.appId||b.appKey){storeSecret("watchCredentials",{appId,appKey});if(appId!==previous?.appId||appKey!==previous?.appKey)set("watchPausedUntil",null);}
   return response(res,200,publicWatch());
  }
  if(p==="/api/watch/select"&&req.method==="POST"){const b=await body(req);watches.select(b.id);return response(res,200,publicWatch());}
  if(p==="/api/watch/delete"&&req.method==="POST"){if(watchBusy||healthBusy)fail("Attends la fin de la recherche ou de la vérification.",409);const b=await body(req);watches.remove(b.id);return response(res,200,publicWatch());}
  if(p==="/api/watch/availability"&&req.method==="POST"){const b=await body(req);const config=transaction(()=>{const v=availabilityMonitor.configure(b);activity.emit("offer.availability.schedule.saved",{actor:"candidate",entityKind:"search"});return v;});return response(res,200,config);}
  if(p==="/api/watch/search"&&req.method==="POST"){const b=await body(req);return response(res,200,await runWatch(b,b.import===true));}
  if(p.startsWith("/api/jobs/")&&req.method==="PATCH"){return response(res,200,patchJob(requiredJob(decodeURIComponent(p.slice(10))),await body(req)));}
  if(p.startsWith("/api/analysis/")&&req.method==="GET"){const j=requiredJob(decodeURIComponent(p.slice(14))),profile=profiles.requireProfile(u.searchParams.get("profileId")),cv=profile.cv;activity.emit("cv.analysis.completed",{actor:"analyst",profileId:profile.id,entityKind:"job",entityId:j.id,dedup:profile.version+":"+j.id+":"+(j.updatedAt||j.imported||"")});return response(res,200,{...recommend(j,cv),...candidateSkillEvidence(profile,j),requirements:requirements(j,profile),cv:makeCV(j,cv),letter:makeLetter(j,cv,"candidature",profile.name),followup:makeLetter(j,cv,"relance",profile.name),profileId:profile.id,profileLabel:profile.label,profileOptions:profiles.compare(j)});}
  if(p==="/api/profiles"&&req.method==="POST"){if(agents.busy())fail("Attends la fin du cycle.",409);const b=await body(req);return response(res,201,transaction(()=>{const q=profiles.create(b);activity.emit("profile.created",{actor:"candidate",profileId:q.id,entityKind:"profile",entityId:q.id,dedup:q.id});return profiles.summary(q);}));}
  if(p==="/api/profiles/activate"&&req.method==="POST"){if(agents.busy())fail("Attends la fin du cycle.",409);const b=await body(req);return response(res,200,profiles.summary(profiles.activate(b.id)));}
  if(p==="/api/profile"&&req.method==="PATCH"){const b=await body(req);if(agents.busy())fail("Attends la fin du cycle.",409);return response(res,200,transaction(()=>{const q=profiles.update(b.id,b);activity.emit("profile.updated",{actor:"candidate",profileId:q.id,entityKind:"profile",entityId:q.id,dedup:q.version});return {ok:true,profile:profiles.summary(q)};}));}
  if(p==="/api/cv/original"&&req.method==="GET"){const f=profiles.pdfPath(u.searchParams.get("profileId"));if(!fs.existsSync(f))fail("PDF source indisponible",404);res.writeHead(200,{"Content-Type":"application/pdf","Cache-Control":"no-store","Content-Disposition":"inline; filename=CV-original.pdf","X-Content-Type-Options":"nosniff"});fs.createReadStream(f).pipe(res);return;}
  if(p==="/api/cv/original"&&req.method==="POST"){
   const b=await body(req),profile=profiles.requireProfile(b.profileId);if(typeof b.base64!=="string"||b.base64.length>4194304||!/^[A-Za-z0-9+/=]+$/.test(b.base64))fail("PDF invalide ou trop volumineux (3 Mo maximum)");const bytes=Buffer.from(b.base64,"base64");if(bytes.length>3*1024*1024||bytes.subarray(0,5).toString()!=="%PDF-")fail("Sélectionne un PDF valide");
   const file=profiles.pdfPath(profile.id),tmp=file+"."+randomUUID()+".tmp";if(pdfBusy.has(profile.id))fail("Une extraction est déjà en cours pour ce profil.",409);
   pdfBusy.add(profile.id);try{fs.writeFileSync(tmp,bytes,{mode:0o600});const extraction=await extractPdfText(tmp);fs.renameSync(tmp,file);return response(res,201,{ok:true,profileId:profile.id,extraction});}finally{pdfBusy.delete(profile.id);if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
  }
  if(p==="/api/cv/extract"&&req.method==="POST"){const b=await body(req),profile=profiles.requireProfile(b.profileId),file=profiles.pdfPath(profile.id);if(!fs.existsSync(file))fail("PDF source indisponible",404);if(pdfBusy.has(profile.id))fail("Une extraction est déjà en cours pour ce profil.",409);pdfBusy.add(profile.id);try{return response(res,200,{profileId:profile.id,extraction:await extractPdfText(file)});}finally{pdfBusy.delete(profile.id);}}
  if(p==="/api/cv/pdf"&&req.method==="POST"){const b=await body(req);let pdf;try{if(typeof b.text!=="string")fail("Le texte du CV est requis");pdf=createCvPdf(b.text,{layout:b.layout||"standard"});}catch(e){fail(e.message);}const name=normalize(b.filename||"CV").replace(/ /g,"_").replace(/[^a-z0-9_-]/g,"").slice(0,100)||"cv";res.writeHead(200,{"Content-Type":"application/pdf","Content-Disposition":'attachment; filename="'+name+'.pdf"',"Content-Length":pdf.length,"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});return res.end(pdf);}
  if(p==="/api/versions"&&req.method==="POST"){const b=await body(req);requiredJob(b.jobId);const profile=profiles.requireProfile(b.profileId),id=randomUUID();if(!clean(b.text))fail("Texte du CV requis.");db.prepare("INSERT INTO versions(id,job_id,label,text,created,profile_id,profile_label) VALUES(?,?,?,?,?,?,?)").run(id,b.jobId,clean(b.label,180)||"CV adapté",clean(b.text,60000),now(),profile.id,profile.label);event(b.jobId,"cv","Version du CV enregistrée ("+profile.label+")");return response(res,201,{id,profileId:profile.id});}
  if(p.startsWith("/api/versions/")&&req.method==="GET"){const v=db.prepare("SELECT * FROM versions WHERE id=?").get(p.slice(14));if(!v)fail("Version introuvable",404);return response(res,200,v);}
  if(p==="/api/ai/config"&&req.method==="POST"){const b=await body(req);if(b.remove){storeSecret("ai",null);return response(res,200,{ok:true});}const previous=secrets("ai");const key=clean(b.key,500)||previous?.key;if(!key)fail("Clé requise");storeSecret("ai",{key,model:clean(b.model,80)||"gpt-4.1-mini"});return response(res,200,{ok:true});}
  if(p==="/api/ai/generate"&&req.method==="POST"){const b=await body(req);if(b.confirm!==true)fail("Consentement requis pour transmettre le CV et l’offre à OpenAI");if(!["cv","letter","analysis"].includes(b.mode))fail("Mode invalide");const job=requiredJob(b.jobId),profile=profiles.requireProfile(b.profileId);
    if(inference.settings().mode!=="rules"){if(b.mode==="cv")return response(res,200,await inference.refine(job,profile));if(b.mode==="letter")return response(res,200,{text:makeLetter(job,profile.cv,"candidature",profile.name).body,provider:"Règles locales"});return response(res,200,{text:recommend(job,profile.cv).advice.join("\n"),provider:"Règles locales"});}
    return response(res,200,{text:await aiText(job,b.mode,profile),provider:"OpenAI"});}
  if(p==="/api/gmail/config"&&req.method==="POST")return response(res,200,gmail.configure(await body(req)));
   if(p==="/api/gmail/connect"&&req.method==="POST")return response(res,200,gmail.connect());
   if(p==="/oauth/gmail/callback"&&req.method==="GET"){await gmail.callback(u.searchParams);res.writeHead(303,{Location:"/#mail","Referrer-Policy":"no-referrer"});return res.end();}
   if(p==="/api/gmail/sync"&&req.method==="POST")return response(res,200,await gmail.sync());
   if(p==="/api/gmail/disconnect"&&req.method==="POST")return response(res,200,gmail.disconnect());
   if(p==="/api/imap/config"&&req.method==="POST"){
    if(imapBusy)fail("Attends la fin de la synchronisation IMAP.",409);
    const b=await body(req),previous=secrets("imapConfig");if(b.remove){storeSecret("imapConfig",null);clearProviderMails("imap");set("imapLastSync",null);set("imapError","");return response(res,200,imapStatus());}
    const provider=clean(b.provider,30),user=clean(b.user,250),same=provider===previous?.provider&&user===previous?.user,password=clean(b.password,500)||(same?previous?.password:null);
    if(!Object.hasOwn(IMAP_HOSTS,provider)||!user||!password)fail("Fournisseur IMAP, compte et mot de passe d’application requis.");
    if(!same){clearProviderMails("imap");set("imapLastSync",null);set("imapError","");}
    storeSecret("imapConfig",{provider,user,password,auto:b.auto===true});return response(res,200,imapStatus());
   }
   if(p==="/api/imap/sync"&&req.method==="POST")return response(res,200,await syncImap());
   if(p==="/api/outlook/config"&&req.method==="POST"){const b=await body(req);if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(b.clientId||""))fail("ID d'application Microsoft (GUID) invalide");const old=oauthConfig(),accountType=b.accountType==="common"?"common":"consumers";if(old.clientId!==b.clientId||old.send!==Boolean(b.send)||old.calendar!==Boolean(b.calendar)||old.accountType!==accountType){if(syncBusy||refreshInFlight||calendarSyncBusy||replies.busy()||applications.busy()||legacySending.size)fail("Attends la fin de la synchronisation.",409);sessionGeneration++;oauth.clear();storeSecret("outlookToken",null);calendar.clear("outlook");}set("outlookConfig",{clientId:b.clientId,send:Boolean(b.send),auto:Boolean(b.auto),calendar:Boolean(b.calendar),accountType});return response(res,200,{ok:true});}
  if(p==="/api/outlook/connect"&&req.method==="POST"){if(!oauthConfig().clientId)fail("Configure d'abord l'ID d'application Microsoft");oauth.clear();const state=randomBytes(32).toString("base64url"),verifier=randomBytes(48).toString("base64url");oauth.set(state,{verifier,exp:Date.now()+10*60*1000,generation:sessionGeneration});const q=new URLSearchParams({client_id:oauthConfig().clientId,response_type:"code",redirect_uri:ORIGIN+"/oauth/callback",response_mode:"query",scope:scopes(),state,code_challenge:createHash("sha256").update(verifier).digest("base64url"),code_challenge_method:"S256",prompt:"select_account"});return response(res,200,{url:authority()+"/authorize?"+q});}
  if(p==="/oauth/callback"&&req.method==="GET"){const state=u.searchParams.get("state"),x=oauth.get(state);oauth.delete(state);if(!x||x.exp<Date.now()||x.generation!==sessionGeneration)fail("Session de connexion expirée",401);if(u.searchParams.get("error")||!u.searchParams.get("code"))fail("Autorisation Microsoft non accordée.");const token=await exchange({client_id:oauthConfig().clientId,grant_type:"authorization_code",code:u.searchParams.get("code"),redirect_uri:ORIGIN+"/oauth/callback",code_verifier:x.verifier,scope:scopes()});const {data}=await graphRequest("/me?$select=id,displayName,mail,userPrincipalName",{}, {token:async()=>token.access_token});if(!data.id)fail("Identité Microsoft non vérifiée.",502);if(x.generation!==sessionGeneration||syncBusy||refreshInFlight||calendarSyncBusy||replies.busy()||applications.busy()||legacySending.size)fail("Session modifiée. Reconnecte Outlook.",409);if(get("outlookAccountId")?get("outlookAccountId")!==data.id:normalize(get("outlookAccount",""))!==normalize(data.mail||data.userPrincipalName||data.displayName))clearOutlookMails();calendar.clear("outlook");sessionGeneration++;storeSecret("outlookToken",token);set("outlookAccount",data.mail||data.userPrincipalName||data.displayName);set("outlookAccountId",data.id);res.writeHead(303,{Location:"/#mail","Referrer-Policy":"no-referrer"});return res.end();}
  if(p==="/api/outlook/disconnect"&&req.method==="POST"){if(syncBusy||refreshInFlight||calendarSyncBusy||replies.busy()||applications.busy()||legacySending.size)fail("Attends la fin de la synchronisation.",409);sessionGeneration++;oauth.clear();storeSecret("outlookToken",null);set("outlookAccount",null);set("outlookAccountId",null);clearOutlookMails();return response(res,200,{ok:true});}
  if(p==="/api/outlook/test"&&req.method==="POST"){const {data}=await graph("/me?$select=id,displayName,mail,userPrincipalName");return response(res,200,{ok:true,account:data.mail||data.userPrincipalName||data.displayName});}
  if(p==="/api/outlook/sync"&&req.method==="POST")return response(res,200,await syncMail());
  if(p==="/api/mail"&&req.method==="GET"){if(profiles.active().id!=="principal")return response(res,200,{messages:[],lastSync:null});const jobs=allJobs();const messages=db.prepare("SELECT payload FROM mails").all().map(x=>JSON.parse(x.payload)).map(secureStoredMail).map(m=>({...m,suggestions:safeMailMatches(m,jobs)})).sort((a,b)=>String(b.received).localeCompare(String(a.received)));return response(res,200,{messages,lastSync:get("lastSync")});}
  if(p==="/api/mail/content"&&req.method==="POST"){
   const b=await body(req),m=mailById(b.mailId);if(!m)fail("Message introuvable",404);
   const blocked=security=>response(res,200,{text:"Message en quarantaine : consulte son original dans ta messagerie de confiance.",links:[],security});
   if(m.security.state==="quarantine")return blocked(m.security);
   if(m.manual||m.provider==="imap"){const v=agentMailView(m);return response(res,200,{text:v.preview||"Contenu non vérifié : consulte la messagerie originale.",links:offerLinks(v.preview),security:v.security});}
   let content;
   if(m.provider==="gmail")content=await gmail.content(m);
   else{const {data}=await graph("/me/messages/"+encodeURIComponent(m.id)+"?$select=body",{headers:{Prefer:'outlook.body-content-type="html"'}});const plain=data.body?.contentType?.toLowerCase()==="text";content=inspectMailBody({text:plain?data.body.content:"",html:plain?"":data.body?.content,htmlPresent:!plain});}
   const updated=secureMail({...m,preview:content.text},{source:content.security.state==="plain"?"plain":"preview",bodySecurity:content.security});transaction(()=>{putMail(updated);mailActivity(updated,m);});
   if(updated.security.state==="quarantine")return blocked(updated.security);
   return response(res,200,{text:content.text,links:offerLinks(content.linkText),security:updated.security});
  }
  if(p==="/api/mail/import"&&req.method==="POST"){if(profiles.active().id!=="principal")fail("Utilise un compte de messagerie associé au profil.",403);const b=await body(req),m={id:"manual-"+randomUUID(),subject:clean(b.subject,300),sender:clean(b.sender,250),address:clean(b.address,250),preview:clean(b.preview,10000),received:b.received||now(),webLink:"",manual:true};if(!m.subject||!m.preview)fail("Objet et contenu requis");Object.assign(m,secureMail(m,{source:"manual"}));transaction(()=>{putMail(m);mailActivity(m);});return response(res,201,m);}
  if(p==="/api/mail/link"&&req.method==="POST"){const b=await body(req),m=mailById(b.mailId);if(!m)fail("Message introuvable",404);if(m.security.state==="quarantine")fail("Message en quarantaine.",403);const j=requiredJob(b.jobId);m.linkedJob=j.id;db.prepare("UPDATE mails SET payload=? WHERE id=?").run(JSON.stringify(m),m.id);if(b.status&&STATUSES.includes(b.status))patchJob(j,{status:b.status});event(j.id,"mail","Message associé : "+m.subject);return response(res,200,{ok:true});}
  if(p==="/api/outlook/send"&&req.method==="POST"){
   const b=await body(req);if(b.confirm!==true)fail("Confirme explicitement l’envoi");if(!oauthConfig().send)fail("Autorise Mail.Send dans les paramètres puis reconnecte Outlook",403);
   const j=requiredJob(b.jobId),to=clean(b.to,250),subject=clean(b.subject,300),content=clean(b.body,15000),sendId=clean(b.sendId,100);
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)||!subject||!content||!sendId)fail("Destinataire, objet et texte requis");
   const kind=b.kind==="relance"?"relance":"candidature";
   if(applications.busy()||legacySending.has(j.id))fail("Un envoi est déjà en cours.",409);
   if(kind==="candidature"&&(applications.findJob(j.id)||j.appliedAt||!["À étudier","À reprendre","À préparer"].includes(j.status)||db.prepare("SELECT id FROM sends WHERE job_id=? AND kind='candidature' LIMIT 1").get(j.id)))fail("Dossier ou candidature déjà existant : utilise le dossier ou vérifie le suivi.",409);
   if(kind==="relance"&&!j.appliedAt)fail("Enregistre d’abord la candidature initiale avant de relancer.",409);
   if(db.prepare("SELECT id FROM sends WHERE id=?").get(sendId))fail("Envoi déjà tenté : vérifie les éléments envoyés avant toute nouvelle tentative",409);
   const message={subject,body:{contentType:"Text",content},toRecipients:[{emailAddress:{address:to}}]};
   if(b.attachment&&b.versionId)fail("Choisis un CV enregistré ou un fichier, pas les deux.");
   let attachedVersion=null;
   if(b.versionId){if(typeof b.versionId!=="string")fail("Version invalide.");attachedVersion=db.prepare("SELECT * FROM versions WHERE id=?").get(b.versionId);message.attachments=[versionAttachment(attachedVersion,j.id)];}
   if(b.attachment){const a=b.attachment;if(typeof a.base64!=="string"||!/^[a-zA-Z0-9+/=]+$/.test(a.base64)||a.base64.length>4_100_000)fail("Pièce jointe invalide ou supérieure à 3 Mo");message.attachments=[{"@odata.type":"#microsoft.graph.fileAttachment",name:clean(a.name,150),contentType:clean(a.type,100)||"application/octet-stream",contentBytes:a.base64}];}
   db.prepare("INSERT INTO sends(id,status,created,job_id,kind) VALUES(?,?,?,?,?)").run(sendId,"tentative",now(),j.id,kind);legacySending.add(j.id);
   try{await graph("/me/sendMail",{method:"POST",body:JSON.stringify({message,saveToSentItems:true})});db.prepare("UPDATE sends SET status=? WHERE id=?").run("accepté",sendId);activity.emit("mail.reply.sent",{actor:"connector",entityKind:"job",entityId:j.id,dedup:sendId});event(j.id,"mail","Envoi accepté par Outlook vers "+to+(attachedVersion?" — CV joint : "+attachedVersion.label+" ("+attachedVersion.profile_label+")":""));if(b.kind!=="relance")patchJob(j,{status:"Candidature envoyée",contact:to,...(attachedVersion?{cvVersion:attachedVersion.id}:{})},"connector");else patchJob(j,{contact:to,nextAction:datePlus(7)});return response(res,200,{ok:true,cvVersion:attachedVersion?.id||null});}catch(e){db.prepare("UPDATE sends SET status=? WHERE id=?").run("incertain/échec",sendId);activity.emit("mail.reply.uncertain",{actor:"connector",entityKind:"job",entityId:j.id,dedup:sendId});throw e;}finally{legacySending.delete(j.id);}
  }
  if(p==="/api/backup"&&req.method==="GET")return response(res,200,{format:"jobpilot-backup-v3",queue:queue.backup(),notifications:notifications.backup(),calendar:calendar.backup(),replies:replies.backup(),applications:applications.backup(),activity:activity.backup(),date:now(),profile:profiles.active(),profiles:profiles.all(),activeProfileId:profiles.active().id,watchPresets:watches.all(),availabilitySchedule:availabilityMonitor.status(),jobs:allJobs(),events:db.prepare("SELECT * FROM events").all(),versions:db.prepare("SELECT * FROM versions").all(),mails:db.prepare("SELECT payload FROM mails").all().map(r=>secureStoredMail(JSON.parse(r.payload))),certificationRecords:certifications.records(),certificationProgress:certifications.progressRecords(),learningPlans:learning.backup(),interviewSessions:interviews.backup(),negotiation:negotiation.backup(),agents:agents.backup(),inference:inference.status(),boards:get("boards",[])});
  if(p.startsWith("/api/"))return response(res,404,{error:"Route introuvable"});
  const relative=p==="/"?"index.html":p.slice(1);const target=path.resolve(ROOT,"public",relative);const base=path.resolve(ROOT,"public")+path.sep;
  if(!["GET","HEAD"].includes(req.method)||!Object.hasOwn(mime,path.extname(target))||!target.startsWith(base)||!fs.existsSync(target)||!fs.statSync(target).isFile()||!fs.realpathSync(target).startsWith(base))return response(res,404,{error:"Fichier introuvable"});
  res.writeHead(200,{"Content-Type":mime[path.extname(target)]||"application/octet-stream","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","X-Frame-Options":"DENY","Permissions-Policy":"camera=(self), microphone=(self), geolocation=(), on-device-speech-recognition=(self)","Content-Security-Policy":"default-src 'self'; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"});fs.createReadStream(target).pipe(res);
 }catch(e){const status=e instanceof URIError?400:Number.isInteger(e.status)&&e.status>=400&&e.status<=599?e.status:500;response(res,status,{error:e instanceof URIError?"Adresse mal encodée.":status>=500?"Service indisponible ou erreur interne. Consulte le diagnostic local.":redactError(e.message)});}
});
server.maxConnections=64;
for(const signal of ["SIGINT","SIGTERM"])process.once(signal,()=>{stopOps();server.close(()=>{try{db.close();}finally{unlockRuntime();process.exit(0);}})});
server.listen(PORT,BIND,()=>console.log((DEMO?"JobPilot DÉMONSTRATION (données fictives, temporaires) : ":"JobPilot : ")+ORIGIN));
