import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {activityRepository} from "../lib/activity.mjs";
import {dailyReportingProjection,periodReportingProjection,periodReportingProjectionAsync} from "../lib/reporting-projection.mjs";

function setup(t){
  const db=new DatabaseSync(":memory:"); t.after(()=>db.close());
  const activity=activityRepository(db);
  const emit=(type,id,{profile="p",actor="application",at="2026-12-24T10:00:00.000Z",kind="job"}={})=>{
    const event=activity.emit(type,{profileId:profile,actor,entityKind:kind,entityId:id});
    db.prepare("UPDATE career_activity SET occurred_at=? WHERE event_id=?").run(at,event);
    return event;
  };
  const report=(opts={})=>dailyReportingProjection(db,{profileId:"p",asOf:new Date("2026-12-24T12:00:00.000Z"),...opts});
  return {db,emit,report};
}
test("Reporting: dédoublonne les entités et distingue tentatives, acceptations et déclarations",t=>{
  const {emit,report}=setup(t);
  emit("offer.discovered","j",{actor:"connector"});
  const latest=emit("offer.discovered","j",{actor:"connector",at:"2026-12-24T11:00:00.000Z"});
  emit("application.dossier.sending","j");
  emit("application.dossier.sending","j2");
  emit("application.dossier.accepted","j");
  emit("application.dossier.recorded","j",{actor:"candidate"});
  emit("application.dossier.uncertain","j2");
  const r=report(),m=r.metrics;
  assert.equal(m.offers.count,1);
  assert.deepEqual(m.offers.evidence,[{eventId:latest,at:"2026-12-24T11:00:00.000Z"}]);
  assert.equal(m.attemptedApplications.count,2);
  assert.equal(m.accepted.count,1); assert.equal(m.declared.count,1);
  assert.equal(m.submissions.count,1); assert.equal(m.uncertainApplications.count,1);
  assert.ok(r.unavailable.includes("confirmedDelivery"));
  assert.equal(report({actor:"connector"}).metrics.submissions.count,0);
});
test("Reporting: strictement profil courant, limites temporelles et refs absentes",t=>{
  const {db,emit,report}=setup(t);
  emit("offer.discovered","visible",{at:"2026-12-23T23:00:00.000Z"});
  emit("offer.discovered","yesterday",{at:"2026-12-23T22:59:59.999Z"});
  emit("offer.discovered","future",{at:"2026-12-24T13:00:00.000Z"});
  emit("offer.discovered","secret",{profile:"other"});
  emit("offer.discovered","global",{profile:null});
  const unknown=emit("offer.discovered","unknown");
  db.prepare("UPDATE career_activity SET schema_version=2 WHERE event_id=?").run(unknown);
  emit("offer.discovered",null);
  const r=report();
  assert.equal(r.day,"2026-12-24"); assert.equal(r.metrics.offers.count,1);
  assert.equal(r.omittedEvents,2); assert.equal(r.lastEventAt,"2026-12-23T23:00:00.000Z");
  assert.doesNotMatch(JSON.stringify(r),/secret|global|future|visible|yesterday/);
  assert.throws(()=>report({profileId:null}),{status:400});
  assert.throws(()=>report({timezone:"Invalid/Zone"}),{status:400});
});
test("Reporting: preuves bornées, jour local lors du changement d’heure et journal vide",t=>{
  const {emit,report}=setup(t);
  const dst=new Date("2026-10-25T02:30:00.000Z");
  assert.equal(report({asOf:dst}).lastEventAt,null);
  for(let i=0;i<12;i++)emit("offer.analyzed","j"+i,{actor:"analyst",at:"2026-10-25T01:00:00.000Z"});
  emit("offer.analyzed","yesterday",{actor:"analyst",at:"2026-10-24T21:59:59.999Z"});
  const r=report({asOf:dst}),m=r.metrics.analyzedOffers;
  assert.equal(r.day,"2026-10-25"); assert.equal(m.count,12);
  assert.equal(m.evidence.length,10); assert.equal(m.evidenceTruncated,true);
  assert.equal(report({asOf:dst,actor:"cv"}).metrics.analyzedOffers.count,0);
});

test("Reporting: période civile, métier du catalogue, brouillon strictement profil et couverture",t=>{
 const {db,emit}=setup(t);
 db.exec("CREATE TABLE jobs(id TEXT PRIMARY KEY,payload TEXT NOT NULL); CREATE TABLE agent_drafts(id TEXT PRIMARY KEY,job_id TEXT,profile_id TEXT)");
 db.prepare("INSERT INTO jobs VALUES(?,?)").run("data",JSON.stringify({category:"Data / BI",description:"privé"}));
 db.prepare("INSERT INTO jobs VALUES(?,?)").run("support",JSON.stringify({category:"Support / SI"}));
 db.prepare("INSERT INTO agent_drafts VALUES(?,?,?)").run("d","data","p");
 db.prepare("INSERT INTO agent_drafts VALUES(?,?,?)").run("other-d","data","other");
 emit("offer.discovered","data",{actor:"connector",at:"2026-12-22T23:00:00.000Z"});
 emit("offer.discovered","data",{actor:"connector",at:"2026-12-23T12:00:00.000Z"});
 emit("offer.discovered","support",{actor:"connector"});
 emit("offer.discovered","outside",{actor:"connector",at:"2026-12-22T22:59:59.999Z"});
 emit("offer.discovered","data",{profile:"other"});
 emit("cv.revision.completed","d",{actor:"cv",kind:"draft"});
 emit("cv.revision.completed","other-d",{actor:"cv",kind:"draft"});
 emit("task.completed","task",{actor:"cv",kind:"task"});
 const opts={profileId:"p",asOf:new Date("2026-12-24T12:00:00.000Z"),from:"2026-12-23",to:"2026-12-24",category:"Data / BI"};
 const r=periodReportingProjection(db,opts);
 assert.equal(r.metrics.offers.count,1);assert.equal(r.metrics.prepared.count,1);
 assert.equal(r.unclassifiedEvents,2);assert.equal(r.categorySource,"current_catalog");
 assert.doesNotMatch(JSON.stringify(r),/privé|other-d|outside/);
 assert.equal(periodReportingProjection(db,{...opts,actor:"cv"}).metrics.offers.count,0);
 assert.throws(()=>periodReportingProjection(db,{...opts,from:"2026-11-01"}),{status:400});
 assert.throws(()=>periodReportingProjection(db,{...opts,to:"2026-12-25"}),{status:400});
 assert.throws(()=>periodReportingProjection(db,{...opts,from:"2026-02-31"}),{status:400});
 assert.throws(()=>periodReportingProjection(db,{...opts,category:"inconnue"}),{status:400});
});

// Async repository fixture, not a PostgreSQL connection. Snapshot starts and
// ends around consumption; rows contain only the minimal projection columns.
function asyncFixture(rows, state={}) {
 return {async withReportingSnapshot(request,consume){
  state.request=request;
  state.open=true;
  try {
   await consume((async function*(){for(const row of rows){assert.equal(state.open,true);yield Object.freeze(row);}})());
  }finally{state.open=false;}
 }};
}
test("Reporting async : parité SQLite, filtre date/métier/agent, preuve et source immuable",async t=>{
 const {db,emit}=setup(t);
 const opts={profileId:"p",asOf:new Date("2026-12-24T12:00:00.000Z"),from:"2026-12-23",to:"2026-12-24",actor:"application",category:"Data / BI"};
 db.exec("CREATE TABLE jobs(id TEXT PRIMARY KEY,payload TEXT NOT NULL)");
 db.prepare("INSERT INTO jobs VALUES(?,?)").run("data",JSON.stringify({category:"Data / BI",description:"private"}));
 emit("application.dossier.accepted","data",{at:"2026-12-24T11:00:00Z"});
 emit("application.dossier.accepted","data",{at:"2026-12-23T09:00:00.000Z"});
 emit("application.dossier.recorded","data");
 emit("application.dossier.uncertain","unknown");
 emit("application.dossier.accepted","data",{profile:"other"});
 emit("application.dossier.accepted","data",{actor:"candidate"});
 const rows=db.prepare("SELECT profile_id,actor,event_id,event_type,schema_version,entity_kind,entity_id,occurred_at,CASE WHEN entity_id='data' THEN 'Data / BI' END AS current_category FROM career_activity WHERE profile_id=? AND actor=? ORDER BY julianday(occurred_at) DESC,sequence DESC").all("p","application");
 const state={};
 const result=await periodReportingProjectionAsync(asyncFixture(rows,state),opts);
 assert.deepEqual(result,periodReportingProjection(db,opts));
 assert.equal(result.metrics.submissions.count,1);
 assert.equal(result.unclassifiedEvents,1);
 assert.equal(state.open,false);
 assert.equal(Object.isFrozen(state.request),true);
 assert.equal(state.request.profileId,"p");
 assert.equal(state.request.actor,"application");
 assert.equal(state.request.category,"Data / BI");
 assert.equal(state.request.asOf,"2026-12-24T12:00:00.000Z");
 assert.doesNotMatch(JSON.stringify(result),/private|unknown\"/);
 assert.equal(rows[0].occurred_at,"2026-12-24T11:00:00Z");
});
test("Reporting async : aucune réponse partielle sur fuite de profil, acteur, désordre ou panne",async()=>{
 const opts={profileId:"p",actor:"application",asOf:new Date("2026-12-24T12:00:00.000Z")};
 const row={profile_id:"p",actor:"application",event_id:"evt-1",event_type:"offer.discovered",schema_version:1,entity_kind:"job",entity_id:"j",occurred_at:"2026-12-24T10:00:00.000Z"};
 for(const rows of [[row,{...row,profile_id:"secret-other"}],[row,{...row,actor:"candidate"}],[row,{...row,occurred_at:"2026-12-24T11:00:00.000Z"}]]){
  await assert.rejects(periodReportingProjectionAsync(asyncFixture(rows),opts),{status:503,message:"Source de reporting incohérente."});
 }
 const broken={async withReportingSnapshot(req,consume){await consume((async function*(){yield row;throw Error("postgres://secret");})());}};
 await assert.rejects(periodReportingProjectionAsync(broken,opts),{status:503,message:"Source de reporting incohérente."});
 const after={async withReportingSnapshot(req,consume){await consume((async function*(){yield row;})());throw Error("rollback secret");}};
 await assert.rejects(periodReportingProjectionAsync(after,opts),{status:503,message:"Source de reporting incohérente."});
 const twice={async withReportingSnapshot(req,consume){await consume((async function*(){yield row;})());try{await consume((async function*(){yield row;})());}catch{}}};
 await assert.rejects(periodReportingProjectionAsync(twice,opts),{status:503});
 await assert.rejects(periodReportingProjectionAsync({async withReportingSnapshot(){}},opts),{status:503});
 await assert.rejects(periodReportingProjectionAsync(asyncFixture([]),{...opts,profileId:null}),{status:400});
});
test("Reporting : référence de preuve non opaque exclue, cohérence client natif",t=>{
 const {db,emit,report}=setup(t);
 const id=emit("offer.discovered","j");
 db.prepare("UPDATE career_activity SET event_id=? WHERE event_id=?").run("fixture@example.invalid",id);
 const r=report();
 assert.equal(r.metrics.offers.count,0);
 assert.equal(r.omittedEvents,1);
 assert.doesNotMatch(JSON.stringify(r),/example/);
});

test("Reporting : interruptions, reports, annulations et décisions CV sans faux succès",t=>{
 const {emit,report}=setup(t);
 emit("cv.review.resolved","d",{actor:"candidate",kind:"draft"});
 emit("agent.interrupted","r",{actor:"analyst",kind:"run"});
 for(const event of ["task.queued","task.started","task.deferred","task.interrupted","task.canceled"])emit(event,"t",{actor:"cv",kind:"task"});
 emit("task.deferred","t",{actor:"cv",kind:"task",at:"2026-12-24T11:00:00.000Z"});
 emit("task.canceled","other",{profile:"other",kind:"task"});
 const r=report(),m=r.metrics;
 for(const key of ["resolvedCvReviews","interruptedRuns","startedTasks","interruptedTasks","canceledTasks","deferredTasks","queuedTasks"])assert.equal(m[key].count,1,key);
 for(const key of ["completedRuns","failedRuns","completedTasks","failedTasks","approvedApplications"])assert.equal(m[key].count,0,key);
 assert.ok(r.unavailable.includes("approvedCv"));
 assert.equal(report({actor:"cv"}).metrics.interruptedRuns.count,0);
});

test("Reporting : rapprochement ancien/nouveau envoi par référence, global exclu",t=>{
 const {emit,report}=setup(t);
 emit("application.submission.accepted","j",{actor:"connector"});
 emit("application.dossier.accepted","j",{actor:"connector"});
 emit("application.submission.recorded","j",{actor:"candidate"});
 emit("application.submission.recorded","j2",{actor:"candidate"});
 emit("application.submission.accepted","global",{profile:null,actor:"connector"});
 emit("application.submission.accepted","foreign",{profile:"other",actor:"connector"});
 const m=report().metrics;
 assert.equal(m.accepted.count,1);assert.equal(m.declared.count,2);assert.equal(m.submissions.count,2);
 assert.equal(m.attemptedApplications.count,0);
});
test("Reporting : propositions déclarées distinctes des signaux mail, jointure métier profilée",t=>{
 const {db,emit}=setup(t);
 db.exec("CREATE TABLE jobs(id TEXT PRIMARY KEY,payload TEXT NOT NULL); CREATE TABLE negotiation_offers(id TEXT,profile_id TEXT,revision INTEGER,payload TEXT)");
 const j=db.prepare("INSERT INTO jobs VALUES(?,?)");j.run("j",JSON.stringify({category:"Data / BI"}));j.run("s",JSON.stringify({category:"Support / SI"}));
 const p=db.prepare("INSERT INTO negotiation_offers VALUES(?,?,?,?)");
 p.run("a","p",1,JSON.stringify({jobId:"j",terms:{private:"secret"}}));
 p.run("a","p",2,JSON.stringify({jobId:"s"})); // use creation association, never later rewrite
 p.run("other","other",1,JSON.stringify({jobId:"j"}));
 emit("negotiation.proposal.recorded","a",{actor:"negotiation",kind:"proposal"});
 emit("negotiation.proposal.recorded","a",{actor:"negotiation",kind:"proposal",at:"2026-12-24T11:00:00.000Z"});
 emit("negotiation.proposal.recorded","other",{actor:"negotiation",kind:"proposal"});
 emit("application.offer.received","j");
 const opts={profileId:"p",asOf:new Date("2026-12-24T12:00:00.000Z"),category:"Data / BI"};
 const r=periodReportingProjection(db,opts);
 assert.equal(r.metrics.recordedProposals.count,1);assert.equal(r.metrics.potentialOffers.count,1);
 assert.equal(r.unclassifiedEvents,1);assert.ok(r.unavailable.includes("confirmedRecruiterOffers"));
 assert.doesNotMatch(JSON.stringify(r),/secret|other/);
 assert.equal(periodReportingProjection(db,{...opts,category:"Support / SI"}).metrics.recordedProposals.count,0);
});
