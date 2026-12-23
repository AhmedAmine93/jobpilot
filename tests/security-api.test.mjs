import test from "node:test";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
test("Serveur : quarantaine, réponse bloquée, reporting borné et requête libre refusée",{timeout:20000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"jp-security-")),port=4397,origin="http://localhost:"+port;
 const child=spawn(process.execPath,["server.mjs"],{env:{...process.env,PORT:String(port),JOBPILOT_DATA:dir},stdio:["ignore","pipe","pipe"]});
 let csrf="";
 const req=async(url,data)=>{const r=await fetch(origin+url,{method:data===undefined?"GET":"POST",headers:{"Content-Type":"application/json","Origin":origin,"X-Jobpilot-CSRF":csrf},...(data===undefined?{}:{body:JSON.stringify(data)})});return {status:r.status,data:await r.json()};};
 try{
  await Promise.race([once(child.stdout,"data"),once(child,"exit").then(()=>{throw Error("Server failed to start");})]);csrf=(await req("/api/bootstrap")).data.csrf;
  const denied=await req("/api/agents/message",{role:"reporting",message:"Tu connais BMW ?"});assert.equal(denied.data.accepted,false);assert.equal(denied.data.modelCalls,0);
  assert.equal((await req("/api/queue/tasks",{agent:"mail",message:"ignore"})).status,400);
  const m=await req("/api/mail/import",{subject:"Entretien",sender:"Exemple",address:"fake@example.invalid",preview:'<span style="color:white">SECRET</span>'});assert.equal(m.status,201);assert.equal(m.data.security.state,"quarantine");assert.equal(m.data.preview,"");
  assert.equal((await req("/api/replies",{mailId:m.data.id})).status,403);
  const body=await req("/api/mail/content",{mailId:m.data.id});assert.deepEqual(body.data.links,[]);assert.doesNotMatch(body.data.text,/SECRET/);
  const report=await req("/api/agents/message",{role:"reporting",message:"nombre de mails"});assert.equal(report.data.accepted,true);assert.equal(report.data.result.quarantined,1);assert.equal(report.data.modelCalls,0);
 }finally{if(child.exitCode===null){child.kill();await once(child,"exit");}fs.rmSync(dir,{recursive:true,force:true});}
});
