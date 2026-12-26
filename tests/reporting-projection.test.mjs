import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {activityRepository} from "../lib/activity.mjs";
import {dailyReportingProjection} from "../lib/reporting-projection.mjs";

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
