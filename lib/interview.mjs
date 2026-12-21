import {randomUUID,randomInt,createHash} from "node:crypto";
import {CATEGORIES,extractSkills,normalize} from "../public/core.mjs";
import {INTERVIEW_BANK} from "./interview-bank.mjs";
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const key=x=>normalize(x), hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const RH="RH général",MODES=["mixte","rh","technique","revision"],DAY=86400000;
const safeText=(v,max)=>typeof v==="string"?v.trim().slice(0,max):"";
const jobHash=j=>j?hash([j.id,j.title,j.company,j.category,j.skills,j.description,j.experience]):null;
const unique=xs=>[...new Set(xs)];
const match=(str,term)=>{const a=key(str),b=key(term);return !!b&&(" "+a+" ").includes(" "+b);};
const skills=(p,j)=>{
 const s=new Map();
 for(const x of p.candidate?.skills||[])if(Number.isInteger(x.level)&&x.level>=0){
  for(const name of unique([x.name,...extractSkills(x.name)]))s.set(key(name),Math.max(s.get(key(name))??-1,x.level));
 }
 const content=(j?[j.title,j.skills,j.description]:[p.candidate?.target?.keywords]).filter(Boolean).join(" ");
 const tags=unique([...extractSkills(content),...INTERVIEW_BANK.flatMap(q=>q.tags).filter(t=>match(content,t))]);
 return {tags,levels:s};
};
function shuffleQuiz(q){
 if(q.kind!=="quiz")return structuredClone(q);
 const ord=q.options.map((_,i)=>i);
 for(let i=ord.length-1;i>0;i--){const j=randomInt(i+1);[ord[i],ord[j]]=[ord[j],ord[i]];}
 return {...q,options:ord.map(i=>q.options[i]),correct:ord.indexOf(q.correct)};
}
export function chooseQuestions(profile,job,opts={},previous=null,{randomize=true}={}){
 const mode=opts.mode??"mixte",count=opts.count??8,family=job?.category||opts.family||profile.family||"Autres métiers";
 if(!MODES.includes(mode)||!Number.isInteger(count)||count<2||count>12||!CATEGORIES.includes(family))fail("Mode, métier ou nombre de questions invalide (2 à 12).");
 if(mode==="revision"&&!previous)fail("Sélectionne une séance terminée à réviser.");
 const {tags,levels}=skills(profile,job),wanted=new Set(tags.map(key)),history=new Map((previous?.answers||[]).map(a=>[a.questionId,a]));
 const weak=q=>{const a=history.get(q.id);return a&&(a.kind==="quiz"?!a.correct:a.missing.length>0);};
 const ranked=INTERVIEW_BANK.map(q=>{
  const related=q.tags.filter(t=>wanted.has(key(t)));
  const low=q.tags.filter(t=>levels.has(key(t))&&levels.get(key(t))<3);
  const familyMatch=q.family===family;
  const relevance=related.length*6+low.length*2+(familyMatch?5:0)+(weak(q)?25:0);
  const why=unique([...(familyMatch?["Famille de métier retenue"]:[]),...(related.length?["Mots-clés du poste ou de l’objectif : "+related.join(", ")]:[]),...(low.length?["Niveau déclaré à renforcer : "+low.join(", ")]:[]),...(weak(q)?["Point à revoir de la séance précédente"]:[]),...(q.family===RH?["Préparation RH transférable"]:[])]);
  return {...q,relevance,why};
 }).filter(q=>mode==="rh"?q.family===RH:mode==="technique"?q.family!==RH&&(q.family===family||q.tags.some(t=>wanted.has(key(t)))):q.family===RH||q.family===family||q.tags.some(t=>wanted.has(key(t)))||mode==="revision"&&history.has(q.id));
 ranked.sort((a,b)=>b.relevance-a.relevance||a.id.localeCompare(b.id));
 const selected=[],take=q=>{if(q&&!selected.some(x=>x.id===q.id)&&selected.length<count)selected.push(q);};
 if(mode==="revision")for(const q of ranked.filter(weak))take(q);
 if(mode==="mixte"||mode==="revision"){
  take(ranked.find(x=>x.family!==RH&&x.kind==="quiz"));take(ranked.find(x=>x.family!==RH&&x.kind==="scenario"));
  take(ranked.find(x=>x.family===RH&&x.kind==="scenario"));take(ranked.find(x=>x.family===RH&&x.kind==="quiz"));
 }
 if(mode==="rh"||mode==="technique"){take(ranked.find(x=>x.kind==="quiz"));take(ranked.find(x=>x.kind==="scenario"));}
 for(const q of ranked)take(q);
 // A small original bank cannot guarantee the requested count for niche roles.
 return {mode,family,requestedCount:count,skills:tags,questions:selected.map(q=>randomize?shuffleQuiz(q):structuredClone(q))};
}
export function evaluateAnswer(q,value){
 if(q.kind==="quiz"){
  if(!Number.isInteger(value)||value<0||value>=q.options.length)fail("Choisis une réponse valide.");
  return {questionId:q.id,kind:q.kind,value,correct:value===q.correct,correctIndex:q.correct,explanation:q.explanation};
 }
 if(typeof value!=="string"||!value.trim()||value.length>5000)fail("Rédige ta réponse (1 à 5 000 caractères).");
 const answer=value.trim(),covered=[],missing=[];
 for(const c of q.criteria)(c.terms.some(t=>match(answer,t))?covered:missing).push(c.label);
 return {questionId:q.id,kind:q.kind,value:answer,covered,missing,example:q.example,note:"Repérage indicatif de mots-clés uniquement. Relis le fond, les faits et les exemples ; une mention ne prouve pas une compétence et une absence de mot n’est pas une erreur."};
}
const publicQuestion=q=>({id:q.id,kind:q.kind,family:q.family,tags:q.tags,level:q.level,prompt:q.prompt,why:q.why,...(q.kind==="quiz"?{options:q.options}:{rubric:q.criteria.map(c=>c.label)})});
function summary(s){const answers=s.answers||[],quizzes=answers.filter(a=>a.kind==="quiz"),weak=answers.filter(a=>a.kind==="quiz"?!a.correct:a.missing.length>0).map(a=>a.questionId);
 return {id:s.id,profileId:s.profileId,profileVersion:s.profileVersion,job:s.job,family:s.family,mode:s.mode,reviewOf:s.reviewOf,createdAt:s.createdAt,completedAt:s.completedAt,reviewAt:s.reviewAt,revision:s.revision,status:s.status,questionCount:s.questions.length,answered:answers.length,quiz:{correct:quizzes.filter(a=>a.correct).length,answered:quizzes.length,total:s.questions.filter(q=>q.kind==="quiz").length},reviewItems:weak.length};}
export function interviewRepository(db,{profiles,jobById,activity=null,clock=()=>Date.now()}){
 db.exec(`CREATE TABLE IF NOT EXISTS career_interviews(id TEXT PRIMARY KEY,profile_id TEXT NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL); CREATE INDEX IF NOT EXISTS career_interviews_profile ON career_interviews(profile_id,created_at DESC);`);
 const now=()=>new Date(clock()).toISOString(),tx=fn=>{db.exec("SAVEPOINT interview_change");try{const r=fn();db.exec("RELEASE interview_change");return r;}catch(e){db.exec("ROLLBACK TO interview_change; RELEASE interview_change");throw e;}};
 const emit=(type,s,dedup)=>activity?.emit(type,{profileId:s.profileId,actor:"interview",entityKind:"interview",entityId:s.id,dedup});
 const find=(profileId,id)=>{if(typeof id!=="string"||!id||id.length>100)fail("Séance invalide.");const row=db.prepare("SELECT payload FROM career_interviews WHERE id=? AND profile_id=?").get(id,profileId);if(!row)fail("Séance introuvable pour ce profil.",404);return JSON.parse(row.payload);};
 const records=profileId=>db.prepare("SELECT payload FROM career_interviews WHERE profile_id=? ORDER BY created_at DESC,rowid DESC").all(profileId).map(r=>JSON.parse(r.payload));
 function present(s,p){
  const staleReasons=[];
  if(s.profileVersion!==p.version)staleReasons.push("Le profil a changé depuis cette préparation.");
  if(s.job&&jobHash(jobById(s.job.id))!==s.job.digest)staleReasons.push("L’offre a changé ou n’est plus disponible.");
  return {...summary(s),profileLabel:s.profileLabel,skills:s.skills,requestedCount:s.requestedCount,questions:s.questions.map(publicQuestion),answers:s.answers,stale:staleReasons.length>0,staleReasons};
 }
 function list(profileId){const p=profiles.requireProfile(profileId);return {profileId:p.id,profileVersion:p.version,sessions:records(p.id).map(summary)};}
 function get(profileId,id){const p=profiles.requireProfile(profileId);return present(find(p.id,id),p);}
 function create(profileId,b={}){
  const p=profiles.requireProfile(profileId);
  if(!b||typeof b!=="object"||Array.isArray(b)||Object.keys(b).some(k=>!["profileId","expectedProfileVersion","jobId","family","mode","count","reviewOf"].includes(k)))fail("Paramètre de séance invalide.");
  if(b.expectedProfileVersion!==p.version)fail("Profil modifié : recharge-le.",409);
  if(records(p.id).length>=100)fail("Limite de 100 séances par profil.",429);
  let previous=null,j=null;
  if(b.mode==="revision"){previous=find(p.id,b.reviewOf);if(previous.status!=="completed")fail("Termine la séance avant de la réviser.",409);if(b.jobId&&b.jobId!==previous.job?.id)fail("Offre différente de la séance à réviser.");}
  const jobId=previous?.job?.id||b.jobId||"";
  if(typeof jobId!=="string"||jobId.length>300)fail("Offre invalide.");
  if(jobId){j=jobById(jobId);if(!j)fail("Offre introuvable.",404);}
  const chosen=chooseQuestions(p,j,{...b,family:previous?.family||b.family},previous);
  if(!chosen.questions.length)fail("Aucun exercice disponible pour cette cible.");
  const s={id:randomUUID(),profileId:p.id,profileLabel:p.label||"Profil CV",profileVersion:p.version,job:j?{id:j.id,title:safeText(j.title,300),company:safeText(j.company,200),digest:jobHash(j)}:null,reviewOf:previous?.id??null,...chosen,revision:1,createdAt:now(),completedAt:null,reviewAt:null,status:"active",answers:[]};
  return tx(()=>{db.prepare("INSERT INTO career_interviews VALUES(?,?,?,?)").run(s.id,p.id,JSON.stringify(s),s.createdAt);emit("interview.practice.created",s,"created");return present(s,p);});
 }
 function answer(profileId,id,b={}){
  const p=profiles.requireProfile(profileId);
  if(!b||typeof b!=="object"||Array.isArray(b)||Object.keys(b).some(k=>!["expectedRevision","questionId","value"].includes(k)))fail("Champ hors autorisation.");
  const s=find(p.id,id);
  if(s.revision!==b.expectedRevision||s.status!=="active")fail("Séance modifiée ou terminée : recharge-la.",409);
  const q=s.questions.find(x=>x.id===b.questionId);
  if(!q)fail("Question introuvable.",404);
  if(s.answers.some(x=>x.questionId===q.id))fail("Réponse déjà enregistrée : ouvre une nouvelle séance pour recommencer.",409);
  const result=evaluateAnswer(q,b.value);
  s.answers.push(result);s.revision++;
  if(s.answers.length===s.questions.length){s.status="completed";s.completedAt=now();s.reviewAt=new Date(clock()+DAY*(summary(s).reviewItems?1:3)).toISOString();}
  return tx(()=>{db.prepare("UPDATE career_interviews SET payload=? WHERE id=? AND profile_id=?").run(JSON.stringify(s),s.id,p.id);emit("interview.practice.answered",s,String(s.revision));if(s.status==="completed")emit("interview.practice.completed",s,"completed");return present(s,p);});
 }
 function reminders(){
  const rows=db.prepare("SELECT payload FROM career_interviews ORDER BY created_at DESC,rowid DESC").all(),seen=new Set();
  for(const row of rows){const s=JSON.parse(row.payload),k=s.profileId+"|"+s.family;if(seen.has(k))continue;seen.add(k);
   if(s.status==="completed"&&s.reviewAt&&Date.parse(s.reviewAt)<=clock())emit("interview.practice.review_due",s,s.reviewAt);
  }
 }
 return {list,get,create,answer,reminders,backup:()=>db.prepare("SELECT * FROM career_interviews ORDER BY created_at,rowid").all()};
}
