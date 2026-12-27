import {randomUUID,createHash,timingSafeEqual} from "node:crypto";

const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const same=(a,b)=>typeof a==="string"&&typeof b==="string"&&/^[a-f0-9]{64}$/.test(a)&&/^[a-f0-9]{64}$/.test(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const digestDraft=d=>hash([d.id,d.profileId,d.jobId,d.fingerprint,d.profileVersion,d.status,d.text,d.aiProposal||"",d.stale]);
const idValid=id=>typeof id==="string"&&id.length>0&&id.length<=100;

// Authorizes only local CV-version creation or dismissal. No external connector
// or arbitrary action name is dispatched through this repository.
export function mobileApprovals(db,{agents,clock=()=>Date.now()}){
 db.exec(`CREATE TABLE IF NOT EXISTS mobile_cv_approvals(id TEXT PRIMARY KEY,device_id TEXT NOT NULL,profile_id TEXT NOT NULL,draft_id TEXT NOT NULL,draft_digest TEXT NOT NULL,decision TEXT NOT NULL,decision_digest TEXT NOT NULL,expires INTEGER NOT NULL,state TEXT NOT NULL,created INTEGER NOT NULL,result_id TEXT);`);
 // An unclaimed confirmation is not carried through a process restart.
 db.prepare("UPDATE mobile_cv_approvals SET state='expired' WHERE state='pending'").run();
 db.prepare("UPDATE mobile_cv_approvals SET state='uncertain' WHERE state='consumed'").run();
 const allowed=d=>{if(!d?.scopes?.includes("approvals"))fail("Permission de validation non accordée.",403);};
 function owned(device,id){
  allowed(device);if(!idValid(id))fail("Brouillon invalide.");
  const d=agents.draftDetail(id,device.profileId);if(d.profileId!==device.profileId)fail("Brouillon introuvable.",404);return d;
 }
 function current(device,id){
  const d=owned(device,id);if(d.status!=="à vérifier")fail("Brouillon déjà traité.",409);if(d.stale)fail("Brouillon obsolète : régénère-le sur le PC.",409);return d;
 }
 function detail(device,id){
  const d=owned(device,id);
  return {id:d.id,jobId:d.jobId,title:d.title,company:d.company,label:d.label,status:d.status,stale:!!d.stale,profileVersion:d.profileVersion??null,digest:digestDraft(d),text:d.text,aiProposal:d.aiProposal||"",evidence:d.evidence||[],advice:d.advice||[]};
 }
 function list(device){allowed(device);return agents.listDrafts(device.profileId).filter(d=>d.profileId===device.profileId&&d.status==="à vérifier").map(d=>({id:d.id,title:d.title,company:d.company,created:d.created,index:d.index,hasAI:d.hasAI}));}
 function normalized(decision,text){
  if(decision==="discard"){if(text!==undefined&&text!=="")fail("Aucun texte requis pour écarter un brouillon.");return "";}
  if(decision!=="approve"||typeof text!=="string"||!text.trim()||text.trim().length>60000)fail("Décision ou texte invalide.");return text.trim();
 }
 function prepare(device,id,b){
  const d=current(device,id);if(b?.confirm!==true||!same(b.draftDigest,digestDraft(d)))fail("Brouillon modifié ou confirmation absente.",409);
  const content=normalized(b.decision,b.text),now=clock(),a=randomUUID(),digest=hash([a,device.id,device.profileId,id,b.draftDigest,b.decision,content]);
  // Only a digest is persisted, not another copy of the proposed CV.
  db.prepare("DELETE FROM mobile_cv_approvals WHERE expires<? AND state IN ('expired','pending','failed','used','uncertain')").run(now-7*86400000);
  db.prepare("UPDATE mobile_cv_approvals SET state='expired' WHERE device_id=? AND draft_id=? AND state='pending'").run(device.id,id);
  db.prepare("INSERT INTO mobile_cv_approvals(id,device_id,profile_id,draft_id,draft_digest,decision,decision_digest,expires,state,created) VALUES(?,?,?,?,?,?,?,?,?,?)").run(a,device.id,device.profileId,id,b.draftDigest,b.decision,digest,now+5*60000,"pending",now);
  return {approvalId:a,digest,decision:b.decision,text:content,expiresAt:new Date(now+5*60000).toISOString(),title:d.title,company:d.company};
 }
 function execute(device,id,b){
  allowed(device);if(b?.confirm!==true||!idValid(b.approvalId))fail("Confirmation explicite requise.");
  const a=db.prepare("SELECT * FROM mobile_cv_approvals WHERE id=? AND device_id=? AND profile_id=? AND draft_id=?").get(b.approvalId,device.id,device.profileId,id);
  if(!a||a.state!=="pending"||a.expires<=clock())fail("Autorisation absente, expirée ou déjà utilisée.",409);
  const d=current(device,id),content=normalized(a.decision,b.text);
  if(b.decision!==a.decision||!same(a.draft_digest,digestDraft(d))||!same(a.decision_digest,b.digest)||!same(a.decision_digest,hash([a.id,device.id,device.profileId,id,a.draft_digest,a.decision,content])))fail("Le contenu, la décision ou le brouillon a changé.",409);
  if(agents.busy())fail("Attends la fin du cycle des agents.",409);
  const changed=db.prepare("UPDATE mobile_cv_approvals SET state='consumed' WHERE id=? AND state='pending'").run(a.id);if(!changed.changes)fail("Autorisation déjà utilisée.",409);
  let executed=false;
  try{
   const r=a.decision==="approve"?agents.approve(id,{confirm:true,text:content,acknowledgeStale:false},device.profileId):agents.dismiss(id,device.profileId);executed=true;
   db.prepare("UPDATE mobile_cv_approvals SET state='used',result_id=? WHERE id=?").run(r.versionId||null,a.id);
   return {state:a.decision==="approve"?"saved":"discarded",versionId:r.versionId||null};
  }catch(e){db.prepare("UPDATE mobile_cv_approvals SET state=? WHERE id=?").run(executed?"uncertain":"failed",a.id);if(executed)fail("Décision potentiellement enregistrée : vérifie la liste avant de continuer.",409);throw e;}
 }
 return {list,detail,prepare,execute};
}
