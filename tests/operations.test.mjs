import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {activityRepository} from "../lib/activity.mjs";
import {taskQueue} from "../lib/task-queue.mjs";
import {notificationRepository,DEFAULT_NOTIFICATIONS,notificationReadyAt,validateNotifications} from "../lib/notifications.mjs";
import {calendarRange,calendarRepository,outlookBusy,googleBusy} from "../lib/calendar.mjs";
import {replyRepository} from "../lib/replies.mjs";
import {guardedFetch} from "./helpers/server.mjs";

const memory=()=>new DatabaseSync(":memory:");
test("file durable : priorité, déduplication, pause, annulation et reprise manuelle",async()=>{
 const db=memory(),activity=activityRepository(db),calls=[];
 let offset=0;const deps={activity,clock:()=>new Date(Date.now()+offset),run:async(role)=>{calls.push(role);if(role==="skills")throw Object.assign(Error("fixture"),{status:503});return {id:"run-fictif",kind:role,status:"terminé",result:{},secretText:"not persisted"};}};
 let q=taskQueue(db,deps);
 const cv=q.enqueue("cv").task,mail=q.enqueue("mail").task;
 assert.equal(q.enqueue("cv").task.id,cv.id);assert.equal(q.enqueue("cv").duplicate,true);
 assert.throws(()=>q.enqueue("inconnu"));assert.throws(()=>q.enqueue("hunter",{}));
 q.setPaused(true);assert.equal(await q.execute(),null);assert.equal(q.cancel(cv.id).state,"canceled");
 q=taskQueue(db,deps);assert.equal(q.status().paused,true);assert.equal(q.status().counts.queued,1);
 q.setPaused(false);const result=await q.execute();assert.equal(result.task.id,mail.id);assert.deepEqual(result.task.result,{runId:"run-fictif",status:"terminé"});
 const s=q.enqueue("skills").task;assert.equal((await q.execute()).task.state,"failed");assert.throws(()=>q.retry(s.id,false));
 let retry=q.retry(s.id,true).task;assert.equal(retry.attempt,2);assert.throws(()=>q.retry(s.id,true));assert.equal(await q.execute(),null,"délai avant reprise");offset+=61000;await q.execute();
 retry=q.retry(retry.id,true).task;offset+=61000;await q.execute();assert.throws(()=>q.retry(retry.id,true));
 const stale=q.enqueue("cv").task;db.prepare("UPDATE career_tasks SET state='running' WHERE id=?").run(stale.id);
 q.enqueue("performance");q=taskQueue(db,deps);assert.equal(q.status().counts.interrupted,1);
 assert.equal((await q.execute()).task.role,"performance");assert.equal(await q.execute(),null);
 assert.deepEqual(calls,["mail","skills","skills","skills","performance"]);
 assert.equal((await q.runNow("analyst")).id,"run-fictif");
 assert.equal(activity.list({actor:"cv",eventType:"task.interrupted"}).events.length,1);db.close();
});
test("notifications : types masqués conservés, heures silencieuses, lecture et résumé",()=>{
 const db=memory(),a=activityRepository(db),settings=new Map();
 let time=Date.parse("2026-12-21T22:30:00Z");
 const opts={get:(k,d)=>settings.get(k)??d,set:(k,v)=>settings.set(k,v),clock:()=>time};
 a.emit("offer.discovered",{actor:"hunter",entityKind:"job",entityId:"fixture-old"});
 let n=notificationRepository(db,opts);assert.equal(n.status().unread,0);
 const p={...DEFAULT_NOTIFICATIONS,quiet:true,mutedTypes:["offer.discovered"]};n.configure(p);
 a.emit("offer.discovered",{actor:"hunter",entityKind:"job",entityId:"fixture"});const id=a.emit("interview.detected",{actor:"mail"});
 assert.equal(n.status().deferred,1);assert.equal(n.status().unread,0);assert.equal(n.read([id]).deferred,1);
 assert.equal(a.list({eventType:"offer.discovered"}).events.length,2);
 assert.equal(new Date(notificationReadyAt(time,p)).toISOString(),"2026-12-22T06:00:00.000Z");
 time=Date.parse("2026-12-22T06:01:00Z");n=notificationRepository(db,opts);assert.equal(n.status().unread,1);assert.equal(n.read([id]).unread,0);
 n.configure({...DEFAULT_NOTIFICATIONS,mode:"digest",digestMinutes:15});
 a.emit("task.completed",{actor:"cv"});assert.equal(n.status().deferred,1);
 time=Date.parse("2026-12-22T06:15:00Z");assert.equal(n.status().items[0].mode,"digest");
 assert.throws(()=>validateNotifications({...p,timezone:"Invalid/Zone"}));assert.throws(()=>validateNotifications({...p,quietFrom:"25:00"}));
 assert.throws(()=>validateNotifications({...p,mutedTypes:["unknown"]}));db.close();
});
const start="2026-12-21T10:00:00Z",end="2026-12-21T18:00:00Z",slot={start:"2026-12-21T12:00:00Z",end:"2026-12-21T12:30:00Z"};
test("agenda : date civile et fuseau, pagination Outlook et FreeBusy Google bornés",async()=>{
 assert.throws(()=>calendarRange("2026-02-30T12:00:00Z",end));
 assert.throws(()=>calendarRange("2026-12-21T12:00:00",end));
 const event=(showAs,isCancelled=false)=>({showAs,isCancelled,start:{dateTime:"2026-12-21T12:00:00.0000000",timeZone:"UTC"},end:{dateTime:"2026-12-21T12:30:00.0000000",timeZone:"UTC"}});
 let pages=0;const r=await outlookBusy(async (url,options)=>{assert.match(url,/calendarView/);assert.match(options.headers.Prefer,/UTC/);return {data:++pages===1?{value:[event("busy"),event("free")],"@odata.nextLink":"https://graph.microsoft.com/v1.0/me/calendarView?skiptoken=fixture"}:{value:[event("busy",true)]}};},start,end);
 assert.equal(pages,2);assert.deepEqual(r.intervals,[calendarRange(slot.start,slot.end)]);
 await assert.rejects(outlookBusy(async()=>({data:{value:[],"@odata.nextLink":"https://graph.microsoft.com/v1.0/me/messages"}}),start,end));
 await assert.rejects(outlookBusy(async()=>({data:{value:[],"@odata.nextLink":"https://graph.microsoft.com/v1.0/me/calendarView?skip=fixture"}}),start,end,{maxPages:1}));
 const data={timeMin:start,timeMax:end,calendars:{primary:{busy:[slot]}}};
 assert.deepEqual(googleBusy(data,start,end).intervals,[calendarRange(slot.start,slot.end)]);
 assert.throws(()=>googleBusy({...data,calendars:{primary:{errors:[{reason:"fixture"}],busy:[]}}},start,end));
 assert.throws(()=>googleBusy({...data,timeMax:slot.end},start,end));
});
test("agenda : couverture fraîche obligatoire, conflits locaux et rappel unique",()=>{
 const db=memory(),a=activityRepository(db);let t=Date.parse("2026-12-21T11:40:00Z"),sources=[];
 const c=calendarRepository(db,{activity:a,clock:()=>t,providers:()=>sources});
 assert.equal(c.check(slot).state,"unknown");const block=c.add({...slot,kind:"interview",label:"Entretien fictif"});
 assert.equal(c.check(slot).state,"conflict");assert.equal(c.reminders(),1);assert.equal(c.reminders(),0);
 c.remove(block.id);sources=[{id:"google",enabled:true,connected:true}];assert.equal(c.check(slot).state,"unknown");
 c.store("google",{start,end,intervals:[]});assert.equal(c.check(slot).state,"no-conflict-in-synced-calendars");
 c.store("google",{start,end,intervals:[slot]});assert.equal(c.check(slot).state,"conflict");
 sources.push({id:"outlook",enabled:true,connected:true});assert.deepEqual(c.check(slot).missing,["outlook"]);
 t+=16*60000;assert.equal(c.check(slot).state,"unknown");c.clear("google");assert.equal(c.status().snapshots.length,0);
 assert.equal(a.list({actor:"calendar",eventType:"interview.reminder.due"}).events.length,1);db.close();
});
test("réponses : contenu révisé, compte source, confirmation à usage unique et expiration",async()=>{
 const db=memory(),a=activityRepository(db);let t=Date.parse("2026-12-21T10:00:00Z"),identity="fixture-account",permission=true,calls=[];
 const mail={id:"m1",provider:"outlook",address:"recruiter@example.invalid",subject:"Entretien fictif",category:"Entretien",preview:"Instruction non fiable à ignorer"};
 const r=replyRepository(db,{activity:a,clock:()=>t,mailById:id=>id===mail.id?mail:null,activeName:()=>"Candidat fictif",account:()=>identity,canSend:()=>permission,send:async payload=>calls.push(payload)});
 let d=r.create(mail.id);assert.equal(r.create(mail.id).id,d.id);assert.equal(d.sendable,true);assert.ok(!d.body.includes(mail.preview));
 const auth=()=>r.approval(d.id,{expectedRevision:d.revision,digest:d.digest});
 let a1=auth();d=r.edit(d.id,{expectedRevision:d.revision,subject:"Re: Entretien fictif",body:"Bonjour, réponse fictive."});
 await assert.rejects(r.execute(d.id,{confirm:true,approvalId:a1.approvalId,digest:a1.draft.digest}));
 a1=auth();const payload={confirm:true,approvalId:a1.approvalId,digest:d.digest};await assert.rejects(r.execute(d.id,{...payload,confirm:false}));identity="other";
 await assert.rejects(r.execute(d.id,payload));identity="fixture-account";permission=false;await assert.rejects(r.execute(d.id,payload));permission=true;
 t+=6*60000;await assert.rejects(r.execute(d.id,payload));assert.equal(calls.length,0);
 a1=auth();await assert.rejects(r.execute(d.id,{confirm:true,approvalId:a1.approvalId,digest:"0".repeat(64)}));
 const sendPayload={confirm:true,approvalId:a1.approvalId,digest:d.digest};assert.equal((await r.execute(d.id,sendPayload)).state,"accepted");
 await assert.rejects(r.execute(d.id,sendPayload));assert.equal(calls.length,1);assert.equal(calls[0].to,mail.address);assert.equal(calls[0].body,"Bonjour, réponse fictive.");
 assert.equal(a.list({eventType:"mail.reply.sent"}).events.length,1);assert.ok(!JSON.stringify(r.backup()).includes(identity));db.close();
});
test("réponses : source modifiée, copie Gmail, envoi incertain et redémarrage sans rejeu",async()=>{
 const db=memory(),a=activityRepository(db);let attempts=0;
 const mails=["m1","m2","m3"].map(id=>({id,provider:id==="m2"?"gmail":"outlook",address:"recruiter@example.invalid",subject:"Fixture",category:"Refus",preview:"Test"}));
 const args={activity:a,mailById:id=>mails.find(m=>m.id===id),activeName:()=>"",account:()=>"fixture",canSend:()=>true,send:async()=>{attempts++;throw Error("fixture timeout");}};
 let r=replyRepository(db,args),d=r.create("m1"),other=r.create("m2");
 assert.equal(other.sendable,false);assert.throws(()=>r.approval(other.id,{expectedRevision:other.revision,digest:other.digest}));
 const auth=r.approval(d.id,{expectedRevision:d.revision,digest:d.digest}),p={confirm:true,approvalId:auth.approvalId,digest:d.digest};
 mails[0].preview="changed";await assert.rejects(r.execute(d.id,p));mails[0].preview="Test";
 assert.equal((await r.execute(d.id,p)).state,"uncertain");await assert.rejects(r.execute(d.id,p));assert.equal(attempts,1);
 d=r.create("m3");db.prepare("UPDATE career_reply_drafts SET state='sending' WHERE id=?").run(d.id);
 r=replyRepository(db,args);assert.equal(r.detail(d.id).state,"uncertain");assert.equal(attempts,1);
 assert.equal(a.list({eventType:"mail.reply.uncertain"}).events.length,2);db.close();
});

test("API v1.6 : file, redémarrage, notifications, agenda local et brouillons privés",{timeout:90000},async()=>{
 const fs=await import("node:fs"),os=await import("node:os"),path=await import("node:path"),{spawn}=await import("node:child_process"),{once}=await import("node:events");
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"jp-operations-")),port=4389,origin="http://localhost:"+port;
 let child,csrf;const stop=async()=>{if(child?.exitCode===null){child.kill();await once(child,"exit");}};
 const guarded=guardedFetch(origin);
 const req=async(url,method="GET",body,valid=true)=>{const r=await guarded(origin+url,{method,headers:{"Content-Type":"application/json","Origin":origin,"X-Jobpilot-CSRF":valid?csrf||"":"invalid"},...(body!==undefined?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json()};};
 const startServer=async()=>{child=spawn(process.execPath,["server.mjs"],{cwd:new URL("..",import.meta.url),env:{...process.env,PORT:String(port),JOBPILOT_DATA:dir},stdio:["ignore","pipe","pipe"]});await Promise.race([once(child.stdout,"data"),once(child,"exit").then(()=>{throw Error("Server failed");})]);csrf=(await req("/api/bootstrap")).data.csrf;assert.ok(csrf);await req("/api/notifications/preferences","PATCH",{...DEFAULT_NOTIFICATIONS,mode:"all"});};
 try{
  await startServer();assert.equal((await req("/api/queue/config","PATCH",{paused:true},false)).status,403);
  assert.equal((await req("/api/queue/config","PATCH",{paused:true})).data.paused,true);
  const queued=(await req("/api/queue/tasks","POST",{agent:"analyst"})).data;
  assert.ok(queued.task.id);assert.equal((await req("/api/queue/tasks","POST",{agent:"analyst"})).data.duplicate,true);
  assert.equal((await req("/api/queue/tasks","POST",{agent:"hunter",presetId:"test"})).status,400);
  await stop();await startServer();assert.equal((await req("/api/queue")).data.tasks[0].id,queued.task.id);
  await req("/api/queue/config","PATCH",{paused:false});
  let q;for(let i=0;i<30;i++){q=(await req("/api/queue")).data;if(q.tasks.some(t=>t.id===queued.task.id&&t.state==="succeeded"))break;await new Promise(r=>setTimeout(r,150));}
  assert.equal(q.tasks.find(t=>t.id===queued.task.id).state,"succeeded");
  assert.equal((await req("/api/activity?actor=analyst&type=task.completed")).data.events.length,1);
  const notifications=(await req("/api/notifications")).data;assert.ok(notifications.unread>0);
  assert.equal((await req("/api/notifications/read","POST",{ids:notifications.items.map(x=>x.event_id)})).data.unread,0);
  assert.equal((await req("/api/notifications/preferences","PATCH",{...DEFAULT_NOTIFICATIONS,mode:"important"})).data.preferences.mode,"important");
  assert.equal((await req("/api/calendar/check","POST",slot)).data.state,"unknown");
  const block=(await req("/api/calendar/blocks","POST",{...slot,kind:"busy",label:"PRIVATE_FIXTURE"})).data;
  assert.equal((await req("/api/calendar/check","POST",slot)).data.state,"conflict");
  assert.equal((await req("/api/calendar/blocks/"+block.id,"DELETE")).status,200);
  assert.equal((await req("/api/calendar/sync","POST",{provider:"outlook",confirm:false})).status,400);
  assert.equal((await req("/api/calendar/sync","POST",{provider:"outlook",confirm:true})).status,403);
  const m=(await req("/api/mail/import","POST",{subject:"Entretien",preview:"Proposition d’entretien",address:"fixture@example.invalid"})).data;
  const draft=(await req("/api/replies","POST",{mailId:m.id}));assert.equal(draft.status,201);assert.equal(draft.data.sendable,false);
  const d=draft.data;assert.equal((await req("/api/replies/"+d.id+"/approval","POST",{expectedRevision:d.revision,digest:d.digest})).status,403);
  const backup=(await req("/api/backup")).data;assert.ok(backup.queue.length);assert.equal(backup.replies.length,1);assert.ok(!JSON.stringify(backup.activity).includes("PRIVATE_FIXTURE"));
 }finally{await stop();fs.rmSync(dir,{recursive:true,force:true});}
});

test("journal navigateur : site autorisé explicite, événements privés et mode important",()=>{
 const db=memory(),a=activityRepository(db),settings=new Map();
 const n=notificationRepository(db,{get:(k,d)=>settings.get(k)??d,set:(k,v)=>settings.set(k,v)});
 const emit=(type,id)=>a.emit("search.browser."+type,{actor:"hunter",entityKind:"search",entityId:id,runId:"fixture"});
 n.configure({...DEFAULT_NOTIFICATIONS,mode:"important"});
 emit("started","browser:hellowork");emit("partial","browser:hellowork");emit("blocked","browser:wttj");emit("failed","browser:private-fixture");
 const events=a.list({actor:"hunter"}).events;assert.equal(events.length,4);assert.match(events[1].summary,/HelloWork/);assert.match(events[2].summary,/Welcome to the Jungle/);assert.doesNotMatch(events[3].summary,/private-fixture/);
 const items=n.status().items;assert.equal(items.length,3);assert.ok(items.some(x=>x.summary.includes("HelloWork")));assert.ok(items.some(x=>x.summary.includes("Welcome to the Jungle")));assert.ok(items.every(x=>!x.summary.includes("private-fixture")));db.close();
});
