import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {agentEngine,rankCandidates,performanceReport} from "../lib/agents.mjs";
import {certificationRepository,scoreCertifications,CERT_CATALOG} from "../lib/certifications.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {fileURLToPath} from "node:url";

const job={id:"j1",title:"Support SQL fictif",company:"Entreprise fictive",category:"Support / SI",description:"SQL, Oracle, ITIL Foundation. ITIL Foundation.",status:"À étudier",location:"Ville fictive",experience:"0-2 ans"};
const p1={id:"p1",label:"CV SQL fictif",family:"Support / SI",cv:"Candidat fictif\nOracle SQL, documentation et support applicatif."};
const p2={id:"p2",label:"CV QA fictif",family:"QA / Test / DevOps",cv:"Candidat fictif\nCypress, tests et Selenium."};

function fixture({rewrite=async()=> "CV reformulé fictif",aiAvailable=()=>true,hunt=async()=>({results:[job],stats:{added:1}})}={}){
 const db=new DatabaseSync(":memory:"),settingsMap=new Map(),versions=[],jobs=[{...job}],profilesList=[{...p1},{...p2}],get=(k,d=null)=>settingsMap.get(k)??d,set=(k,v)=>settingsMap.set(k,v);
 const profiles={all:()=>profilesList,active:()=>profilesList[0],requireProfile:id=>{const p=profilesList.find(x=>x.id===id);if(!p)throw Error("Introuvable");return p;}};
 const certs=certificationRepository(db);
 const deps={get,set,allJobs:()=>jobs,jobById:id=>jobs.find(j=>j.id===id),profiles,certifications:certs,hunt,saveVersion:(d,text)=>{versions.push({text,profile:d.profileId,job:d.jobId});return "version-"+versions.length;},aiAvailable,aiRewrite:rewrite};
 return {db,engine:agentEngine(db,deps),deps,versions,jobs,profilesList,certs};
}

test("classement et statistiques : meilleur CV explicite, seules les candidatures enregistrées sont comptées",()=>{
 const rank=rankCandidates([job,{...job,id:"j2",status:"Refus"}],[p1,p2]);
 assert.equal(rank.length,1);assert.equal(rank[0].profile.id,p1.id);assert.ok(rank[0].analysis.matched.includes("SQL"));
 const perf=performanceReport([{...job,status:"Entretien",appliedAt:"2026-01-01"},{...job,id:"j2",status:"Candidature envoyée",nextAction:"2026-01-02"},{...job,id:"j3",status:"Refus"}],"2026-01-03");
 assert.equal(perf.applied,2);assert.equal(perf.responded,1);assert.equal(perf.responseRate,50);assert.equal(perf.due,1);
});
test("agents locaux : cycle, dédoublonnage, validation et source inchangée",async()=>{
 const f=fixture();try{
  assert.equal(f.engine.settings().auto,false);assert.equal(f.engine.settings().cloudReview,false);
  f.engine.configure({auto:true,intervalHours:6,maxDrafts:2,minScore:20});assert.equal(f.engine.due(),true);
  const first=await f.engine.run("daily",{},"planifié");assert.equal(first.result.drafts.created,1);assert.equal(first.result.analysis.shortlist[0].profileId,"p1");
  assert.equal(first.result.cloud.attempted,0);assert.equal(f.engine.due(),false);
  const d=f.engine.draftDetail(first.result.drafts.ids[0]);assert.match(d.text,/Oracle SQL/);assert.match(d.text,/OBJECTIF/);
  assert.equal(f.profilesList[0].cv,p1.cv);assert.equal(f.jobs[0].status,"À étudier");assert.equal(f.versions.length,0);
  assert.equal((await f.engine.run("cv")).result.created,0);
  assert.throws(()=>f.engine.approve(d.id,{text:d.text}),/explicitement/);
  const saved=f.engine.approve(d.id,{confirm:true,text:d.text});assert.equal(saved.versionId,"version-1");assert.equal(f.engine.draftDetail(d.id).status,"validé");assert.equal(f.versions[0].profile,"p1");
  assert.throws(()=>f.engine.approve(d.id,{confirm:true,text:d.text}),/déjà été traité/);
  assert.ok(f.engine.status().logs.some(r=>r.trigger==="planifié"&&r.status==="terminé"));
 }finally{f.db.close();}
});
test("brouillon périmé : CV source modifié, consentement spécifique et régénération",async()=>{
 const f=fixture();try{f.engine.configure({minScore:20});
  const id=(await f.engine.run("cv")).result.ids[0];f.profilesList[0].cv+="\nMise à jour fictive.";
  assert.equal(f.engine.draftDetail(id).stale,true);
  assert.throws(()=>f.engine.approve(id,{confirm:true,text:"CV fictif"}),/relecture explicite/);
  const result=await f.engine.run("cv");assert.equal(result.result.created,1);
  f.engine.dismiss(result.result.ids[0]);assert.equal(f.engine.draftDetail(result.result.ids[0]).status,"écarté");
 }finally{f.db.close();}
});
test("IA cloud : consentement, plafond persistant et proposition indépendante",async()=>{
 let calls=0;const f=fixture({rewrite:async(j,p)=>{calls++;assert.equal(j.id,"j1");assert.equal(p.id,"p1");return "Proposition IA fictive";}});
 try{
  assert.throws(()=>f.engine.configure({cloudReview:true,cloudDailyLimit:1}),/Consentement/);
  f.engine.configure({minScore:20,cloudReview:true,cloudDailyLimit:1,cloudConsent:true});
  const result=await f.engine.run("cv");const id=result.result.ids[0],d=f.engine.draftDetail(id);
  assert.equal(result.result.cloud.improved,1);assert.equal(d.aiProposal,"Proposition IA fictive");assert.match(d.text,/Oracle SQL/);assert.equal(f.versions.length,0);
  f.jobs.push({...job,id:"j2"});
  const restarted=agentEngine(f.db,f.deps);assert.equal(restarted.status().cloud.used,1);
  const next=await restarted.run("cv");assert.equal(next.result.created,1);assert.equal(next.result.cloud.attempted,0);assert.equal(calls,1);
  assert.throws(()=>restarted.configure({cloudDailyLimit:3}),/Consentement/);
  restarted.configure({cloudReview:false});assert.equal(restarted.status().cloud.enabled,false);
 }finally{f.db.close();}
});
test("Job Hunter : appel injecté, import et verrou d'exécution",async()=>{
 let release;const f=fixture({hunt:async()=>new Promise(r=>{release=r;})});
 try{
  const running=f.engine.run("hunter",{presetId:"recherche"},"manuel");
  await assert.rejects(f.engine.run("hunter",{presetId:"recherche"}),/déjà en cours/);
  assert.equal((await f.engine.run("analyst")).status,"terminé","un autre agent travaille pendant la recherche");
  release({results:[job],stats:{added:1,duplicates:0}});assert.equal((await running).result.added,1);
 }finally{f.db.close();}
});
test("certifications : mentions directes, compétences liées, suivi vérifié et profil vide",()=>{
 const db=new DatabaseSync(":memory:");try{
  const c=certificationRepository(db),r=scoreCertifications(c.all(),[job,{...job,id:"j2",description:"Oracle SQL",title:"SQL fictif"},{...job,id:"j3",status:"Archivée"}],p1);
  const itil=r.certifications.find(x=>x.id==="itil-foundation"),oracle=r.certifications.find(x=>x.id==="oracle-sql");
  assert.equal(r.total,2);assert.equal(itil.directCount,1);assert.equal(itil.gapCount,1);assert.equal(oracle.directCount,0);assert.equal(oracle.relatedCount,2);assert.equal(oracle.gapCount,0);
  assert.equal(scoreCertifications(c.all(),[job],{id:"empty",cv:""}).certifications.find(x=>x.id==="itil-foundation").gapCount,null);
  assert.equal(c.requireCert("redis-university").kind,"Attestation de formation");
  assert.throws(()=>c.update("itil-foundation",{status:"Obtenue"}),/obtention/);
  assert.throws(()=>c.update("itil-foundation",{costEur:100}),/vérification du prix/);
  const updated=c.update("itil-foundation",{status:"Obtenue",obtainedDate:"2026-01-03",costEur:100,priceCheckedOn:"2026-01-01"});assert.equal(updated.progress,100);assert.equal(c.requireCert("itil-foundation").costEur,100);
  const custom=c.create({name:"Certificat fictif",issuer:"Organisme fictif",url:"https://example.invalid",family:"Support / SI",skillText:"SQL",aliasText:"CERT-DEMO"});assert.ok(custom.custom);assert.ok(c.requireCert(custom.id).skills.includes("SQL"));
 }finally{db.close();}
});
test("API agents et certifications : approbation sans envoyer, persistance après redémarrage",{timeout:90000},async()=>{
 const root=path.dirname(path.dirname(fileURLToPath(import.meta.url))),dir=fs.mkdtempSync(path.join(os.tmpdir(),"jobpilot-agent-test-")),port=4378,origin="http://localhost:"+port;
 let child,csrf;const start=async()=>{child=spawn(process.execPath,["--import",new URL("./fixtures/calm-load.mjs",import.meta.url).href,"server.mjs"],{cwd:root,env:{...process.env,PORT:String(port),JOBPILOT_DATA:dir},stdio:["ignore","pipe","pipe"]});await Promise.race([once(child.stdout,"data"),once(child,"exit").then(()=>{throw Error("Server failed to start");})]);const boot=await (await fetch(origin+"/api/bootstrap")).json();csrf=boot.csrf;};
 const stop=async()=>{if(child?.exitCode===null){child.kill();await once(child,"exit");}};
 const req=async(url,method="GET",body)=>{const r=await fetch(origin+url,{method,headers:{"Content-Type":"application/json","Origin":origin,"X-Jobpilot-CSRF":csrf},...(body!==undefined?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};};
 try{
  await start();assert.equal((await req("/api/agents/status")).data.pending,0);assert.equal((await req("/api/certifications")).data.certifications.length,CERT_CATALOG.length);
  assert.equal((await req("/api/agents/run","POST",{agent:"hunter"})).status,400);
  assert.equal((await req("/api/agents/config","POST",{cloudReview:true})).status,400);
  await req("/api/profile","PATCH",{cv:p1.cv});
  await req("/api/jobs","POST",{title:job.title,company:job.company,category:job.category,description:job.description});
  await req("/api/agents/config","POST",{minScore:20,maxDrafts:2});
  const run=await req("/api/agents/run","POST",{agent:"daily"});assert.equal(run.status,200,JSON.stringify([run.data,(await req("/api/queue")).data.tasks?.map(t=>[t.role,t.state,t.defer_reason])]));assert.equal(run.data.result.drafts.created,1);
  const id=run.data.result.drafts.ids[0],d=(await req("/api/agents/drafts/"+id)).data;
  assert.equal((await req("/api/agents/drafts/"+id+"/rewrite","POST",{})).status,400);
  assert.equal((await req("/api/agents/drafts/"+id+"/approve","POST",{confirm:true,text:d.text})).status,201);
  let boot=(await req("/api/bootstrap")).data;assert.equal(boot.jobs[0].status,"À étudier");assert.equal(boot.profile.cv,p1.cv);assert.equal(boot.versions.length,1);
  assert.equal((await req("/api/certifications/itil-foundation","PATCH",{status:"En cours",progress:35})).status,200);
  await stop();await start();const status=(await req("/api/agents/status")).data;assert.equal(status.drafts[0].status,"validé");assert.ok(status.logs.length);
  assert.equal((await req("/api/certifications")).data.certifications.find(c=>c.id==="itil-foundation").progress,35);
 }finally{await stop();const resolved=path.resolve(dir);assert.ok(resolved.startsWith(path.resolve(os.tmpdir())+path.sep+"jobpilot-agent-test-"));fs.rmSync(resolved,{recursive:true,force:true});}
});
