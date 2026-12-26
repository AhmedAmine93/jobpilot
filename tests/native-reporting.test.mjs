import test from "node:test";
import assert from "node:assert/strict";
import {buildReportRequest,parseReport,metricLabels} from "../native-app/src/reporting.ts";
const filters={from:"2026-03-01",to:"2026-03-31",actor:"cv",category:null};
const options={maxDays:31,actors:["cv"],categories:["Support"]};
const today="2026-04-01";
const timestamp="2026-03-29T01:00:00.000Z";
const empty=()=>({count:0,evidence:[],evidenceTruncated:false});
function fixture(){
 const metrics=Object.fromEntries(Object.keys(metricLabels).map(key=>[key,empty()]));
 metrics.analyses={count:11,evidence:Array.from({length:10},(_,i)=>({eventId:"evt-"+i,at:timestamp,raw:"private"})),evidenceTruncated:true};
 return {schemaVersion:1,...filters,timezone:"Europe/Paris",asOf:"2026-04-01T10:00:00.000Z",lastEventAt:timestamp,omittedEvents:0,unclassifiedEvents:0,metrics,private:"secret"};
}
test("Native Reporting: période civile inclusive DST et whitelist des champs",()=>{
 const r=buildReportRequest({...filters,profileId:"other",secret:"x"},options,today,"meeting-1");
 assert.deepEqual(r,{role:"reporting",message:"rapport",filters,meetingId:"meeting-1"});
 for(const bad of [{from:"2026-02-29"},{to:"2026-04-01"},{from:"2026-05-01"},{to:"2026-04-02"},{actor:"other"},{category:"other"}])assert.throws(()=>buildReportRequest({...filters,...bad},options,today));
 assert.throws(()=>buildReportRequest(filters,{...options,maxDays:32},today));
});
test("Native Reporting: réponse validée et données supplémentaires supprimées",()=>{
 const r=parseReport(fixture(),filters);
 assert.equal(r.metrics.analyses.count,11);
 assert.equal(r.metrics.analyses.evidence.length,10);
 assert.equal(r.metrics.analyses.evidenceTruncated,true);
 assert.equal(Object.keys(r.metrics).length,27);
 assert.ok(!JSON.stringify(r).includes("secret"));
 assert.ok(!JSON.stringify(r).includes("private"));
});
test("Native Reporting: refus mismatch, preuves invalides et compteurs non fiables",()=>{
 for(const patch of [{actor:null},{category:"Support"},{schemaVersion:2},{omittedEvents:-1},{lastEventAt:"2026-05-01T00:00:00.000Z"}])assert.throws(()=>parseReport({...fixture(),...patch},filters));
 for(const update of [m=>m.count=-1,m=>m.count=9,m=>m.evidenceTruncated=false,m=>m.evidence.push({eventId:"extra",at:timestamp}),m=>m.evidence[0].at="2026-05-01T00:00:00.000Z",m=>m.evidence[0].eventId="mail@example.com",m=>m.evidence[1].eventId=m.evidence[0].eventId]){
  const r=fixture();update(r.metrics.analyses);assert.throws(()=>parseReport(r,filters));
 }
 const r=fixture();delete r.metrics.offers;assert.throws(()=>parseReport(r,filters));
});
