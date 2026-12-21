import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {CATEGORIES} from "../public/core.mjs";
import {INTERVIEW_BANK} from "../lib/interview-bank.mjs";
import {chooseQuestions,evaluateAnswer,interviewRepository} from "../lib/interview.mjs";
import {profileRepository} from "../lib/profiles.mjs";
import {activityRepository} from "../lib/activity.mjs";
import {agentContext} from "../lib/agent-contracts.mjs";
const job={id:"job-fixture",title:"DBA SQL",company:"Entreprise fictive",category:"Bases de données",description:"Oracle SQL PostgreSQL Redis",skills:"SQL, Redis",status:"Entretien"};
const profile={id:"principal",version:1,label:"Profil fictif",family:"Bases de données",candidate:{skills:[{name:"SQL",level:1}],target:{keywords:"SQL"}}};
function setup(){let t=Date.parse("2026-12-21T12:00:00Z");const db=new DatabaseSync(":memory:"),settings=new Map(),profiles=profileRepository(db,{get:(k,d)=>settings.get(k)??d,set:(k,v)=>settings.set(k,v),dataDir:"/tmp"}),activity=activityRepository(db),jobs=new Map([[job.id,structuredClone(job)]]);const repo=interviewRepository(db,{profiles,jobById:id=>jobs.get(id),activity,clock:()=>t});return {db,profiles,activity,jobs,repo,tick:days=>t+=days*86400000};}
const input={expectedProfileVersion:1,jobId:job.id,mode:"mixte",count:6};
test("Questions originales : couverture métier, types, identifiants, correctifs et critères",()=>{
 assert.equal(INTERVIEW_BANK.length,34);assert.equal(new Set(INTERVIEW_BANK.map(q=>q.id)).size,34);
 for(const family of CATEGORIES){assert.ok(INTERVIEW_BANK.some(q=>q.family===family&&q.kind==="quiz"),family);assert.ok(INTERVIEW_BANK.some(q=>q.family===family&&q.kind==="scenario"),family);}
 for(const q of INTERVIEW_BANK){assert.ok(q.prompt.length>20);if(q.kind==="quiz"){assert.ok(q.correct>=0&&q.correct<q.options.length);assert.equal(new Set(q.options).size,q.options.length);assert.ok(q.explanation);}else{assert.ok(q.criteria.length>=3);assert.ok(q.example);}}
});
test("Sélection locale ciblée : famille, compétences d'annonce, niveaux, modes et bornes",()=>{
 const r=chooseQuestions(profile,job,{mode:"mixte",count:6},null,{randomize:false});
 assert.equal(r.family,job.category);assert.equal(r.questions.length,6);assert.ok(r.questions.some(q=>q.id==="db-slow"));assert.ok(r.questions.some(q=>q.id==="db-redis"));assert.ok(r.questions.some(q=>q.family==="RH général"));assert.ok(r.questions.some(q=>q.why.some(s=>s.includes("Niveau déclaré"))));
 const h=chooseQuestions(profile,{id:"h",category:"Hôtellerie / restauration",title:"Réceptionniste"},{mode:"technique",count:12},null,{randomize:false});
 assert.ok(h.questions.every(q=>q.family==="Hôtellerie / restauration"));assert.equal(h.questions.length,2);
 assert.ok(chooseQuestions(profile,job,{mode:"rh",count:8},null,{randomize:false}).questions.every(q=>q.family==="RH général"));
 assert.throws(()=>chooseQuestions(profile,job,{count:500}));assert.throws(()=>chooseQuestions(profile,job,{mode:"revision"}));
});
test("Quiz mélangés : index de bonne réponse cohérent avec les choix d'origine",()=>{
 const original=new Map(INTERVIEW_BANK.map(q=>[q.id,q]));
 for(let i=0;i<8;i++){const s=chooseQuestions(profile,job,{count:6});for(const q of s.questions.filter(x=>x.kind==="quiz"))assert.equal(q.options[q.correct],original.get(q.id).options[original.get(q.id).correct]);}
});
test("Corrections : quiz objectif, réponse libre avec repères indicatifs et aucune note de compétence",()=>{
 const q=INTERVIEW_BANK.find(x=>x.id==="db-join"),a=evaluateAnswer(q,q.correct);assert.equal(a.correct,true);assert.equal(evaluateAnswer(q,0).correct,0===q.correct);assert.throws(()=>evaluateAnswer(q,-1));assert.throws(()=>evaluateAnswer(q,"1"));
 const scenario=INTERVIEW_BANK.find(x=>x.id==="db-slow"),r=evaluateAnswer(scenario,"Je mesure la durée, puis examine le plan et propose un test.");
 assert.ok(r.covered.includes("Examiner le plan"));assert.ok(r.missing.includes("Contrôler la concurrence"));assert.match(r.note,/indicatif/);assert.equal(r.score,undefined);assert.throws(()=>evaluateAnswer(scenario," "));assert.throws(()=>evaluateAnswer(scenario,"a".repeat(5001)));
});
test("Séance versionnée : pas de corrigé caché transmis, profil isolé, réponses uniques et reprise",()=>{
 const {db,repo,profiles,activity}=setup();const s=repo.create("principal",input);
 assert.equal(s.status,"active");assert.ok(s.questions.every(q=>!Object.hasOwn(q,"correct")&&!Object.hasOwn(q,"example")&&!Object.hasOwn(q,"criteria")));assert.equal(s.answers.length,0);
 const other=profiles.create({label:"Autre fictif",activate:false});assert.equal(repo.list(other.id).sessions.length,0);assert.throws(()=>repo.get(other.id,s.id),{status:404});
 const q=s.questions.find(x=>x.kind==="quiz"),b={expectedRevision:s.revision,questionId:q.id,value:0},v=repo.answer("principal",s.id,b);assert.equal(v.revision,2);assert.equal(v.answers.length,1);assert.equal(repo.get("principal",s.id).revision,2);assert.throws(()=>repo.answer("principal",s.id,b),{status:409});assert.throws(()=>repo.answer("principal",s.id,{...b,expectedRevision:2}),{status:409});
 assert.throws(()=>repo.answer("principal",s.id,{...b,expectedRevision:2,profileId:other.id}),{status:400});assert.equal(activity.list({profileId:"principal",eventType:"interview.practice.created"}).events.length,1);db.close();
});
test("Invalidation du contexte : refus version périmée à la création, signalement du profil et de l'offre modifiés",()=>{
 const {db,repo,profiles,jobs}=setup();assert.throws(()=>repo.create("principal",{...input,expectedProfileVersion:0}),{status:409});const s=repo.create("principal",input);
 profiles.update("principal",{expectedVersion:1,headline:"Titre fictif"});jobs.set(job.id,{...job,title:"Offre modifiée"});const changed=repo.get("principal",s.id);assert.equal(changed.stale,true);assert.equal(changed.staleReasons.length,2);assert.equal(changed.questions[0].prompt,s.questions[0].prompt);db.close();
});
test("Bilan, révision ciblée, rappels dédupliqués et aucune modification du profil",()=>{
 const {db,repo,profiles,activity,tick}=setup();let s=repo.create("principal",{...input,mode:"technique",count:2});const before=profiles.active();
 for(const q of s.questions){const value=q.kind==="quiz"?0:"Je cherche.";s=repo.answer("principal",s.id,{expectedRevision:s.revision,questionId:q.id,value});}
 assert.equal(s.status,"completed");assert.ok(s.reviewItems>=1);assert.ok(s.reviewAt);assert.deepEqual(profiles.active(),before);assert.throws(()=>repo.answer("principal",s.id,{expectedRevision:s.revision,questionId:s.questions[0].id,value:0}),{status:409});
 tick(1);repo.reminders();repo.reminders();assert.equal(activity.list({profileId:"principal",eventType:"interview.practice.review_due"}).events.length,1);
 const r=repo.create("principal",{expectedProfileVersion:1,mode:"revision",reviewOf:s.id,count:4});assert.equal(r.reviewOf,s.id);assert.equal(r.job.id,s.job.id);assert.ok(r.questions.some(q=>q.why.includes("Point à revoir de la séance précédente")));assert.equal(repo.list("principal").sessions.length,2);assert.equal(repo.backup().length,2);db.close();
});
test("Contrat Interview Coach limité à préparer et corriger, sans envoi ni changement de profil",()=>{
 const a=agentContext("interview",{prepareInterview:()=>1,reviewAnswer:()=>2,send:()=>3,rank:()=>4});assert.equal(a.call("prepareInterview"),1);assert.equal(a.call("reviewAnswer"),2);assert.throws(()=>a.call("send"),{status:403});assert.throws(()=>a.call("rank"),{status:403});assert.throws(()=>agentContext("skills",{prepareInterview:()=>1}).call("prepareInterview"),{status:403});
});
