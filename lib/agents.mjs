import {CLOSED_AVAILABILITY} from "./offer-health.mjs";
import {randomUUID,createHash} from "node:crypto";
import {analyze,recommend,makeCV,CATEGORIES} from "../public/core.mjs";
import {candidateSkillEvidence} from "./candidate-profile.mjs";
import {agentContext,agentInput,CONTRACTS} from "./agent-contracts.mjs";
import {Stopped} from "./agent-runtime.mjs";
import {currentRun} from "./run-context.mjs";
import {scoreCertifications} from "./certifications.mjs";
const at=()=>new Date().toISOString();
const fail=(msg,status=400)=>{throw Object.assign(Error(msg),{status});};
const clip=(v,n)=>String(v??"").trim().slice(0,n);
const eligible=j=>["À étudier","À reprendre","À préparer"].includes(j.status)&&!CLOSED_AVAILABILITY.includes(j.availability);
export const AGENTS=[
 {id:"watcher",name:"Guetteur",description:"Analyse les publications publiques importées et signale les pistes à vérifier.",external:false},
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
// Changer ce numéro quand le texte produit change : sinon un ancien brouillon passe pour déjà fait.
export function fingerprint(job,profile){
 return createHash("sha256").update(JSON.stringify(["jobpilot-draft-v2",job.id,job.title,job.company,job.description,job.skills,job.category,job.experience,job.availability,job.hint,profile.id,profile.cv,...(profile.version>1?[profile.version]:[])])).digest("hex");
}
// Toute modification d'une offre change sa marque : elle est alors relue avant d'être publiée ou de donner un brouillon.
const mark=job=>createHash("sha256").update(JSON.stringify(job)).digest("base64");
const byIndex=(a,b)=>b.analysis.index-a.analysis.index||b.analysis.matched.length-a.analysis.matched.length||Number(a.analysis.limited)-Number(b.analysis.limited)||a.job.title.localeCompare(b.job.title,"fr");
export function rankCandidates(jobs,profiles){
 const available=profiles.filter(p=>String(p.cv||"").trim()||p.candidate?.skills.some(s=>s.level>0));
 return jobs.filter(eligible).map(job=>{
  const best=available.map(profile=>({profile,analysis:candidateSkillEvidence(profile,job)})).filter(r=>r.analysis.criteria.pass).sort((a,b)=>b.analysis.profileCoverage-a.analysis.profileCoverage||b.analysis.index-a.analysis.index||b.analysis.matched.length-a.analysis.matched.length||Number(b.profile.family===job.category)-Number(a.profile.family===job.category))[0];
  return best?{job,...best}:null;
 }).filter(Boolean).sort(byIndex);
}
const rankedSummary=row=>({jobId:row.job.id,title:row.job.title,company:row.job.company,category:row.job.category,location:row.job.location,profileId:row.profile.id,profileLabel:row.profile.label,index:row.analysis.index,coverage:row.analysis.coverage,profileCoverage:row.analysis.profileCoverage,declaredMatches:row.analysis.declaredMatches,skillEvidence:row.analysis.skillEvidence,criteria:row.analysis.criteria,profileVersion:row.analysis.profileVersion,matched:row.analysis.matched,gaps:row.analysis.gaps,limited:row.analysis.limited});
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

/** Un cycle qui finit n'a pas forcément tout fait : sources manquantes, ou modèle qui n'a pas répondu. */
export function outcomeOf(kind,result={}){
 if(result.outcome)return result.outcome;
 if(result.sources?.some?.(s=>!["ok"].includes(s.state)))return "partial";
 for(const ai of [result.local,result.cloud])if(ai?.enabled&&ai.failed)return ai.improved?"partial":"degraded";
 return "complete";
}
export function agentEngine(db,{get,set,allJobs,jobById,profiles,certifications,hunt,saveVersion,inference=null,activity=null,onHandoffs=()=>0,scanPublications=()=>({processed:0}),mailReport=()=>({messages:0,relevant:0,unlinked:0,alertLinks:0}),aiAvailable=()=>false,aiRewrite=async()=>{throw Error("IA indisponible.");},cycles={},refused=()=>false}){
 db.exec(`CREATE TABLE IF NOT EXISTS agent_runs(id TEXT PRIMARY KEY,kind TEXT NOT NULL,trigger TEXT NOT NULL,status TEXT NOT NULL,started TEXT NOT NULL,finished TEXT,result TEXT,error TEXT);
 CREATE TABLE IF NOT EXISTS agent_drafts(id TEXT PRIMARY KEY,job_id TEXT NOT NULL,profile_id TEXT NOT NULL,fingerprint TEXT UNIQUE NOT NULL,status TEXT NOT NULL,created TEXT NOT NULL,payload TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS agent_drafts_status ON agent_drafts(status,created);
 CREATE TABLE IF NOT EXISTS agent_cloud_calls(id TEXT PRIMARY KEY,day TEXT NOT NULL,draft_id TEXT NOT NULL,status TEXT NOT NULL,created TEXT NOT NULL,UNIQUE(day,draft_id));`);
 // Chaque cycle appartient à un profil : les autres ne voient ni son résultat, ni son journal. Le propriétaire des
 // cycles antérieurs est repris du journal d'activité ; à défaut, ils restent en base sans être montrés.
 if(!db.prepare("PRAGMA table_info(agent_runs)").all().some(c=>c.name==="profile_id")){
  db.exec("ALTER TABLE agent_runs ADD COLUMN profile_id TEXT");
  if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='career_activity'").get())db.exec("UPDATE agent_runs SET profile_id=(SELECT a.profile_id FROM career_activity a WHERE a.run_id=agent_runs.id AND a.profile_id IS NOT NULL LIMIT 1) WHERE profile_id IS NULL");
 }
 if(!db.prepare("PRAGMA table_info(agent_runs)").all().some(c=>c.name==="task_id"))db.exec("ALTER TABLE agent_runs ADD COLUMN task_id TEXT; CREATE INDEX IF NOT EXISTS agent_runs_task ON agent_runs(task_id)");
 const owner=()=>profiles.active().id;
 // A process restart cannot resume an in-flight HTTP call. Mark the audit trail.
 const interrupted=db.prepare("SELECT id,kind FROM agent_runs WHERE status='en cours'").all();
 db.prepare("UPDATE agent_runs SET status='interrompu',finished=?,error='Serveur arrêté avant la fin.' WHERE status='en cours'").run(at());
 for(const r of interrupted)activity?.emit("agent.interrupted",{actor:r.kind,runId:r.id,entityKind:"run",entityId:r.id,dedup:r.id});
 function journalMutation(fn){db.exec("SAVEPOINT agent_journal");try{const result=fn();db.exec("RELEASE agent_journal");return result;}catch(e){db.exec("ROLLBACK TO agent_journal; RELEASE agent_journal");throw e;}}
 // Cycles en cours, par agent : deux agents différents peuvent travailler ensemble, jamais deux fois le même.
 const running=new Map();
 const roster=[...AGENTS,...Object.entries(cycles).map(([id,c])=>({id,name:c.name,description:c.mission,external:false}))];
 const settings=()=>agentSettings(get("agentSettings",{}));
 const configure=b=>{const previous=settings(),cfg=agentSettings({...previous,...b});if(cfg.cloudReview){if(inference&&inference.settings().mode!=="rules")fail("Le mode local/hybride interdit les reformulations cloud automatiques.");if(!aiAvailable())fail("Configure OpenAI avant d'autoriser les reformulations automatiques.");if((!previous.cloudReview||cfg.cloudDailyLimit>previous.cloudDailyLimit)&&b.cloudConsent!==true)fail("Consentement explicite et plafond quotidien requis pour OpenAI.");}set("agentSettings",cfg);return cfg;};
 const due=(time=Date.now())=>{const last=get("agentLastDaily");return settings().auto&&(!last||time-Date.parse(last)>=settings().intervalHours*3600000);};
 function draftById(id,profileId=owner()){if(typeof id!=="string")fail("Identifiant de brouillon invalide.");const row=db.prepare("SELECT * FROM agent_drafts WHERE id=? AND profile_id=?").get(id,profileId);if(!row)fail("Brouillon introuvable dans ce profil.",404);return {...JSON.parse(row.payload),id:row.id,status:row.status,created:row.created,fingerprint:row.fingerprint};}
 // Offre archivée, refusée ou déjà traitée : un brouillon en attente n'a plus d'objet. Une fois validé, il reste un document.
 function closed(d){const job=jobById(d.jobId);return d.status==="à vérifier"&&(!job||!eligible(job));}
 function stale(d){try{const job=jobById(d.jobId),profile=profiles.requireProfile(d.profileId);return !job||closed(d)||fingerprint(job,profile)!==d.fingerprint;}catch{return true;}}
 function draftDetail(id,profileId=owner()){const d=draftById(id,profileId);return {...d,stale:stale(d),closed:closed(d)};}
 function draftSummary(row){const d=JSON.parse(row.payload);return {id:row.id,jobId:d.jobId,profileId:d.profileId,profileLabel:d.profileLabel,title:d.title,company:d.company,index:d.index,created:row.created,status:row.status,versionId:d.versionId||null,hasAI:Boolean(d.aiProposal)};}
 function listDrafts(profileId=owner()){return db.prepare("SELECT * FROM agent_drafts WHERE profile_id=? ORDER BY CASE status WHEN 'à vérifier' THEN 0 ELSE 1 END, created DESC LIMIT 150").all(profileId).map(draftSummary);}
 // Par lots de 250 : entre deux, le serveur répond. Sinon l'arrêt d'urgence attendrait la fin du classement, plusieurs
 // secondes avec 10 000 offres. Pendant ces pauses, une offre peut être archivée, corrigée, supprimée ou ajoutée : les
 // offres sont donc relues à la fin, celles qui ont changé sont analysées de nouveau, puis l'ordre, les compteurs et le
 // journal sont établis d'un seul trait, sur le même ensemble.
 async function rank(runId){
  const who=[profiles.active()],seen=new Map();
  const read=jobs=>{for(const job of jobs)seen.set(job.id,{mark:mark(job),row:rankCandidates([job],who)[0]??null});};
  for(let round=0;;round++){
   const jobs=allJobs(),changed=jobs.filter(job=>seen.get(job.id)?.mark!==mark(job));
   // Un import continu ne doit pas empêcher de conclure : au quatrième passage, le reste est lu d'une traite.
   if(changed.length<=250||round>=3){read(changed);return conclude(jobs,seen,runId);}
   for(let i=0;i<changed.length;i+=250){if(i){await new Promise(setImmediate);currentRun()?.check();}read(changed.slice(i,i+250));}
   await new Promise(setImmediate);currentRun()?.check();
  }
 }
 const reached=(row,target)=>!row.analysis.limited&&row.analysis.wanted.length>0&&row.analysis.coverage>=target;
 function conclude(jobs,seen,runId){
  const target=settings().targetCoverage;
  const rows=jobs.map(job=>seen.get(job.id).row).filter(Boolean).sort((a,b)=>Number(reached(b,target))-Number(reached(a,target))||byIndex(a,b));
  // Un événement par offre classée ; aucun texte de CV dans le journal. Une seule transaction : une par offre attendrait
  // le disque à chaque écriture chiffrée, plusieurs laisseraient un compteur partiel après un arrêt.
  // Une offre inchangée ne se redit qu'une fois par jour : l'équipe repasse souvent, le journal ne doit pas gonfler pour rien.
  const day=new Date().toLocaleDateString("en-CA");
  journalMutation(()=>{for(const r of rows){
   const meta={actor:"analyst",runId,profileId:r.profile.id,entityKind:"job",entityId:r.job.id,dedup:day+":"+r.profile.version+":"+mark(r.job)};
   activity?.emit("offer.analyzed",meta);if(r.profile.cv.trim())activity?.emit("cv.analysis.completed",meta);
  }});
  return {rows,analysis:{considered:jobs.filter(eligible).length,ranked:rows.length,targetCoverage:target,atTarget:rows.filter(r=>reached(r,target)).length,shortlist:rows.slice(0,40).map(rankedSummary)}};
 }
 /** L'offre au moment d'écrire : null si elle n'est plus à traiter, analysée de nouveau si elle a changé. */
 function current(row){
  const job=jobById(row.job.id);if(!job||!eligible(job))return null;
  return mark(job)===mark(row.job)?row:rankCandidates([job],[row.profile])[0]??null;
 }
 function prepare(rows,runId,plan=null){
  const cfg=settings(),pending=db.prepare("SELECT COUNT(*) AS n FROM agent_drafts WHERE status='à vérifier' AND profile_id=?").get(owner()).n;
  const cap=Math.min(cfg.maxDrafts,plan?.draftLimit??cfg.maxDrafts,Math.max(0,100-pending)),created=[];let skipped=0,tooLong=0;
  const fits=row=>row.profile.cv.trim()&&row.analysis.index>=cfg.minScore&&row.analysis.matched.length;
  for(const ranked of rows){
   if(created.length>=cap)break;
   const row=fits(ranked)?current(ranked):null;
   if(!row||!fits(row)||refused(row.job)){skipped++;continue;}
   const sign=fingerprint(row.job,row.profile);
   if(db.prepare("SELECT id FROM agent_drafts WHERE fingerprint=?").get(sign)){skipped++;continue;}
   const text=makeCV(row.job,row.profile.cv);if(text.length>60000){tooLong++;continue;}
   const details=recommend(row.job,row.profile.cv),id=randomUUID(),d={...rankedSummary(row),runId,text,evidence:details.evidence,advice:details.advice,engine:"Règles locales JobPilot",label:"CV "+row.job.company+" — "+row.job.title};
   db.exec("SAVEPOINT draft_create");try{
    db.prepare("INSERT INTO agent_drafts VALUES(?,?,?,?,?,?,?)").run(id,row.job.id,row.profile.id,sign,"à vérifier",at(),JSON.stringify(d));
    const meta={actor:"cv",runId,profileId:row.profile.id,entityKind:"draft",entityId:id,dedup:id};
    activity?.emit("cv.revision.completed",meta);activity?.emit("cv.review.requested",meta);db.exec("RELEASE draft_create");created.push(id);
   }catch(e){db.exec("ROLLBACK TO draft_create; RELEASE draft_create");throw e;}
  }
  return {created:created.length,ids:created,skipped,tooLong,pending:pending+created.length,limit:cap,method:"Les compétences non retrouvées ne sont pas ajoutées ; aucun CV source ni statut n'est modifié."};
 }
 function skillReport(){const r=scoreCertifications(certifications.all(profiles.active().id),allJobs(),profiles.active());return {total:r.total,described:r.described,profileLabel:r.profileLabel,hasCv:r.hasCv,hasProfileData:r.hasProfileData,skills:r.skills.slice(0,25),certifications:r.certifications.slice(0,10).map(c=>({id:c.id,name:c.name,directCount:c.directCount,relatedCount:c.relatedCount,gapCount:c.gapCount,status:c.status}))};}
 const today=()=>new Date().toLocaleDateString("en-CA");
 function cloudStatus(){const day=today(),used=db.prepare("SELECT COUNT(*) AS n FROM agent_cloud_calls WHERE day=?").get(day).n;return {day,used,limit:settings().cloudDailyLimit,enabled:settings().cloudReview,available:aiAvailable()};}
 async function improveWithCloud(){
  const result={attempted:0,improved:0,failed:0,enabled:settings().cloudReview};
  if(!settings().cloudReview||!aiAvailable()||(inference&&inference.settings().mode!=="rules"))return result;
  const rows=db.prepare("SELECT id FROM agent_drafts WHERE status='à vérifier' AND profile_id=? ORDER BY created DESC LIMIT 100").all(profiles.active().id);
  for(const row of rows){
   currentRun()?.check();const budget=cloudStatus();if(!budget.enabled||!budget.available||budget.used>=budget.limit)break;
   const d=draftDetail(row.id);if(d.aiProposal||d.stale||db.prepare("SELECT id FROM agent_cloud_calls WHERE day=? AND draft_id=?").get(budget.day,d.id))continue;
   const job=jobById(d.jobId),profile=profiles.requireProfile(d.profileId),callId=randomUUID();
   db.prepare("INSERT INTO agent_cloud_calls VALUES(?,?,?,?,?)").run(callId,budget.day,d.id,"tenté",at());result.attempted++;
   try{
    const text=await aiRewrite(job,profile);
    if(typeof text!=="string"||!text.trim()||text.length>60000)throw Error("Proposition IA invalide.");
    const current=draftDetail(d.id);
    if(current.status==="à vérifier"&&!current.stale){db.prepare("UPDATE agent_drafts SET payload=? WHERE id=?").run(JSON.stringify({...current,aiProposal:text.trim(),aiProvider:"OpenAI",aiCreatedAt:at()}),d.id);result.improved++;}
    db.prepare("UPDATE agent_cloud_calls SET status='terminé' WHERE id=?").run(callId);
   }catch(e){db.prepare("UPDATE agent_cloud_calls SET status='échec' WHERE id=?").run(callId);result.failed++;if(e instanceof Stopped&&e.code!=="suspended")throw e;break;}
  }
  return result;
 }
 async function improveLocally(){
  const result={attempted:0,improved:0,failed:0,enabled:!!inference&&inference.settings().mode!=="rules",reason:null};
  if(!result.enabled)return result;
  for(const row of db.prepare("SELECT id FROM agent_drafts WHERE status='à vérifier' AND profile_id=? ORDER BY created DESC LIMIT 100").all(profiles.active().id)){
   currentRun()?.check();const d=draftDetail(row.id);if(d.aiProposal||d.stale)continue;
   if(result.attempted>=(inference.forAgent?.("cv")??inference.settings()).localLimit)break;
   try{result.attempted++;const r=await inference.refine(jobById(d.jobId),profiles.requireProfile(d.profileId));const current=draftDetail(d.id);
    if(current.status==="à vérifier"&&!current.stale){db.prepare("UPDATE agent_drafts SET payload=? WHERE id=?").run(JSON.stringify({...current,aiProposal:r.text,aiProvider:r.provider,aiCreatedAt:at()}),d.id);result.improved++;}
   }catch(e){result.failed++;result.reason=clip(e.message,200);if(e instanceof Stopped)throw e;break;}
  }
  return result;
 }
 function latest(kinds){
  const rows=db.prepare("SELECT * FROM agent_runs WHERE status='terminé' AND profile_id=? ORDER BY finished DESC,rowid DESC LIMIT 200").all(owner());
  const row=rows.find(x=>kinds.includes(x.kind));return row?{id:row.id,kind:row.kind,finished:row.finished,result:JSON.parse(row.result)}:null;
 }
 function withRankingFreshness(run){
  const r=run.kind==="daily"?run.result.analysis:run.result;
  return {date:run.finished,...r,stale:r.shortlist.some(x=>{try{return x.profileVersion==null||(profiles.requireProfile(x.profileId).version??1)!==x.profileVersion;}catch{return true;}})};
 }
 function status(){
  const logs=db.prepare("SELECT id,kind,trigger,status,started,finished,error FROM agent_runs WHERE profile_id=? ORDER BY started DESC,rowid DESC LIMIT 40").all(owner());
  const latestRank=latest(["analyst","daily"]),lastSkills=latest(["skills","daily"]),lastPerformance=latest(["performance","daily"]),lastMail=latest(["mail","daily"]);
  const count=db.prepare("SELECT COUNT(*) AS n FROM agent_drafts WHERE status='à vérifier' AND profile_id=?").get(owner()).n;
  const mine=[...running.values()].filter(r=>r.profileId===owner());
  return {agents:roster.map(a=>({...a,capabilities:CONTRACTS[a.id]})),settings:settings(),cloud:cloudStatus(),inference:inference?.status(),running:mine[0]??null,runningAll:mine,busyElsewhere:running.size>mine.length,lastDaily:get("agentLastDaily"),logs,pending:count,drafts:listDrafts(),mail:lastMail?(lastMail.kind==="daily"?lastMail.result.mail:lastMail.result):null,ranking:latestRank?withRankingFreshness(latestRank):null,skills:lastSkills?{date:lastSkills.finished,...(lastSkills.kind==="daily"?lastSkills.result.skills:lastSkills.result)}:null,performance:lastPerformance?{date:lastPerformance.finished,...(lastPerformance.kind==="daily"?lastPerformance.result.performance:lastPerformance.result)}:null};
 }
 async function run(kind,input={},trigger="manuel"){
  if(!roster.some(a=>a.id===kind))fail("Agent inconnu.");
  input=agentInput(kind,input);
  if(running.has(kind))fail("Cet agent est déjà en cours d'exécution.",409);
  const id=randomUUID(),mine={id,kind,started:at(),profileId:profiles.active().id,profileVersion:profiles.active().version};running.set(kind,mine);
  const runEvent={actor:kind,profileId:mine.profileId,runId:id,entityKind:"run",entityId:id,dedup:id};
  try{
   journalMutation(()=>{db.prepare("INSERT INTO agent_runs(id,kind,trigger,status,started,profile_id,task_id) VALUES(?,?,?,?,?,?,?)").run(id,kind,trigger,"en cours",mine.started,mine.profileId,currentRun()?.taskId??null);if(kind==="daily"&&!input.team)set("agentLastDaily",mine.started);activity?.emit("agent.started",runEvent);});
   // The inbox consumes only typed notices, never commands or untrusted payloads.
   onHandoffs(mine.profileId,kind);
   const ctx=agentContext(kind,{scanPublications,hunt,rank:()=>rank(id),prepare:(rows,plan)=>prepare(rows,id,plan),refineLocal:improveLocally,refineCloud:improveWithCloud,mailReport,...cycles[kind]?.tools,coordinate:cycles.daily?.coordinate,skillsReport:skillReport,performance:()=>performanceReport(allJobs()),supervise:(rows,performance)=>inference?.supervise(rows,performance,settings())});
   let result;
   if(cycles[kind]?.run)result=await cycles[kind].run({ctx,runId:id,profile:profiles.active(),trigger});
   else if(kind==="daily"&&input.team)result=await ctx.call("coordinate");
   else if(kind==="watcher")result=await ctx.call("scanPublications",trigger);
   else if(kind==="hunter"){const r=await ctx.call("hunt",input.presetId,input.sources);result={presetId:input.presetId,...(r.sources?{sources:r.sources.map(({key,name,state,found,error,partialError,kind,resumeAt})=>({key,name,state,found:found??0,reason:error||partialError||null,kind:kind??null,resumeAt:resumeAt??null}))}:{}),found:r.results.length,added:r.stats?.added||0,duplicates:r.stats?.duplicates||0,invalid:r.stats?.invalid||0};}
   else if(kind==="analyst")result=(await ctx.call("rank")).analysis;
   else if(kind==="cv")result={...ctx.call("prepare",(await ctx.call("rank")).rows),local:await ctx.call("refineLocal"),cloud:await ctx.call("refineCloud")};
   else if(kind==="mail")result=ctx.call("mailReport");
   else if(kind==="skills")result=ctx.call("skillsReport");
   else if(kind==="performance")result=ctx.call("performance");
   else {const {rows,analysis}=await ctx.call("rank"),performance=ctx.call("performance"),plan=await ctx.call("supervise",rows,performance)||null;
    const planned=plan?.focus?[...rows].sort((a,b)=>Number(reached(b,analysis.targetCoverage))-Number(reached(a,analysis.targetCoverage))||Number(b.job.category===plan.focus)-Number(a.job.category===plan.focus)):rows;
    result={analysis,drafts:ctx.call("prepare",planned,plan),skills:ctx.call("skillsReport"),performance,mail:ctx.call("mailReport"),plan,local:await ctx.call("refineLocal"),cloud:await ctx.call("refineCloud")};}
   if(kind==="skills"||kind==="daily")activity?.emit("certification.recommended",{actor:"skills",runId:id,profileId:runEvent.profileId,entityKind:"run",entityId:id,dedup:id});
   // Dernière question avant d'écrire : ce résultat appartient-il encore au profil actif ?
   currentRun()?.check();
   journalMutation(()=>{db.prepare("UPDATE agent_runs SET status='terminé',finished=?,result=? WHERE id=?").run(at(),JSON.stringify(result),id);activity?.emit("agent.completed",runEvent);});
   return {id,kind,status:"terminé",result,outcome:outcomeOf(kind,result)};
  }catch(e){
   if(e instanceof Stopped||currentRun()?.signal.aborted){const why=e instanceof Stopped?e:currentRun().signal.reason;journalMutation(()=>{db.prepare("UPDATE agent_runs SET status='interrompu',finished=?,error=? WHERE id=?").run(at(),clip(why.message,250),id);activity?.emit("agent.interrupted",runEvent);});throw why;}
   // Reporté ou en attente du candidat : le cycle le dit, et la file garde l'heure ou l'action attendue.
   if(["deferred","needs_user"].includes(e.code)){journalMutation(()=>{db.prepare("UPDATE agent_runs SET status=?,finished=?,error=? WHERE id=?").run(e.code==="deferred"?"reporté":"en attente",at(),clip(e.message,250),id);});throw e;}
   const error=clip(e.message||"Erreur agent",250);journalMutation(()=>{db.prepare("UPDATE agent_runs SET status='échec',finished=?,error=? WHERE id=?").run(at(),error,id);activity?.emit("agent.failed",runEvent);});throw Object.assign(Error(error),{status:e.status||500});}
  finally{running.delete(kind);db.exec("DELETE FROM agent_runs WHERE id NOT IN (SELECT id FROM agent_runs ORDER BY started DESC LIMIT 250)");}
 }
 function approve(id,b,profileId=owner()){
  if(b.confirm!==true)fail("Valide explicitement le brouillon avant de l'enregistrer.");
  const d=draftDetail(id,profileId);if(d.status!=="à vérifier")fail("Ce brouillon a déjà été traité.",409);
  if(d.profileVersion!=null&&(profiles.requireProfile(d.profileId).version??1)!==d.profileVersion)fail("Profil modifié : génère un nouveau brouillon.",409);
  if(d.closed&&b.acknowledgeStale!==true)fail("Cette offre n'est plus à traiter : elle a été archivée, retirée ou déjà suivie. Écarte ce brouillon, ou confirme que tu veux garder ce CV.",409);
  if(d.stale&&b.acknowledgeStale!==true)fail("Le CV source ou l'offre a changé : relecture explicite nécessaire.",409);
  const text=typeof b.text==="string"?b.text.trim():"";if(!text||text.length>60000)fail("Le CV doit contenir 1 à 60 000 caractères.");
  const job=jobById(d.jobId);if(!job)fail("Offre introuvable.",404);
  db.exec("BEGIN");try{const versionId=saveVersion(d,text);db.prepare("UPDATE agent_drafts SET status='validé',payload=? WHERE id=?").run(JSON.stringify({...d,text,versionId,approvedAt:at()}),id);activity?.emit("cv.review.resolved",{actor:"candidate",profileId:d.profileId,entityKind:"draft",entityId:id,dedup:id});db.exec("COMMIT");return {versionId};}catch(e){db.exec("ROLLBACK");throw e;}
 }
 function dismiss(id,profileId=owner()){const d=draftById(id,profileId);if(d.status!=="à vérifier")fail("Ce brouillon a déjà été traité.",409);db.exec("BEGIN");try{db.prepare("UPDATE agent_drafts SET status='écarté' WHERE id=?").run(id);activity?.emit("cv.review.resolved",{actor:"candidate",profileId:d.profileId,entityKind:"draft",entityId:id,dedup:id});db.exec("COMMIT");return {ok:true};}catch(e){db.exec("ROLLBACK");throw e;}}
 return {settings,configure,due,busy:()=>running.size>0,run,status,draftDetail,approve,dismiss,listDrafts,backup:()=>({runs:db.prepare("SELECT * FROM agent_runs").all(),drafts:db.prepare("SELECT * FROM agent_drafts").all(),cloudCalls:db.prepare("SELECT * FROM agent_cloud_calls").all(),settings:settings(),lastDaily:get("agentLastDaily")})};
}
