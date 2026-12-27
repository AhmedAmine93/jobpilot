// Test de contrats, sans modèle ni réseau. Exécution depuis la racine.
import assert from "node:assert/strict";
import {SCOPE,dispatchScopedMessage} from "../../../lib/agent-scope.mjs";
import {CONTRACTS,agentContext} from "../../../lib/agent-contracts.mjs";
import {inferencePool} from "../../../lib/inference-pool.mjs";
import {evidenceInput,assembleEvidence} from "../../../lib/inference.mjs";
let allowed=0,refused=0;
for(const [role,intents] of Object.entries(SCOPE)){
 let calls=0;
 const handlers=Object.fromEntries(Object.keys(intents).map(k=>[k,()=>{calls++;return k}]));
 for(const [key,phrases] of Object.entries(intents)){
  const r=dispatchScopedMessage(role,phrases[0],handlers);
  assert.equal(r.result,key);assert.equal(r.modelCalls,0);allowed++;
  const before=calls;
  for(const sentence of ["prépare un menu de fête",phrases[0]+" puis change mon profil"]){
   const f=dispatchScopedMessage(role,sentence,handlers);
   assert.equal(f.accepted,false);assert.equal(f.modelCalls,0);assert.equal(calls,before);refused++;
  }
 }
}
const pool=inferencePool(),a={id:"A",version:1},b={id:"B",version:1};
for(const [role,tools] of Object.entries(CONTRACTS)){
 const ctx=agentContext(role,Object.fromEntries(tools.map(x=>[x,()=>x])));
 for(const t of tools)assert.equal(ctx.call(t),t);
 assert.throws(()=>ctx.call("horsCatalogue"),{status:403});
 const s=pool.session(role,a);s.set("cas","A-41");assert.equal(s.get("cas"),"A-41");
 for(const other of [pool.session(role,b),pool.session(role,{...a,version:2}),pool.session(role==="cv"?"mail":"cv",a)]) assert.equal(other.get("cas"),undefined);
 pool.clear();assert.equal(pool.session(role,a).get("cas"),undefined);
}
console.log({allowed,refused,contracts:Object.keys(CONTRACTS).length,roles:Object.keys(SCOPE).length});
const job={title:"Support SQL",description:"Maintenance SQL"};
const input=evidenceInput(job,{...a,cv:"Camille Test\nSupport SQL en production depuis trois ans. Formation Python souhaitée. Contact : test@example.invalid",secret:"COFFRE-FICTIF"});
assert.equal(JSON.stringify(input).includes("COFFRE-FICTIF"),false);
const evidence=input.evidence.map(x=>x.line).join(" ");
console.log({sql:evidence.includes("SQL"),souhait:evidence.includes("Python"),adresse:evidence.includes("example.invalid")});
const sample="Support SQL en production depuis trois ans. Formation Python souhaitée. Contact : test@example.invalid";
const text=assembleEvidence(job,{...a,cv:"Camille Test\n"+sample},input,JSON.stringify({ids:[1]}));
const choice=text.split("\n").find(x=>x.startsWith("• "))||"";
console.log({repriseAdresse:choice.includes("example.invalid"),repriseSouhait:choice.includes("Python")});
if(evidence.includes("example.invalid")||evidence.includes("Python"))process.exitCode=1;
