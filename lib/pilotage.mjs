import {agentMailView} from "./mail-security.mjs";
import {createHash} from "node:crypto";
import {performance} from "node:perf_hooks";
import {setImmediate as yieldLoop} from "node:timers/promises";
import {analyze} from "../public/core.mjs";
import {offerLinks} from "./watch.mjs";

const invalid=(message,status=400)=>{throw Object.assign(Error(message),{status});};
export function onboardingInput(b,profile){
 if(b?.confirm!==true||b.profileId!==profile.id||b.expectedVersion!==profile.version)invalid("Confirme la configuration du profil actuel et recharge si nécessaire.",409);
 if(!["rules","keep"].includes(b.mode))invalid("Choisis un mode.");
 for(const [k,max] of [["name",150],["label",90],["headline",150],["location",200]])if(typeof b[k]!=="string"||b[k].length>max||(["name","label"].includes(k)&&!b[k].trim()))invalid("Champ invalide : "+k);
 return Object.fromEntries(["name","label","headline","location"].map(k=>[k,b[k].trim()]));
}

// Only links from already synchronized previews; never fetch or send.
export function alertQueue(mails,decisions={}){
 const byId=new Map();
 for(const mail of mails.map(agentMailView).filter(m=>m.category==="Alerte d’offres").sort((a,b)=>String(b.received||"").localeCompare(String(a.received||"")))){
  for(const url of offerLinks(mail.preview)){
   const id=createHash("sha256").update(url).digest("hex");
   if(!byId.has(id))byId.set(id,{id,url,received:String(mail.received||""),provider:mail.provider||(mail.manual?"manuel":"outlook"),status:decisions[id]||"pending",occurrences:0});
   byId.get(id).occurrences++;
  }
 }
 return [...byId.values()].slice(0,500);
}
export function alertDecision(rows,decisions,b){
 if(!rows.some(r=>r.id===b?.id)||!["pending","qualified","ignored"].includes(b.status))invalid("Lien ou décision invalide.");
 const next=Object.fromEntries(rows.filter(r=>r.id!==b.id&&decisions[r.id]).map(r=>[r.id,decisions[r.id]]));
 if(b.status!=="pending")next[b.id]=b.status;
 return next;
}

const unknown="Non renseigné";
const day=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}/.test(v)&&Number.isFinite(Date.parse(v))?v.slice(0,10):"";
export function trackingReport(jobs,dossiers,versions,filters={}){
 const ds=new Map(dossiers.map(d=>[d.jobId,d])),vs=new Map(versions.map(v=>[v.id,v]));
 const full=jobs.map(j=>{
  const d=ds.get(j.id),v=vs.get(d?.approvedVersionId||j.cvVersion),applied=day(j.appliedAt),interview=day(j.interview);
  const channel=d?.proof?.channel||j.applicationChannel||unknown;
  return {id:j.id,title:j.title||"",company:j.company||unknown,category:j.category||unknown,status:j.status||unknown,date:applied,interview,channel,profile:d?.profileId||v?.profile_id||unknown,version:d?.approvedVersionId||j.cvVersion||unknown,reason:j.outcomeReason||"",submitted:!!applied,interviewReached:!!interview||["Entretien","Offre reçue"].includes(j.status),offer:j.status==="Offre reçue"};
 });
 const fields=["category","company","status","channel","profile","version"],options=Object.fromEntries(fields.map(k=>[k,[...new Set(full.map(r=>r[k]))].sort()]));
 const rows=full.filter(r=>fields.every(k=>!filters[k]||r[k]===filters[k])&&(!filters.from||r.date&&r.date>=filters.from)&&(!filters.to||r.date&&r.date<=filters.to)).sort((a,b)=>b.date.localeCompare(a.date)||a.company.localeCompare(b.company));
 const stats=selected=>{
  const sent=selected.filter(r=>r.submitted),interviews=sent.filter(r=>r.interviewReached).length,offers=sent.filter(r=>r.offer).length;
  const delays=sent.filter(r=>r.interview&&r.interview>=r.date).map(r=>(Date.parse(r.interview)-Date.parse(r.date))/86400000).sort((a,b)=>a-b);
  const n=delays.length,rate=k=>sent.length?Math.round(k/sent.length*100):null;
  return {total:selected.length,submitted:sent.length,interviews,offers,interviewRate:rate(interviews),offerRate:rate(offers),delaySample:n,medianDays:n?(delays[Math.floor((n-1)/2)]+delays[Math.floor(n/2)])/2:null,smallSample:sent.length<10};
 };
 const group=k=>Object.entries(Object.groupBy(rows,r=>r[k]||unknown)).map(([label,rs])=>({label,...stats(rs)}));
 const reasons=Object.entries(Object.groupBy(rows.filter(r=>r.reason&&r.status==="Refus"),r=>r.reason)).map(([label,rs])=>({label,count:rs.length}));
 return {rows,options,totals:stats(rows),byChannel:group("channel"),byProfile:group("profile"),byMonth:Object.entries(Object.groupBy(rows.filter(r=>r.date),r=>r.date.slice(0,7))).sort().map(([label,rs])=>({label,...stats(rs)})),reasons,notes:"Indicateurs déclaratifs : seules les dates d’envoi renseignées comptent ; stade actuel et dates d’entretien, pas historique exhaustif. Un petit échantillon (< 10) ne permet pas de généraliser."};
}
export {trackingCsv} from "../public/tracking-export.mjs";

// Synthetic workload: no model, disk write, real CV, external service or network.
export function localBenchmark(){
 let state={state:"idle"},controller=null;
 const status=()=>({...state});
 function start(b){
  if(b?.confirm!==true)invalid("Confirme le benchmark local.");
  if(controller)invalid("Benchmark déjà actif.",409);
  const count=b.count??800;if(!Number.isInteger(count)||count<100||count>4000)invalid("100 à 4000 analyses synthétiques.");
  const c=new AbortController();controller=c;
  state={state:"running",count,completed:0};
  void (async()=>{
   const started=performance.now(),baseline=process.memoryUsage().rss;let peak=baseline,completed=0;
   try{
    for(let i=0;i<count&&!c.signal.aborted;){
     await yieldLoop();
     if(c.signal.aborted)break;
     for(let step=0;step<20&&i<count;step++,i++){
      analyze({title:"Exercice fictif "+(i%31),skills:"SQL, Python, Docker, tests",description:"Exemple synthétique sans offre réelle "+i},"Exercice synthétique : SQL, tests");completed++;
     }
     peak=Math.max(peak,process.memoryUsage().rss);state={...state,completed};
    }
    const elapsedMs=Math.round(performance.now()-started);
    state={state:c.signal.aborted?"cancelled":"done",count,completed,elapsedMs,msPerAnalysis:completed?Math.round(elapsedMs/completed*1000)/1000:null,peakRssMiB:Math.round(peak/1048576),extraRssMiB:Math.round((peak-baseline)/1048576)};
   }catch{state={state:"failed",completed,count};}finally{controller=null;}
  })();
  return status();
 }
 function stop(){if(controller)controller.abort();return status();}
 return {status,start,stop};
}
export function benchmarkPreset(h,b){
 if(b?.state!=="done"||!b.completed)return h.recommended;
 const choices=["ultra-light","light","balanced","powerful"];
 const i=choices.indexOf(h.recommended);
 return choices[Math.max(0,i-(b.msPerAnalysis>5||b.extraRssMiB>128?1:0))]||h.recommended;
}
