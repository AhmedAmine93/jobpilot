import {createHash,randomUUID,timingSafeEqual} from "node:crypto";
import {CATEGORIES,extractSkills,normalize} from "../public/core.mjs";
import {scoreCertifications,ownership} from "./certifications.mjs";

const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const same=(a,b)=>typeof a==="string"&&typeof b==="string"&&/^[a-f0-9]{64}$/.test(a)&&/^[a-f0-9]{64}$/.test(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const DAY=86400000,PRICE_DAYS=90,DURATION_DAYS=180;
const validDate=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const age=(date,asOf)=>validDate(date)?(Date.parse(asOf)-Date.parse(date))/DAY:Infinity;
const fresh=(date,asOf,max)=>age(date,asOf)>=0&&age(date,asOf)<=max;
const labelKey=v=>normalize(v);
const certKey=x=>normalize(x.name||x.title)+"|"+normalize(x.issuer||x.organization);
export function learningConstraints(b={}){
 if(!b||typeof b!=="object"||Array.isArray(b))fail("Contraintes invalides.");
 const {budgetEur,hoursPerWeek,weeks}=b, family=b.family??"",focus=b.focus??"";
 if(!Number.isFinite(budgetEur)||budgetEur<0||budgetEur>50000)fail("Budget total : de 0 à 50 000 €.");
 if(!Number.isFinite(hoursPerWeek)||hoursPerWeek<1||hoursPerWeek>60||hoursPerWeek*2%1!==0)fail("Disponibilité : de 1 à 60 heures par semaine (par demi-heure).");
 if(!Number.isInteger(weeks)||weeks<1||weeks>52)fail("Horizon : de 1 à 52 semaines.");
 if(typeof family!=="string"||family&&!CATEGORIES.includes(family))fail("Métier invalide.");
 if(typeof focus!=="string"||focus.length>180)fail("Compétences ciblées invalides.");
 return {budgetEur:Math.round(budgetEur*100)/100,hoursPerWeek,weeks,family,focus:focus.trim()};
}
export function costEvidence(c,today){
 if(Number.isFinite(c.costEur)&&c.costEur>=0){
  if(fresh(c.priceCheckedOn,today,PRICE_DAYS))return {amount:c.costEur,state:"known",source:"Budget total renseigné par le candidat",checkedOn:c.priceCheckedOn};
  return {amount:null,state:"stale",source:"Prix personnel à revérifier",checkedOn:c.priceCheckedOn||""};
 }
 const p=c.publicPrice;
 if(!p||!Number.isFinite(p.amount)||p.amount<0)return {amount:null,state:"unknown",source:"Coût total non renseigné",checkedOn:c.checkedOn||""};
 if(p.currency!=="EUR")return {amount:null,state:"other_currency",source:"Tarif public dans une autre devise ; saisir le coût total en euros",checkedOn:c.checkedOn||""};
 if(p.coversTotal!==true)return {amount:null,state:"partial",source:"Tarif public non complet ; saisir le coût total",checkedOn:c.checkedOn||""};
 if(!fresh(c.checkedOn,today,PRICE_DAYS))return {amount:null,state:"stale",source:"Tarif public à revérifier",checkedOn:c.checkedOn||""};
 return {amount:p.amount,state:"known",source:p.scope||"Coût public annoncé",checkedOn:c.checkedOn};
}
export function durationEvidence(c,today){
 if(Number.isFinite(c.estimatedHours)&&c.estimatedHours>=0.5)return {hours:c.estimatedHours,source:"Estimation candidat (préparation + évaluation)"};
 if(Number.isFinite(c.officialHours)&&c.officialHours>=0.5&&fresh(c.checkedOn,today,DURATION_DAYS))return {hours:c.officialHours,source:"Durée indicative de parcours annoncée par l’organisme"};
 return {hours:null,source:"Temps de préparation non renseigné"};
}
function sampleSignature(jobs,q){
 return hash(jobs.filter(j=>!["Refus","Archivée"].includes(j.status)&&(!q.family||j.category===q.family)).map(j=>[j.id,j.title,j.category,j.skills,j.description]).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))));
}
const intersects=(xs,ys)=>xs.filter(x=>ys.has(labelKey(x)));
export function buildLearningPlan(catalog,jobs,profile,input,today=new Date().toLocaleDateString("en-CA")){
 const q=learningConstraints(input);
 if(!profile?.id)fail("Profil requis.");
 const analysis=scoreCertifications(catalog,jobs,profile,q.family,today),extra=[...new Set(catalog.flatMap(c=>c.skills||[]))];
 const ft=" "+normalize(q.focus)+" ",focus=[...new Set([...extractSkills(q.focus),...extra.filter(s=>ft.includes(" "+normalize(s)+" "))])],focusSet=new Set(focus.map(labelKey));
 const skillMap=new Map(analysis.skills.map(s=>[labelKey(s.skill),s]));
 const candidates=[],review=[],deferred=[],selected=[],excludedHeld=[];
 for(const c of analysis.certifications){
  const targeted=intersects(c.skills,focusSet),needs=[...new Set([...c.missingSkills.map(x=>x.skill),...c.developmentSkills.map(x=>x.skill),...targeted])];
  // An absent skill is just an unconfirmed fact; a low level is not a missing skill.
  // Without a profile, indirect market mentions are research items, not a curriculum.
  if(!c.directCount&&!needs.length&&!(c.relatedCount&&!analysis.hasProfileData))continue;
  if(c.ownership.state==="held"){excludedHeld.push({id:c.id,name:c.name,source:c.ownership.source});continue;}
  if(c.status==="Écartée")continue;
  const price=costEvidence(c,today),duration=durationEvidence(c,today),reasons=[];
  if(c.directCount)reasons.push(c.directCount+" annonce(s) mentionnent le nom/code.");
  if(c.missingSkills.length)reasons.push("Compétences non retrouvées : "+c.missingSkills.map(s=>s.skill).join(", ")+".");
  if(c.developmentSkills.length)reasons.push("Niveau déclaré à renforcer : "+c.developmentSkills.map(s=>s.skill).join(", ")+".");
  if(targeted.length)reasons.push("Objectif de formation saisi : "+targeted.join(", ")+".");
  if(c.ownership.state==="expired")reasons.push("Qualification déclarée expirée : vérifier le renouvellement.");
  const item={id:c.id,name:c.name,issuer:c.issuer,url:c.url,kind:c.kind,family:c.family,access:c.access||"Conditions à vérifier.",price,duration,requirementsConfirmed:c.requiresCheck===false||c.requirementsConfirmed===true,directCount:c.directCount,relatedCount:c.relatedCount,gapCount:c.gapCount,needs,reasons,ownership:c.ownership,examples:c.examples,focusSkills:targeted};
  const missing=[];
  if(analysis.total<2&&!targeted.length)missing.push("Échantillon insuffisant : vérifier sur plusieurs annonces similaires ou définir un objectif personnel.");
  if(price.amount===null)missing.push(price.source);
  if(duration.hours===null)missing.push(duration.source);
  if(!item.requirementsConfirmed)missing.push("Confirmer prérequis, accès individuel et format.");
  if(!analysis.hasProfileData&&!c.directCount&&!targeted.length)missing.push("Profil insuffisant pour établir un écart.");
  if(missing.length){review.push({...item,blockers:missing});continue;}
  candidates.push(item);
 }
 const covered=new Set();let cents=0,hours=0;
 const limitCents=Math.round(q.budgetEur*100),limitHours=q.hoursPerWeek*q.weeks;
 function benefit(x){
  let weight=8*x.directCount;
  for(const s of x.needs){const k=labelKey(s);if(covered.has(k))continue;const observed=skillMap.get(k);weight+=Math.min(50,observed?.count||0)+(focusSet.has(k)?3:0)+1;}
  return weight;
 }
 while(candidates.length){
  candidates.sort((a,b)=>benefit(b)-benefit(a)||a.price.amount-b.price.amount||a.duration.hours-b.duration.hours||a.id.localeCompare(b.id));
  const x=candidates.shift(),score=benefit(x);
  if(!score){deferred.push({...x,reason:"Écarts déjà traités par les étapes retenues."});continue;}
  if(selected.length>=12){deferred.push({...x,reason:"Limite de 12 étapes par plan."});continue;}
  const cost=Math.round(x.price.amount*100),h=x.duration.hours;
  if(cents+cost>limitCents||hours+h>limitHours){
   deferred.push({...x,reason:cents+cost>limitCents&&hours+h>limitHours?"Hors budget et temps disponible.":cents+cost>limitCents?"Hors budget.":"Hors temps disponible."});continue;
  }
  const startWeek=Math.floor(hours/q.hoursPerWeek)+1;hours+=h;cents+=cost;
  const endWeek=Math.ceil(hours/q.hoursPerWeek);
  const added=x.needs.filter(s=>!covered.has(labelKey(s)));for(const k of x.needs)covered.add(labelKey(k));
  selected.push({...x,step:selected.length+1,startWeek,endWeek,benefit:score,newSkills:added});
 }
 review.sort((a,b)=>b.directCount-a.directCount||b.relatedCount-a.relatedCount||a.name.localeCompare(b.name,"fr"));
 const result={profileId:profile.id,profileLabel:profile.label||"CV actif",profileVersion:profile.version??1,asOf:today,constraints:q,marketSignature:sampleSignature(jobs,q),offersAnalyzed:analysis.total,described:analysis.described,profileKnown:analysis.hasProfileData,focusSkills:focus,steps:selected,verification:review.slice(0,50),deferred:deferred.slice(0,50),excludedHeld:excludedHeld.slice(0,50),totals:{budgetEur:cents/100,hours:Math.round(hours*100)/100,budgetRemaining:(limitCents-cents)/100,hoursRemaining:Math.round((limitHours-hours)*100)/100,coverageSkills:[...new Set(selected.flatMap(s=>s.newSkills))],verificationCount:review.length,deferredCount:deferred.length}};
 return {...result,digest:hash(result)};
}
export function learningRepository(db,{certifications,profiles,allJobs,activity=null,clock=()=>Date.now()}){
 db.exec(`CREATE TABLE IF NOT EXISTS career_learning_plans(profile_id TEXT NOT NULL,revision INTEGER NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(profile_id,revision));`);
 const now=()=>new Date(clock()).toISOString(),today=()=>now().slice(0,10);
 const tx=fn=>{db.exec("SAVEPOINT learning_change");try{const r=fn();db.exec("RELEASE learning_change");return r;}catch(e){db.exec("ROLLBACK TO learning_change; RELEASE learning_change");throw e;}};
 const latest=id=>db.prepare("SELECT revision,payload,created_at FROM career_learning_plans WHERE profile_id=? ORDER BY revision DESC LIMIT 1").get(id);
 const emit=(type,id,entityId,dedup,kind="certification",actor="skills")=>activity?.emit(type,{actor,profileId:id,entityKind:kind,entityId,dedup});
 function preview(profileId,input){
  const p=profiles.requireProfile(profileId);
  if(input.expectedProfileVersion!==p.version)fail("Profil modifié : recharge-le.",409);
  return {...buildLearningPlan(certifications.all(p.id),allJobs(),p,input,today()),planRevision:latest(p.id)?.revision??0};
 }
 function get(profileId){
  const p=profiles.requireProfile(profileId),r=latest(p.id);
  if(!r)return {profileId:p.id,profileVersion:p.version,revision:0,plan:null,stale:false,progress:[],history:[]};
  const plan=JSON.parse(r.payload),q=plan.constraints,progress=[],costChanged=[];
  for(const step of plan.steps){
   const c=certifications.requireCert(step.id,p.id),price=costEvidence(c,today()),duration=durationEvidence(c,today());
   progress.push({id:c.id,status:c.status,progress:c.progress,progressRevision:c.progressRevision,plannedDate:c.plannedDate,ownership:ownership(c,p,today())});
   if(price.amount!==step.price.amount||price.state!==step.price.state||duration.hours!==step.duration.hours||(c.requiresCheck!==false&&c.requirementsConfirmed!==true))costChanged.push(c.id);
  }
  const staleReasons=[];
  if(plan.profileVersion!==p.version)staleReasons.push("Profil modifié.");
  if(plan.marketSignature!==sampleSignature(allJobs(),q))staleReasons.push("Échantillon d’offres modifié.");
  if(costChanged.length)staleReasons.push("Coûts, durées ou conditions de certains programmes à revoir.");
  return {profileId:p.id,profileVersion:p.version,revision:r.revision,createdAt:r.created_at,plan,progress,stale:staleReasons.length>0,staleReasons,history:db.prepare("SELECT revision,created_at FROM career_learning_plans WHERE profile_id=? ORDER BY revision DESC LIMIT 100").all(p.id)};
 }
 function save(profileId,b){
  if(b?.confirm!==true)fail("Confirme le plan avant de le conserver.");
  const p=profiles.requireProfile(profileId),current=latest(p.id),revision=current?.revision??0;
  if(b.expectedRevision!==revision)fail("Plan modifié : recharge-le.",409);
  if(revision>=100)fail("Maximum de 100 révisions par profil.",429);
  const plan=preview(p.id,b);if(!same(b.digest,plan.digest))fail("Le choix, le profil ou les données ont changé : recalcule le plan.",409);
  const {planRevision,...snapshot}=plan;
  return tx(()=>{db.prepare("INSERT INTO career_learning_plans VALUES(?,?,?,?)").run(p.id,revision+1,JSON.stringify(snapshot),now());emit("learning.plan.saved",p.id,p.id,String(revision+1),"profile");return get(p.id);});
 }
 function historical(profileId,revision){const p=profiles.requireProfile(profileId);if(!Number.isInteger(revision)||revision<1)fail("Révision invalide.");const row=db.prepare("SELECT payload,created_at FROM career_learning_plans WHERE profile_id=? AND revision=?").get(p.id,revision);if(!row)fail("Plan introuvable.",404);return {revision,createdAt:row.created_at,plan:JSON.parse(row.payload)};}
 function mobileProgress(profileId,id,b){
  const current=get(profileId);
  if(!current.plan?.steps.some(s=>s.id===id))fail("Programme non inscrit au plan de ce profil.",404);
  if(b?.expectedPlanRevision!==current.revision)fail("Plan modifié : recharge-le.",409);
  if(Object.keys(b).some(k=>!["expectedPlanRevision","expectedRevision","progress"].includes(k)))fail("Champ hors autorisation.");
  certifications.mobileProgress(id,{expectedRevision:b.expectedRevision,progress:b.progress},profileId);
  return get(profileId);
 }
 function declare(profileId,id,b){
  const p=profiles.requireProfile(profileId),c=certifications.requireCert(id,p.id);
  if(b?.confirm!==true||b.expectedProfileVersion!==p.version||b.expectedRevision!==c.progressRevision)fail("Confirme les faits : profil ou suivi modifié.",409);
  if(c.status!=="Obtenue"||!validDate(c.obtainedDate)||c.obtainedDate>today())fail("Déclare d’abord une obtention réelle avec sa date.",409);
  const candidate=structuredClone(p.candidate),existing=candidate.certifications.find(x=>certKey(x)===certKey(c)),status=c.expiryDate&&c.expiryDate<today()?"expirée":"obtenue";
  if(existing&&existing.obtained&&existing.obtained>c.obtainedDate)fail("Une déclaration plus récente existe déjà dans le profil.",409);
  if(existing&&existing.status===status&&existing.obtained===c.obtainedDate&&existing.expiry===c.expiryDate)return {profileId:p.id,version:p.version,candidate:p.candidate,already:true};
  const entry={id:existing?.id||randomUUID(),title:c.name,organization:c.issuer,status,obtained:c.obtainedDate,expiry:c.expiryDate||"",skillIds:existing?.skillIds||[]};
  candidate.certifications=existing?candidate.certifications.map(x=>x.id===existing.id?entry:x):[...candidate.certifications,entry];
  return tx(()=>{const updated=profiles.updateCandidate(p.id,{expectedVersion:p.version,candidate});emit("profile.updated",p.id,p.id,String(updated.version),"profile","candidate");return {profileId:updated.id,version:updated.version,candidate:updated.candidate,already:false};});
 }
 function reminders(){
  const t=today();
  for(const c of certifications.progressRecords()){
   if(c.status!=="Examen planifié"||!validDate(c.plannedDate))continue;
   const days=(Date.parse(c.plannedDate)-Date.parse(t))/DAY;
   if(days<0||days>7)continue;
   const bucket=days<=1?"day":"week";
   emit(days<=1?"learning.exam.soon":"learning.exam.week",c.profileId,c.certId,c.plannedDate+":"+bucket);
  }
 }
 return {get,preview,save,historical,mobileProgress,declare,reminders,backup:()=>db.prepare("SELECT profile_id,revision,payload,created_at FROM career_learning_plans ORDER BY profile_id,revision").all()};
}
