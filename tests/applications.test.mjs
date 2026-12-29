import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {createHash} from "node:crypto";
import {applicationRepository,proposal} from "../lib/applications.mjs";
import {emptyCandidate} from "../lib/candidate-profile.mjs";
import {activityRepository} from "../lib/activity.mjs";
import {agentContext} from "../lib/agent-contracts.mjs";

const date="2026-12-21",start=Date.parse(date+"T10:00:00Z");
const profile=(id="p1")=>({id,label:"Profil fictif",name:"Personne fictive",headline:"Support SQL",location:"Ville fictive",version:1,cv:"Personne fictive\nEXPÉRIENCE\nSQL, Oracle, API REST.",candidate:{...emptyCandidate(),certifications:[{title:"Qualification fictive",organization:"Organisme fictif",status:"obtenue",obtained:"2026-01-01",expiry:"2027-01-01"},{title:"Non obtenue",status:"en cours"},{title:"Expirée",status:"obtenue",obtained:"2020-01-01",expiry:"2021-01-01"}]}});
const job=(id="j1",extra={})=>({id,title:"DBA SQL",company:"Entreprise fictive",location:"Ville fictive",category:"Bases de données",description:"Oracle SQL et Terraform",url:"https://example.invalid/job/"+id,linkType:"source",status:"À étudier",...extra});
const expected=d=>({expectedRevision:d.revision,digest:d.digest});
const approve=d=>({...expected(d),confirm:true,factsReviewed:true});
const form=(d,patch={})=>({...expected(d),cv:d.snapshot.cv,subject:d.snapshot.subject,body:d.snapshot.body,recipient:d.snapshot.recipient,answers:Object.fromEntries(d.snapshot.answers.map(q=>[q.id,q.answer])),customQuestions:d.snapshot.customQuestions,...patch});
function setup({transport,legacy=new Set()}={}){
 const db=new DatabaseSync(":memory:"),activity=activityRepository(db),profiles=new Map([["p1",profile()],["p2",profile("p2")]]),jobs=new Map([["j1",job()],["j2",job("j2")],["j3",job("j3",{status:"Candidature envoyée",appliedAt:date})]]),versions=new Map(),calls=[],recorded=[];
 let time=start,acct={ref:"account-fixture",label:"Compte fictif"},n=0;
 const options={activity,jobById:id=>jobs.get(id),allJobs:()=>[...jobs.values()],requireProfile:id=>profiles.get(id),versionById:id=>versions.get(id),saveVersion:d=>{const id="v-"+(++n);versions.set(id,{id,job_id:d.jobId,profile_id:d.profileId,text:d.cv});return id;},onRecorded:(id,proof)=>{recorded.push({id,...proof});jobs.set(id,{...jobs.get(id),status:"Candidature envoyée",appliedAt:proof.date});},account:()=>acct,legacyAttempt:id=>legacy.has(id),clock:()=>time,send:async x=>{calls.push(x);if(transport)await transport(x);}};
 const repo=applicationRepository(db,options);
 return {db,activity,repo,options,profiles,jobs,versions,calls,recorded,tick:n=>time+=n,account:x=>acct=x,create:(jobId="j1",profileId="p1",versionId=null)=>repo.create({jobId,profileId,expectedProfileVersion:profiles.get(profileId).version,versionId})};
}
test("Application Planner : CV factuel, données inconnues, qualifications obtenues et aucune action externe",()=>{
 const f=setup(),d=f.create(),s=d.snapshot;
 assert.match(s.cv,/SQL, Oracle, API REST/);assert.ok(!s.analysis.matched.includes("Terraform"));assert.ok(s.analysis.gaps.includes("Terraform"));
 assert.match(s.answers.find(q=>q.id==="certifications").answer,/Qualification fictive/);
 assert.doesNotMatch(s.answers.find(q=>q.id==="certifications").answer,/Non obtenue|Expirée/);
 for(const id of ["salary","availability","workAuthorization","email","phone"])assert.equal(s.answers.find(q=>q.id===id).answer,"");
 assert.equal(f.calls.length,0);assert.equal(f.versions.size,0);assert.equal(f.jobs.get("j1").status,"À étudier");assert.equal(f.profiles.get("p1").cv,profile().cv);
 assert.equal(f.repo.plan("p1").length,1);assert.equal(f.repo.plan("p1")[0].jobId,"j2");
 assert.throws(()=>agentContext("application",{send:()=>{}}).call("send"),/périmètre/);
 assert.equal(f.repo.list("p2").length,0);
 f.db.close();
});
test("Dossier unique par offre même entre profils ; refus de version étrangère et de candidature déjà déposée",()=>{
 const f=setup({legacy:new Set(["j2"])});
 f.versions.set("v-other",{id:"v-other",job_id:"j1",profile_id:"p2",text:"CV autre"});
 assert.throws(()=>f.create("j1","p1","v-other"),/correspond/);
 const d=f.create();assert.equal(f.create().id,d.id);
 assert.throws(()=>f.create("j1","p2"),/autre profil/);
 assert.throws(()=>f.create("j2"),/existe/);assert.throws(()=>f.create("j3"),/existe/);
 assert.throws(()=>f.repo.detail(d.id,"p2"),e=>e.status===404);
 f.db.close();
});
test("Révisions immuables, réponses personnalisées et approbation sans écrasement du CV",()=>{
 const f=setup(),d=f.create();
 const edited=f.repo.edit(d.id,form(d,{cv:d.snapshot.cv+"\nCV relu",recipient:"recruteur@example.invalid",customQuestions:[{question:"Question fictive",answer:""}]}));
 assert.equal(edited.revision,2);assert.equal(f.repo.history(d.id,1).snapshot.cv,d.snapshot.cv);
 assert.throws(()=>f.repo.edit(d.id,form(d)),/modifié/);
 assert.throws(()=>f.repo.approve(d.id,approve(edited)),/obligatoires/);
 const done=f.repo.edit(d.id,form(edited,{customQuestions:[{question:"Question fictive",answer:"Réponse personnelle"}]}));
 assert.throws(()=>f.repo.approve(d.id,{...expected(done),confirm:true}),/faits/);
 assert.throws(()=>f.repo.approve(d.id,approve(done),"p2"),e=>e.status===404);
 const a=f.repo.approve(d.id,approve(done),"p1");
 assert.equal(a.state,"approved");assert.equal(f.calls.length,0);assert.equal(f.versions.size,1);
 assert.equal(f.versions.get(a.approvedVersionId).text,done.snapshot.cv);
 assert.equal(f.jobs.get("j1").status,"À étudier");
 assert.equal(createHash("sha256").update(f.repo.pdf(a.id)).digest("hex"),a.pdfSha256);
 assert.throws(()=>f.repo.approve(d.id,approve(done)),/révision exacte/);
 assert.ok(f.activity.list({profileId:"p1"}).events.some(e=>e.event_type==="application.dossier.approved"));
 assert.ok(!f.activity.list({profileId:"p2"}).events.some(e=>e.event_type==="application.dossier.approved"));
 assert.ok(!JSON.stringify(f.activity.backup()).includes("Réponse personnelle"));
 f.db.close();
});
test("Changement de profil ou d’offre : un dossier obsolète doit être régénéré sans perdre l’historique",()=>{
 const f=setup(),d=f.create();f.profiles.get("p1").version++;
 assert.equal(f.repo.detail(d.id).stale,true);
 assert.throws(()=>f.repo.approve(d.id,approve(d)),/changé/);
 const fresh=f.repo.regenerate(d.id,{...expected(d),confirm:true});assert.equal(fresh.revision,2);assert.equal(fresh.stale,false);
 const a=f.repo.approve(d.id,approve(fresh));f.jobs.get("j1").description+=" Modification";
 assert.throws(()=>f.repo.prepareSend(d.id,{...expected(a),confirm:true}),/changé/);
 assert.equal(f.repo.history(d.id,1).snapshot.profile.version,1);
 f.db.close();
});
test("Dépôt portail déclaré : preuve exigée, version liée, aucun deuxième dépôt",()=>{
 const f=setup(),d=f.create(),a=f.repo.approve(d.id,approve(d));
 assert.throws(()=>f.repo.record(a.id,{...expected(a),confirm:true,channel:"portal",date,reference:""}),/invalide/);
 const r=f.repo.record(a.id,{...expected(a),confirm:true,channel:"portal",date,reference:"Accusé de réception fictif consulté"});
 assert.equal(r.state,"recorded");assert.equal(r.proof.state,"declared_by_candidate");
 assert.equal(f.recorded[0].versionId,a.approvedVersionId);
 assert.equal(f.calls.length,0);
 assert.throws(()=>f.repo.record(a.id,{...expected(a),confirm:true,channel:"portal",date,reference:"bis"}),/déjà/);
 assert.throws(()=>f.repo.reopen(a.id,{...expected(a),confirm:true}),/réouvrable/);
 f.db.close();
});
test("Outlook : autorisation liée au compte, au PDF, à la révision et expiration",async()=>{
 const f=setup(),d=f.create();const e=f.repo.edit(d.id,form(d,{recipient:"recruteur@example.invalid"}));let a=f.repo.approve(d.id,approve(e));
 const auth=()=>f.repo.prepareSend(a.id,{...expected(a),confirm:true});
 let token=auth();f.account({ref:"other",label:"Autre compte"});
 const send=()=>f.repo.execute(a.id,{authorizationId:token.authorizationId,digest:token.digest,confirm:true});
 await assert.rejects(send,/Autorisation/);f.account({ref:"account-fixture",label:"Compte fictif"});
 token=auth();f.tick(5*60000);await assert.rejects(send,/expirée/);
 token=auth();await assert.rejects(f.repo.execute(a.id,{...token,digest:"0".repeat(64),confirm:true}),/Autorisation/);
 let reopened=f.repo.reopen(a.id,{...expected(a),confirm:true});a=f.repo.approve(a.id,approve(reopened));await assert.rejects(send,/Autorisation/);
 token=auth();const r=await send();assert.equal(r.state,"accepted");assert.equal(f.calls.length,1);assert.equal(f.calls[0].to,"recruteur@example.invalid");
 assert.equal(createHash("sha256").update(f.calls[0].pdf).digest("hex"),r.pdfSha256);assert.equal(r.proof.state,"accepted_by_provider");
 await assert.rejects(send,/déjà traité/);assert.equal(f.calls.length,1);
 f.db.close();
});
test("Échec Outlook ou redémarrage pendant l’envoi : état incertain, pas de réessai, réconciliation humaine",async()=>{
 const f=setup({transport:async()=>{throw Error("fixture-private-response");}}),d=f.create(),e=f.repo.edit(d.id,form(d,{recipient:"recruteur@example.invalid"})),a=f.repo.approve(d.id,approve(e));
 const t=f.repo.prepareSend(a.id,{...expected(a),confirm:true});
 const r=await f.repo.execute(a.id,{authorizationId:t.authorizationId,digest:t.digest,confirm:true});assert.equal(r.state,"uncertain");assert.ok(!JSON.stringify(r).includes("fixture-private-response"));assert.equal(f.recorded.length,0);
 assert.throws(()=>f.repo.prepareSend(a.id,{...expected(a),confirm:true}),/Validation/);
 assert.throws(()=>f.repo.record(a.id,{...expected(a),confirm:true,channel:"portal",date,reference:"Portail fictif"}),/messagerie/);
 const rec=f.repo.record(a.id,{...expected(a),confirm:true,channel:"email",date,reference:"Éléments envoyés vérifiés par le candidat"});
 assert.equal(rec.state,"recorded");assert.equal(f.recorded.length,1);
 const second=f.create("j2"),secondApproved=f.repo.approve(second.id,approve(second));
 f.db.prepare("UPDATE career_applications SET state='sending' WHERE id=?").run(second.id);
 const restarted=applicationRepository(f.db,f.options);assert.equal(restarted.detail(secondApproved.id).state,"uncertain");assert.equal(f.calls.length,1);
 f.db.close();
});
test("Dépôt déclaré juste après minuit : la date du jour est celle du candidat, pas celle de Londres",()=>{
 const zone=process.env.TZ;process.env.TZ="Europe/Paris";const f=setup();
 try{
  let d=f.create();d=f.repo.edit(d.id,form(d));d=f.repo.approve(d.id,approve(d));
  f.tick(Date.parse("2026-12-29T23:30:00Z")-start);
  const record=day=>f.repo.record(d.id,{...expected(d),confirm:true,channel:"portal",date:day,reference:"Accusé fictif"});
  assert.throws(()=>record("2026-12-31"),/Date de dépôt invalide/);
  assert.equal(record("2026-12-30").state,"recorded","il est 0 h 30 à Paris");
 }finally{if(zone===undefined)delete process.env.TZ;else process.env.TZ=zone;f.db.close();}
});
