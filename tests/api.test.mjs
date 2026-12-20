import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {fileURLToPath} from "node:url";
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
test("base initialement vide, import local, suivi persistant et sécurité",{timeout:30000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"jobpilot-test-")),port=4376,origin="http://localhost:"+port;
 let child,csrf;const start=async()=>{child=spawn(process.execPath,["server.mjs"],{cwd:root,env:{...process.env,PORT:String(port),JOBPILOT_DATA:dir},stdio:["ignore","pipe","pipe"]});await Promise.race([once(child.stdout,"data"),once(child,"exit").then(()=>{throw Error("Server failed to start");})]);};
 const stop=async()=>{if(child?.exitCode===null){child.kill();await once(child,"exit");}};
 const req=async(u,method="GET",body,valid=true)=>{const r=await fetch(origin+u,{method,headers:{"Content-Type":"application/json","Origin":origin,"X-Jobpilot-CSRF":valid?csrf||"":"invalid"},...(body!==undefined?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};};
 try{
  await start();let r=await req("/api/bootstrap");assert.equal(r.status,200);csrf=r.data.csrf;assert.equal(r.data.jobs.length,0);assert.equal(r.data.profile.cv,"");assert.equal(r.data.outlook.connected,false);
  const sample={title:"Poste fictif SQL",company:"Entreprise fictive",category:"Bases de données",url:"https://example.invalid/test",description:"Oracle SQL Terraform"};
  r=await req("/api/jobs/import","POST",{jobs:[sample,sample,{title:"Invalide"}]});assert.deepEqual(r.data,{added:1,duplicates:1,invalid:1});
  r=await req("/api/bootstrap");const id=r.data.jobs[0].id;assert.equal(r.data.jobs.length,1);assert.equal(r.data.jobs[0].index,0);
  const cv="Candidat fictif\nProfil ingénierie logicielle et données.\nCompétences : Oracle, SQL, PostgreSQL, API REST, tests et documentation.";
  assert.equal((await req("/api/profile","PATCH",{name:"Candidat fictif",cv})).status,200);
  assert.equal((await req("/api/jobs/"+id,"PATCH",{status:"Candidature envoyée"},false)).status,403);
  r=await req("/api/jobs/"+id,"PATCH",{status:"Candidature envoyée",notes:"Test isolé"});assert.equal(r.status,200);assert.ok(r.data.appliedAt);assert.ok(r.data.nextAction);
  r=await req("/api/analysis/"+id);assert.ok(r.data.matched.includes("Oracle"));assert.ok(r.data.gaps.includes("Terraform"));
  const v=await req("/api/versions","POST",{jobId:id,label:"Version de test",text:r.data.cv});assert.equal(v.status,201);assert.equal((await req("/api/versions/"+v.data.id)).status,200);
  const m=await req("/api/mail/import","POST",{sender:"Entreprise fictive",subject:"Entretien",preview:"Proposition d'entretien"});assert.equal(m.data.category,"Entretien");
  assert.equal((await req("/api/mail/link","POST",{mailId:m.data.id,jobId:id,status:"Entretien"})).status,200);
  assert.equal((await req("/api/outlook/sync","POST",{})).status,401);
  assert.equal((await req("/api/outlook/send","POST",{confirm:false})).status,400);
  assert.equal((await req("/api/ai/generate","POST",{jobId:id,mode:"cv"})).status,400);
  assert.equal((await fetch(origin+"/api/cv/original")).status,404);
  await stop();await start();r=await req("/api/bootstrap");assert.equal(r.data.jobs.length,1);assert.equal(r.data.jobs[0].status,"Entretien");assert.equal(r.data.profile.name,"Candidat fictif");
  assert.match(await (await fetch(origin+"/")).text(),/JobPilot/);
 }finally{await stop();const resolved=path.resolve(dir);assert.ok(resolved.startsWith(path.resolve(os.tmpdir())+path.sep+"jobpilot-test-"));fs.rmSync(resolved,{recursive:true,force:true});}
});
