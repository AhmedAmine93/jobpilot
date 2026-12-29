import {verificationPlan} from "./offer-health.mjs";
const HOUR=3600000,INTERVALS=[6,12,24,48,168],KEY="availabilitySchedule";
const fail=(msg,status=400)=>{throw Object.assign(Error(msg),{status});};
const defaults=()=>({version:0,enabled:false,intervalHours:24,batchSize:3,lastAttemptAt:null,lastResult:null});
const parseDate=v=>{const n=Date.parse(v);return Number.isFinite(n)?n:0;};
export const availabilityEligible=j=>["À étudier","À préparer","À reprendre"].includes(j.status);
export function planAvailability(jobs,policy,{boards=[],ftEnabled=false,providerPause=new Map(),clock=Date.now}={}){
 const now=clock(),age=policy.intervalHours*HOUR;
 if(!policy.enabled||parseDate(policy.lastAttemptAt)&&now-parseDate(policy.lastAttemptAt)<age)return [];
 const candidates=jobs.filter(availabilityEligible).map(j=>({j,at:parseDate(j.health?.checkedAt)})).filter(x=>!x.at||now-x.at>=age).sort((a,b)=>a.at-b.at||String(a.j.imported||"").localeCompare(String(b.j.imported||""))||String(a.j.id).localeCompare(String(b.j.id)));
 const ids=[];let remaining=8;
 for(const {j} of candidates){
  const n=verificationPlan(j,boards,ftEnabled).filter(x=>x.allowed&&!(providerPause.get(x.provider)>now)).length;
  if(!n||n>remaining)continue;
  ids.push(j.id);remaining-=n;if(ids.length>=policy.batchSize||!remaining)break;
 }
 return ids;
}
export function availabilitySchedule({get,set,clock=Date.now}){
 const status=()=>{const p={...defaults(),...get(KEY,{})};return {...p,nextAttemptAfter:p.enabled&&p.lastAttemptAt?new Date(parseDate(p.lastAttemptAt)+p.intervalHours*HOUR).toISOString():null};};
 function configure(input){
  if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).some(k=>!["expectedVersion","enabled","intervalHours","batchSize","confirm"].includes(k)))fail("Configuration invalide.");
  const old=status();if(input.expectedVersion!==old.version)fail("Les paramètres ont changé : actualise.",409);
  if(typeof input.enabled!=="boolean"||!INTERVALS.includes(input.intervalHours)||!Number.isInteger(input.batchSize)||input.batchSize<1||input.batchSize>5)fail("Fréquence ou taille de lot invalide.");
  if(input.enabled&&input.confirm!==true)fail("Confirme les vérifications périodiques auprès des sources autorisées.");
  const {nextAttemptAfter,...current}=old;
  set(KEY,{...current,enabled:input.enabled,intervalHours:input.intervalHours,batchSize:input.batchSize,version:old.version+1});return status();
 }
 function recordStart(version){
  const {nextAttemptAfter,...p}=status();if(!p.enabled||p.version!==version)return false;
  set(KEY,{...p,lastAttemptAt:new Date(clock()).toISOString(),lastResult:{status:"en cours",checked:0,skipped:0}});return true;
 }
 function recordResult(result){
  const {nextAttemptAfter,...p}=status();
  set(KEY,{...p,lastResult:{status:result.status,checked:result.checked||0,skipped:result.skipped||0,finishedAt:new Date(clock()).toISOString()}});
 }
 if(status().lastResult?.status==="en cours")recordResult({status:"interrompu",checked:0,skipped:0});
 return {status,configure,recordStart,recordResult,plan:(jobs,config)=>planAvailability(jobs,status(),{...config,clock})};
}

// `force` : demandé par le candidat ou par l'équipe. La planification peut être éteinte, les limites par source restent.
export async function executeAvailabilityCycle({monitor,jobs,config,paused=()=>false,coolingDown=()=>false,check,force=false}){
 const p=monitor.status();
 if(!p.enabled&&!force||paused()||coolingDown())return {status:"ignoré",checked:0,skipped:0};
 if(!p.enabled){
  const ids=planAvailability(jobs(),{...p,enabled:true,lastAttemptAt:null},config());
  if(!ids.length)return {status:"terminé",checked:0,skipped:0};
  const result=await check(ids,()=>!paused()),checked=result.results.filter(x=>!x.skipped).length;
  return {status:result.interrupted?"partiel":"terminé",checked,skipped:ids.length-checked};
 }
 const ids=monitor.plan(jobs(),config());
 if(!ids.length||!monitor.recordStart(p.version))return {status:"ignoré",checked:0,skipped:0};
 const canContinue=()=>{const current=monitor.status();return current.enabled&&current.version===p.version&&!paused();};
 try{
  const result=await check(ids,canContinue),checked=result.results.filter(x=>!x.skipped).length;
  const summary={status:result.interrupted?"partiel":"terminé",checked,skipped:ids.length-checked};monitor.recordResult(summary);return summary;
 }catch(e){monitor.recordResult({status:"échec",checked:0,skipped:ids.length});throw e;}
}
