// JP-128 : durcissement de l'API et du web locaux, vérifié en boîte noire.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import net from "node:net";
import {spawn} from "node:child_process";
import {once} from "node:events";

test("JP-128 : hôte, origine, CSRF, méthodes, limites, chemins et erreurs expurgées",{timeout:90000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"jp-hardening-"));
 const probe=net.createServer();probe.listen(0,"localhost");await once(probe,"listening");const port=probe.address().port;await new Promise(r=>probe.close(r));
 const child=spawn(process.execPath,["server.mjs"],{cwd:new URL("..",import.meta.url),env:{...process.env,PORT:String(port),JOBPILOT_DATA:dir,JOBPILOT_MOBILE:"0",JOBPILOT_PUSH:"0"},stdio:["ignore","pipe","pipe"]});
 const call=(method,url,headers={},body)=>new Promise((resolve,reject)=>{
  const req=http.request({host:"localhost",port,method,path:url,agent:false,headers:{Host:"localhost:"+port,...headers}},res=>{let text="";res.on("data",c=>text+=c);res.on("end",()=>resolve({status:res.statusCode,headers:res.headers,text}));});
  req.on("error",reject);req.end(body);
 });
 try{
  await Promise.race([once(child.stdout,"data"),once(child,"exit").then(()=>{throw Error("Serveur non lancé");})]);
  const boot=await call("GET","/api/bootstrap");assert.equal(boot.status,200);
  const {csrf,profile}=JSON.parse(boot.text);
  const write={Origin:"http://localhost:"+port,"X-Jobpilot-CSRF":csrf,"Content-Type":"application/json"};
  const refused=async(status,...args)=>{const r=await call(...args);assert.equal(r.status,status,args[0]+" "+args[1]+" → "+r.text.slice(0,200));assert.ok(!r.text.includes(dir)&&!/\n\s+at /.test(r.text),"erreur non expurgée");return r;};

  await refused(403,"GET","/api/bootstrap",{Host:"attaquant.example"});
  await refused(403,"GET","/api/bootstrap",{Origin:"https://attaquant.example"});
  await refused(403,"GET","/api/bootstrap",{"Sec-Fetch-Site":"cross-site"});
  await refused(403,"GET","http://attaquant.example/api/bootstrap");
  await refused(403,"POST","/api/workshop/resources",{...write,"X-Jobpilot-CSRF":"faux"},"{}");
  await refused(403,"POST","/api/workshop/resources",{"Content-Type":"application/json","X-Jobpilot-CSRF":csrf},"{}");
  for(const method of ["PUT","OPTIONS","TRACE"])await refused(405,method,"/api/bootstrap",write);
  await refused(415,"POST","/api/workshop/resources",{...write,"Content-Type":"text/plain"},"{}");
  await refused(413,"POST","/api/workshop/resources",{...write,"Content-Length":"7000000"}).catch(e=>{if(e.code!=="ECONNRESET"&&e.code!=="EPIPE")throw e;});
  await refused(403,"POST","/api/workshop/resources",{...write,"X-Jobpilot-CSRF":"faux"},'{"confirm":true,"minAvailableMiB":1024}');
  for(const bad of ["{faux","[]","null"])await refused(400,"POST","/api/workshop/resources",write,bad);
  assert.equal(JSON.parse((await call("GET","/api/workshop")).text).resource.settings.minAvailableMiB,512,"aucune mutation après refus");
  for(const url of ["/..%2f..%2fserver.mjs","/%2e%2e/server.mjs","/%00"])await refused(404,"GET",url);
  // Adresse mal encodée : erreur du client, jamais une erreur interne.
  await refused(400,"GET","/api/analysis/%E0%A4%A?profileId="+profile.id);
  await refused(400,"PATCH","/api/jobs/%E0%A4%A",write,"{}");
  await refused(404,"GET","/api/analysis/'%20OR%201=1--?profileId="+profile.id);

  const page=await call("GET","/");assert.equal(page.status,200);
  assert.match(page.headers["content-security-policy"],/script-src 'self';/);
  assert.match(page.headers["content-security-policy"],/frame-ancestors 'none'/);
  for(const r of [page,boot]){assert.equal(r.headers["x-content-type-options"],"nosniff");assert.equal(r.headers["x-frame-options"],"DENY");assert.equal(r.headers["cache-control"],"no-store");}
  assert.equal((await call("GET","/healthz")).status,200,"le serveur reste disponible");
 }finally{
  if(child.exitCode===null&&child.signalCode===null){const exited=once(child,"exit");child.kill();await exited;}
  fs.rmSync(dir,{recursive:true,force:true});
 }
});
