import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {fileURLToPath} from "node:url";
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
test("démonstration : données fictives, scénario hors ligne, isolement, garde réseau et réinitialisation",{timeout:90000},async()=>{
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),"jp-demo-test-")),personal=path.join(folder,"personal"),tmp=path.join(folder,"temporary");
 fs.mkdirSync(personal);fs.mkdirSync(tmp);fs.writeFileSync(path.join(personal,"sentinel.txt"),"fixture privée non modifiée");
 const portServer=net.createServer();portServer.listen(0,"localhost");await once(portServer,"listening");const port=portServer.address().port;await new Promise(r=>portServer.close(r));
 const origin="http://localhost:"+port;
 const blockNetwork="data:text/javascript,"+encodeURIComponent('globalThis.fetch=async()=>{throw Error("Interdit dans le test hors ligne")};');
 let c,csrf;
 const start=async()=>{
  c=spawn(process.execPath,["--import",blockNetwork,"server.mjs","--demo"],{cwd:root,env:{...process.env,PORT:String(port),JOBPILOT_DATA:personal,TMPDIR:tmp,TEMP:tmp,TMP:tmp,JOBPILOT_MOBILE:"1",JOBPILOT_PUSH:"1"},stdio:["ignore","pipe","pipe"]});
  let error="";c.stderr.on("data",b=>error+=b);
  await Promise.race([once(c.stdout,"data").then(([b])=>assert.match(b.toString(),/DÉMONSTRATION/)),once(c,"exit").then(()=>{throw Error("Demo failed: "+error);})]);
 };
 const stop=async()=>{if(c?.exitCode===null&&c.signalCode===null){const exited=once(c,"exit");c.kill("SIGTERM");await exited;}};
 const req=async(p,method="GET",body)=>{
  const r=await fetch(origin+p,{method,headers:{"Content-Type":"application/json","Origin":origin,"X-Jobpilot-CSRF":csrf||""},...(body===undefined?{}:{body:JSON.stringify(body)})});return {status:r.status,data:await r.json()};
 };
 try{
  await start();let r=await req("/api/bootstrap");assert.equal(r.status,200);csrf=r.data.csrf;
  assert.equal(r.data.demo,true);assert.equal(r.data.version,JSON.parse(fs.readFileSync(path.join(root,"package.json"),"utf8")).version);assert.equal(r.data.jobs.length,3);assert.match(r.data.profile.name,/Démonstration/);
  assert.ok(r.data.jobs.every(j=>j.source==="Démonstration fictive"&&new URL(j.url).hostname==="example.invalid"));
  assert.ok(r.data.jobs.some(j=>j.status==="Entretien"));
  assert.equal(r.data.inference.settings.mode,"rules");
  assert.equal((await req("/api/mobile/status")).data.enabled,false);
  const pilot=await req("/api/pilotage");assert.equal(pilot.status,200);assert.equal(pilot.data.onboarded,false);assert.equal(pilot.data.tracking.rows.length,3);assert.equal(pilot.data.hardware.runtime.sqlite,true);
  const p=r.data.profile,setup={profileId:p.id,expectedVersion:p.version,name:p.name,label:p.label,headline:p.headline,location:p.location,mode:"rules",confirm:true};
  assert.equal((await req("/api/onboarding","POST",{...setup,confirm:false})).status,409);
  assert.equal((await req("/api/onboarding","POST",setup)).status,200);
  assert.equal((await req("/api/pilotage")).data.onboarded,true);
  assert.equal((await req("/api/bootstrap")).data.inference.settings.mode,"rules");
  assert.equal((await req("/api/hardware/benchmark","POST",{confirm:false})).status,400);
  assert.equal((await req("/api/hardware/benchmark","POST",{confirm:true,count:100})).status,202);
  assert.ok((await req("/api/pilotage")).data.benchmark.state!=="idle");

  const diag=await req("/api/diagnostics");assert.equal(diag.status,200);assert.equal(diag.data.ready,true);
  for(const name of ["Node.js","SQLite","Port "+port,"Ollama","Poppler","IMAP"])assert.ok(diag.data.checks.some(c=>c.id===name));
  assert.ok(diag.data.checks.every(c=>c.ok||c.action));assert.ok(!JSON.stringify(diag.data).includes(folder));
  const result=await req("/api/watch/search","POST",{id:r.data.watch.id});assert.equal(result.status,200);assert.equal(result.data.results.length,3);assert.match(result.data.sources[0].name,/hors ligne/);
  const a=await req("/api/analysis/"+r.data.jobs[0].id);assert.equal(a.status,200);assert.ok(a.data.cv);assert.ok(a.data.letter);
  const m=await req("/api/mail");assert.equal(m.data.messages.length,1);assert.match(m.data.messages[0].subject,/fictif/);
  for(const endpoint of ["/api/outlook/send","/api/gmail/config","/api/imap/config","/api/ai/config","/api/inference/config","/api/watch/browser","/api/calendar/sync","/api/applications/fixture/send","/api/replies/fixture/send"]){
   assert.equal((await req(endpoint,"POST",{})).status,403,endpoint);
  }
  assert.equal((await req("/api/watch/config","POST",{appId:"fixture",appKey:"fixture"})).status,403);
  const jobId=r.data.jobs[0].id;assert.equal((await req("/api/jobs/"+jobId,"PATCH",{notes:"modification temporaire"})).status,200);
  assert.equal(fs.readdirSync(personal).length,1);assert.equal(fs.readFileSync(path.join(personal,"sentinel.txt"),"utf8"),"fixture privée non modifiée");
  await stop();
  // Windows termine le processus sans lancer son nettoyage : ce contrôle ne vaut que sur Unix.
  if(process.platform!=="win32")assert.deepEqual(fs.readdirSync(tmp),[]);
  await start();r=await req("/api/bootstrap");assert.equal(r.data.jobs.length,3);assert.ok(r.data.jobs.every(j=>j.id!==jobId&&j.notes!=="modification temporaire"));
 }finally{await stop();fs.rmSync(folder,{recursive:true,force:true});}
});
