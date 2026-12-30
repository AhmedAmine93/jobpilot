import os from "node:os";
import {randomUUID,createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {currentRun} from "./run-context.mjs";
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const integer=(v,d,min,max)=>Number.isInteger(v)&&v>=min&&v<=max?v:d;
export function resourceSettings(v={}){
 return {minAvailableMiB:integer(v.minAvailableMiB,512,128,8192),maxLoadPerCore:typeof v.maxLoadPerCore==="number"&&v.maxLoadPerCore>=0.5&&v.maxLoadPerCore<=8?v.maxLoadPerCore:2,cloudCalls:integer(v.cloudCalls,3,0,20),cloudEstimatedTokens:integer(v.cloudEstimatedTokens,12000,0,100000),localCalls:integer(v.localCalls,1000,1,5000),minFreeDiskMiB:integer(v.minFreeDiskMiB,512,100,102400),maxDataMiB:integer(v.maxDataMiB,4096,200,102400),sendsPerDay:integer(v.sendsPerDay,20,0,50),tasksPerDay:integer(v.tasksPerDay,300,10,2000),externalPerDay:integer(v.externalPerDay,5000,0,50000),parallelAgents:integer(v.parallelAgents,Math.max(1,Math.min(4,Math.floor(os.availableParallelism()/2))),1,8)};
}
// macOS : os.freemem() ne compte que les pages libres, pas la mémoire récupérable.
export function vmStatMiB(text){
 const size=Number(/page size of (\d+) bytes/.exec(text)?.[1]);
 const pages=["free","inactive","speculative"].map(k=>Number(new RegExp("^Pages "+k+":\\s+(\\d+)","m").exec(text)?.[1]));
 return size&&pages.every(Number.isFinite)?Math.floor(pages.reduce((a,b)=>a+b,0)*size/1048576):null;
}
let macMemory={at:0,value:null};
export function availableMiB(){
 if(process.platform==="darwin"){
  if(Date.now()-macMemory.at>5000){let value=null;try{value=vmStatMiB(execFileSync("/usr/bin/vm_stat",{encoding:"utf8",timeout:2000}));}catch{}macMemory={at:Date.now(),value};}
  if(macMemory.value!==null)return macMemory.value;
 }
 // Dans un conteneur, la limite imposée compte plus que la mémoire du PC.
 return Math.floor(Math.min(os.freemem(),process.availableMemory())/1048576);
}
export function pressure(policy,{freeMiB=availableMiB(),load=os.loadavg()[0],cores=os.availableParallelism(),disk=null}={}){
 const reasons=[];if(freeMiB<policy.minAvailableMiB)reasons.push("RAM disponible insuffisante");if(load/Math.max(1,cores)>policy.maxLoadPerCore)reasons.push("Charge CPU élevée");
 // Sans place, même une tâche légère échouerait au milieu de son écriture : toutes attendent.
 const full=disk?.freeMiB!=null&&disk.freeMiB<policy.minFreeDiskMiB,large=disk?.dataMiB!=null&&disk.dataMiB>policy.maxDataMiB;
 if(full)reasons.push("Espace disque insuffisant");if(large)reasons.push("Dossier de données au-delà de la limite");
 return {blocked:!!reasons.length,diskBlocked:full||large,disk,freeMiB,loadPerCore:Math.round(load/Math.max(1,cores)*100)/100,reasons};
}
export function resourceRepository(db,{get,set,disk=()=>null,clock=()=>new Date(),measure=pressure}){
 db.exec("CREATE TABLE IF NOT EXISTS resource_ai_calls(id TEXT PRIMARY KEY,provider TEXT NOT NULL,kind TEXT NOT NULL,day TEXT NOT NULL,reserved INTEGER NOT NULL,actual INTEGER,state TEXT NOT NULL,fingerprint TEXT NOT NULL,created TEXT NOT NULL);");
 db.exec("UPDATE resource_ai_calls SET state='interrupted' WHERE state='running';");
 const settings=()=>resourceSettings(get("resourcePolicy",{})),date=()=>clock().toLocaleDateString("en-CA");
 const stats=()=>db.prepare("SELECT provider,COUNT(*) AS calls,SUM(reserved) AS reservedTokens,SUM(actual) AS reportedTokens FROM resource_ai_calls WHERE day=? GROUP BY provider").all(date());
 const status=()=>({settings:settings(),stats:stats(),pressure:measure(settings(),{disk:disk()}),note:"Réservations estimées, pas une facture. Aucun report de quota ni basculement payant."});
 function configure(b){if(b?.confirm!==true)fail("Confirme la politique de ressources.");const old=settings(),next=resourceSettings({...old,...b});
  for(const k of Object.keys(old))if(Object.hasOwn(b,k)&&b[k]!==next[k])fail("Limite invalide : "+k);
  if((next.cloudCalls>old.cloudCalls||next.cloudEstimatedTokens>old.cloudEstimatedTokens)&&b.cloudConsent!==true)fail("Confirme explicitement l’augmentation du budget de jetons.");
  set("resourcePolicy",next);return status();
 }
 function reserve(provider,kind,input,outputLimit){
  if(!["OpenAI","Ollama"].includes(provider))fail("Fournisseur inconnu.");const cfg=settings(),now=clock().toISOString();
  // Conservative byte-length bound for input and fixed output reservation.
  const inputBytes=Buffer.byteLength(JSON.stringify(input),"utf8"),reserved=inputBytes+outputLimit+256;
  if(!Number.isInteger(outputLimit)||outputLimit<1||outputLimit>4096||reserved>100000)fail("Contexte trop volumineux.");
  if(provider==="Ollama"&&measure(cfg,{disk:disk()}).blocked)fail("Ressources locales insuffisantes ; garde le moteur de règles.",429);
  const used=stats().find(x=>x.provider===provider)||{calls:0,reservedTokens:0};
  if(used.calls>=(provider==="OpenAI"?cfg.cloudCalls:cfg.localCalls)||provider==="OpenAI"&&used.reservedTokens+reserved>cfg.cloudEstimatedTokens)fail("Plafond IA journalier atteint.",429);
  const fingerprint=createHash("sha256").update(JSON.stringify([kind,input])).digest("hex");
  if(db.prepare("SELECT id FROM resource_ai_calls WHERE provider=? AND fingerprint=? AND day=? AND state IN ('running','interrupted')").get(provider,fingerprint,date()))fail("Appel identique en cours ou résultat incertain.",409);
  const id=randomUUID();db.prepare("INSERT INTO resource_ai_calls VALUES(?,?,?,?,?,NULL,'running',?,?)").run(id,provider,kind,date(),reserved,fingerprint,now);return id;
 }
 function finish(id,usage,state){const total=Number.isSafeInteger(usage?.input)&&Number.isSafeInteger(usage?.output)&&usage.input>=0&&usage.output>=0?usage.input+usage.output:null;db.prepare("UPDATE resource_ai_calls SET actual=?,state=? WHERE id=? AND state='running'").run(total,state==="done"?"done":"failed",id);currentRun()?.note({tokens:total});}
 return {settings,status,configure,reserve,finish,pressure:()=>pressure(settings(),{disk:disk()})};
}
