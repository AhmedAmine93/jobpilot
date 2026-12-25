import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {validatedCandidate,candidateSkillEvidence,candidateSearch,emptyCandidate} from "../lib/candidate-profile.mjs";
import {profileRepository} from "../lib/profiles.mjs";
import {activityRepository} from "../lib/activity.mjs";
import {agentContext,agentInput} from "../lib/agent-contracts.mjs";
import {hardwareInfo} from "../lib/hardware.mjs";
import {rankCandidates} from "../lib/agents.mjs";
import {scoreCertifications,CERT_CATALOG} from "../lib/certifications.mjs";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {fileURLToPath} from "node:url";
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const job={id:"fictitious-job",title:"Démo SQL Docker",company:"Entreprise fictive",description:"SQL Docker Terraform",skills:"SQL, Docker, Terraform",status:"À étudier",experience:"2 ans",salary:"40k €/an",contract:"CDI",category:"Bases de données"};
const candidate=()=>({...emptyCandidate(),skills:[{id:"s1",name:"SQL",level:3},{id:"s2",name:"Docker",level:2},{id:"s3",name:"Terraform",level:0}],experiences:[{id:"e1",title:"Projet fictif",organization:"Laboratoire fictif",start:"2023-01-01",end:"2024-01-01",skillIds:["s1","s2"]}],certifications:[{id:"c1",title:"Programme fictif",status:"visée",skillIds:["s2"]}],target:{...emptyCandidate().target,keywords:"SQL",location:"France",maxExperience:3,minSalary:35000,contract:"CDI"}});
test("profil : validation des niveaux, dates, identifiants, preuves et séparation du CV",()=>{
 const c=validatedCandidate(candidate());const a=candidateSkillEvidence({id:"principal",version:2,cv:"CV fictif\nSQL",candidate:c},job);
 assert.ok(a.matched.includes("SQL"));assert.ok(!a.matched.includes("Docker"));assert.ok(a.declaredMatches.includes("Docker"));assert.ok(!a.declaredMatches.includes("Terraform"));
 assert.equal(a.skillEvidence.find(x=>x.name==="Docker").linkedSources.length,1);assert.equal(a.skillEvidence.find(x=>x.name==="Docker").linkedSources[0].kind,"experience");
 assert.ok(a.profileCoverage>a.coverage);assert.equal(a.criteria.pass,true);
 assert.equal(candidateSearch({candidate:c,label:"Démo"}).auto,false);
 for(const transform of [
  b=>b.skills[0].level=6,b=>b.experiences[0].skillIds=["absent"],b=>b.experiences[0].end="2020-01-01",b=>b.certifications[0].status="obtenue",b=>b.certifications[0].obtained="2024-01-01",b=>b.skills.push({...b.skills[0],id:"nouveau"}),b=>b.target.days=31
 ]){const b=candidate();transform(b);assert.throws(()=>validatedCandidate(b));}
});
test("profil : migration compatible, isolation des profils et conflit de version",()=>{
 const db=new DatabaseSync(":memory:"),settings=new Map([["profile",{name:"Démo",cv:"CV fictif",headline:"",location:"",source:"Saisie locale"}]]);
 try{const p=profileRepository(db,{get:(k,d)=>settings.get(k)??d,set:(k,v)=>settings.set(k,v),dataDir:os.tmpdir()});
 const original=p.active();assert.equal(original.version,1);assert.deepEqual(original.candidate.skills,[]);const updated=p.updateCandidate(original.id,{expectedVersion:1,candidate:candidate()});assert.equal(updated.version,2);assert.equal(updated.cv,original.cv);
 assert.throws(()=>p.updateCandidate(original.id,{expectedVersion:1,candidate:emptyCandidate()}),e=>e.status===409);
 const other=p.create({label:"Autre",activate:false});assert.equal(other.candidate.skills.length,0);assert.equal(p.requireProfile(original.id).candidate.skills.length,3);
 assert.throws(()=>p.update(original.id,{expectedVersion:1,cv:"écrasement"}),e=>e.status===409);
 }finally{db.close();}
});
test("analyse : critères profil et compétences déclarées sans les ajouter au CV",()=>{
 const p={id:"p",label:"Démo",cv:"CV fictif SQL",candidate:validatedCandidate(candidate()),version:2};
 const rows=rankCandidates([job,{...job,id:"senior",experience:"8 ans"}],[p]);
 assert.equal(rows.length,1);assert.equal(rows[0].job.id,job.id);
 const cert=scoreCertifications(CERT_CATALOG,[job],p);assert.equal(cert.skills.find(x=>x.skill==="Docker").source,"profile");assert.equal(cert.skills.find(x=>x.skill==="Terraform").present,false);
});
test("événements : dédoublonnage, outbox transactionnelle, curseur, lectures et scopes",()=>{
 const db=new DatabaseSync(":memory:");try{const a=activityRepository(db);
 const first=a.emit("offer.discovered",{actor:"hunter",entityKind:"job",entityId:"a",dedup:"a"});
 assert.ok(first);assert.equal(a.emit("offer.discovered",{actor:"hunter",entityKind:"job",entityId:"a",dedup:"a"}),null);
 a.emit("profile.updated",{actor:"candidate",profileId:"p1",entityKind:"profile",entityId:"p1",dedup:1});
 a.emit("profile.updated",{actor:"candidate",profileId:"p2",entityKind:"profile",entityId:"p2",dedup:1});
 const l=a.list({profileId:"p1",after:0,limit:1});assert.equal(l.events.length,1);assert.equal(l.hasMore,true);
 assert.equal(a.list({profileId:"p1",after:l.cursor}).events[0].profile_id,"p1");
 assert.equal(a.markRead("p1",a.list({profileId:"p1"}).latest).unread,0);assert.equal(a.list({profileId:"p2"}).unread,2);
 assert.throws(()=>a.emit("untrusted",{actor:"hunter"}));assert.throws(()=>a.emit("agent.started",{actor:"untrusted"}));
 db.exec("BEGIN");a.emit("agent.started",{actor:"cv"});db.exec("ROLLBACK");assert.equal(a.backup().length,3);assert.equal(db.prepare("SELECT COUNT(*) AS n FROM career_activity_outbox").get().n,3);
 assert.throws(()=>a.markRead("p1",999));assert.throws(()=>a.list({after:-1}));
 assert.ok(!JSON.stringify(a.list()).includes("dedup_key"));
 }finally{db.close();}
});
test("contrats : capacités fixes, paramètres refusés et absence d'envoi",()=>{
 let count=0;const ctx=agentContext("hunter",{hunt:p=>{count++;return p;},send:()=>{throw Error("Interdit");},rank:()=>{}});
 assert.deepEqual(ctx.capabilities,["hunt"]);assert.equal(ctx.call("hunt","preset"),"preset");assert.equal(count,1);
 assert.throws(()=>ctx.call("send"),e=>e.status===403);assert.throws(()=>ctx.call("rank"),e=>e.status===403);
 assert.throws(()=>agentInput("hunter",{presetId:"test",capabilities:["send"]}));assert.throws(()=>agentInput("analyst",{presetId:"test"}));assert.throws(()=>agentContext("__proto__",{}));
});
test("diagnostic : faible RAM, pression mémoire, quatre choix et absence de GPU inventé",()=>{
 const info=(total,free)=>hardwareInfo({gpu:"Non détecté",totalBytes:total*1073741824,freeBytes:free*1073741824,cores:4,platform:"linux",arch:"x64"});
 assert.equal(info(4,3).recommended,"ultra-light");assert.equal(info(16,3).recommended,"ultra-light");assert.equal(info(16,10).recommended,"balanced");assert.equal(info(64,30).recommended,"powerful");assert.equal(info(16,10).gpu,"Non détecté");assert.equal(Object.keys(info(16,10).presets).length,4);
});
test("API v1.5 : profil, veille, cycle, événements, lecture et reprise sans fournisseur externe",{timeout:30000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"jobpilot-foundation-")),port=4388,origin="http://localhost:"+port;let child,csrf;
 const start=async()=>{child=spawn(process.execPath,["server.mjs"],{cwd:root,env:{...process.env,PORT:String(port),JOBPILOT_DATA:dir},stdio:["ignore","pipe","pipe"]});await Promise.race([once(child.stdout,"data"),once(child,"exit").then(()=>{throw Error("Serveur non lancé");})]);csrf=(await req("/api/bootstrap")).data.csrf;assert.equal((await req("/api/workshop/resources","POST",{confirm:true,maxLoadPerCore:8})).status,200);};
 const stop=async()=>{if(child?.exitCode===null){child.kill();await once(child,"exit");if(process.platform==="win32")fs.rmSync(path.join(dir,".jobpilot.lock"),{force:true});}};
 const req=async(url,method="GET",body,valid=true)=>{const r=await fetch(origin+url,{method,headers:{"Content-Type":"application/json","Origin":origin,"X-Jobpilot-CSRF":valid?csrf||"":"invalid"},...(body!==undefined?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};};
 try{
  await start();const begin=await req("/api/candidate");assert.equal(begin.data.version,1);
  const c=candidate();assert.equal((await req("/api/candidate","PATCH",{expectedVersion:1,candidate:c},false)).status,403);
  const save=await req("/api/candidate","PATCH",{expectedVersion:1,candidate:c});assert.equal(save.status,200);assert.equal(save.data.version,2);
  assert.equal((await req("/api/candidate","PATCH",{expectedVersion:1,candidate:c})).status,409);
  assert.equal((await req("/api/candidate/search","POST",{expectedVersion:2})).data.auto,false);
  const cv=await req("/api/profile","PATCH",{cv:"CV fictif\nExpérience SQL sur un projet fictif.",expectedVersion:2});assert.equal(cv.data.profile.version,3);
  const added=await req("/api/jobs","POST",job);assert.equal(added.status,201);const jid=added.data.id;
  assert.equal((await req("/api/agents/config","POST",{minScore:20})).status,200);
  assert.equal((await req("/api/hardware/preset","POST",{preset:"ultra-light"})).status,200);
  const r=await req("/api/agents/run","POST",{agent:"cv"});assert.equal(r.status,200,JSON.stringify([r.data,(await req("/api/queue")).data.tasks?.map(t=>[t.role,t.state,t.defer_reason])]));assert.equal(r.data.result.created,1);
  const did=r.data.result.ids[0];assert.equal((await req("/api/agents/drafts/"+did)).data.profileVersion,3);
  assert.equal((await req("/api/candidate","PATCH",{expectedVersion:3,candidate:c})).status,200);
  assert.equal((await req("/api/agents/drafts/"+did+"/approve","POST",{confirm:true,acknowledgeStale:true,text:"CV fictif"})).status,409);
  await req("/api/mail/import","POST",{subject:"Entretien",preview:"Proposition d’entretien",address:"secret@example.invalid"});
  await req("/api/mail/import","POST",{subject:"Refus",preview:"Votre candidature non retenue"});
  await req("/api/mail/import","POST",{subject:"Proposition",preview:"Promesse d'embauche"});
  await req("/api/jobs/"+jid,"PATCH",{status:"Candidature envoyée"});
  const activity=(await req("/api/activity?after=0&limit=100")).data;
  for(const type of ["profile.updated","offer.discovered","agent.started","offer.analyzed","cv.analysis.completed","cv.revision.completed","cv.review.requested","agent.completed","interview.detected","application.rejection.received","application.offer.received","application.submission.recorded"])assert.ok(activity.events.some(e=>e.event_type===type),type);
  assert.ok(!JSON.stringify(activity).includes("secret@example.invalid"));
  assert.equal((await req("/api/activity/read","POST",{through:activity.latest})).data.unread,0);
  assert.equal((await req("/api/activity?after=-1")).status,400);
  const before=activity.latest;await stop();await start();
  assert.equal((await req("/api/activity?after="+before)).data.events.length,0);
  assert.equal((await req("/api/activity")).data.unread,0);assert.equal((await req("/api/candidate")).data.version,4);
  const backup=(await req("/api/backup")).data;assert.ok(backup.activity.length>0);assert.equal(backup.inference.settings.mode,"rules");assert.deepEqual(backup.inference.stats,[]);
 }finally{await stop();fs.rmSync(dir,{recursive:true,force:true});}
});
