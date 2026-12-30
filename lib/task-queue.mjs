import {randomUUID,createHash} from "node:crypto";
import {agentInput,agentResult} from "./agent-contracts.mjs";
import {errorFields} from "./logger.mjs";
import {createRun,Stopped,stopFor} from "./agent-runtime.mjs";
import {withRun} from "./run-context.mjs";
import {maxSeconds} from "./agent-permissions.mjs";
import {DEFER_KINDS} from "./deferral.mjs";
import {TEAM_ROLES as ROLES} from "./team.mjs";
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const TRACED={queued:"queued",started:"running",completed:"succeeded",failed:"failed",interrupted:"interrupted",canceled:"canceled",deferred:"deferred",waiting:"waiting"};
/** Ce que l'écran montre : un état en clair, sa raison et ce qui se passera ensuite. */
export function taskView(t,at=new Date().toISOString()){
 const base={reason:t.defer_reason||null,source:t.defer_source||null,resumeAt:null,action:null};
 if(t.state==="queued"&&t.defer_kind&&t.not_before>at)return {...base,state:"deferred",label:"Reportée",kind:t.defer_kind,cause:DEFER_KINDS[t.defer_kind]??null,resumeAt:t.not_before};
 if(t.state==="waiting")return {...base,state:"waiting",label:"En attente de toi",action:t.action||null};
 const names={queued:["queued","En file"],running:["running",t.stop_requested_at?"Arrêt en cours":"En cours"],succeeded:t.outcome==="partial"?["partial","Terminée en partie"]:t.outcome==="degraded"?["degraded","Terminée en mode réduit"]:["done","Terminée"],failed:["failed","Échec"],interrupted:["interrupted","Interrompue"],canceled:["canceled","Annulée"]};
 const [state,label]=names[t.state]??[t.state,t.state];return {...base,reason:t.state==="queued"?null:base.reason,state,label};
}
// Fin d'une tâche arrêtée : ce que l'utilisateur a voulu est « annulée », un droit perdu est « interrompue ».
const STOPPED={stopped:"canceled",emergency:"canceled",profile_changed:"interrupted",suspended:"interrupted",timeout:"failed",refused:"failed"};
const CUT="JobPilot s’est coupé pendant l’arrêt que tu avais demandé. Cette tâche ne repart pas seule.";
const LATE="Le travail était déjà fini quand l’arrêt a pris effet : son résultat reste, la suite n’a pas été lancée.";
const priority={mail:90,reply:85,watcher:65,hunter:70,antifraud:62,analyst:60,predictive:55,cv:50,application:45,quality:44,daily:40,availability:35,performance:30,skills:20};
// Tâches lourdes : elles attendent quand la mémoire ou le processeur manque.
const HEAVY=["cv","daily","skills","performance","availability","application"];
const TRIGGERS=["manual","scheduled","retry","team","relay"];
const LABELS={manual:"manuel",scheduled:"planifié",retry:"reprise",team:"équipe",relay:"relais"};
// Sans envoi possible, une tâche automatique coupée par un redémarrage peut être refaite sans doublon d’action.
const RESUMABLE=["scheduled","team","relay"];
export function taskQueue(db,{log=null,audit=null,run,busy=()=>false,activity=null,clock=()=>new Date(),snapshot=()=>null,current=()=>null,resource=()=>({blocked:false,reasons:[]}),perDay=()=>Infinity,draining=()=>false,trace=()=>{},halted=()=>false,limit=maxSeconds,graceMs=5000,capacity=()=>1,compatible=(role,running)=>!running.length&&!busy(),onFinished=()=>{}}){
 db.exec(`CREATE TABLE IF NOT EXISTS career_tasks(id TEXT PRIMARY KEY,role TEXT NOT NULL,input TEXT NOT NULL,trigger TEXT NOT NULL,state TEXT NOT NULL,dedup TEXT NOT NULL,priority INTEGER NOT NULL,attempt INTEGER NOT NULL DEFAULT 1,parent_id TEXT,created_at TEXT NOT NULL,started_at TEXT,finished_at TEXT,result TEXT,error_code TEXT);
 CREATE UNIQUE INDEX IF NOT EXISTS career_tasks_active ON career_tasks(dedup) WHERE state IN ('queued','running');
 CREATE INDEX IF NOT EXISTS career_tasks_queue ON career_tasks(state,priority DESC,created_at);
 CREATE TABLE IF NOT EXISTS career_queue_config(id INTEGER PRIMARY KEY CHECK(id=1),paused INTEGER NOT NULL DEFAULT 0);
 INSERT OR IGNORE INTO career_queue_config(id,paused) VALUES(1,0);
 CREATE TABLE IF NOT EXISTS career_queue_profile_pauses(profile_id TEXT PRIMARY KEY,at TEXT NOT NULL);`);
 const columns=new Set(db.prepare("PRAGMA table_info(career_tasks)").all().map(r=>r.name));
 for(const [name,type] of [["scope","TEXT"],["not_before","TEXT"],["defer_reason","TEXT"],["stop_requested_at","TEXT"],["team_id","TEXT"],["depends_on","TEXT"],["defer_kind","TEXT"],["defer_source","TEXT"],["deferrals","INTEGER"],["action","TEXT"],["outcome","TEXT"]])if(!columns.has(name))db.exec("ALTER TABLE career_tasks ADD COLUMN "+name+" "+type);
 const now=()=>clock().toISOString();
 const txn=fn=>{db.exec("SAVEPOINT queue_change");try{const r=fn();db.exec("RELEASE queue_change");return r;}catch(e){db.exec("ROLLBACK TO queue_change; RELEASE queue_change");throw e;}};
 const get=id=>db.prepare("SELECT * FROM career_tasks WHERE id=?").get(id);
 const required=id=>{if(typeof id!=="string"||!id)fail("Tâche invalide.");const t=get(id);if(!t)fail("Tâche introuvable.",404);return t;};
 const summary=t=>{const {input,dedup,result,depends_on,...meta}=t;return {...meta,depends_on:depends_on?JSON.parse(depends_on):[],input:JSON.parse(input),result:result?JSON.parse(result):null,view:taskView(t,now())};};
 const emit=(type,t,dedup=t.id)=>{log?.[type==="task.failed"||type==="task.interrupted"?"warn":"info"](type,{taskId:t.id,role:t.role,attempt:t.attempt});const state=type.slice(5);if(type.startsWith("task."))audit?.record({actor:"agent",actorId:t.role,profileId:t.scope?JSON.parse(t.scope)?.profileId:null,action:type,target:t.id,state:state==="interrupted"||t.uncertain?"uncertain":state==="waiting"?"refused":state});trace({kind:"task",role:t.role,taskId:t.id,profileId:t.scope?JSON.parse(t.scope)?.profileId??null:null,state:TRACED[state],reason:t.reason??null});activity?.emit(type,{actor:t.role,profileId:t.scope?JSON.parse(t.scope)?.profileId||null:null,entityKind:"task",entityId:t.id,dedup});};
 /** Clôture d'une tâche arrêtée. `left` : ce qu'on ne sait pas, ou ce qui était déjà fini ; l'audit le note « incertain ». */
 function halt(t,code,left=null){const state=STOPPED[code]??"interrupted";db.prepare("UPDATE career_tasks SET state=?,finished_at=?,error_code=?,defer_reason=? WHERE id=? AND state='running'").run(state,now(),code,left,t.id);emit("task."+state,{...t,reason:code,uncertain:!!left});}
 // One server process is the owner of the queue. An interrupted attempt is not replayed.
 // Un arrêt demandé avant la coupure reste une décision du candidat : la tâche est annulée, elle ne repart pas.
 txn(()=>{for(const t of db.prepare("SELECT * FROM career_tasks WHERE state='running'").all()){if(t.stop_requested_at){halt(t,t.error_code||"stopped",CUT);continue;}db.prepare("UPDATE career_tasks SET state='interrupted',finished_at=?,error_code='restart' WHERE id=?").run(now(),t.id);emit("task.interrupted",t);if(RESUMABLE.includes(t.trigger)&&t.attempt<3)resume(t);}});
 // Tâches en cours, par identifiant. Une seule à la fois par défaut ; `capacity` et `compatible` ouvrent le parallèle.
 const live=new Map();let open=0,flowing=false;
 const paused=()=>!!db.prepare("SELECT paused FROM career_queue_config WHERE id=1").get().paused;
 // Pause d'un profil : ses tâches et ses envois attendent, les autres profils continuent. Elle survit au redémarrage.
 const profilePaused=profileId=>!!profileId&&!!db.prepare("SELECT 1 FROM career_queue_profile_pauses WHERE profile_id=?").get(profileId);
 const held=profileId=>paused()||profilePaused(profileId);
 const READY="state='queued' AND NOT EXISTS(SELECT 1 FROM career_queue_profile_pauses p WHERE p.profile_id=json_extract(CASE WHEN json_valid(scope) THEN scope END,'$.profileId'))";
 /** La suite d'une tâche coupée net : même travail, même équipe ; ce qui l'attendait attend désormais celle-ci. */
 function resume(t){
  const id=randomUUID();
  db.prepare("INSERT INTO career_tasks(id,role,input,trigger,state,dedup,priority,attempt,parent_id,created_at,scope,not_before,team_id,depends_on) VALUES(?,?,?,?,'queued',?,?,?,?,?,?,?,?,?)").run(id,t.role,t.input,t.trigger,t.dedup,t.priority,t.attempt+1,t.id,now(),t.scope,now(),t.team_id,t.depends_on);
  for(const w of db.prepare("SELECT id,depends_on FROM career_tasks WHERE state='queued' AND depends_on LIKE ?").all("%"+t.id+"%"))db.prepare("UPDATE career_tasks SET depends_on=? WHERE id=?").run(w.depends_on.replaceAll(t.id,id),w.id);
  emit("task.queued",get(id));
 }
 function enqueue(role,input={},trigger="manual",{parentId=null,attempt=1,teamId=null,dependsOn=[],notBefore=null,reason=null}={}){
  if(!ROLES.includes(role))fail("Agent non pris en charge par la file.");
  const params=JSON.stringify(agentInput(role,input)),scope=JSON.stringify(snapshot());
  if(!TRIGGERS.includes(trigger))fail("Déclencheur invalide.");
  const dedup=createHash("sha256").update(JSON.stringify([role,params,scope])).digest("hex");
  return txn(()=>{
   const older=db.prepare("SELECT * FROM career_tasks WHERE dedup=? AND state IN ('queued','running')").get(dedup);
   if(older)return {task:summary(older),duplicate:true};
   if(db.prepare("SELECT COUNT(*) AS n FROM career_tasks WHERE state IN ('queued','running')").get().n>=100)fail("File pleine (100 tâches maximum).",429);
   // Par profil, et un tiers au plus pour un seul agent : un agent emballé n'épuise pas la journée des autres.
   const max=perDay(),since=new Date(clock());since.setHours(0,0,0,0);
   const used=db.prepare("SELECT COUNT(*) AS n,SUM(role=?) AS own FROM career_tasks WHERE created_at>=? AND json_extract(CASE WHEN json_valid(scope) THEN scope ELSE NULL END,'$.profileId') IS ?").get(role,since.toISOString(),JSON.parse(scope)?.profileId??null);
   if(used.n>=max||used.own>=Math.ceil(max/3))fail("Plafond quotidien de tâches atteint pour "+(used.n>=max?"ce profil":"cet agent")+". Reprise demain, ou change la limite dans l’Atelier.",429);
   const id=randomUUID();db.prepare("INSERT INTO career_tasks(id,role,input,trigger,state,dedup,priority,attempt,parent_id,created_at,scope,not_before,team_id,depends_on,defer_reason,defer_kind,defer_source) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(id,role,params,trigger,"queued",dedup,priority[role]??25,attempt,parentId,now(),scope,notBefore??(trigger==="retry"?new Date(clock().getTime()+Math.min(60000,1000*2**attempt)).toISOString():now()),teamId,dependsOn.length?JSON.stringify(dependsOn):null,reason?.message??null,reason?.kind??null,reason?.source??null);
   const t=get(id);emit("task.queued",t);return {task:summary(t),duplicate:false};
  });
 }
 function status(profileId=null){
  // Apply the profile restriction before enumeration, pagination and counts.
  const where=profileId===null?"":" WHERE json_extract(CASE WHEN json_valid(scope) THEN scope ELSE NULL END,'$.profileId')=?";
  const params=profileId===null?[]:[profileId];
  const tasks=db.prepare("SELECT * FROM career_tasks"+where+" ORDER BY CASE state WHEN 'running' THEN 0 WHEN 'queued' THEN 1 ELSE 2 END, CASE WHEN state='queued' THEN priority ELSE 0 END DESC, CASE WHEN state='queued' THEN created_at END ASC, created_at DESC LIMIT 100").all(...params).map(summary);
  const counts=Object.fromEntries(db.prepare("SELECT state,COUNT(*) AS n FROM career_tasks"+where+" GROUP BY state").all(...params).map(r=>[r.state,r.n]));
  const steps=[...live.values()].filter(t=>profileId===null||t.profileId===profileId).map(t=>({taskId:t.taskId,role:t.role,...t.step()}));
  return {paused:paused(),profilePaused:profilePaused(profileId),running:live.size>0,capacity:capacity(),counts,tasks,resource:resource(),step:steps[0]??null,steps};
 }
 // Minimal status for the live room: no task input/result, resource benchmark or secrets.
 function roomStatus(profileId){return {paused:paused(),tasks:db.prepare("SELECT role,state FROM career_tasks WHERE state IN ('queued','running') AND json_extract(CASE WHEN json_valid(scope) THEN scope ELSE NULL END,'$.profileId')=? LIMIT 100").all(profileId)};}
 function setPaused(value){if(typeof value!=="boolean")fail("État de pause invalide.");txn(()=>{const old=paused();db.prepare("UPDATE career_queue_config SET paused=? WHERE id=1").run(Number(value));if(old!==value)activity?.emit(value?"queue.paused":"queue.resumed",{actor:"system"});});return status();}
 function setProfilePaused(profileId,value){if(typeof value!=="boolean"||!profileId)fail("État de pause invalide.");txn(()=>{const old=profilePaused(profileId);if(value)db.prepare("INSERT OR IGNORE INTO career_queue_profile_pauses VALUES(?,?)").run(profileId,now());else db.prepare("DELETE FROM career_queue_profile_pauses WHERE profile_id=?").run(profileId);if(old!==value)activity?.emit(value?"queue.paused":"queue.resumed",{actor:"system",profileId});});return status(profileId);}
 // Une tâche d'un autre profil n'existe pas pour celui-ci. `profileId` nul : le serveur lui-même (arrêt d'urgence).
 const own=(t,profileId)=>{if(profileId!==null&&(t.scope?JSON.parse(t.scope)?.profileId??null:null)!==profileId)fail("Tâche introuvable.",404);return t;};
 /** En cours : l'arrêt est demandé, pas confirmé. L'état ne change que lorsque la tâche s'est vraiment arrêtée. */
 function stop(t,code){
  const current=live.get(t.id);if(!current)fail("Cette tâche ne tourne plus.",409);
  txn(()=>{db.prepare("UPDATE career_tasks SET stop_requested_at=COALESCE(stop_requested_at,?),error_code=COALESCE(error_code,?) WHERE id=?").run(now(),code,t.id);trace({kind:"task",role:t.role,taskId:t.id,profileId:current.profileId,state:"stopping",reason:code});});
  current.stop(code);return {...summary(get(t.id)),stopping:true};
 }
 const stopAll=code=>{const stopped=[...live.keys()].map(id=>stop(get(id),code));return stopped[0]??null;};
 function cancel(id,profileId=null){const current=own(required(id),profileId);if(current.state==="running")return stop(current,"stopped");return txn(()=>{const t=required(id);if(t.state!=="queued")fail("Cette tâche est déjà terminée.",409);db.prepare("UPDATE career_tasks SET state='canceled',finished_at=? WHERE id=?").run(now(),id);emit("task.canceled",t);return summary(get(id));});}
 function retry(id,confirm,profileId=null){if(confirm!==true)fail("Confirme la nouvelle tentative.");const t=own(required(id),profileId);if(!["failed","interrupted","waiting"].includes(t.state)||t.state!=="waiting"&&t.attempt>=3)fail("Nouvelle tentative indisponible.",409);if(t.scope&&JSON.stringify(JSON.parse(t.scope))!==JSON.stringify(current()))fail("Le profil a changé ; crée une nouvelle tâche.",409);if(db.prepare("SELECT id FROM career_tasks WHERE parent_id=?").get(id))fail("Une nouvelle tentative a déjà été créée.",409);return enqueue(t.role,JSON.parse(t.input),"retry",{parentId:id,attempt:t.state==="waiting"?t.attempt:t.attempt+1});}
 // Une dépendance reportée par un service extérieur ne retient pas les autres : elles travaillent avec ce qui existe déjà.
 // Un PC trop chargé est différent : l'attente est courte et l'ordre compte. Au bout de dix minutes, les suivants avancent.
 const waits=d=>d.defer_kind==="resource"&&(d.deferrals??0)<20;
 const settled=id=>{const d=get(id);return !d||!["queued","running"].includes(d.state)||d.state==="queued"&&!!d.defer_kind&&!waits(d)&&d.not_before>now();};
 const free=r=>(r.depends_on?JSON.parse(r.depends_on):[]).every(settled)&&compatible(r.role,[...live.values()].map(t=>t.role));
 // Désignée ou suivante, une tâche ne part que par ici : en file, à son heure, profil non suspendu, dépendances finies.
 const next=(id=null)=>db.prepare("SELECT * FROM career_tasks WHERE "+READY+" AND (?1 IS NULL OR id=?1) AND (not_before IS NULL OR not_before<=?2) ORDER BY priority DESC,created_at,id LIMIT 100").all(id,now()).find(free)??null;
 /** Remet en file sans consommer de tentative : la cause est extérieure, et l'heure de reprise est connue. */
 function defer(t,{message,until,kind,source}){
  const at=new Date(Math.max(clock().getTime()+1000,Number(until)||0)).toISOString();
  db.prepare("UPDATE career_tasks SET state='queued',started_at=NULL,not_before=?,defer_reason=?,defer_kind=?,defer_source=?,deferrals=COALESCE(deferrals,0)+1 WHERE id=?").run(at,String(message).slice(0,300),kind,String(source||"").slice(0,80),t.id);
  emit("task.deferred",{...t,reason:kind},t.id+":"+at.slice(0,16));
 }
 async function execute(id=null){
  if(open>=Math.max(1,capacity())||paused()||draining())return null;
  // `moved` : une tâche a vraiment changé d'état. Sinon la suite attend le prochain réveil, sans tourner à vide.
  let t,moved=false;open++;
  try{
   t=txn(()=>{const r=next(id);if(!r)return null;
    const scoped=r.scope?JSON.parse(r.scope):null,actual=current();
    if(scoped&&JSON.stringify(scoped)!==JSON.stringify(actual)){db.prepare("UPDATE career_tasks SET state='interrupted',finished_at=?,error_code='profile_changed' WHERE id=?").run(now(),r.id);emit("task.interrupted",r);moved=true;return null;}
    const rr=resource();if(rr.diskBlocked||rr.blocked&&HEAVY.includes(r.role)){defer(r,{message:rr.reasons.join("; "),until:clock().getTime()+30000,kind:"resource",source:"Ce PC"});moved=true;return null;}
    db.prepare("UPDATE career_tasks SET defer_reason=NULL,defer_kind=NULL,defer_source=NULL WHERE id=?").run(r.id);
    const c=db.prepare("UPDATE career_tasks SET state='running',started_at=? WHERE id=? AND state='queued'").run(now(),r.id);if(!c.changes)return null;emit("task.started",r);return r;});
   if(!t)return null;moved=true;
   // Profil et version figés au départ. La même question est reposée avant chaque étape et chaque sortie réseau.
   const scope=t.scope?JSON.parse(t.scope):null,frozen=JSON.stringify(scope);
   const task=createRun({role:t.role,taskId:t.id,profileId:scope?.profileId??null,paused:()=>held(scope?.profileId),trace,still:()=>halted()?"emergency":scope&&JSON.stringify(current())!==frozen?"profile_changed":null});
   live.set(t.id,task);
   const timer=setTimeout(()=>task.stop("timeout"),limit(t.role)*1000);let hung=null,finished=false;timer.unref?.();
   // Un outil qui ignore l'arrêt ne garde pas la file : passé un court délai, la tâche est close avec sa raison.
   const abandoned=new Promise((_,reject)=>task.signal.addEventListener("abort",()=>{hung=setTimeout(()=>reject(task.signal.reason),graceMs);},{once:true}));abandoned.catch(()=>{});
   try{const work=withRun(task,()=>run(t.role,JSON.parse(t.input),LABELS[t.trigger]??"manuel"));Promise.resolve(work).catch(()=>{});const result=await Promise.race([work,abandoned]);
    // Store only references and success, not full CV or mail result. Legacy synchronous route receives the transient result.
    if(!result||typeof result!=="object"||Array.isArray(result)||Buffer.byteLength(JSON.stringify(result))>2_000_000)fail("Résultat de tâche invalide ou trop volumineux.",422);
    let persisted;
    if(t.role==="availability"){
     if(!["terminé","partiel","ignoré"].includes(result.status)||!Number.isSafeInteger(result.checked)||result.checked<0||!Number.isSafeInteger(result.skipped)||result.skipped<0)fail("Résultat de vérification hors contrat.",422);
     persisted={runId:result.id??null,status:result.status};
    }else{
     persisted=agentResult(t.role,result);
     if(persisted.status!=="terminé")fail("Le cycle agent n’est pas terminé.",422);
    }
    // Dernière question avant d'écrire « terminée » : arrêt, urgence, durée ou profil. Le travail fini reste, mais rien ne suit.
    finished=true;task.check();
    txn(()=>{const c=db.prepare("UPDATE career_tasks SET state='succeeded',finished_at=?,result=?,outcome=? WHERE id=? AND state='running' AND stop_requested_at IS NULL").run(now(),JSON.stringify(persisted),result.outcome??"complete",t.id);if(!c.changes)throw stopFor(get(t.id)?.error_code||"stopped");emit("task.completed",t);});
    const done={task:summary(get(t.id)),result};try{onFinished(done.task,result);}catch(e){log?.warn("task.relay_failed",{taskId:t.id,...errorFields(e)});}return done;
   }catch(e){
    const why=e instanceof Stopped?e:task.signal.aborted?task.signal.reason:null;
    if(why){txn(()=>halt(t,why.code,finished?LATE:null));return {task:summary(get(t.id)),error:why};}
    // Ni l'un ni l'autre n'est un échec : pas de tentative perdue, et l'écran dit ce qu'on attend.
    if(e?.code==="deferred"){txn(()=>defer(t,e));return {task:summary(get(t.id)),error:e};}
    if(e?.code==="needs_user"){txn(()=>{db.prepare("UPDATE career_tasks SET state='waiting',finished_at=?,error_code='needs_user',defer_reason=?,defer_source=?,action=? WHERE id=?").run(now(),String(e.message).slice(0,300),String(e.source||"").slice(0,80),String(e.action||"").slice(0,200),t.id);emit("task.waiting",{...t,reason:"needs_user"});});return {task:summary(get(t.id)),error:e};}
    const code=Number.isInteger(e?.status)&&e.status>=400&&e.status<=599?String(e.status):"internal";log?.error("task.error",{taskId:t.id,role:t.role,code,...errorFields(e)});txn(()=>{db.prepare("UPDATE career_tasks SET state='failed',finished_at=?,error_code=? WHERE id=?").run(now(),code,t.id);emit("task.failed",{...t,reason:code});});return {task:summary(get(t.id)),error:e};}
   finally{clearTimeout(timer);clearTimeout(hung);live.delete(t.id);}
  }finally{open--;if(flowing&&moved)setImmediate(()=>{try{pump();}catch{/* base déjà fermée */}});}
 }
 /** Lance tout ce qui peut l'être maintenant. Les fins sont suivies ailleurs : cet appel ne les attend pas. */
 function pump(){flowing=true;for(let i=0;i<8;i++){const before=live.size;execute().catch(()=>{});if(live.size===before)break;}return live.size;}
 async function runNow(role,input={}){
  if(open>=Math.max(1,capacity())||held(current()?.profileId)||!compatible(role,[...live.values()].map(t=>t.role)))fail("Cet agent ou un agent voisin travaille déjà, ou la file est suspendue. Utilise la file d’attente.",409);
  const q=enqueue(role,input);const outcome=await execute(q.task.id);if(!outcome&&get(q.task.id).state==="running")return fail("Cette tâche est déjà en cours.",409);if(!outcome)fail("Tâche mise en attente"+((status().resource?.reasons||[]).map(r=>" : "+r.toLowerCase())[0]||"")+". Elle partira seule dès que possible.",409);if(outcome.error)throw outcome.error;return outcome.result;
 }
 return {enqueue,execute,pump,runNow,cancel,stopAll,retry,status,roomStatus,setPaused,paused,setProfilePaused,profilePaused,hasActive:role=>!!db.prepare("SELECT 1 FROM career_tasks WHERE role=? AND state IN ('queued','running') LIMIT 1").get(role),team:id=>db.prepare("SELECT * FROM career_tasks WHERE team_id=? ORDER BY created_at,rowid").all(id).map(summary),latest:(role,profileId)=>{const t=db.prepare("SELECT * FROM career_tasks WHERE role=? AND json_extract(CASE WHEN json_valid(scope) THEN scope END,'$.profileId')=? ORDER BY CASE state WHEN 'running' THEN 0 WHEN 'queued' THEN 1 ELSE 2 END,created_at DESC,rowid DESC LIMIT 1").get(role,profileId);return t?summary(t):null;},history:(profileId,{role=null,id=null,limit=60}={})=>db.prepare("SELECT * FROM career_tasks WHERE json_extract(CASE WHEN json_valid(scope) THEN scope END,'$.profileId')=? AND (? IS NULL OR role=?) AND (? IS NULL OR id=?) ORDER BY created_at DESC,rowid DESC LIMIT ?").all(profileId,role,role,id,id,Math.min(500,limit)).map(summary),busy:()=>live.size>0||busy(),runningSeconds:()=>live.size?Math.max(0,...[...live.keys()].map(id=>Math.floor((clock().getTime()-Date.parse(get(id).started_at))/1000))):0,backup:()=>db.prepare("SELECT * FROM career_tasks ORDER BY created_at,id").all().map(summary)};
}
