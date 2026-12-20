import {randomUUID,createHash} from "node:crypto";
import {analyze,recommend,makeCV,CATEGORIES} from "../public/core.mjs";
import {scoreCertifications} from "./certifications.mjs";
const at=()=>new Date().toISOString();
const fail=(msg,status=400)=>{throw Object.assign(Error(msg),{status});};
const clip=(v,n)=>String(v??"").trim().slice(0,n);
const eligible=j=>["À étudier","À reprendre","À préparer"].includes(j.status);
export const AGENTS=[
 {id:"hunter",name:"Job Hunter",description:"Lance une recherche multisource enregistrée et importe les nouvelles offres.",external:true},
 {id:"analyst",name:"Job Analyst",description:"Compare les CV et classe les offres encore à traiter.",external:false},
 {id:"cv",name:"CV Optimizer",description:"Prépare des brouillons de CV indépendants à vérifier.",external:false},
 {id:"mail",name:"Mail Analyst",description:"Classe les messages synchronisés, rapproche les réponses et détecte les liens d’offres sans envoyer de mail.",external:false},
 {id:"skills",name:"Skills & Certifications",description:"Repère les compétences non retrouvées et les formations pertinentes.",external:false},
 {id:"performance",name:"Performance Analyst",description:"Mesure le suivi enregistré et suggère des actions.",external:false},
 {id:"daily",name:"Orchestrateur",description:"Exécute le classement, les brouillons, les compétences et l'analyse de suivi.",external:false}
];
const bounded=(v,d,min,max)=>Math.max(min,Math.min(max,Number.isFinite(Number(v))?Math.trunc(Number(v)):d));
export function agentSettings(value={}){
 return {auto:value.auto===true,intervalHours:bounded(value.intervalHours,24,6,168),maxDrafts:bounded(value.maxDrafts,5,1,10),minScore:bounded(value.minScore,40,20,100),targetCoverage:bounded(value.targetCoverage,90,0,100),cloudReview:value.cloudReview===true,cloudDailyLimit:bounded(value.cloudDailyLimit,1,1,3)};
}
export function fingerprint(job,profile){
 return createHash("sha256").update(JSON.stringify(["jobpilot-draft-v1",job.id,job.title,job.company,job.description,job.skills,job.category,job.experience,job.availability,job.hint,profile.id,profile.cv])).digest("hex");
}
export function rankCandidates(jobs,profiles){
 const available=profiles.filter(p=>String(p.cv||"").trim());
 return jobs.filter(eligible).map(job=>{
  const best=available.map(profile=>({profile,analysis:analyze(job,profile.cv)})).sort((a,b)=>b.analysis.index-a.analysis.index||b.analysis.matched.length-a.analysis.matched.length||Number(b.profile.family===job.category)-Number(a.profile.family===job.category))[0];
  return best?{job,...best}:null;
 }).filter(Boolean).sort((a,b)=>b.analysis.index-a.analysis.index||b.analysis.matched.length-a.analysis.matched.length||Number(a.analysis.limited)-Number(b.analysis.limited)||a.job.title.localeCompare(b.job.title,"fr"));
}
const rankedSummary=row=>({jobId:row.job.id,title:row.job.title,company:row.job.company,category:row.job.category,location:row.job.location,profileId:row.profile.id,profileLabel:row.profile.label,index:row.analysis.index,coverage:row.analysis.coverage,matched:row.analysis.matched,gaps:row.analysis.gaps,limited:row.analysis.limited});
export function performanceReport(jobs,today=new Date().toLocaleDateString("en-CA")){
 const sent=j=>!!j.appliedAt||["Candidature envoyée","Réponse reçue","Entretien","Offre reçue"].includes(j.status);
 const response=j=>sent(j)&&["Réponse reçue","Entretien","Offre reçue","Refus"].includes(j.status);
 const summarize=list=>{const applied=list.filter(sent).length,responded=list.filter(response).length;return {jobs:list.length,applied,responded,interviews:list.filter(j=>j.status==="Entretien").length,offers:list.filter(j=>j.status==="Offre reçue").length,responseRate:applied?Math.round(responded/applied*100):null};};
 const total=summarize(jobs),due=jobs.filter(j=>sent(j)&&j.nextAction&&j.nextAction<=today&&!["Refus","Archivée","Offre reçue"].includes(j.status)).length;
 const suggestions=[];
 if(!total.applied)suggestions.push("Enregistre les dépôts effectivement réalisés pour mesurer tes résultats.");
 if(due)suggestions.push(due+" relance(s) arrivée(s) à échéance : vérifie les échanges avant de relancer.");
 if(total.applied>=10&&total.responded===0)suggestions.push("Compare les annonces ciblées, les CV envoyés et les canaux utilisés. Aucun motif de refus ne peut être déduit de ces seuls chiffres.");
 if(jobs.some(j=>eligible(j)&&!j.description))suggestions.push("Complète les descriptifs manquants avant de préparer les candidatures prioritaires.");
 return {...total,due,byFamily:CATEGORIES.map(category=>({category,...summarize(jobs.filter(j=>j.category===category))})),suggestions,method:"Statuts actuellement enregistrés ; les réponses passées non enregistrées ne sont pas comptées. Le taux est descriptif, non causal."};
}

export function agentEngine(db,{get,set,allJobs,jobById,profiles,certifications,hunt,saveVersion,inference=null,mailReport=()=>({messages:0,relevant:0,unlinked:0,alertLinks:0}),aiAvailable=()=>false,aiRewrite=async()=>{throw Error("IA indisponible.");}}){
 db.exec(`CREATE TABLE IF NOT EXISTS agent_runs(id TEXT PRIMARY KEY,kind TEXT NOT NULL,trigger TEXT NOT NULL,status TEXT NOT NULL,started TEXT NOT NULL,finished TEXT,result TEXT,error TEXT);
 CREATE TABLE IF NOT EXISTS agent_drafts(id TEXT PRIMARY KEY,job_id TEXT NOT NULL,profile_id TEXT NOT NULL,fingerprint TEXT UNIQUE NOT NULL,status TEXT NOT NULL,created TEXT NOT NULL,payload TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS agent_drafts_status ON agent_drafts(status,created);
 CREATE TABLE IF NOT EXISTS agent_cloud_calls(id TEXT PRIMARY KEY,day TEXT NOT NULL,draft_id TEXT NOT NULL,status TEXT NOT NULL,created TEXT NOT NULL,UNIQUE(day,draft_id));`);
 // A process restart cannot resume an in-flight HTTP call. Mark the audit trail.
 db.prepare("UPDATE agent_runs SET status='interrompu',finished=?,error='Serveur arrêté avant la fin.' WHERE status='en cours'").run(at());
 let running=null;
 const settings=()=>agentSettings(get("agentSettings",{}));
 const configure=b=>{const previous=settings(),cfg=agentSettings({...previous,...b});if(cfg.cloudReview){if(inference&&inference.settings().mode!=="rules")fail("Le mode local/hybride interdit les reformulations cloud automatiques.");if(!aiAvailable())fail("Configure OpenAI avant d'autoriser les reformulations automatiques.");if((!previous.cloudReview||cfg.cloudDailyLimit>previous.cloudDailyLimit)&&b.cloudConsent!==true)fail("Consentement explicite et plafond quotidien requis pour OpenAI.");}set("agentSettings",cfg);return cfg;};
 const due=(time=Date.now())=>{const last=get("agentLastDaily");return settings().auto&&(!last||time-Date.parse(last)>=settings().intervalHours*3600000);};
 function draftById(id){if(typeof id!=="string")fail("Identifiant de brouillon invalide.");const row=db.prepare("SELECT * FROM agent_drafts WHERE id=?").get(id);if(!row)fail("Brouillon introuvable.",404);return {...JSON.parse(row.payload),id:row.id,status:row.status,created:row.created,fingerprint:row.fingerprint};}
 function stale(d){try{const job=jobById(d.jobId),profile=profiles.requireProfile(d.profileId);return !job||fingerprint(job,profile)!==d.fingerprint;}catch{return true;}}
 function draftDetail(id){const d=draftById(id);return {...d,stale:stale(d)};}
 function draftSummary(row){const d=JSON.parse(row.payload);return {id:row.id,jobId:d.jobId,profileId:d.profileId,profileLabel:d.profileLabel,title:d.title,company:d.company,index:d.index,created:row.created,status:row.status,versionId:d.versionId||null,hasAI:Boolean(d.aiProposal)};}
 function listDrafts(){return db.prepare("SELECT * FROM agent_drafts ORDER BY CASE status WHEN 'à vérifier' THEN 0 ELSE 1 END, created DESC LIMIT 150").all().map(draftSummary);}
 function rank(){const target=settings().targetCoverage;return rankCandidates(allJobs(),profiles.all()).sort((a,b)=>Number(!b.analysis.limited&&b.analysis.wanted.length>0&&b.analysis.coverage>=target)-Number(!a.analysis.limited&&a.analysis.wanted.length>0&&a.analysis.coverage>=target));}
 function analysisResult(rows){return {considered:allJobs().filter(eligible).length,ranked:rows.length,targetCoverage:settings().targetCoverage,atTarget:rows.filter(r=>!r.analysis.limited&&r.analysis.wanted.length&&r.analysis.coverage>=settings().targetCoverage).length,shortlist:rows.slice(0,40).map(rankedSummary)};}
 function prepare(rows,runId,plan=null){
  const cfg=settings(),pending=db.prepare("SELECT COUNT(*) AS n FROM agent_drafts WHERE status='à vérifier'").get().n;
  const cap=Math.min(cfg.maxDrafts,plan?.draftLimit??cfg.maxDrafts,Math.max(0,100-pending)),created=[];let skipped=0,tooLong=0;
  for(const row of rows){
   if(created.length>=cap)break;
   if(row.analysis.index<cfg.minScore||!row.analysis.matched.length){skipped++;continue;}
   const sign=fingerprint(row.job,row.profile);
   if(db.prepare("SELECT id FROM agent_drafts WHERE fingerprint=?").get(sign)){skipped++;continue;}
   const text=makeCV(row.job,row.profile.cv);if(text.length>60000){tooLong++;continue;}
   const details=recommend(row.job,row.profile.cv),id=randomUUID(),d={...rankedSummary(row),runId,text,evidence:details.evidence,advice:details.advice,engine:"Règles locales JobPilot",label:"CV "+row.job.company+" — "+row.job.title};
   db.prepare("INSERT INTO agent_drafts VALUES(?,?,?,?,?,?,?)").run(id,row.job.id,row.profile.id,sign,"à vérifier",at(),JSON.stringify(d));created.push(id);
  }
  return {created:created.length,ids:created,skipped,tooLong,pending:pending+created.length,limit:cap,method:"Les compétences non retrouvées ne sont pas ajoutées ; aucun CV source ni statut n'est modifié."};
 }
 function skillReport(){const r=scoreCertifications(certifications.all(),allJobs(),profiles.active());return {total:r.total,described:r.described,profileLabel:r.profileLabel,hasCv:r.hasCv,skills:r.skills.slice(0,25),certifications:r.certifications.slice(0,10).map(c=>({id:c.id,name:c.name,directCount:c.directCount,relatedCount:c.relatedCount,gapCount:c.gapCount,status:c.status}))};}
 const today=()=>new Date().toLocaleDateString("en-CA");
 function cloudStatus(){const day=today(),used=db.prepare("SELECT COUNT(*) AS n FROM agent_cloud_calls WHERE day=?").get(day).n;return {day,used,limit:settings().cloudDailyLimit,enabled:settings().cloudReview,available:aiAvailable()};}
 async function improveWithCloud(){
  const result={attempted:0,improved:0,failed:0,enabled:settings().cloudReview};
  if(!settings().cloudReview||!aiAvailable()||(inference&&inference.settings().mode!=="rules"))return result;
  const rows=db.prepare("SELECT id FROM agent_drafts WHERE status='à vérifier' ORDER BY created DESC LIMIT 100").all();
  for(const row of rows){
   const budget=cloudStatus();if(!budget.enabled||!budget.available||budget.used>=budget.limit)break;
   const d=draftDetail(row.id);if(d.aiProposal||d.stale||db.prepare("SELECT id FROM agent_cloud_calls WHERE day=? AND draft_id=?").get(budget.day,d.id))continue;
   const job=jobById(d.jobId),profile=profiles.requireProfile(d.profileId),callId=randomUUID();
   db.prepare("INSERT INTO agent_cloud_calls VALUES(?,?,?,?,?)").run(callId,budget.day,d.id,"tenté",at());result.attempted++;
   try{
    const text=await aiRewrite(job,profile);
    if(typeof text!=="string"||!text.trim()||text.length>60000)throw Error("Proposition IA invalide.");
    const current=draftDetail(d.id);
    if(current.status==="à vérifier"&&!current.stale){db.prepare("UPDATE agent_drafts SET payload=? WHERE id=?").run(JSON.stringify({...current,aiProposal:text.trim(),aiProvider:"OpenAI",aiCreatedAt:at()}),d.id);result.improved++;}
    db.prepare("UPDATE agent_cloud_calls SET status='terminé' WHERE id=?").run(callId);
   }catch{db.prepare("UPDATE agent_cloud_calls SET status='échec' WHERE id=?").run(callId);result.failed++;break;}
  }
  return result;
 }
 async function improveLocally(){
  const result={attempted:0,improved:0,failed:0,enabled:!!inference&&inference.settings().mode!=="rules"};
  if(!result.enabled)return result;
  for(const row of db.prepare("SELECT id FROM agent_drafts WHERE status='à vérifier' ORDER BY created DESC LIMIT 100").all()){
   const d=draftDetail(row.id);if(d.aiProposal||d.stale)continue;
   if(result.attempted>=inference.settings().localLimit)break;
   try{result.attempted++;const r=await inference.refine(jobById(d.jobId),profiles.requireProfile(d.profileId));const current=draftDetail(d.id);
    if(current.status==="à vérifier"&&!current.stale){db.prepare("UPDATE agent_drafts SET payload=? WHERE id=?").run(JSON.stringify({...current,aiProposal:r.text,aiProvider:r.provider,aiCreatedAt:at()}),d.id);result.improved++;}
   }catch{result.failed++;break;}
  }
  return result;
 }
 function latest(kinds){
  const rows=db.prepare("SELECT * FROM agent_runs WHERE status='terminé' ORDER BY finished DESC,rowid DESC LIMIT 200").all();
  const row=rows.find(x=>kinds.includes(x.kind));return row?{id:row.id,kind:row.kind,finished:row.finished,result:JSON.parse(row.result)}:null;
 }
 function status(){
  const logs=db.prepare("SELECT id,kind,trigger,status,started,finished,error FROM agent_runs ORDER BY started DESC,rowid DESC LIMIT 40").all();
  const latestRank=latest(["analyst","daily"]),lastSkills=latest(["skills","daily"]),lastPerformance=latest(["performance","daily"]),lastMail=latest(["mail","daily"]);
  const count=db.prepare("SELECT COUNT(*) AS n FROM agent_drafts WHERE status='à vérifier'").get().n;
  return {agents:AGENTS,settings:settings(),cloud:cloudStatus(),inference:inference?.status(),running,lastDaily:get("agentLastDaily"),logs,pending:count,drafts:listDrafts(),mail:lastMail?(lastMail.kind==="daily"?lastMail.result.mail:lastMail.result):null,ranking:latestRank?{date:latestRank.finished,...(latestRank.kind==="daily"?latestRank.result.analysis:latestRank.result)}:null,skills:lastSkills?{date:lastSkills.finished,...(lastSkills.kind==="daily"?lastSkills.result.skills:lastSkills.result)}:null,performance:lastPerformance?{date:lastPerformance.finished,...(lastPerformance.kind==="daily"?lastPerformance.result.performance:lastPerformance.result)}:null};
 }
 async function run(kind,input={},trigger="manuel"){
  if(!AGENTS.some(a=>a.id===kind))fail("Agent inconnu.");
  if(running)fail("Un agent est déjà en cours d'exécution.",409);
  const id=randomUUID();running={id,kind,started:at()};db.prepare("INSERT INTO agent_runs(id,kind,trigger,status,started) VALUES(?,?,?,?,?)").run(id,kind,trigger,"en cours",running.started);
  if(kind==="daily")set("agentLastDaily",running.started);
  try{
   let result;
   if(kind==="hunter"){if(typeof input.presetId!=="string"||!input.presetId)fail("Sélectionne une recherche enregistrée.");const r=await hunt(input.presetId);result={presetId:input.presetId,found:r.results.length,added:r.stats?.added||0,duplicates:r.stats?.duplicates||0,invalid:r.stats?.invalid||0};}
   else if(kind==="analyst")result=analysisResult(rank());
   else if(kind==="cv")result={...prepare(rank(),id),local:await improveLocally(),cloud:await improveWithCloud()};
   else if(kind==="mail")result=mailReport();
   else if(kind==="skills")result=skillReport();
   else if(kind==="performance")result=performanceReport(allJobs());
   else {const rows=rank(),performance=performanceReport(allJobs()),plan=await inference?.supervise(rows,performance,settings())||null;
    const planned=plan?.focus?[...rows].sort((a,b)=>Number(!b.analysis.limited&&b.analysis.coverage>=settings().targetCoverage)-Number(!a.analysis.limited&&a.analysis.coverage>=settings().targetCoverage)||Number(b.job.category===plan.focus)-Number(a.job.category===plan.focus)):rows;
    result={analysis:analysisResult(rows),drafts:prepare(planned,id,plan),skills:skillReport(),performance,mail:mailReport(),plan,local:await improveLocally(),cloud:await improveWithCloud()};}
   db.prepare("UPDATE agent_runs SET status='terminé',finished=?,result=? WHERE id=?").run(at(),JSON.stringify(result),id);
   return {id,kind,status:"terminé",result};
  }catch(e){const error=clip(e.message||"Erreur agent",250);db.prepare("UPDATE agent_runs SET status='échec',finished=?,error=? WHERE id=?").run(at(),error,id);throw Object.assign(Error(error),{status:e.status||500});}
  finally{running=null;db.exec("DELETE FROM agent_runs WHERE id NOT IN (SELECT id FROM agent_runs ORDER BY started DESC LIMIT 250)");}
 }
 function approve(id,b){
  if(b.confirm!==true)fail("Valide explicitement le brouillon avant de l'enregistrer.");
  const d=draftDetail(id);if(d.status!=="à vérifier")fail("Ce brouillon a déjà été traité.",409);
  if(d.stale&&b.acknowledgeStale!==true)fail("Le CV source ou l'offre a changé : relecture explicite nécessaire.",409);
  const text=typeof b.text==="string"?b.text.trim():"";if(!text||text.length>60000)fail("Le CV doit contenir 1 à 60 000 caractères.");
  const job=jobById(d.jobId);if(!job)fail("Offre introuvable.",404);
  db.exec("BEGIN");try{const versionId=saveVersion(d,text);db.prepare("UPDATE agent_drafts SET status='validé',payload=? WHERE id=?").run(JSON.stringify({...d,text,versionId,approvedAt:at()}),id);db.exec("COMMIT");return {versionId};}catch(e){db.exec("ROLLBACK");throw e;}
 }
 function dismiss(id){const d=draftById(id);if(d.status!=="à vérifier")fail("Ce brouillon a déjà été traité.",409);db.prepare("UPDATE agent_drafts SET status='écarté' WHERE id=?").run(id);return {ok:true};}
 return {settings,configure,due,busy:()=>!!running,run,status,draftDetail,approve,dismiss,listDrafts,backup:()=>({runs:db.prepare("SELECT * FROM agent_runs").all(),drafts:db.prepare("SELECT * FROM agent_drafts").all(),cloudCalls:db.prepare("SELECT * FROM agent_cloud_calls").all(),settings:settings(),lastDaily:get("agentLastDaily")})};
}
