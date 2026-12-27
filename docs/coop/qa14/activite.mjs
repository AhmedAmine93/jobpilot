// Mesure de la couche SQLite en mémoire, distincte du délai d'affichage.
import {DatabaseSync} from "node:sqlite";
import {activityRepository} from "../../../lib/activity.mjs";
import assert from "node:assert/strict";
const db=new DatabaseSync(":memory:");
const repo=activityRepository(db),expected=[],times=[];
for(let i=0;i<100;i++){
 const start=performance.now();
 const item={profileId:"A",actor:"cv",entityKind:"run",entityId:"a"+i,dedup:"d"+i};
 const id=repo.emit("agent.completed",item);
 assert.ok(id);expected.push(id);
 assert.equal(repo.list({profileId:"A",strictProfile:true,limit:1}).events[0].event_id,id);
 times.push(performance.now()-start);
 assert.equal(repo.emit("agent.completed",item),null);
 assert.ok(repo.emit("agent.completed",{...item,profileId:"B",entityId:"b"+i}));
}
let cursor=0,received=[];
for(let i=0;i<10;i++){
 const r=repo.list({profileId:"A",strictProfile:true,after:cursor,limit:17});
 received.push(...r.events.map(e=>e.event_id));cursor=r.cursor;
 if(!r.hasMore)break;
}
assert.deepEqual(received,expected);
assert.equal(repo.list({profileId:"A",strictProfile:true,after:cursor}).events.length,0);
times.sort((a,b)=>a-b);
console.log({received:received.length,p50:times[49],p95:times[94],max:times.at(-1),unit:"ms SQLite uniquement"});
db.close();
