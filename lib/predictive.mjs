// Local, deterministic feature pipeline. No network, free-text model input, or identity features.
import {createHash} from "node:crypto";
import {candidateSkillEvidence} from "./candidate-profile.mjs";
import {filterOffer} from "./criteria.mjs";
import {CLOSED_AVAILABILITY} from "./offer-health.mjs";
import {normalize} from "../public/core.mjs";
export const FEATURE_VERSION = 2;
const clamp = x => Math.max(0, Math.min(1, x));
const round = x => Math.round(x * 100);
const fail = (message,status=400) => { throw Object.assign(Error(message),{status}); };
const companyKey = job => createHash("sha256").update(normalize(job.company || "")).digest("hex");
const FEATURES = ["cvCoverage","supportedSkills","criteria","freshness","sourceHealth","description","recruiterChannel","recruiterResponse","companyHistory"];
const WEIGHTS = [0.30,0.14,0.18,0.09,0.08,0.04,0.06,0.05,0.06];
const validVector = v => Array.isArray(v) && v.length===FEATURES.length*2 && v.every(x=>Number.isFinite(x)&&x>=0&&x<=1);
const sigmoid = x => 1/(1+Math.exp(-Math.max(-30,Math.min(30,x))));
const dot = (w,x) => w[0]+x.reduce((s,n,i)=>s+n*w[i+1],0);
const predict = (w,x) => sigmoid(dot(w,x));

// Unknown values are neutral in the vector, but remain separately marked as missing.
export function featuresFor(job,profile,{clock=Date.now(),companyOutcomes=[],recruiterSignals={}}={}){
 const a=candidateSkillEvidence(profile,job,new Date(clock).toLocaleDateString("en-CA"));
 const criteria=filterOffer(job,profile.candidate?.target||{},clock);
 const wanted=a.wanted.length, supported=new Set(a.skillEvidence.filter(s=>s.linkedSources.length>0).flatMap(s=>s.wanted));
 const observed=criteria.trace.filter(x=>x.status!=="unknown");
 const age=Date.parse(job.published||job.datePublished||"");
 const check=Date.parse(job.health?.checkedAt||"");
 const freshCheck=Number.isFinite(check)&&check<=clock&&clock-check<=7*86400000;
 const closed=CLOSED_AVAILABILITY.includes(job.availability);
 const health=closed?0:freshCheck&&job.health?.summary==="published"?1:null;
 const prior=companyOutcomes.filter(x=>x===0||x===1);
 const signals=[
  {id:FEATURES[0],source:"analyst / CV source",value:wanted?a.matched.length/wanted:null},
  {id:FEATURES[1],source:"skills / expériences et qualifications liées",value:wanted?Math.min(1,supported.size/wanted):null},
  {id:FEATURES[2],source:"hunter / critères candidat",value:criteria.trace.length?observed.length?observed.filter(x=>x.status==="matched").length/observed.length:null:null},
  {id:FEATURES[3],source:"hunter / date publiée",value:Number.isFinite(age)&&age<=clock?clamp(1-(clock-age)/(30*86400000)):null},
  {id:FEATURES[4],source:"availability / vérification source",value:health},
  {id:FEATURES[5],source:"offre / description disponible",value:typeof job.description==="string"&&job.description.trim()?1:null},
  {id:FEATURES[6],source:"guetteur / canal professionnel vérifié par le candidat (entreprise)",value:recruiterSignals.contactAvailability===0||recruiterSignals.contactAvailability===1?recruiterSignals.contactAvailability:null},
  {id:FEATURES[7],source:"guetteur / taux de réponse agrégé, cinq observations minimum",value:Number.isFinite(recruiterSignals.responseHistory)&&recruiterSignals.responseHistory>=0&&recruiterSignals.responseHistory<=1?recruiterSignals.responseHistory:null},
  {id:FEATURES[8],source:"performance / historique déclaré de cette entreprise",value:prior.length>=5?(prior.reduce((s,x)=>s+x,0)+1)/(prior.length+2):null}
 ];
 const vector=signals.map(s=>s.value??0.5).concat(signals.map(s=>s.value===null?0:1));
 const coverage=signals.reduce((s,x,i)=>s+(x.value===null?0:WEIGHTS[i]),0);
 const rules=signals.reduce((s,x,i)=>s+(x.value??0.5)*WEIGHTS[i],0);
 const stability=closed?0:health===null?null:round(health);
 return {featureVersion:FEATURE_VERSION,vector,signals,criteria,closed,confidence:round(coverage),rulesScore:round(rules),sourceStability:stability,companySample:prior.length,recruiterSample:recruiterSignals.contactSample||0};
}

// Fit only from prospectively frozen, candidate-declared outcomes. Chronological holdout;
// no score from the model unless it beats a constant baseline on held-out Brier loss.
export function fitModel(rows){
 const data=rows.filter(r=>validVector(r.vector)&&(r.label===0||r.label===1)).slice().sort((a,b)=>String(a.recorded_at||"").localeCompare(String(b.recorded_at||""))||String(a.dossier_id||"").localeCompare(String(b.dossier_id||""))).slice(-160);
 const positives=data.filter(r=>r.label===1).length;
 const diagnostics={samples:data.length,positives,negatives:data.length-positives,usable:false};
 if(data.length<40||positives<10||data.length-positives<10)return diagnostics;
 const split=Math.floor(data.length*0.8),hold=data.slice(split),holdCompanies=new Set(hold.map(r=>r.company_key).filter(Boolean)),train=data.slice(0,split).filter(r=>!r.company_key||!holdCompanies.has(r.company_key));
 if(train.length<24)return {...diagnostics,reason:"Échantillon insuffisant après séparation temporelle et par entreprise",training:train.length,holdout:hold.length};
 if(new Set(train.map(r=>r.label)).size<2||new Set(hold.map(r=>r.label)).size<2)return {...diagnostics,reason:"Deux classes requises dans chaque partition temporelle"};
 const w=Array(FEATURES.length*2+1).fill(0);
 for(let k=0;k<200;k++){
  const g=Array(w.length).fill(0);
  for(const r of train){const e=predict(w,r.vector)-r.label;g[0]+=e;r.vector.forEach((v,i)=>g[i+1]+=e*v);}
  for(let i=0;i<w.length;i++)w[i]-=0.15*(g[i]/train.length+(i?0.02*w[i]:0));
 }
 const mean=train.reduce((s,r)=>s+r.label,0)/train.length;
 const brier=hold.reduce((s,r)=>s+(predict(w,r.vector)-r.label)**2,0)/hold.length;
 const baseline=hold.reduce((s,r)=>s+(mean-r.label)**2,0)/hold.length;
 return {...diagnostics,training:train.length,holdout:hold.length,brier,baseline,usable:brier+0.005<baseline,...(brier+0.005<baseline?{weights:w}:{reason:"Validation non supérieure au taux de base"})};
}
export function scoreOpportunity(job,profile,options={}){
 const f=featuresFor(job,profile,options),m=options.model||{},learned=m.usable===true&&Array.isArray(m.weights)&&m.weights.length===f.vector.length+1&&m.weights.every(Number.isFinite);
 const score=learned?round(predict(m.weights,f.vector)):f.rulesScore;
 const blocked=f.closed||!f.criteria.pass||!!job.appliedAt||["Candidature envoyée","Réponse reçue","Entretien","Offre reçue","Refus","Archivée"].includes(job.status);
 const decision=blocked?"skip":f.confidence<65||f.criteria.unknown.length?"review":score>=75?"prepare":score>=45?"review":"skip";
 const reasons=[];
 if(f.closed)reasons.push("Source fermée");
 if(!f.criteria.pass)reasons.push("Critères candidat non satisfaits");
 if(job.appliedAt||["Candidature envoyée","Réponse reçue","Entretien","Offre reçue","Refus","Archivée"].includes(job.status))reasons.push("Dossier déjà traité");
 if(!blocked){if(f.confidence<65)reasons.push("Couverture des signaux insuffisante");if(f.criteria.unknown.length)reasons.push("Critères à vérifier");if(!reasons.length)reasons.push(score>=75?"Seuil de préparation atteint":score>=45?"Revue humaine nécessaire":"Priorité sous le seuil de revue");}
 return {...f,reasons,thresholds:{prepare:75,review:45,confidence:65},requiresApproval:true,score,method:learned?"experimental-logistic":"rules-baseline",decision,blocked,modelSamples:m.samples||0,modelValidation:m.usable?{holdout:m.holdout,brier:m.brier,baseline:m.baseline}:null,locationCriteriaUnknown:f.criteria.unknown.length>0,notice:"Indice de priorité, pas une probabilité garantie ni une preuve de stabilité financière. Aucun envoi autorisé."};
}
export function predictiveRepository(db,{clock=Date.now,recruiterFeatures=()=>({})}={}){
 db.exec("CREATE TABLE IF NOT EXISTS predictive_outcomes(dossier_id TEXT PRIMARY KEY,profile_id TEXT NOT NULL,job_id TEXT NOT NULL,company_key TEXT NOT NULL,feature_version INTEGER NOT NULL,vector TEXT NOT NULL,label INTEGER NOT NULL,recorded_at TEXT NOT NULL); CREATE INDEX IF NOT EXISTS predictive_outcomes_profile ON predictive_outcomes(profile_id,recorded_at)");
 const rows=profileId=>db.prepare("SELECT * FROM predictive_outcomes WHERE profile_id=? AND feature_version=? ORDER BY recorded_at DESC,dossier_id DESC LIMIT 160").all(profileId,FEATURE_VERSION).reverse().map(r=>({...r,vector:JSON.parse(r.vector)}));
 const context=profileId=>{const data=rows(profileId);return {data,model:fitModel(data)};};
 function score(job,profile,ctx=context(profile.id)){
  const prior=ctx.data.filter(r=>r.job_id!==job.id);return scoreOpportunity(job,profile,{clock:clock(),model:prior.length===ctx.data.length?ctx.model:fitModel(prior),recruiterSignals:recruiterFeatures(profile.id,job.company),companyOutcomes:prior.filter(r=>r.company_key===companyKey(job)).map(r=>r.label)});
 }
 function outcome(d,b){
  if(b?.confirm!==true||b.expectedRevision!==d.revision||b.digest!==d.digest||b.profileId!==d.profileId)fail("Confirme la révision et le profil exacts.",409);
  if(b.outcome==="withdraw"){db.prepare("DELETE FROM predictive_outcomes WHERE dossier_id=? AND profile_id=?").run(d.id,d.profileId);return {outcome:null};}
  if(!["recorded","accepted"].includes(d.state)||!d.proof||!["interview","rejected_before_interview"].includes(b.outcome))fail("Dépôt confirmé et résultat explicite requis.",409);
  const f=d.snapshot.prediction;
  if(f?.featureVersion!==FEATURE_VERSION||!validVector(f.vector))fail("Aucun score antérieur au dépôt : ne pas reconstruire rétroactivement.",409);
  db.prepare("INSERT INTO predictive_outcomes VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(dossier_id) DO UPDATE SET label=excluded.label WHERE predictive_outcomes.profile_id=excluded.profile_id").run(d.id,d.profileId,d.jobId,companyKey(d.snapshot.job),FEATURE_VERSION,JSON.stringify(f.vector),Number(b.outcome==="interview"),new Date(clock()).toISOString());
  return {outcome:b.outcome};
 }
 return {score,context,outcome,modelStatus:profileId=>{const {data,model}=context(profileId);const {weights,...status}=model;const recent=data.slice(-20),reference=data.slice(0,-20);const mean=(rows,i)=>rows.reduce((s,r)=>s+r.vector[i],0)/rows.length;const ready=recent.length>=20&&reference.length>=20&&[...recent,...reference].every(r=>validVector(r.vector));const drift=ready?FEATURES.map((feature,i)=>({feature,meanShift:Math.abs(mean(recent,i)-mean(reference,i)),availabilityShift:Math.abs(mean(recent,i+FEATURES.length)-mean(reference,i+FEATURES.length))})):[];return {...status,featureVersion:FEATURE_VERSION,modelVersion:"local-logistic-v1",drift:{state:!ready?"insufficient":drift.some(d=>d.meanShift>=0.2||d.availabilityShift>=0.2)?"review":"stable",recent:recent.length,reference:reference.length,threshold:0.2,features:drift}};},backup:()=>db.prepare("SELECT * FROM predictive_outcomes").all()};
}
