import {randomUUID,createHash,timingSafeEqual} from "node:crypto";
import {cvWording,makeCV,makeLetter,normalize,safeUrl} from "../public/core.mjs";
import {filterOffer} from "./criteria.mjs";
import {candidateSkillEvidence} from "./candidate-profile.mjs";
import {createCvPdf} from "./cv-pdf.mjs";

const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const bytesHash=x=>createHash("sha256").update(x).digest("hex");
const same=(a,b)=>typeof a==="string"&&typeof b==="string"&&/^[a-f0-9]{64}$/.test(a)&&/^[a-f0-9]{64}$/.test(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const isObject=x=>x&&typeof x==="object"&&!Array.isArray(x);
const text=(v,max,label,required=false)=>{
 if(v==null)v="";
 if(typeof v!=="string"||v.length>max||required&&!v.trim()||/\u0000/.test(v))fail(label+" : champ invalide.");
 return v.trim();
};
const email=v=>typeof v==="string"&&v.length<=250&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v);
const eligible=j=>!!j&&["À étudier","À préparer","À reprendre"].includes(j.status)&&!j.appliedAt;
const jobFingerprint=j=>hash([j.id,j.title,j.company,j.location,j.category,j.description,j.skills,j.hint,j.contract,j.experience,j.salary,j.remote,j.url]);
const plainSubject=s=>s.replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,300);
const questionDefinitions=[
 ["name","Nom et prénom",true],
 ["location","Ville / zone de résidence",false],
 ["headline","Intitulé professionnel",false],
 ["skills","Compétences en lien avec l’offre",false],
 ["certifications","Certifications obtenues et encore valides",false],
 ["motivation","Pourquoi ce poste ?",true],
 ["email","Adresse e-mail de contact",false],
 ["phone","Téléphone de contact",false],
 ["salary","Rémunération brute annuelle souhaitée",false],
 ["availability","Disponibilité / préavis",false],
 ["workAuthorization","Autorisation de travailler / conditions à préciser",false]
];

export function proposal(job,profile,version=null,today=new Date().toLocaleDateString("en-CA")){
 if(!profile.cv?.trim())fail("Renseigne ton CV source avant de préparer un dossier.");
 if(version&&(version.job_id!==job.id||version.profile_id!==profile.id||!version.text?.trim()))fail("Le CV sélectionné ne correspond pas à cette offre et ce profil.",409);
 const a=candidateSkillEvidence(profile,job,today),cv=version?version.text:makeCV(job,profile.cv);
 const letter=makeLetter(job,profile.cv,"candidature",profile.name==="Candidat"?"":profile.name),said=cvWording(profile.cv,a.matched);
 const certs=(profile.candidate?.certifications||[]).filter(x=>x.status==="obtenue"&&x.obtained&&x.obtained<=today&&(!x.expiry||x.expiry>=today));
 const defaults={
  name:[profile.name==="Candidat"?"":profile.name,"Profil"],
  location:[profile.location,"Profil"],
  headline:[profile.headline,"Profil"],
  skills:[said.join(", "),"Mots-clés reconnus dans le CV source (à vérifier)"],
  certifications:[certs.map(x=>x.title+(x.organization?" — "+x.organization:"")).join("\n").slice(0,4000),"Certifications déclarées obtenues (profil)"],
  motivation:["Je souhaite présenter ma candidature au poste de "+job.title+" chez "+job.company+"."+(said.length?" Mon CV mentionne notamment "+said.slice(0,6).join(", ")+".":""),"Brouillon local à personnaliser"]
 };
 return {job:{id:job.id,title:job.title,company:job.company,location:job.location||"",url:job.linkType==="source"?safeUrl(job.url):""},profile:{id:profile.id,label:profile.label,version:profile.version},jobFingerprint:jobFingerprint(job),sourceVersionId:version?.id||null,cv:text(cv,60000,"CV",true),subject:plainSubject(letter.subject),body:text(letter.body,15000,"Lettre",true),recipient:email(job.contact||"")?job.contact:"",answers:questionDefinitions.map(([id,question,required])=>({id,question,required,answer:text(defaults[id]?.[0],4000,question),source:defaults[id]?.[0]?defaults[id][1]:"À renseigner par le candidat"})),customQuestions:[],analysis:{index:a.index,matched:a.matched,gaps:a.gaps,profileCoverage:a.profileCoverage}};
}
function patchContents(old,input){
 if(!isObject(input))fail("Dossier invalide.");
 const {cv,subject,body,recipient,answers,customQuestions}=input;
 const r=text(recipient,250,"Destinataire");
 if(r&&!email(r))fail("Adresse destinataire invalide.");
 const s=text(subject,300,"Objet",true);if(s!==plainSubject(s))fail("Objet sur une seule ligne requis.");
 if(!isObject(answers)||Object.keys(answers).some(k=>!questionDefinitions.some(q=>q[0]===k)))fail("Réponses invalides.");
 const next=old.answers.map(q=>{
  const answer=text(answers[q.id]??q.answer,4000,q.question);
  if(q.id==="email"&&answer&&!email(answer))fail("Adresse de contact invalide.");
  return {...q,answer,source:answer===q.answer?q.source:answer?"Saisie du candidat":"À renseigner par le candidat"};
 });
 if(!Array.isArray(customQuestions)||customQuestions.length>20)fail("Maximum de 20 questions complémentaires.");
 const custom=customQuestions.map(q=>{
  if(!isObject(q))fail("Question complémentaire invalide.");
  return {question:text(q.question,300,"Question",true),answer:text(q.answer,4000,"Réponse"),required:true,source:"Saisie du candidat"};
 });
 if(new Set(custom.map(q=>normalize(q.question))).size!==custom.length)fail("Questions complémentaires en double.");
 return {...old,cv:text(cv,60000,"CV",true),subject:s,body:text(body,15000,"Lettre",true),recipient:r,answers:next,customQuestions:custom};
}
function pdfOf(snapshot){
 let pdf;try{pdf=createCvPdf(snapshot.cv);}catch(e){fail(e.message);}
 if(pdf.length>3*1024*1024)fail("Le PDF dépasse 3 Mo.");
 return pdf;
}

// One dossier per vacancy across profiles. All content revisions are immutable;
// readiness and transport are separate decisions. No auto-retry of external writes.
export function applicationRepository(db,{jobById,allJobs,requireProfile,versionById,saveVersion,onRecorded,legacyAttempt=()=>false,legacyBusy=()=>false,account=()=>null,send,activity,predictive=null,guard=null,clock=()=>Date.now()}){
 db.exec(`CREATE TABLE IF NOT EXISTS career_applications(id TEXT PRIMARY KEY,job_id TEXT NOT NULL UNIQUE,profile_id TEXT NOT NULL,revision INTEGER NOT NULL,state TEXT NOT NULL,approved_version_id TEXT,pdf_hash TEXT,approved_at TEXT,proof TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS career_application_revisions(dossier_id TEXT NOT NULL,revision INTEGER NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(dossier_id,revision));
 CREATE TABLE IF NOT EXISTS career_application_authorizations(id TEXT PRIMARY KEY,dossier_id TEXT NOT NULL,revision INTEGER NOT NULL,digest TEXT NOT NULL,account_ref TEXT NOT NULL,expires INTEGER NOT NULL,state TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS career_applications_profile ON career_applications(profile_id,updated_at);`);
 const now=()=>new Date(clock()).toISOString(),today=()=>new Date(clock()).toLocaleDateString("en-CA");
 const txn=fn=>{db.exec("SAVEPOINT application_change");try{const r=fn();db.exec("RELEASE application_change");return r;}catch(e){db.exec("ROLLBACK TO application_change; RELEASE application_change");throw e;}};
 const emit=(type,d,actor="application",key=d.id+":"+d.revision)=>activity?.emit(type,{actor,profileId:d.profile_id,entityKind:"job",entityId:d.job_id,dedup:key,version:d.revision,auditTarget:d.id});
 const raw=id=>{if(typeof id!=="string"||!id||id.length>100)fail("Dossier invalide.");const d=db.prepare("SELECT * FROM career_applications WHERE id=?").get(id);if(!d)fail("Dossier introuvable.",404);return d;};
 const findJob=id=>db.prepare("SELECT * FROM career_applications WHERE job_id=?").get(id)||null;
 const snapshot=d=>JSON.parse(db.prepare("SELECT payload FROM career_application_revisions WHERE dossier_id=? AND revision=?").get(d.id,d.revision).payload);
 const digest=(d,s=snapshot(d))=>hash([d.id,d.revision,s]);
 const stale=(d,s)=>{try{return requireProfile(d.profile_id).version!==s.profile.version||!jobById(d.job_id)||jobFingerprint(jobById(d.job_id))!==s.jobFingerprint;}catch{return true;}};
 const summary=(d,s=snapshot(d))=>({id:d.id,jobId:d.job_id,profileId:d.profile_id,revision:d.revision,state:d.state,title:s.job.title,company:s.job.company,profileLabel:s.profile.label,updatedAt:d.updated_at,approvedAt:d.approved_at,approvedVersionId:d.approved_version_id,stale:stale(d,s)});
 const detail=(id,profileId=null)=>{
  const d=raw(id);if(profileId&&d.profile_id!==profileId)fail("Dossier introuvable.",404);
  const s=snapshot(d),a=account();
  const blocked=d.state==="approved"?blockedBy(d,s):null;
  return {...summary(d,s),blocked,snapshot:s,digest:digest(d,s),pdfSha256:d.pdf_hash,proof:d.proof?JSON.parse(d.proof):null,canSend:d.state==="approved"&&!blocked&&!stale(d,s)&&eligible(jobById(d.job_id))&&!!a?.ref&&!!s.recipient&&!legacyAttempt(d.job_id),accountLabel:a?.label||"",history:db.prepare("SELECT revision,created_at FROM career_application_revisions WHERE dossier_id=? ORDER BY revision DESC").all(d.id)};
 };
 function assertExpected(d,b){if(!isObject(b)||b.expectedRevision!==d.revision||!same(b.digest,digest(d)))fail("Dossier modifié : recharge-le.",409);}
 function assertCurrent(d){if(stale(d,snapshot(d)))fail("Le profil ou l’offre a changé : régénère le dossier.",409);}
 function assertNotAttempted(d){if(!eligible(jobById(d.job_id))||legacyAttempt(d.job_id)||legacyBusy(d.job_id))fail("Une candidature existe ou un envoi est déjà tenté pour cette offre. Vérifie le suivi.",409);}
 // Contrôles indépendants (Qualité, incidents) consultés avant tout acte externe, y compris au dernier instant.
 const cleared=d=>guard?.assertExternal({dossier:summary(d),snapshot:snapshot(d)});
 const blockedBy=(d,s)=>{try{guard?.assertExternal({dossier:summary(d,s),snapshot:s});return null;}catch(e){if(!e.status)throw e;return e.message;}};
 function expire(id){db.prepare("UPDATE career_application_authorizations SET state='expired' WHERE dossier_id=? AND state='pending'").run(id);}
 const writeRevision=(d,s)=>{db.prepare("INSERT INTO career_application_revisions VALUES(?,?,?,?)").run(d.id,d.revision+1,JSON.stringify(s),now());db.prepare("UPDATE career_applications SET revision=revision+1,state='draft',approved_version_id=NULL,pdf_hash=NULL,approved_at=NULL,proof=NULL,updated_at=? WHERE id=?").run(now(),d.id);expire(d.id);return raw(d.id);};
 // Interrupted external writes are never replayed, even after restart.
 txn(()=>{db.prepare("UPDATE career_application_authorizations SET state='expired' WHERE state='pending'").run();for(const d of db.prepare("SELECT * FROM career_applications WHERE state='sending'").all()){const proof={channel:"outlook",state:"uncertain",at:now(),reference:"Envoi interrompu ; aucune preuve de dépôt."};db.prepare("UPDATE career_applications SET state='uncertain',proof=?,updated_at=? WHERE id=?").run(JSON.stringify(proof),now(),d.id);emit("application.dossier.uncertain",d,"system");}});
 let sending=false;
 function create(b){
  if(!isObject(b)||typeof b.jobId!=="string"||typeof b.profileId!=="string"||!b.profileId)fail("Offre et profil requis.");
  const old=findJob(b.jobId);if(old){if(old.profile_id!==b.profileId)fail("Cette offre possède déjà un dossier dans un autre profil.",409);return detail(old.id);}
  if(!eligible(jobById(b.jobId))||legacyAttempt(b.jobId)||legacyBusy(b.jobId))fail("Une candidature existe ou a déjà été tentée.",409);
  const profile=requireProfile(b.profileId);if(profile.version!==b.expectedProfileVersion)fail("Profil modifié : recharge-le.",409);
  const job=jobById(b.jobId),version=b.versionId?versionById(b.versionId):null;
  if(b.versionId&&!version)fail("Version CV introuvable.",404);
  const s=proposal(job,profile,version,today());if(predictive)s.prediction=predictive.score(job,profile);const id=randomUUID(),at=now();
  return txn(()=>{db.prepare("INSERT INTO career_applications(id,job_id,profile_id,revision,state,created_at,updated_at) VALUES(?,?,?,?,?,?,?)").run(id,job.id,profile.id,1,"draft",at,at);db.prepare("INSERT INTO career_application_revisions VALUES(?,?,?,?)").run(id,1,JSON.stringify(s),at);emit("application.dossier.prepared",raw(id));return detail(id);});
 }
 function edit(id,b){const d=raw(id);assertExpected(d,b);if(d.state!=="draft")fail("Le dossier n’est pas modifiable.",409);assertCurrent(d);assertNotAttempted(d);
  if(d.revision>=100)fail("Maximum de 100 révisions par dossier.",429);
  const next=patchContents(snapshot(d),b);return txn(()=>{const cur=writeRevision(d,next);emit("application.dossier.updated",cur,"candidate");return detail(id);});
 }
 function regenerate(id,b){
  const d=raw(id);assertExpected(d,b);if(b.confirm!==true||!["draft","approved"].includes(d.state))fail("Confirme la régénération sans envoi.",409);assertNotAttempted(d);if(d.revision>=100)fail("Maximum de 100 révisions.",429);
  // Retain old revisions but never carry their answers into a changed profile automatically.
  const profile=requireProfile(d.profile_id),s=proposal(jobById(d.job_id),profile,null,today());if(predictive)s.prediction=predictive.score(jobById(d.job_id),profile);
  return txn(()=>{emit("application.dossier.prepared",writeRevision(d,s));return detail(id);});
 }
 function reopen(id,b){
  const d=raw(id);assertExpected(d,b);if(b.confirm!==true||d.state!=="approved")fail("Dossier non réouvrable.",409);assertCurrent(d);assertNotAttempted(d);if(d.revision>=100)fail("Maximum de 100 révisions.",429);
  return txn(()=>{const cur=writeRevision(d,snapshot(d));emit("application.dossier.updated",cur,"candidate");return detail(id);});
 }
 function approve(id,b,profileId=null){
  const d=raw(id);if(profileId&&d.profile_id!==profileId)fail("Dossier introuvable.",404);assertExpected(d,b);
  if(b.confirm!==true||b.factsReviewed!==true||d.state!=="draft")fail("Vérifie les faits et confirme la révision exacte.",409);
  assertCurrent(d);assertNotAttempted(d);const s=snapshot(d);
  if([...s.answers,...s.customQuestions].some(q=>q.required&&!q.answer))fail("Complète les réponses obligatoires avant de valider.");
  const pdf=pdfOf(s),sha=bytesHash(pdf);
  return txn(()=>{const versionId=saveVersion({jobId:d.job_id,profileId:d.profile_id,profileLabel:s.profile.label,label:"Dossier "+s.job.company+" — "+s.job.title,cv:s.cv});
   db.prepare("UPDATE career_applications SET state='approved',approved_version_id=?,pdf_hash=?,approved_at=?,updated_at=? WHERE id=?").run(versionId,sha,now(),now(),id);emit("application.dossier.approved",d,"candidate");return detail(id);
  });
 }
 function pdf(id){const d=raw(id);if(!d.pdf_hash||!["approved","sending","accepted","recorded","uncertain"].includes(d.state))fail("Valide le dossier avant export.",409);const p=pdfOf(snapshot(d));if(!same(bytesHash(p),d.pdf_hash))fail("Le PDF n’est plus identique à la version approuvée.",409);return p;}
 function history(id,revision){const d=raw(id);if(!Number.isInteger(revision)||revision<1)fail("Révision invalide.");const r=db.prepare("SELECT payload,created_at FROM career_application_revisions WHERE dossier_id=? AND revision=?").get(d.id,revision);if(!r)fail("Révision introuvable.",404);return {revision,createdAt:r.created_at,snapshot:JSON.parse(r.payload)};}
 function record(id,b){
  const d=raw(id);assertExpected(d,b);if(b.confirm!==true||!["approved","uncertain"].includes(d.state))fail("Dépôt déjà déclaré ou dossier non validé.",409);
  if(!["portal","email","other"].includes(b.channel))fail("Canal de dépôt invalide.");
  if(d.state==="uncertain"&&b.channel!=="email")fail("La tentative Outlook incertaine doit être vérifiée dans la messagerie.");
  const date=text(b.date,10,"Date de dépôt",true);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||date>today())fail("Date de dépôt invalide.");
  const reference=text(b.reference,1000,"Référence ou description de la preuve",true);
  const proof={channel:b.channel,state:"declared_by_candidate",date,reference,at:now(),previousState:d.state};
  return txn(()=>{expire(id);db.prepare("UPDATE career_applications SET state='recorded',proof=?,updated_at=? WHERE id=?").run(JSON.stringify(proof),now(),id);onRecorded(d.job_id,{versionId:d.approved_version_id,date,actor:"candidate"});emit("application.dossier.recorded",d,"candidate");return detail(id);});
 }
 function prepareSend(id,b){
  const d=raw(id);assertExpected(d,b);if(b.confirm!==true||d.state!=="approved")fail("Validation préalable du dossier requise.",409);assertCurrent(d);assertNotAttempted(d);cleared(d);
  const s=snapshot(d),a=account();if(!a?.ref||!s.recipient)fail("Connecte Outlook avec autorisation d’envoi et renseigne le destinataire.",403);
  pdf(id);const aid=randomUUID(),expires=clock()+5*60000,authDigest=hash([aid,digest(d,s),d.pdf_hash,a.ref]);
  return txn(()=>{expire(id);db.prepare("DELETE FROM career_application_authorizations WHERE expires<? AND state<>'pending'").run(clock()-7*86400000);db.prepare("INSERT INTO career_application_authorizations VALUES(?,?,?,?,?,?,?)").run(aid,id,d.revision,authDigest,a.ref,expires,"pending");return {authorizationId:aid,digest:authDigest,expiresAt:new Date(expires).toISOString(),accountLabel:a.label,recipient:s.recipient,subject:s.subject,pdfSha256:d.pdf_hash};});
 }
 async function execute(id,b){
  const d=raw(id);if(sending||b?.confirm!==true||d.state!=="approved")fail("Envoi non autorisé ou déjà traité.",409);assertCurrent(d);assertNotAttempted(d);
  const a=typeof b.authorizationId==="string"?db.prepare("SELECT * FROM career_application_authorizations WHERE id=? AND dossier_id=?").get(b.authorizationId,id):null,acct=account(),s=snapshot(d);
  if(!a||a.state!=="pending"||a.expires<=clock()||a.revision!==d.revision||a.account_ref!==acct?.ref||!same(a.digest,b.digest)||!same(a.digest,hash([a.id,digest(d,s),d.pdf_hash,acct.ref])))fail("Autorisation absente, expirée, modifiée ou déjà utilisée.",409);
  cleared(d);
  const bytes=pdf(id);sending=true;
  try{
   txn(()=>{db.prepare("UPDATE career_application_authorizations SET state='consumed' WHERE id=?").run(a.id);expire(id);db.prepare("UPDATE career_applications SET state='sending',updated_at=? WHERE id=?").run(now(),id);emit("application.dossier.sending",d,"connector");});
   try{
    await send({to:s.recipient,subject:s.subject,body:s.body,pdf:bytes,accountRef:a.account_ref});
    txn(()=>{const proof={channel:"outlook",state:"accepted_by_provider",at:now(),reference:"Outlook a accepté la demande d’envoi ; livraison et dépôt portail non vérifiés."};db.prepare("UPDATE career_applications SET state='accepted',proof=?,updated_at=? WHERE id=?").run(JSON.stringify(proof),now(),id);onRecorded(d.job_id,{versionId:d.approved_version_id,date:today(),actor:"connector",recipient:s.recipient});emit("application.dossier.accepted",d,"connector");});
   }catch{
    txn(()=>{const proof={channel:"outlook",state:"uncertain",at:now(),reference:"Aucune confirmation fiable d’envoi. Vérifie les éléments envoyés ; aucun réessai automatique."};db.prepare("UPDATE career_applications SET state='uncertain',proof=?,updated_at=? WHERE id=?").run(JSON.stringify(proof),now(),id);emit("application.dossier.uncertain",d,"connector");});
   }
   return detail(id);
  }finally{sending=false;}
 }
 function list(profileId=null){const rows=profileId?db.prepare("SELECT * FROM career_applications WHERE profile_id=? ORDER BY updated_at DESC LIMIT 200").all(profileId):db.prepare("SELECT * FROM career_applications ORDER BY updated_at DESC LIMIT 200").all();return rows.map(d=>summary(d));}
 function plan(profileId){
  const p=requireProfile(profileId),predictionContext=predictive?.context(profileId);if(!p.cv?.trim())fail("Renseigne ton CV source avant de planifier.");
  const excluded=new Set(db.prepare("SELECT job_id FROM career_applications").all().map(x=>x.job_id));
  return allJobs().filter(j=>eligible(j)&&!excluded.has(j.id)&&!legacyAttempt(j.id)&&!legacyBusy(j.id)).map(j=>{const a=candidateSkillEvidence(p,j,today()),criteria=filterOffer(j,p.candidate?.target||{},clock());return {jobId:j.id,title:j.title,company:j.company,index:a.index,matched:a.matched.length,gaps:a.gaps.length,profileCoverage:a.profileCoverage,declaredMatches:a.declaredMatches.length,criteria,estimatedMinutes:5+Math.min(15,2*a.gaps.length),...(predictive?{prediction:predictive.score(j,p,predictionContext)}:{})};}).filter(j=>j.criteria.pass).sort((a,b)=>Number(b.prediction?.decision==="prepare")-Number(a.prediction?.decision==="prepare")||Number(a.prediction?.decision==="skip")-Number(b.prediction?.decision==="skip")||(b.prediction?.score??b.index)-(a.prediction?.score??a.index)||b.profileCoverage-a.profileCoverage).slice(0,30);
 }
 // Un incident retire les autorisations en attente ; un envoi déjà parti n'est jamais « rappelé ».
 function suspend(profileId,jobId=null){return txn(()=>{let n=0;for(const d of db.prepare("SELECT id FROM career_applications WHERE profile_id=? AND (? IS NULL OR job_id=?)").all(profileId,jobId,jobId))n+=Number(db.prepare("UPDATE career_application_authorizations SET state='expired' WHERE dossier_id=? AND state='pending'").run(d.id).changes);return n;});}
 // Résumé et contenu exact, sans repasser par la garde.
 function context(id,profileId=null){const d=raw(id);if(profileId&&d.profile_id!==profileId)fail("Dossier introuvable.",404);const s=snapshot(d);return {dossier:summary(d,s),snapshot:s};}
 return {context,suspend,create,detail,edit,regenerate,reopen,approve,pdf,history,record,prepareSend,execute,list,plan,findJob,busy:()=>sending,backup:()=>({dossiers:db.prepare("SELECT * FROM career_applications").all(),revisions:db.prepare("SELECT * FROM career_application_revisions").all(),...(predictive?{predictionOutcomes:predictive.backup()}:{})})};
}
