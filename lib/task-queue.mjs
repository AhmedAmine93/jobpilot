import {randomUUID,createHash} from "node:crypto";
import {agentInput,agentResult} from "./agent-contracts.mjs";
import {errorFields} from "./logger.mjs";
import {createRun,Stopped} from "./agent-runtime.mjs";
import {withRun} from "./run-context.mjs";
import {maxSeconds} from "./agent-permissions.mjs";
const ROLES=["watcher","availability","hunter","analyst","cv","mail","skills","performance","daily"];
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const TRACED={queued:"queued",started:"running",completed:"succeeded",failed:"failed",interrupted:"interrupted",canceled:"canceled",deferred:"deferred"};
// Fin d'une tâche arrêtée : ce que l'utilisateur a voulu est « annulée », un droit perdu est « interrompue ».
const STOPPED={stopped:"canceled",emergency:"canceled",profile_changed:"interrupted",suspended:"interrupted",timeout:"failed",refused:"failed"};
const priority={watcher:65,mail:90,hunter:70,availability:35,analyst:60,cv:50,daily:40,performance:30,skills:20};
export function taskQueue(db,{log=null,audit=null,run,busy=()=>false,activity=null,clock=()=>new Date(),snapshot=()=>null,current=()=>null,resource=()=>({blocked:false,reasons:[]}),perDay=()=>Infinity,draining=()=>false,trace=()=>{},halted=()=>false,limit=maxSeconds,graceMs=5000}){
 db.exec(`CREATE TABLE IF NOT EXISTS career_tasks(id TEXT PRIMARY KEY,role TEXT NOT NULL,input TEXT NOT NULL,trigger TEXT NOT NULL,state TEXT NOT NULL,dedup TEXT NOT NULL,priority INTEGER NOT NULL,attempt INTEGER NOT NULL DEFAULT 1,parent_id TEXT,created_at TEXT NOT NULL,started_at TEXT,finished_at TEXT,result TEXT,error_code TEXT);
 CREATE UNIQUE INDEX IF NOT EXISTS career_tasks_active ON career_tasks(dedup) WHERE state IN ('queued','running');
 CREATE INDEX IF NOT EXISTS career_tasks_queue ON career_tasks(state,priority DESC,created_at);
 CREATE TABLE IF NOT EXISTS career_queue_config(id INTEGER PRIMARY KEY CHECK(id=1),paused INTEGER NOT NULL DEFAULT 0);
 INSERT OR IGNORE INTO career_queue_config(id,paused) VALUES(1,0);
 CREATE TABLE IF NOT EXISTS career_queue_profile_pauses(profile_id TEXT PRIMARY KEY,at TEXT NOT NULL);`);
 const columns=new Set(db.prepare("PRAGMA table_info(career_tasks)").all().map(r=>r.name));
 for(const [name,type] of [["scope","TEXT"],["not_before","TEXT"],["defer_reason","TEXT"],["stop_requested_at","TEXT"]])if(!columns.has(name))db.exec("ALTER TABLE career_tasks ADD COLUMN "+name+" "+type);
 const now=()=>clock().toISOString();
 const txn=fn=>{db.exec("SAVEPOINT queue_change");try{const r=fn();db.exec("RELEASE queue_change");return r;}catch(e){db.exec("ROLLBACK TO queue_change; RELEASE queue_change");throw e;}};
 const get=id=>db.prepare("SELECT * FROM career_tasks WHERE id=?").get(id);
 const required=id=>{if(typeof id!=="string"||!id)fail("Tâche invalide.");const t=get(id);if(!t)fail("Tâche introuvable.",404);return t;};
 const summary=t=>{const {input,dedup,result,...meta}=t;return {...meta,input:JSON.parse(input),result:result?JSON.parse(result):null};};
 const emit=(type,t,dedup=t.id)=>{log?.[type==="task.failed"||type==="task.interrupted"?"warn":"info"](type,{taskId:t.id,role:t.role,attempt:t.attempt});const state=type.slice(5);if(type.startsWith("task."))audit?.record({actor:"agent",actorId:t.role,profileId:t.scope?JSON.parse(t.scope)?.profileId:null,action:type,target:t.id,state:state==="interrupted"?"uncertain":state==="failed"?"failed":state});trace({kind:"task",role:t.role,taskId:t.id,profileId:t.scope?JSON.parse(t.scope)?.profileId??null:null,state:TRACED[state],reason:t.reason??null});activity?.emit(type,{actor:t.role,profileId:t.scope?JSON.parse(t.scope)?.profileId||null:null,entityKind:"task",entityId:t.id,dedup});};
 // One server process is the owner of the queue. An interrupted attempt is not replayed.
 txn(()=>{for(const t of db.prepare("SELECT * FROM career_tasks WHERE state='running'").all()){db.prepare("UPDATE career_tasks SET state='interrupted',finished_at=?,error_code='restart' WHERE id=?").run(now(),t.id);emit("task.interrupted",t);}});
 let running=false,startedAt=null,live=null;
 const paused=()=>!!db.prepare("SELECT paused FROM career_queue_config WHERE id=1").get().paused;
 // Pause d'un profil : ses tâches et ses envois attendent, les autres profils continuent. Elle survit au redémarrage.
 const profilePaused=profileId=>!!profileId&&!!db.prepare("SELECT 1 FROM career_queue_profile_pauses WHERE profile_id=?").get(profileId);
 const held=profileId=>paused()||profilePaused(profileId);
 const READY="state='queued' AND NOT EXISTS(SELECT 1 FROM career_queue_profile_pauses p WHERE p.profile_id=json_extract(CASE WHEN json_valid(scope) THEN scope END,'$.profileId'))";
 function enqueue(role,input={},trigger="manual",{parentId=null,attempt=1}={}){
  if(!ROLES.includes(role))fail("Agent non pris en charge par la file.");
  const params=JSON.stringify(agentInput(role,input)),scope=JSON.stringify(snapshot());
  if(!["manual","scheduled","retry"].includes(trigger))fail("Déclencheur invalide.");
  const dedup=createHash("sha256").update(JSON.stringify([role,params,scope])).digest("hex");
  return txn(()=>{
   const older=db.prepare("SELECT * FROM career_tasks WHERE dedup=? AND state IN ('queued','running')").get(dedup);
   if(older)return {task:summary(older),duplicate:true};
   if(db.prepare("SELECT COUNT(*) AS n FROM career_tasks WHERE state IN ('queued','running')").get().n>=100)fail("File pleine (100 tâches maximum).",429);
   // Par profil, et un tiers au plus pour un seul agent : un agent emballé n'épuise pas la journée des autres.
   const max=perDay(),since=new Date(clock());since.setHours(0,0,0,0);
   const used=db.prepare("SELECT COUNT(*) AS n,SUM(role=?) AS own FROM career_tasks WHERE created_at>=? AND json_extract(CASE WHEN json_valid(scope) THEN scope ELSE NULL END,'$.profileId') IS ?").get(role,since.toISOString(),JSON.parse(scope)?.profileId??null);
   if(used.n>=max||used.own>=Math.ceil(max/3))fail("Plafond quotidien de tâches atteint pour "+(used.n>=max?"ce profil":"cet agent")+". Reprise demain, ou change la limite dans l’Atelier.",429);
   const id=randomUUID();db.prepare("INSERT INTO career_tasks(id,role,input,trigger,state,dedup,priority,attempt,parent_id,created_at,scope,not_before) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").run(id,role,params,trigger,"queued",dedup,priority[role],attempt,parentId,now(),scope,trigger==="retry"?new Date(clock().getTime()+Math.min(60000,1000*2**attempt)).toISOString():now());
   const t=get(id);emit("task.queued",t);return {task:summary(t),duplicate:false};
  });
 }
 function status(profileId=null){
  // Apply the profile restriction before enumeration, pagination and counts.
  const where=profileId===null?"":" WHERE json_extract(CASE WHEN json_valid(scope) THEN scope ELSE NULL END,'$.profileId')=?";
  const params=profileId===null?[]:[profileId];
  const tasks=db.prepare("SELECT * FROM career_tasks"+where+" ORDER BY CASE state WHEN 'running' THEN 0 WHEN 'queued' THEN 1 ELSE 2 END, CASE WHEN state='queued' THEN priority ELSE 0 END DESC, CASE WHEN state='queued' THEN created_at END ASC, created_at DESC LIMIT 100").all(...params).map(summary);
  const counts=Object.fromEntries(db.prepare("SELECT state,COUNT(*) AS n FROM career_tasks"+where+" GROUP BY state").all(...params).map(r=>[r.state,r.n]));
  return {paused:paused(),profilePaused:profilePaused(profileId),running,counts,tasks,resource:resource(),step:live&&(profileId===null||live.profileId===profileId)?{taskId:live.taskId,...live.step()}:null};
 }
 // Minimal status for the live room: no task input/result, resource benchmark or secrets.
 function roomStatus(profileId){return {paused:paused(),tasks:db.prepare("SELECT role,state FROM career_tasks WHERE state IN ('queued','running') AND json_extract(CASE WHEN json_valid(scope) THEN scope ELSE NULL END,'$.profileId')=? LIMIT 100").all(profileId)};}
 function setPaused(value){if(typeof value!=="boolean")fail("État de pause invalide.");txn(()=>{const old=paused();db.prepare("UPDATE career_queue_config SET paused=? WHERE id=1").run(Number(value));if(old!==value)activity?.emit(value?"queue.paused":"queue.resumed",{actor:"system"});});return status();}
 function setProfilePaused(profileId,value){if(typeof value!=="boolean"||!profileId)fail("État de pause invalide.");txn(()=>{const old=profilePaused(profileId);if(value)db.prepare("INSERT OR IGNORE INTO career_queue_profile_pauses VALUES(?,?)").run(profileId,now());else db.prepare("DELETE FROM career_queue_profile_pauses WHERE profile_id=?").run(profileId);if(old!==value)activity?.emit(value?"queue.paused":"queue.resumed",{actor:"system",profileId});});return status(profileId);}
 // Une tâche d'un autre profil n'existe pas pour celui-ci. `profileId` nul : le serveur lui-même (arrêt d'urgence).
 const own=(t,profileId)=>{if(profileId!==null&&(t.scope?JSON.parse(t.scope)?.profileId??null:null)!==profileId)fail("Tâche introuvable.",404);return t;};
 /** En cours : l'arrêt est demandé, pas confirmé. L'état ne change que lorsque la tâche s'est vraiment arrêtée. */
 function stop(t,code){
  if(live?.taskId!==t.id)fail("Cette tâche ne tourne plus.",409);
  txn(()=>{db.prepare("UPDATE career_tasks SET stop_requested_at=COALESCE(stop_requested_at,?) WHERE id=?").run(now(),t.id);trace({kind:"task",role:t.role,taskId:t.id,profileId:live.profileId,state:"stopping",reason:code});});
  live.stop(code);return {...summary(get(t.id)),stopping:true};
 }
 const stopAll=code=>{if(!live)return null;return stop(get(live.taskId),code);};
 function cancel(id,profileId=null){const current=own(required(id),profileId);if(current.state==="running")return stop(current,"stopped");return txn(()=>{const t=required(id);if(t.state!=="queued")fail("Cette tâche est déjà terminée.",409);db.prepare("UPDATE career_tasks SET state='canceled',finished_at=? WHERE id=?").run(now(),id);emit("task.canceled",t);return summary(get(id));});}
 function retry(id,confirm,profileId=null){if(confirm!==true)fail("Confirme la nouvelle tentative.");const t=own(required(id),profileId);if(!["failed","interrupted"].includes(t.state)||t.attempt>=3)fail("Nouvelle tentative indisponible.",409);if(t.scope&&JSON.stringify(JSON.parse(t.scope))!==JSON.stringify(current()))fail("Le profil a changé ; crée une nouvelle tâche.",409);if(db.prepare("SELECT id FROM career_tasks WHERE parent_id=?").get(id))fail("Une nouvelle tentative a déjà été créée.",409);return enqueue(t.role,JSON.parse(t.input),"retry",{parentId:id,attempt:t.attempt+1});}
 async function execute(id=null){
  if(running||busy()||paused()||draining())return null;
  let t;running=true;startedAt=clock().getTime();
  try{
   t=txn(()=>{const r=id?get(id):db.prepare("SELECT * FROM career_tasks WHERE "+READY+" AND (not_before IS NULL OR not_before<=?) ORDER BY priority DESC,created_at,id LIMIT 1").get(now());if(!r||r.state!=="queued"||r.not_before&&r.not_before>now())return null;
    const scoped=r.scope?JSON.parse(r.scope):null,actual=current();
    if(scoped&&JSON.stringify(scoped)!==JSON.stringify(actual)){db.prepare("UPDATE career_tasks SET state='interrupted',finished_at=?,error_code='profile_changed' WHERE id=?").run(now(),r.id);emit("task.interrupted",r);return null;}
    const rr=resource();if(rr.diskBlocked||rr.blocked&&["cv","daily","skills","performance","availability"].includes(r.role)){db.prepare("UPDATE career_tasks SET not_before=?,defer_reason=? WHERE id=?").run(new Date(clock().getTime()+30000).toISOString(),rr.reasons.join("; ").slice(0,200),r.id);emit("task.deferred",r,r.id+":"+now().slice(0,16));return null;}
    db.prepare("UPDATE career_tasks SET defer_reason=NULL WHERE id=?").run(r.id);
    const c=db.prepare("UPDATE career_tasks SET state='running',started_at=? WHERE id=? AND state='queued'").run(now(),r.id);if(!c.changes)return null;emit("task.started",r);return r;});
   if(!t)return null;
   // Profil et version figés au départ. La même question est reposée avant chaque étape et chaque sortie réseau.
   const scope=t.scope?JSON.parse(t.scope):null,frozen=JSON.stringify(scope);
   live=createRun({role:t.role,taskId:t.id,profileId:scope?.profileId??null,paused:()=>held(scope?.profileId),trace,still:()=>halted()?"emergency":scope&&JSON.stringify(current())!==frozen?"profile_changed":null});
   const task=live,timer=setTimeout(()=>task.stop("timeout"),limit(t.role)*1000);let hung=null;timer.unref?.();
   // Un outil qui ignore l'arrêt ne garde pas la file : passé un court délai, la tâche est close avec sa raison.
   const abandoned=new Promise((_,reject)=>task.signal.addEventListener("abort",()=>{hung=setTimeout(()=>reject(task.signal.reason),graceMs);},{once:true}));abandoned.catch(()=>{});
   try{const work=withRun(task,()=>run(t.role,JSON.parse(t.input),t.trigger==="scheduled"?"planifié":t.trigger==="retry"?"reprise":"manuel"));Promise.resolve(work).catch(()=>{});const result=await Promise.race([work,abandoned]);
    // Store only references and success, not full CV or mail result. Legacy synchronous route receives the transient result.
    if(!result||typeof result!=="object"||Array.isArray(result)||Buffer.byteLength(JSON.stringify(result))>2_000_000)fail("Résultat de tâche invalide ou trop volumineux.",422);
    let persisted;
    if(t.role==="availability"){
     if(!["terminé","partiel","ignoré"].includes(result.status)||!Number.isSafeInteger(result.checked)||result.checked<0||!Number.isSafeInteger(result.skipped)||result.skipped<0)fail("Résultat de vérification hors contrat.",422);
     persisted={runId:null,status:result.status};
    }else{
     persisted=agentResult(t.role,result);
     if(persisted.status!=="terminé")fail("Le cycle agent n’est pas terminé.",422);
    }
    txn(()=>{db.prepare("UPDATE career_tasks SET state='succeeded',finished_at=?,result=? WHERE id=?").run(now(),JSON.stringify(persisted),t.id);emit("task.completed",t);});return {task:summary(get(t.id)),result};
   }catch(e){
    const halt=e instanceof Stopped?e:task.signal.aborted?task.signal.reason:null;
    if(halt){const state=STOPPED[halt.code]??"interrupted";txn(()=>{db.prepare("UPDATE career_tasks SET state=?,finished_at=?,error_code=? WHERE id=?").run(state,now(),halt.code,t.id);emit("task."+state,{...t,reason:halt.code});});return {task:summary(get(t.id)),error:halt};}
    const code=Number.isInteger(e?.status)&&e.status>=400&&e.status<=599?String(e.status):"internal";log?.error("task.error",{taskId:t.id,role:t.role,code,...errorFields(e)});txn(()=>{db.prepare("UPDATE career_tasks SET state='failed',finished_at=?,error_code=? WHERE id=?").run(now(),code,t.id);emit("task.failed",{...t,reason:code});});return {task:summary(get(t.id)),error:e};}
   finally{clearTimeout(timer);clearTimeout(hung);live=null;}
  }finally{running=false;startedAt=null;}
 }
 async function runNow(role,input={}){
  if(running||busy()||held(current()?.profileId)||db.prepare("SELECT id FROM career_tasks WHERE "+READY+" LIMIT 1").get())fail("File occupée ou suspendue : utilise la file d’attente.",409);
  const q=enqueue(role,input);const outcome=await execute(q.task.id);if(!outcome)fail("Tâche mise en attente"+((status().resource?.reasons||[]).map(r=>" : "+r.toLowerCase())[0]||"")+". Elle partira seule dès que possible.",409);if(outcome.error)throw outcome.error;return outcome.result;
 }
 return {enqueue,execute,runNow,cancel,stopAll,retry,status,roomStatus,setPaused,paused,setProfilePaused,profilePaused,hasActive:role=>!!db.prepare("SELECT 1 FROM career_tasks WHERE role=? AND state IN ('queued','running') LIMIT 1").get(role),busy:()=>running||busy(),runningSeconds:()=>startedAt===null?0:Math.floor((clock().getTime()-startedAt)/1000),backup:()=>db.prepare("SELECT * FROM career_tasks ORDER BY created_at,id").all().map(summary)};
}
