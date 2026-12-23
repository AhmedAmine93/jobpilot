import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {fileURLToPath} from "node:url";
test("API guetteur et support : CSRF, profil, qualification, incident", {timeout:20000}, async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"jp-watcher-")),port=4396,origin="http://localhost:"+port;
 const child=spawn(process.execPath,["server.mjs"],{cwd:path.dirname(path.dirname(fileURLToPath(import.meta.url))),env:{...process.env,PORT:String(port),JOBPILOT_DATA:dir,JOBPILOT_MOBILE:"0",JOBPILOT_PUSH:"0"},stdio:["ignore","pipe","pipe"]});
 let csrf;
 const req=async(url,method="GET",body,valid=true)=>{const r=await fetch(origin+url,{method,headers:{"Content-Type":"application/json","Origin":origin,"X-Jobpilot-CSRF":valid?csrf||"":"invalid"},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};};
 try{
  await Promise.race([once(child.stdout,"data"),once(child,"exit").then(()=>{throw Error("Server failed to start");})]);
  const boot=(await req("/api/bootstrap")).data;csrf=boot.csrf;const profileId=boot.profile.id;
  const cfg={profileId,keywords:"SQL",location:"Paris"};
  assert.equal((await req("/api/watcher/config","POST",cfg,false)).status,403);
  assert.equal((await req("/api/watcher/config","POST",{...cfg,profileId:"invalid"})).status,409);
  assert.equal((await req("/api/watcher/config","POST",cfg)).status,200);
  const x=await req("/api/watcher/capture","POST",{profileId,url:"https://example.org/post/1",company:"Entreprise fictive",text:"Nous recrutons un support SQL.",confirmPublic:true});assert.equal(x.status,201);
  const run=await req("/api/agents/run","POST",{agent:"watcher"});assert.equal(run.status,200,JSON.stringify(run.data));
  const lead=(await req("/api/watcher")).data.publications.find(p=>p.id===x.data.id);assert.equal(lead.state,"lead");
  const result=await req("/api/watcher/promote/"+lead.id,"POST",{profileId,title:"Support SQL",company:"Entreprise fictive",description:"Support SQL",category:boot.categories[0],confirm:true});assert.equal(result.status,200,JSON.stringify(result.data));
  assert.equal((await req("/api/bootstrap")).data.jobs.length,1);
  assert.equal((await req("/healthz")).data.ok,true);
  const incident=await req("/api/ops/incidents","POST",{action:"open",code:"agent_issue",confirm:true});assert.equal(incident.status,200);
  assert.equal((await req("/api/ops/incidents","POST",{action:"acknowledged",id:incident.data.id,confirm:true})).data.state,"acknowledged");
  assert.equal((await req("/api/ops")).data.incidents[0].state,"acknowledged");
 }finally{if(child.exitCode===null){child.kill();await once(child,"exit");}fs.rmSync(dir,{recursive:true,force:true});}
});
