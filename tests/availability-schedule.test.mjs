import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {availabilitySchedule,planAvailability,executeAvailabilityCycle} from "../lib/availability-schedule.mjs";
import {agentContext,agentInput} from "../lib/agent-contracts.mjs";
import {verifyJobAvailability} from "../lib/offer-health.mjs";
import {taskQueue} from "../lib/task-queue.mjs";
import {activityRepository} from "../lib/activity.mjs";
const now=Date.parse("2026-12-21T12:00:00Z"),H=3600000,board={provider:"lever-eu",slug:"fixture",company:"Entreprise fictive"};
const job=(id,extra={})=>({id,title:"Poste fictif",company:board.company,status:"À étudier",source:"Lever · "+board.company,sourceId:"fixture:"+id,providerRef:{provider:board.provider,board:board.slug,externalId:id},url:"https://example.invalid/job/"+id,...extra});
const settings=()=>{let t=now;const map=new Map(),storage={get:(k,d)=>map.get(k)??d,set:(k,v)=>map.set(k,v),clock:()=>t};return {storage,monitor:availabilitySchedule(storage),tick:h=>t+=h*H}};
const enable=(m,extra={})=>m.configure({expectedVersion:m.status().version,enabled:true,intervalHours:6,batchSize:3,confirm:true,...extra});
const config=()=>({boards:[board]});
test("Surveillance désactivée par défaut, consentement explicite et version des paramètres",()=>{
 const {monitor:m}=settings();assert.equal(m.status().enabled,false);assert.deepEqual(m.plan([job("a")],config()),[]);
 assert.throws(()=>enable(m,{confirm:false}),{status:400});assert.throws(()=>enable(m,{intervalHours:1}),{status:400});assert.throws(()=>enable(m,{batchSize:6}),{status:400});assert.throws(()=>enable(m,{url:"http://localhost"}),{status:400});
 enable(m);assert.equal(m.status().version,1);assert.throws(()=>enable(m,{expectedVersion:0}),{status:409});
 m.configure({expectedVersion:1,enabled:false,intervalHours:6,batchSize:3});assert.deepEqual(m.plan([job("a")],config()),[]);
});
test("Plan : uniquement annonces à traiter et sources configurées, anciennes avant récentes",()=>{
 const {monitor:m}=settings();enable(m,{batchSize:2});
 const recent=job("recent",{health:{checkedAt:new Date(now-H).toISOString()}}),old=job("old",{health:{checkedAt:new Date(now-48*H).toISOString()}}),unseen=job("unseen"),archived=job("archive",{status:"Archivée"}),sent=job("sent",{status:"Candidature envoyée"});
 assert.deepEqual(m.plan([old,recent,sent,archived,unseen],config()),["unseen","old"]);
 assert.deepEqual(m.plan([unseen],{boards:[]}),[]);
 assert.deepEqual(m.plan([unseen],{...config(),providerPause:new Map([["lever-eu",now+H]])}),[]);
});
test("Budget de 8 références et 5 offres par cycle, leurres et sources inconnues exclus",()=>{
 const refs=Array.from({length:6},(_,i)=>({source:"Lever · "+board.company,sourceId:"fixture:extra_"+i,url:"https://example.invalid/extra/"+i,providerRef:{provider:"lever-eu",board:"fixture",externalId:"extra_"+i}}));
 const a=job("a",{sources:refs}),b=job("b"),c=job("c"),d={id:"d",status:"À étudier",source:"Import local",url:"http://localhost"};
 const policy={enabled:true,intervalHours:6,batchSize:5,lastAttemptAt:null};
 assert.deepEqual(planAvailability([a,b,c,d],policy,{...config(),clock:()=>now}),["a","b"]);
 assert.equal(planAvailability(Array.from({length:10},(_,i)=>job("x"+i)),policy,{...config(),clock:()=>now}).length,5);
});
test("File persistante : consentement, déduplication, pause et cycle borné sans replay avant échéance",async()=>{
 const {monitor:m,tick}=settings(),db=new DatabaseSync(":memory:");enable(m,{batchSize:1});let calls=0;
 const jobs=[job("a"),job("b")],deps={activity:activityRepository(db),run:()=>executeAvailabilityCycle({monitor:m,jobs:()=>jobs,config,paused:()=>q.paused(),check:async(ids,canContinue)=>{assert.equal(canContinue(),true);calls++;jobs.find(j=>j.id===ids[0]).health={checkedAt:m.status().lastAttemptAt};return {results:[{id:ids[0]}]};}})};
 let q=taskQueue(db,deps);const t=q.enqueue("availability",{},"scheduled").task;assert.equal(q.enqueue("availability",{},"scheduled").duplicate,true);assert.ok(q.hasActive("availability"));
 q.setPaused(true);assert.equal(await q.execute(),null);q=taskQueue(db,deps);assert.equal(q.status().paused,true);q.setPaused(false);
 const result=await q.execute();assert.equal(result.task.id,t.id);assert.equal(calls,1);assert.equal(result.result.checked,1);assert.equal(q.hasActive("availability"),false);assert.equal(m.status().lastResult.status,"terminé");
 q.enqueue("availability",{},"scheduled");assert.equal((await q.execute()).result.status,"ignoré");assert.equal(calls,1);
 tick(6);q.enqueue("availability",{},"scheduled");assert.equal((await q.execute()).result.checked,1);assert.equal(calls,2);db.close();
});
test("Arrêt entre requêtes si consentement retiré ou file suspendue, aucune relance automatique après redémarrage",async()=>{
 const {storage,monitor:m,tick}=settings();enable(m);let calls=0;
 const j=job("a",{sources:[{source:"Lever · "+board.company,sourceId:"fixture:b",providerRef:{provider:board.provider,board:board.slug,externalId:"b"},url:"https://example.invalid/job/b"}]});
 const result=await executeAvailabilityCycle({monitor:m,jobs:()=>[j],config,check:async(ids,canContinue)=>{
  const r=await verifyJobAvailability(j,{boards:[board],canContinue,fetcher:async()=>{calls++;m.configure({expectedVersion:m.status().version,enabled:false,intervalHours:6,batchSize:3});return Response.json({id:"a",text:"Poste fictif"});}});
  assert.equal(r.interrupted,true);return {results:[],interrupted:true};
 }});
 assert.equal(result.status,"partiel");assert.equal(calls,1);assert.equal(m.status().enabled,false);
 enable(m);tick(6);assert.ok(m.recordStart(m.status().version));const restarted=availabilitySchedule(storage);assert.equal(restarted.status().lastResult.status,"interrompu");assert.deepEqual(restarted.plan([j],config()),[]);
});
test("Contrat de tâche limité, aucune URL ni paramètre de candidature autorisé",()=>{
 assert.deepEqual(agentInput("availability",{}),{});assert.throws(()=>agentInput("availability",{ids:["a"]}),{status:400});
 const a=agentContext("availability",{checkAvailability:()=>1,hunt:()=>2,send:()=>3});assert.equal(a.call("checkAvailability"),1);assert.throws(()=>a.call("hunt"),{status:403});assert.throws(()=>a.call("send"),{status:403});
});
