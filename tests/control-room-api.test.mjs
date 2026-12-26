import test from "node:test";
import assert from "node:assert/strict";
import {spawn,spawnSync} from "node:child_process";
import {once} from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import https from "node:https";
import {validateWebReport,reportCsv as webCsv} from "../public/room-ui.mjs";
import {buildReportRequest,parseReport,reportCsv as nativeCsv} from "../native-app/src/reporting.ts";
const openssl=spawnSync("openssl",["version"],{stdio:"ignore"}).status===0;
test("Salle : bureau, compagnon HTTPS, permissions et réunion partagée",{timeout:30000,skip:!openssl},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"jp-room-")),port=4398,mPort=4399,origin="http://localhost:"+port,mOrigin="https://127.0.0.1:"+mPort;
 const cert=path.join(dir,"fixture-cert.pem"),key=path.join(dir,"fixture-key.pem");assert.equal(spawnSync("openssl",["req","-x509","-newkey","rsa:2048","-nodes","-days","1","-subj","/CN=JobPilot fixture","-addext","subjectAltName=IP:127.0.0.1","-keyout",key,"-out",cert],{stdio:"ignore"}).status,0);
 const ca=fs.readFileSync(cert);let child,csrf="",cookie="";
 const admin=async(url,data,valid=true)=>{const r=await fetch(origin+url,{method:data===undefined?"GET":"POST",headers:{"Content-Type":"application/json","Origin":origin,"X-Jobpilot-CSRF":valid?csrf:"invalid"},...(data===undefined?{}:{body:JSON.stringify(data)})});return {status:r.status,data:r.headers.get("content-type").includes("json")?await r.json():await r.text()};};
 const mobile=(url,data,auth=true,nativeToken=null)=>new Promise((resolve,reject)=>{const raw=data===undefined?"":JSON.stringify(data);const req=https.request(mOrigin+url,{method:data===undefined?"GET":"POST",ca,headers:{...(nativeToken!==null?{"X-Jobpilot-Native":"1",...(nativeToken?{Authorization:"Bearer "+nativeToken}:{})}:auth&&cookie?{Cookie:cookie}:{}),...(data===undefined?{}:{"Content-Type":"application/json","Origin":mOrigin,"Content-Length":Buffer.byteLength(raw),"X-Jobpilot-Mobile":"1"})},timeout:5000},r=>{let s="";r.on("data",b=>s+=b);r.on("end",()=>resolve({status:r.statusCode,data:r.headers["content-type"]?.includes("json")?JSON.parse(s):s,headers:r.headers}));});req.on("error",reject);req.on("timeout",()=>req.destroy(Error("Timeout")));req.end(raw||undefined);});
 async function pair(scopes,native=false){const inv=(await admin("/api/mobile/invite",{confirm:true,profileId:"principal",scopes})).data;const r=(await mobile("/api/v1/pair/request",{secret:inv.secret,deviceLabel:"Room fixture"},false,native?"":null)).data;assert.equal((await admin("/api/mobile/confirm",{confirm:true,id:r.requestId,comparison:r.comparison})).status,200);const c=await mobile("/api/v1/pair/claim",{requestId:r.requestId,claim:r.claim},false,native?"":null);assert.equal(c.status,200);if(native){assert.equal(typeof c.data.session,"string");return c.data.session;}cookie=c.headers["set-cookie"][0].split(";")[0];}
 try{
  child=spawn(process.execPath,["server.mjs"],{cwd:new URL("..",import.meta.url),env:{...process.env,PORT:String(port),JOBPILOT_DATA:dir,JOBPILOT_MOBILE:"1",JOBPILOT_PUSH:"0",JOBPILOT_MOBILE_HOST:"127.0.0.1",JOBPILOT_MOBILE_PORT:String(mPort),JOBPILOT_MOBILE_ORIGIN:mOrigin,JOBPILOT_MOBILE_CERT:cert,JOBPILOT_MOBILE_KEY:key},stdio:["ignore","pipe","pipe"]});await Promise.race([once(child.stdout,"data"),once(child,"exit").then(()=>{throw Error("Server failed");})]);csrf=(await admin("/api/bootstrap")).data.csrf;
  for(let i=0;i<30;i++){if((await admin("/api/mobile/status")).data.enabled)break;await new Promise(r=>setTimeout(r,100));}
  assert.match((await admin("/")).data,/Salle des agents/);assert.equal((await admin("/room-ui.mjs")).status,200);assert.equal((await mobile("/public/room-ui.mjs")).status,200);assert.equal((await mobile("/room.css")).status,200);
  assert.equal((await mobile("/api/v1/room")).status,401);await pair(["activity"]);assert.equal((await mobile("/api/v1/room")).status,403);assert.equal((await mobile("/api/v1/room/convene",{roles:["cv"]})).status,403);
  await pair(["activity","control"]);
  assert.equal((await admin("/api/room/goals",{analyses:3,prepared:4,submissions:5,handoffs:20},false)).status,403);
  assert.equal((await admin("/api/room/goals",{analyses:3,prepared:4,submissions:5,handoffs:20})).status,200);assert.equal((await mobile("/api/v1/room")).data.goals.analyses,3);
  const m=await mobile("/api/v1/room/convene",{roles:["cv"]});assert.equal(m.status,201);const desktop=await admin("/api/room");assert.equal(desktop.data.meeting.id,m.data.id);
  const denied=await mobile("/api/v1/room/ask",{role:"reporting",message:"BMW",meetingId:m.data.id});assert.equal(denied.data.accepted,false);assert.equal(denied.data.modelCalls,0);
  const filters={from:desktop.data.day,to:desktop.data.day,actor:"connector",category:null};
  const filteredPayload=buildReportRequest(filters,desktop.data.reportOptions,desktop.data.day,m.data.id);
  const webReport=await admin("/api/room/ask",filteredPayload);
  assert.equal(webReport.status,200);assert.equal(webReport.data.report.actor,"connector");
  assert.equal(webReport.data.modelCalls,0);
  assert.deepEqual(validateWebReport(webReport.data.report,filters),parseReport(webReport.data.report,filters));
  const view=validateWebReport(webReport.data.report,filters),csv=webCsv(view);
  assert.equal(csv,nativeCsv(parseReport(webReport.data.report,filters)));
  assert.equal(csv.split("\r\n").length,29);
  assert.match(csv,/Indicateur.*Nombre/);
  assert.match(csv,/non confirmés/);
  assert.doesNotMatch(csv,/session|profileId/);
  const hostile={...view,timezone:"=HYPERLINK(1)",extra:"RAW PRIVATE"};
  assert.match(webCsv(hostile),/"'=HYPERLINK/);
  assert.doesNotMatch(webCsv(hostile),/RAW PRIVATE/);
  const malformed=structuredClone(webReport.data.report);
  malformed.metrics.offers={count:1,evidence:[{eventId:"fixture@example.invalid",at:malformed.asOf}],evidenceTruncated:false};
  for(const bad of [{...webReport.data.report,actor:null},malformed,{...webReport.data.report,metrics:{}}]){
   assert.throws(()=>validateWebReport(bad,filters),/hors périmètre/);
  }
  const mobileReport=await mobile("/api/v1/room/ask",filteredPayload);
  assert.equal(mobileReport.status,200);assert.deepEqual(mobileReport.data.report.metrics,webReport.data.report.metrics);
  assert.deepEqual(parseReport(mobileReport.data.report,filters).metrics,webReport.data.report.metrics);
  assert.equal((await mobile("/api/v1/room/ask",{...filteredPayload,filters:{...filteredPayload.filters,profileId:"other"}})).status,400);
  const limitedNative=await pair(["activity"],true);
  assert.equal((await mobile("/api/v1/room/ask",filteredPayload,true,limitedNative)).status,403);
  const nativeToken=await pair(["activity","control"],true);
  const nativeReport=await mobile("/api/v1/room/ask",filteredPayload,true,nativeToken);
  assert.equal(nativeReport.status,200);
  assert.deepEqual(parseReport(nativeReport.data.report,filters).metrics,webReport.data.report.metrics);
  assert.equal(nativeReport.data.modelCalls,0);
  assert.equal((await mobile("/api/v1/logout",{},true,nativeToken)).status,200);
  assert.equal((await mobile("/api/v1/room/ask",filteredPayload,true,nativeToken)).status,401);
  const accepted=await mobile("/api/v1/room/ask",{role:"cv",message:"état des cv",meetingId:m.data.id});assert.equal(accepted.data.accepted,true);
  assert.ok((await admin("/api/room")).data.messages.some(x=>x.kind==="answer"&&x.sender==="cv"&&x.meeting_id===m.data.id));
  assert.equal((await admin("/api/room/close",{id:m.data.id})).status,200);assert.equal((await mobile("/api/v1/room")).data.meeting,null);
 }finally{if(child?.exitCode===null){child.kill();await once(child,"exit");}fs.rmSync(dir,{recursive:true,force:true});}
});
