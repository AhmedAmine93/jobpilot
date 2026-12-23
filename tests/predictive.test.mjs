import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {applicationRepository} from "../lib/applications.mjs";
import {emptyCandidate} from "../lib/candidate-profile.mjs";
import {featuresFor,scoreOpportunity,fitModel,predictiveRepository} from "../lib/predictive.mjs";
const now=Date.parse("2026-12-23T12:00:00Z");
const profile={id:"p1",version:1,cv:"Support SQL PostgreSQL",candidate:{...emptyCandidate(),target:{...emptyCandidate().target,contract:"CDI"}}};
const job={id:"j1",company:"Entreprise fictive",title:"Support SQL",description:"SQL PostgreSQL",skills:"SQL, PostgreSQL",contract:"CDI",published:"2026-12-22",health:{checkedAt:"2026-12-23T00:00:00Z",summary:"published"},availability:"Consultable",status:"À étudier"};
test("features: données manquantes explicites, score borné, critères et offres fermées prioritaires",()=>{
 const f=featuresFor(job,profile,{clock:now});assert.equal(f.vector.length,18);assert.ok(f.confidence<100);assert.equal(f.sourceStability,100);
 assert.equal(scoreOpportunity({...job,availability:"Retirée présumée"},profile,{clock:now}).decision,"skip");
 assert.equal(scoreOpportunity({...job,contract:"CDD"},profile,{clock:now}).decision,"skip");
 assert.equal(featuresFor({...job,health:null},profile,{clock:now}).sourceStability,null);
 const p=scoreOpportunity(job,profile,{clock:now});assert.ok(p.score>=0&&p.score<=100);assert.equal(p.method,"rules-baseline");
 assert.equal(featuresFor(job,profile,{clock:now,companyOutcomes:[1,1,1,0]}).signals.at(-1).value,null);
 assert.ok(featuresFor(job,profile,{clock:now,companyOutcomes:[1,1,1,0,1]}).signals.at(-1).value>0.5);
});
test("modèle local: données insuffisantes, validation temporelle et signal synthétique",()=>{
 assert.equal(fitModel([]).usable,false);
 const rows=Array.from({length:80},(_,i)=>({label:i%2,vector:Array(18).fill(i%2)}));
 const model=fitModel(rows);assert.equal(model.usable,true);assert.ok(model.brier<model.baseline);
 assert.equal(fitModel(rows.map(r=>({...r,vector:Array(18).fill(0.5)}))).usable,false);
});
test("feedback: dépôt confirmé, révision, isolation profils, retrait et absence de reconstruction",()=>{
 const db=new DatabaseSync(":memory:");const r=predictiveRepository(db,{clock:()=>now});const prediction=r.score(job,profile);
 const d={id:"d1",profileId:"p1",jobId:job.id,revision:1,digest:"fixture",state:"recorded",proof:{},snapshot:{job,prediction}};
 const body={profileId:"p1",expectedRevision:1,digest:"fixture",confirm:true,outcome:"interview"};
 assert.throws(()=>r.outcome({...d,state:"draft"},body),/Dépôt/);
 assert.throws(()=>r.outcome(d,{...body,profileId:"p2"}),/profil/);
 assert.throws(()=>r.outcome({...d,snapshot:{job}},body),/antérieur/);
 r.outcome(d,body);r.outcome(d,body);assert.equal(r.modelStatus("p1").samples,1);assert.equal(r.modelStatus("p2").samples,0);
 r.outcome(d,{...body,outcome:"withdraw"});assert.equal(r.modelStatus("p1").samples,0);db.close();
});

test("intégration planificateur et dossier: prévision figée, agent sans autorisation d’envoi",()=>{
 const db=new DatabaseSync(":memory:");const p={...profile,label:"Profil fictif",name:"Candidat fictif"};
 const r=predictiveRepository(db,{clock:()=>now});const repo=applicationRepository(db,{predictive:r,clock:()=>now,jobById:()=>job,allJobs:()=>[job],requireProfile:()=>p,versionById:()=>null,saveVersion:()=>{throw Error("Non autorisé");}});
 const plan=repo.plan(p.id);assert.equal(plan.length,1);assert.equal(plan[0].prediction.method,"rules-baseline");
 const d=repo.create({jobId:job.id,profileId:p.id,expectedProfileVersion:1});assert.deepEqual(d.snapshot.prediction.vector,plan[0].prediction.vector);assert.equal(d.canSend,false);assert.equal(repo.plan(p.id).length,0);
 db.close();
});
