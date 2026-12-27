import test from "node:test";
import {openData} from "./helpers/server.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {fileURLToPath} from "node:url";
import {DatabaseSync} from "node:sqlite";
import {createCvPdf} from "../lib/cv-pdf.mjs";
import {guardedFetch} from "./helpers/server.mjs";
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
test("base initialement vide, import local, suivi persistant et sécurité",{timeout:90000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"jobpilot-test-")),port=4376,origin="http://localhost:"+port;
 let child,csrf;const start=async()=>{child=spawn(process.execPath,["server.mjs"],{cwd:root,env:{...process.env,PORT:String(port),JOBPILOT_DATA:dir},stdio:["ignore","pipe","pipe"]});await Promise.race([once(child.stdout,"data"),once(child,"exit").then(()=>{throw Error("Server failed to start");})]);};
 const stop=async()=>{if(child?.exitCode===null){child.kill();await once(child,"exit");}};
 const guarded=guardedFetch(origin);
 const req=async(u,method="GET",body,valid=true)=>{const r=await guarded(origin+u,{method,headers:{"Content-Type":"application/json","Origin":origin,"X-Jobpilot-CSRF":valid?csrf||"":"invalid"},...(body!==undefined?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};};
 try{
  await start();let r=await req("/api/bootstrap");assert.equal(r.status,200);csrf=r.data.csrf;assert.equal(r.data.jobs.length,0);assert.equal(r.data.demo,false);assert.equal(r.data.profile.cv,"");assert.equal(r.data.outlook.connected,false);
  assert.equal(r.data.watch.availabilitySchedule.enabled,false);
  const monitorConfig={expectedVersion:0,enabled:true,intervalHours:6,batchSize:2,confirm:true};
  assert.equal((await req("/api/watch/availability","POST",monitorConfig,false)).status,403);
  assert.equal((await req("/api/watch/availability","POST",{...monitorConfig,confirm:false})).status,400);
  assert.equal((await req("/api/watch/availability","POST",monitorConfig)).data.enabled,true);
  assert.equal((await req("/api/watch/availability","POST",monitorConfig)).status,409);
  assert.equal((await req("/api/queue/tasks","POST",{agent:"availability",confirm:true})).status,403);
  assert.equal((await req("/api/watch/availability","POST",{expectedVersion:1,enabled:false,intervalHours:12,batchSize:2})).data.enabled,false);

  const sample={title:"Poste fictif SQL",company:"Entreprise fictive",category:"Bases de données",url:"https://example.invalid/test",description:"Oracle SQL Terraform"};
  r=await req("/api/jobs/import","POST",{jobs:[sample,sample,{title:"Invalide"}]});assert.deepEqual(r.data,{added:1,duplicates:1,invalid:1,conflicts:0});
  r=await req("/api/bootstrap");const id=r.data.jobs[0].id;assert.equal(r.data.jobs.length,1);assert.equal(r.data.jobs[0].index,0);
  const cv="Candidat fictif\nProfil ingénierie logicielle et données.\nCompétences : Oracle, SQL, PostgreSQL, API REST, tests et documentation.";
  assert.equal((await req("/api/profile","PATCH",{name:"Candidat fictif",cv})).status,200);
  assert.equal((await req("/api/jobs/"+id,"PATCH",{status:"Candidature envoyée"},false)).status,403);
  r=await req("/api/jobs/"+id,"PATCH",{status:"Candidature envoyée",notes:"Test isolé"});assert.equal(r.status,200);assert.ok(r.data.appliedAt);assert.ok(r.data.nextAction);
  const duplicate=await req("/api/jobs/import","POST",{jobs:[{...sample,url:sample.url+"?utm_source=fixture",source:"Source fictive",sourceId:"FAKE_REF"}]});
  assert.equal(duplicate.data.duplicates,1);
  const maintained=(await req("/api/bootstrap")).data.jobs.find(j=>j.id===id);
  assert.equal(maintained.status,"Candidature envoyée");assert.equal(maintained.notes,"Test isolé");assert.ok(maintained.sources.some(x=>x.sourceId==="FAKE_REF"));
  assert.equal((await req("/api/jobs/availability/check","POST",{ids:[id],confirm:true},false)).status,403);
  assert.equal((await req("/api/jobs/availability/check","POST",{ids:[id],confirm:false})).status,400);
  assert.equal((await req("/api/jobs/availability/check","POST",{ids:[id],confirm:true,url:"http://127.0.0.1:4376"})).status,400);
  r=await req("/api/jobs/availability/check","POST",{ids:[id],confirm:true});assert.equal(r.status,200);assert.equal(r.data.results[0].availability,"Non confirmée");assert.ok(r.data.results[0].report.checks.every(c=>c.state==="unknown"));
  const verified=(await req("/api/bootstrap")).data.jobs.find(j=>j.id===id);assert.equal(verified.status,"Candidature envoyée");assert.equal(verified.notes,"Test isolé");assert.equal(verified.health.history.length,1);
  const addedAgain=await req("/api/jobs","POST",{...sample});assert.equal(addedAgain.status,200);assert.equal(addedAgain.data.id,id);assert.equal(addedAgain.data.duplicate,true);

  r=await req("/api/analysis/"+id);assert.ok(r.data.matched.includes("Oracle"));assert.ok(r.data.gaps.includes("Terraform"));
  const v=await req("/api/versions","POST",{jobId:id,label:"Version de test",text:r.data.cv});assert.equal(v.status,201);assert.equal((await req("/api/versions/"+v.data.id)).status,200);
  const m=await req("/api/mail/import","POST",{sender:"Entreprise fictive",subject:"Entretien",preview:"Proposition d'entretien"});assert.equal(m.data.category,"Entretien");
  assert.equal((await req("/api/mail/link","POST",{mailId:m.data.id,jobId:id,status:"Entretien"})).status,200);
  assert.equal((await req("/api/outlook/sync","POST",{})).status,401);
  assert.equal((await req("/api/gmail/sync","POST",{})).status,401);
  assert.equal((await req("/api/gmail/config","POST",{clientId:"mock.apps.googleusercontent.com",clientSecret:"mock-gmail-secret",auto:false})).status,200);
  const google=await req("/api/gmail/connect","POST",{});assert.equal(new URL(google.data.url).hostname,"accounts.google.com");assert.match(google.data.url,/gmail.readonly/);
  assert.equal((await req("/api/imap/config","POST",{provider:"unknown",user:"test@example.invalid",password:"bad"})).status,400);
  assert.equal((await req("/api/imap/config","POST",{provider:"yahoo",user:"test@example.invalid",password:"mock-imap-secret"})).status,200);
  assert.equal((await req("/api/inference/config","POST",{mode:"hybrid",strategy:true,confirm:true})).status,400);
  assert.equal((await req("/api/inference/config","POST",{mode:"local",model:"qwen2.5:1.5b",localLimit:1})).status,200);
  assert.equal((await req("/api/inference/config","POST",{mode:"local",model:"something:cloud"})).status,400);
  const privacy=(await req("/api/bootstrap")).data,privateBackup=(await req("/api/backup")).data;
  for(const payload of [privacy,privateBackup])for(const secret of ["mock-gmail-secret","mock-imap-secret"])assert.ok(!JSON.stringify(payload).includes(secret));
  assert.equal(privacy.inference.settings.mode,"local");
  assert.equal((await req("/api/imap/config","POST",{remove:true})).data.configured,false);
  assert.equal((await req("/api/gmail/disconnect","POST",{})).data.connected,false);
  assert.equal((await req("/api/watch/boards","POST",{boards:"greenhouse:demo:Entreprise fictive"})).data.configured,true);
  assert.equal((await req("/api/watch/config","POST",{keywords:"SQL",maxExperience:3,minSalary:35000,contract:"CDI",strictUnknown:true})).data.maxExperience,3);
  assert.equal((await req("/api/watch/boards","POST",{boards:""})).data.configured,false);
  assert.equal((await req("/api/watch/browser","POST",{sites:["francetravail"],includeApis:false})).status,400);
  assert.equal((await req("/api/watch/browser","POST",{sites:["francetravail"],includeApis:false,authorized:true},false)).status,403);
  const browserMode=await req("/api/watch/browser","POST",{sites:["francetravail"],includeApis:false,authorized:true});
  assert.equal(browserMode.status,200);assert.equal(browserMode.data.configured,true);assert.equal(browserMode.data.browser.includeApis,false);
  assert.equal((await req("/api/watch/config","POST",{auto:true,keywords:"SQL"})).status,200);
  assert.equal((await req("/api/watch/browser","POST",{sites:[],includeApis:false})).data.configured,false);
  assert.equal((await req("/api/bootstrap")).data.watch.auto,false);
  assert.equal((await req("/api/watch/browser","POST",{sites:[],includeApis:true})).status,200);

  assert.equal((await req("/api/watch/france-travail","POST",{clientId:"fake-ft-id",clientSecret:"fake-ft-secret"})).status,400);
  const ft=await req("/api/watch/france-travail","POST",{clientId:"fake-ft-id",clientSecret:"fake-ft-secret",authorized:true});
  assert.equal(ft.status,200);assert.equal(ft.data.franceTravailConfigured,true);assert.equal(ft.data.configured,true);
  assert.ok(!JSON.stringify(ft).includes("fake-ft-secret"));
  assert.ok(!JSON.stringify((await req("/api/bootstrap")).data).includes("fake-ft-id"));
  assert.ok(!JSON.stringify((await req("/api/backup")).data).includes("fake-ft-secret"));
  const secretRow=openData(dir);
  assert.ok(!secretRow.prepare("SELECT value FROM settings WHERE key='franceTravailCredentials'").get().value.includes("fake-ft-secret"));secretRow.close();
  assert.equal((await req("/api/watch/config","POST",{auto:true,keywords:"SQL"})).status,200);
  assert.equal((await req("/api/watch/config","POST",{remove:true})).data.configured,true);
  assert.equal((await req("/api/watch/france-travail","POST",{remove:true})).data.configured,false);
  assert.ok((await req("/api/bootstrap")).data.watch.presets.every(p=>!p.auto));


  assert.equal((await req("/api/outlook/send","POST",{confirm:false})).status,400);
  assert.equal((await req("/api/outlook/test","POST",{})).status,401);
  const manual=await req("/api/mail/import","POST",{subject:"Alerte emploi",preview:"https://www.linkedin.com/jobs/view/999?utm_source=email"});
  assert.equal(manual.data.category,"Alerte d’offres");
  assert.deepEqual((await req("/api/mail/content","POST",{mailId:manual.data.id})).data.links,["https://www.linkedin.com/jobs/view/999"]);
  assert.equal((await req("/api/outlook/disconnect","POST",{})).status,200);
  assert.equal((await req("/api/mail")).data.messages.length,2);
  assert.equal((await req("/api/watch/search","POST",{keywords:"SQL"})).status,400);
  assert.equal((await req("/api/watch/config","POST",{appId:"mock-id",appKey:"mock-secret",keywords:"SQL",auto:false,pages:1})).status,200);
  const boot=await req("/api/bootstrap");assert.equal(boot.data.watch.configured,true);assert.ok(!JSON.stringify(boot).includes("mock-secret"));
  const backup=await req("/api/backup");assert.ok(!JSON.stringify(backup).includes("mock-secret"));
  const secondWatch=await req("/api/watch/config","POST",{create:true,label:"DevOps fictif",keywords:"DevOps",location:"Paris",auto:true,intervalHours:24});
  assert.equal(secondWatch.status,200);assert.equal(secondWatch.data.presets.length,2);assert.equal(secondWatch.data.auto,true);
  const w2=secondWatch.data.id;
  assert.equal((await req("/api/watch/select","POST",{id:"principale"})).data.keywords,"SQL");
  assert.equal((await req("/api/watch/select","POST",{id:w2})).data.keywords,"DevOps");
  assert.equal((await req("/api/watch/config","POST",{remove:true})).data.configured,false);
  assert.ok((await req("/api/bootstrap")).data.watch.presets.every(p=>!p.auto));
  assert.equal((await req("/api/watch/delete","POST",{id:w2})).data.presets.length,1);
  const pdf=await fetch(origin+"/api/cv/pdf",{method:"POST",headers:{"Content-Type":"application/json","Origin":origin,"X-Jobpilot-CSRF":csrf},body:JSON.stringify({filename:"CV fictif",text:cv})});
  assert.equal(pdf.status,200);assert.equal(pdf.headers.get("content-type"),"application/pdf");assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0,5).toString(),"%PDF-");
  assert.equal((await req("/api/ai/generate","POST",{jobId:id,mode:"cv"})).status,400);
  assert.equal((await fetch(origin+"/api/cv/original")).status,404);
  const newProfile=await req("/api/profiles","POST",{label:"CV DevOps fictif",family:"QA / Test / DevOps",copyFrom:"principal"});
  assert.equal(newProfile.status,201);const pid=newProfile.data.id;
  assert.equal((await req("/api/bootstrap")).data.profile.cv,cv);
  const otherCv="Profil de démonstration\nTerraform, Docker, Kubernetes.\nExpérience fictive 2021–2023.\nFormation fictive.";
  assert.equal((await req("/api/profile","PATCH",{id:pid,cv:otherCv})).status,200);
  const explicit=await req("/api/analysis/"+id+"?profileId=principal");assert.equal(explicit.data.profileId,"principal");assert.ok(explicit.data.matched.includes("Oracle"));assert.equal(explicit.data.profileOptions.length,2);
  const selected=await req("/api/analysis/"+id+"?profileId="+pid);assert.ok(selected.data.matched.includes("Terraform"));assert.ok(!selected.data.matched.includes("Oracle"));
  const version=await req("/api/versions","POST",{jobId:id,profileId:pid,text:selected.data.cv,label:"CV version DevOps fictive"});assert.equal((await req("/api/versions/"+version.data.id)).data.profile_id,pid);
  const upload=await req("/api/cv/original","POST",{profileId:pid,base64:createCvPdf("CV fictif\nEXPÉRIENCE\nSQL et qualité").toString("base64")});
  assert.equal(upload.data.extraction.ok,true);assert.match(upload.data.extraction.text,/SQL et qualité/);assert.equal((await req("/api/bootstrap")).data.profile.cv,otherCv); // no silent replacement
  assert.equal((await req("/api/profile","PATCH",{id:pid,cv:upload.data.extraction.text})).status,200);
  assert.equal((await fetch(origin+"/api/cv/original?profileId="+pid)).status,200);
  assert.equal((await fetch(origin+"/api/cv/original?profileId=principal")).status,403); // CR-04 : profil non actif
  assert.equal((await req("/api/profiles/activate","POST",{id:"principal"})).status,200);
  assert.equal((await fetch(origin+"/api/cv/original?profileId=principal")).status,404);
  assert.equal((await req("/api/bootstrap")).data.profile.cv,cv);
  await stop();await start();r=await req("/api/bootstrap");assert.equal(r.data.jobs.length,1);assert.equal(r.data.jobs[0].status,"Entretien");assert.equal(r.data.jobs[0].availability,"Non confirmée");assert.equal(r.data.jobs[0].health.history.length,1);assert.equal(r.data.watch.availabilitySchedule.version,2);assert.equal(r.data.watch.availabilitySchedule.enabled,false);assert.equal(r.data.profile.name,"Candidat fictif");
  assert.equal(r.data.profiles.length,2);assert.equal(r.data.versions.length,2);
  assert.match(await (await fetch(origin+"/")).text(),/JobPilot/);
 }finally{await stop();const resolved=path.resolve(dir);assert.ok(resolved.startsWith(path.resolve(os.tmpdir())+path.sep+"jobpilot-test-"));fs.rmSync(resolved,{recursive:true,force:true});}
});

test("migration de la version 1.1 : CV source, PDF, veille et anciennes versions conservés",{timeout:90000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"jobpilot-migration-")),port=4377,origin="http://localhost:"+port;
 const db=new DatabaseSync(path.join(dir,"jobpilot.sqlite"));
 const oldCv="Profil historique fictif\nSQL, Oracle, support applicatif.";
 db.exec("CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT NOT NULL); CREATE TABLE versions(id TEXT PRIMARY KEY, job_id TEXT, label TEXT, text TEXT, created TEXT);");
 const write=(k,v)=>db.prepare("INSERT INTO settings VALUES(?,?)").run(k,JSON.stringify(v));
 write("initialized",true);write("profile",{name:"Candidat historique",headline:"Support",cv:oldCv,location:"Ville fictive",source:"Saisie locale"});
 write("watchConfig",{keywords:"SQL",location:"IDF",days:7,pages:2,auto:false,intervalHours:48});
 write("watchLastRun","2026-01-01T10:00:00.000Z");write("watchLastResult",{found:3});
 db.prepare("INSERT INTO versions VALUES(?,?,?,?,?)").run("legacy-version","legacy-job","Ancienne version",oldCv,"2026-01-01");db.close();
 const oldPdf=createCvPdf(oldCv);fs.writeFileSync(path.join(dir,"CV-original.pdf"),oldPdf);
 const child=spawn(process.execPath,["server.mjs"],{cwd:root,env:{...process.env,PORT:String(port),JOBPILOT_DATA:dir},stdio:["ignore","pipe","pipe"]});
 try{
  await Promise.race([once(child.stdout,"data"),once(child,"exit").then(()=>{throw Error("Server failed to start");})]);
  const data=await (await fetch(origin+"/api/bootstrap")).json();
  assert.equal(data.profile.cv,oldCv);assert.equal(data.profile.id,"principal");assert.equal(data.profile.hasOriginalPDF,true);assert.equal(data.versions[0].profile_id,"principal");
  assert.equal(data.watch.presets[0].keywords,"SQL");assert.equal(data.watch.presets[0].lastResult.found,3);
  assert.deepEqual(Buffer.from(await (await fetch(origin+"/api/cv/original")).arrayBuffer()),oldPdf);
 }finally{
  if(child.exitCode===null){child.kill();await once(child,"exit");}
  const resolved=path.resolve(dir);assert.ok(resolved.startsWith(path.resolve(os.tmpdir())+path.sep+"jobpilot-migration-"));fs.rmSync(resolved,{recursive:true,force:true});
 }
});
