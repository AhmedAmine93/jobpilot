import {randomUUID,randomBytes,createHash,timingSafeEqual} from "node:crypto";
import {extractSkills,heldSkills} from "../public/core.mjs";
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const hash=x=>createHash("sha256").update(String(x)).digest("hex");
const token=()=>randomBytes(32).toString("base64url");
const validToken=t=>typeof t==="string"&&/^[A-Za-z0-9_-]{43}$/.test(t);
const equal=(a,b)=>typeof a==="string"&&typeof b==="string"&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const boundedSkills=v=>{if(!Array.isArray(v)||v.length>100||v.some(x=>typeof x!=="string"||!x.trim()||x.length>100))fail("Liste de compétences invalide.");return [...new Set(v)].sort();};
export function workerComputation(role,input){
 if(role!=="compatibility")fail("Tâche distribuée non autorisée.",403);
 if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).some(k=>!["required","known"].includes(k)))fail("Entrée de travail hors contrat.",403);
 const required=boundedSkills(input.required),known=new Set(boundedSkills(input.known)),matched=required.filter(x=>known.has(x)),gaps=required.filter(x=>!known.has(x));
 return {matched,gaps,coverage:required.length?Math.round(matched.length/required.length*100):null};
}
const sameResult=(r,expected)=>!!r&&typeof r==="object"&&!Array.isArray(r)&&!!expected&&Object.keys(r).sort().join(",")==="coverage,gaps,matched"&&JSON.stringify(r.matched)===JSON.stringify(expected.matched)&&JSON.stringify(r.gaps)===JSON.stringify(expected.gaps)&&r.coverage===expected.coverage;
export function distributedWorkers(db,{profiles,jobById,seal,unseal,activity,halted=()=>false,clock=()=>Date.now()}){
 db.exec(`CREATE TABLE IF NOT EXISTS distributed_workers(id TEXT PRIMARY KEY,profile_id TEXT NOT NULL,label TEXT NOT NULL,token_hash TEXT NOT NULL UNIQUE,expires INTEGER NOT NULL,last_seen INTEGER NOT NULL,revoked INTEGER);
 CREATE TABLE IF NOT EXISTS distributed_tasks(id TEXT PRIMARY KEY,profile_id TEXT NOT NULL,profile_version INTEGER NOT NULL,job_id TEXT NOT NULL,job_hash TEXT NOT NULL,role TEXT NOT NULL,input TEXT NOT NULL,state TEXT NOT NULL,worker_id TEXT,lease_hash TEXT,lease_until INTEGER,attempt INTEGER NOT NULL DEFAULT 0,created INTEGER NOT NULL,updated INTEGER NOT NULL,result TEXT);
 CREATE INDEX IF NOT EXISTS distributed_tasks_scope ON distributed_tasks(profile_id,state,created);
 CREATE TABLE IF NOT EXISTS distributed_events(id TEXT PRIMARY KEY,profile_id TEXT NOT NULL,worker_id TEXT,task_id TEXT,kind TEXT NOT NULL,at INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS distributed_event_scope ON distributed_events(profile_id,at);`);
 const log=(profileId,kind,worker=null,task=null)=>db.prepare("INSERT INTO distributed_events VALUES(?,?,?,?,?,?)").run(randomUUID(),profileId,worker,task,kind,clock());
 const tx=fn=>{db.exec("SAVEPOINT distributed_change");try{const r=fn();db.exec("RELEASE distributed_change");return r;}catch(e){db.exec("ROLLBACK TO distributed_change; RELEASE distributed_change");throw e;}};
 const getTask=id=>db.prepare("SELECT * FROM distributed_tasks WHERE id=?").get(id);
 // Version the computation contract so a queued or completed v1 input cannot be reused as v2.
 const jobFingerprint=j=>hash(JSON.stringify(["compatibility-v2",j.id,j.title,j.description,j.skills,j.updatedAt]));
 const currentTask=(t,p)=>{const j=jobById(t.job_id);return !!j&&t.profile_version===p.version&&t.job_hash===jobFingerprint(j);};
 const maintain=()=>tx(cleanup);
 function cleanup(){
  const n=clock();for(const t of db.prepare("SELECT t.* FROM distributed_tasks t LEFT JOIN distributed_workers w ON w.id=t.worker_id WHERE t.state='leased' AND (t.lease_until<=? OR w.revoked IS NOT NULL OR w.expires<=? OR w.id IS NULL)").all(n,n)){
   db.prepare("UPDATE distributed_tasks SET state=?,worker_id=NULL,lease_hash=NULL,lease_until=NULL,updated=? WHERE id=? AND state='leased'").run(t.attempt>=3?"failed":"queued",n,t.id);log(t.profile_id,t.attempt>=3?"lease_failed":"lease_expired",t.worker_id,t.id);
  }
 }
 function status(profile){
  const p=profiles.requireProfile(profile);maintain();const now=clock();
  return {profileId:p.id,workers:db.prepare("SELECT id,label,expires,last_seen,revoked FROM distributed_workers WHERE profile_id=? ORDER BY last_seen DESC").all(profile).map(w=>({...w,online:!w.revoked&&w.expires>now&&now-w.last_seen<90000})),tasks:db.prepare("SELECT id,job_id,job_hash,profile_version,role,state,worker_id,attempt,created,updated,result FROM distributed_tasks WHERE profile_id=? ORDER BY created DESC LIMIT 100").all(profile).map(t=>({...t,current:currentTask(t,p),result:t.result?unseal(t.result):null})),events:db.prepare("SELECT id,worker_id,task_id,kind,at FROM distributed_events WHERE profile_id=? ORDER BY at DESC LIMIT 100").all(profile)};
 }
 function enroll(profile,b){
  profiles.requireProfile(profile);if(b.confirm!==true||typeof b.label!=="string"||!b.label.trim()||b.label.length>80)fail("Confirme le worker et son libellé.");
  if(db.prepare("SELECT COUNT(*) AS n FROM distributed_workers WHERE profile_id=? AND revoked IS NULL AND expires>?").get(profile,clock()).n>=5)fail("Maximum cinq workers actifs.",409);
  const t=token(),id=randomUUID(),expires=clock()+24*3600000;
  tx(()=>{db.prepare("INSERT INTO distributed_workers VALUES(?,?,?,?,?,?,NULL)").run(id,profile,b.label.trim(),hash(t),expires,clock());log(profile,"worker_enrolled",id);});return {id,profileId:profile,token:t,expires,notice:"Jeton à transmettre au worker autorisé une seule fois ; aucun accès mail, CV brut ou API IA."};
 }
 /** Tous profils confondus : utilisé quand le mot de passe local change. */
 const revokeAll=()=>{for(const w of db.prepare("SELECT id,profile_id FROM distributed_workers WHERE revoked IS NULL").all())revoke(w.profile_id,w.id,{confirm:true});};
 function revoke(profile,id,b){if(b.confirm!==true)fail("Confirme la révocation.");return tx(()=>{if(!db.prepare("UPDATE distributed_workers SET revoked=? WHERE id=? AND profile_id=? AND revoked IS NULL").run(clock(),id,profile).changes)fail("Worker inconnu ou révoqué.",404);log(profile,"worker_revoked",id);cleanup();return {ok:true};});}
 function enqueue(profile,b){
  const p=profiles.requireProfile(profile),j=jobById(b.jobId);if(!j||b.confirm!==true||b.expectedVersion!==p.version)fail("Confirme l’offre et la version du profil.",409);
  // Only category labels extracted by rules. No CV text, contact, mail or secrets leave the host.
  const input={required:extractSkills([j.title,j.description,j.skills].filter(Boolean).join(" ")).slice(0,100),known:[...new Set([...heldSkills(p.cv||""),...(p.candidate?.skills||[]).filter(s=>Number.isInteger(s.level)&&s.level>0).flatMap(s=>extractSkills(s.name))])].slice(0,100)};
  workerComputation("compatibility",input);
  maintain();
  return tx(()=>{for(const t of db.prepare("SELECT * FROM distributed_tasks WHERE profile_id=? AND state='queued'").all(profile)){if(!currentTask(t,p)){db.prepare("UPDATE distributed_tasks SET state='stale',updated=? WHERE id=?").run(clock(),t.id);log(profile,"task_stale",null,t.id);}}const existing=db.prepare("SELECT id FROM distributed_tasks WHERE profile_id=? AND profile_version=? AND job_id=? AND job_hash=? AND state IN ('queued','leased','done')").get(profile,p.version,j.id,jobFingerprint(j));if(existing)return {id:existing.id,duplicate:true};if(db.prepare("SELECT COUNT(*) AS n FROM distributed_tasks WHERE profile_id=? AND state IN ('queued','leased')").get(profile).n>=30)fail("File distribuée pleine.",429);const id=randomUUID();db.prepare("INSERT INTO distributed_tasks(id,profile_id,profile_version,job_id,job_hash,role,input,state,created,updated) VALUES(?,?,?,?,?, 'compatibility',?,'queued',?,?)").run(id,profile,p.version,j.id,jobFingerprint(j),seal(input),clock(),clock());log(profile,"task_queued",null,id);return {id};});
 }
 function auth(secret){if(!validToken(secret))fail("Worker non autorisé.",401);const w=db.prepare("SELECT * FROM distributed_workers WHERE token_hash=? AND revoked IS NULL AND expires>?").get(hash(secret),clock());if(!w)fail("Worker expiré ou révoqué.",401);profiles.requireProfile(w.profile_id);db.prepare("UPDATE distributed_workers SET last_seen=? WHERE id=?").run(clock(),w.id);return w;}
 function claim(secret){const w=auth(secret);maintain();if(halted(w.profile_id))return {task:null};return tx(()=>{if(db.prepare("SELECT id FROM distributed_tasks WHERE worker_id=? AND state='leased'").get(w.id))fail("Une tâche est déjà attribuée.",409);
  for(const t of db.prepare("SELECT * FROM distributed_tasks WHERE profile_id=? AND state='queued' ORDER BY created LIMIT 30").all(w.profile_id)){
   const current=profiles.requireProfile(w.profile_id),j=jobById(t.job_id);
   if(current.version!==t.profile_version||!j||jobFingerprint(j)!==t.job_hash){db.prepare("UPDATE distributed_tasks SET state='stale',updated=? WHERE id=?").run(clock(),t.id);log(w.profile_id,"task_stale",w.id,t.id);continue;}
   const lease=token(),until=clock()+60000;db.prepare("UPDATE distributed_tasks SET state='leased',worker_id=?,lease_hash=?,lease_until=?,attempt=attempt+1,updated=? WHERE id=? AND state='queued'").run(w.id,hash(lease),until,clock(),t.id);log(w.profile_id,"task_leased",w.id,t.id);return {task:{id:t.id,role:t.role,input:unseal(t.input),lease,expires:until}};
  }return {task:null};});}
 function complete(secret,b){const w=auth(secret);maintain();if(!b||typeof b.id!=="string"||!validToken(b.lease))fail("Résultat ou bail invalide.",400);return tx(()=>{const t=getTask(b.id);
  if(!t||t.profile_id!==w.profile_id||t.worker_id!==w.id||!equal(t.lease_hash,hash(b.lease))||!["leased","done"].includes(t.state)||t.state==="leased"&&t.lease_until<=clock())fail("Bail expiré ou non valide.",409);
  // A repeated completion after a lost HTTP response acknowledges the existing result.
  // The token hash is retained on completed rows; no repeat mutation or notification.
  if(t.state==="done"){const saved=unseal(t.result);if(!sameResult(b.result,saved))fail("Le résultat déjà enregistré ne correspond pas.",422);return {state:"done",duplicate:true};}
  const p=profiles.requireProfile(w.profile_id),j=jobById(t.job_id);if(p.version!==t.profile_version||!j||jobFingerprint(j)!==t.job_hash){db.prepare("UPDATE distributed_tasks SET state='stale',lease_hash=NULL,lease_until=NULL,updated=? WHERE id=?").run(clock(),t.id);log(w.profile_id,"task_stale",w.id,t.id);return {state:"stale"};}
  const expected=workerComputation(t.role,unseal(t.input));
  if(!sameResult(b.result,expected))fail("Résultat hors contrat ou non vérifiable.",422);
  db.prepare("UPDATE distributed_tasks SET state='done',lease_until=NULL,result=?,updated=? WHERE id=?").run(seal(expected),clock(),t.id);log(w.profile_id,"task_done",w.id,t.id);activity?.emit("offer.analyzed",{profileId:w.profile_id,actor:"analyst",entityKind:"job",entityId:t.job_id,dedup:t.id});return {state:"done"};
 });}
 function cancel(profile,id,b){if(b.confirm!==true)fail("Confirme l’annulation.");return tx(()=>{if(!db.prepare("UPDATE distributed_tasks SET state='cancelled',lease_hash=NULL,lease_until=NULL,updated=? WHERE profile_id=? AND id=? AND state IN ('queued','leased')").run(clock(),profile,id).changes)fail("Tâche inexistante ou déjà terminée.",409);log(profile,"task_cancelled",null,id);return {ok:true};});}
 return {status,enroll,revoke,revokeAll,enqueue,claim,complete,cancel,maintain};
}
