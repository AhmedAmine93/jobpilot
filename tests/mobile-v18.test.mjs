import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {createECDH,randomBytes,createCipheriv,createDecipheriv} from "node:crypto";
import {mobileApprovals} from "../lib/mobile-approvals.mjs";
import {mobilePairing} from "../lib/mobile-pairing.mjs";
import {pushRepository,pushEndpoint,validateSubscription,makePushDriver,PUSH_PAYLOAD,validSubject} from "../lib/mobile-push.mjs";
import {activityRepository} from "../lib/activity.mjs";
import {notificationRepository,DEFAULT_NOTIFICATIONS} from "../lib/notifications.mjs";

const device={id:"device-fixture",profileId:"p1",scopes:["activity","approvals"]};
const draft=(id="d1",profileId="p1")=>({id,profileId,jobId:"job-fixture",title:"Poste fictif",company:"Entreprise fictive",label:"CV fictif",text:"CV source adapté fictif",fingerprint:"fingerprint",profileVersion:1,status:"à vérifier",stale:false,evidence:["SQL"],advice:["Relire"]});
test("validations CV : permission, profil, digest du contenu, expiration, rejeu, version locale",()=>{
 const db=new DatabaseSync(":memory:"),drafts=new Map([["d1",draft()],["d2",draft("d2","p2")],["d3",draft("d3")],["d4",draft("d4")]]);let now=Date.now(),busy=false,calls=[];
 const agents={listDrafts:()=>[...drafts.values()],draftDetail:id=>{const d=drafts.get(id);if(!d)throw Object.assign(Error("absent"),{status:404});return {...d};},busy:()=>busy,approve:(id,b)=>{calls.push(b.text);drafts.get(id).status="validé";return {versionId:"v1"};},dismiss:id=>{drafts.get(id).status="écarté";return {ok:true};}};
 let a=mobileApprovals(db,{agents,clock:()=>now});assert.equal(a.list(device).length,3);assert.throws(()=>a.detail({...device,scopes:["activity"]},"d1"),e=>e.status===403);assert.throws(()=>a.detail(device,"d2"),e=>e.status===404);
 const d=a.detail(device,"d1"),body={decision:"approve",confirm:true,draftDigest:d.digest,text:"CV fictif relu"};
 assert.throws(()=>a.prepare(device,"d1",{...body,confirm:false}));let auth=a.prepare(device,"d1",body);
 assert.ok(!JSON.stringify(db.prepare("SELECT * FROM mobile_cv_approvals").all()).includes(body.text));
 const decision=()=>({approvalId:auth.approvalId,digest:auth.digest,decision:auth.decision,text:auth.text,confirm:true});
 assert.throws(()=>a.execute({...device,id:"wrong"},"d1",decision()));assert.throws(()=>a.execute(device,"d1",{...decision(),text:"Texte modifié"}));assert.throws(()=>a.execute(device,"d1",{...decision(),confirm:false}));
 busy=true;assert.throws(()=>a.execute(device,"d1",decision()));busy=false;now+=301000;assert.throws(()=>a.execute(device,"d1",decision()));
 auth=a.prepare(device,"d1",body);drafts.get("d1").text="changé";assert.throws(()=>a.execute(device,"d1",decision()));
 drafts.get("d1").text=d.text;auth=a.prepare(device,"d1",body);assert.deepEqual(a.execute(device,"d1",decision()),{state:"saved",versionId:"v1"});assert.deepEqual(calls,["CV fictif relu"]);assert.throws(()=>a.execute(device,"d1",decision()));
 const d3=a.detail(device,"d3"),discard=a.prepare(device,"d3",{decision:"discard",confirm:true,draftDigest:d3.digest});assert.equal(a.execute(device,"d3",{approvalId:discard.approvalId,digest:discard.digest,decision:"discard",confirm:true}).state,"discarded");
 const d4=a.detail(device,"d4"),pending=a.prepare(device,"d4",{decision:"approve",confirm:true,draftDigest:d4.digest,text:"Fictif"});a=mobileApprovals(db,{agents,clock:()=>now});assert.throws(()=>a.execute(device,"d4",{approvalId:pending.approvalId,digest:pending.digest,decision:"approve",text:pending.text,confirm:true}));db.close();
});

function validKeys(){const e=createECDH("prime256v1");e.generateKeys();const raw=e.getPrivateKey(),priv=Buffer.concat([Buffer.alloc(32-raw.length),raw]);return {publicKey:e.getPublicKey().toString("base64url"),privateKey:priv.toString("base64url")};}
const sub=(suffix="fixture")=>({endpoint:"https://fcm.googleapis.com/fcm/send/"+suffix,expirationTime:null,keys:{p256dh:validKeys().publicKey,auth:randomBytes(16).toString("base64url")}});
test("push : liste de fournisseurs, validation des clés et transport chiffré sans redirection (simulé)",async()=>{
 for(const bad of ["http://fcm.googleapis.com/fcm/send/x","https://127.0.0.1/push","https://fcm.googleapis.com.evil.invalid/fcm/send/x","https://fcm.googleapis.com@evil.invalid/fcm/send/x","https://fcm.googleapis.com:444/fcm/send/x","https://fcm.googleapis.com/fcm/send/x#y","https://fcm.googleapis.com/other","https://evilpush.apple.com/push"])assert.throws(()=>pushEndpoint(bad),bad);
 assert.equal(pushEndpoint("https://web.push.apple.com/Qfixture"),"https://web.push.apple.com/Qfixture");
 assert.equal(pushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/fixture"),"https://updates.push.services.mozilla.com/wpush/v2/fixture");
 const subscription=sub();assert.deepEqual(validateSubscription(subscription),subscription);assert.throws(()=>validateSubscription({...subscription,keys:{...subscription.keys,auth:"bad"}}));assert.throws(()=>validateSubscription({...subscription,expirationTime:1}));
 assert.equal(validSubject("mailto:contact@example.invalid"),true);assert.equal(validSubject("https://localhost"),false);
 let persisted,request,options,generated=0;const keys=validKeys();
 const loadLibrary=async()=>({default:{generateVAPIDKeys:()=>{generated++;return keys;},generateRequestDetails:(s,p,o)=>{assert.equal(p,PUSH_PAYLOAD);assert.equal(o.contentEncoding,"aes128gcm");assert.equal(o.TTL,600);assert.equal(o.topic,"jobpilot-activity");return {method:"POST",endpoint:s.endpoint,headers:{"Content-Type":"application/octet-stream"},body:Buffer.from("ciphertext-fixture")};}}});
 const deps={enabled:true,subject:"mailto:contact@example.invalid",getKeys:()=>persisted,saveKeys:k=>{persisted=k;},loadLibrary,fetcher:async(url,o)=>{request=url;options=o;return new Response(null,{status:201});}};
 let driver=await makePushDriver(deps);assert.equal(driver.enabled,true);assert.equal(generated,1);assert.equal(driver.publicKey,keys.publicKey);assert.ok(!("privateKey" in driver));driver=await makePushDriver(deps);assert.equal(generated,1);
 assert.equal((await driver.send(subscription)).status,201);assert.equal(request,subscription.endpoint);assert.equal(options.redirect,"error");assert.equal(options.method,"POST");assert.ok(options.signal instanceof AbortSignal);
 await assert.rejects(driver.send({...subscription,endpoint:"https://evil.invalid/x"}));assert.equal((await makePushDriver({...deps,enabled:false})).enabled,false);
 assert.equal((await makePushDriver({...deps,loadLibrary:async()=>{throw Error("absent");}})).enabled,false);
});

function fixture(){
 const db=new DatabaseSync(":memory:"),activity=activityRepository(db),settings=new Map(),key=randomBytes(32);
 let now=Date.now(),calls=[],response={status:201};
 const clock=()=>now,notifications=notificationRepository(db,{get:(k,d)=>settings.get(k)??d,set:(k,v)=>settings.set(k,v),clock});
 const pairing=mobilePairing(db,{activity,clock,profileExists:()=>true});
 function pair(profileId){const i=pairing.invite({profileId,scopes:["activity"],confirm:true}),r=pairing.request({secret:i.secret,deviceLabel:"Test fictif"});pairing.confirm({id:r.requestId,comparison:r.comparison,confirm:true});return pairing.claim({requestId:r.requestId,claim:r.claim}).device;}
 const seal=v=>{const iv=randomBytes(12),c=createCipheriv("aes-256-gcm",key,iv),body=Buffer.concat([c.update(JSON.stringify(v)),c.final()]);return Buffer.concat([iv,c.getAuthTag(),body]).toString("base64");};
 const unseal=v=>{const b=Buffer.from(v,"base64"),d=createDecipheriv("aes-256-gcm",key,b.subarray(0,12));d.setAuthTag(b.subarray(12,28));return JSON.parse(Buffer.concat([d.update(b.subarray(28)),d.final()]).toString());};
 const opts={notifications,clock,seal,unseal,driver:{enabled:true,publicKey:validKeys().publicKey,send:async s=>{calls.push(s.endpoint);if(response instanceof Error)throw response;return response;}}};
 const emit=(profileId,type="offer.discovered")=>{const id=activity.emit(type,{profileId,actor:"analyst",entityKind:"job",entityId:"fixture"});db.prepare("UPDATE career_activity SET occurred_at=? WHERE event_id=?").run(new Date(now).toISOString(),id);return id;};
 return {db,activity,notifications,pairing,pair,opts,calls,emit,advance:ms=>{now+=ms;},setResponse:r=>{response=r;},clock};
}
test("push : consentement, chiffrement local, rattachement au profil, regroupement, non-rejeu et révocation",async()=>{
 const x=fixture(),{db,notifications,pairing,calls}=x;const d=x.pair("p1"),p=pushRepository(db,x.opts),s=sub();
 x.emit("p1");assert.throws(()=>p.subscribe(d,{subscription:s}));assert.equal(p.subscribe(d,{confirm:true,subscription:s}).subscribed,true);
 assert.ok(!JSON.stringify(db.prepare("SELECT * FROM mobile_push_subscriptions").all()).includes(s.endpoint));
 await p.tick();assert.equal(calls.length,0); // No history replay.
 x.emit("p2");const e1=x.emit("p1"),e2=x.emit(null);
 await p.tick();assert.equal(calls.length,1);assert.equal(p.status(d).last.state,"accepted");
 assert.deepEqual(db.prepare("SELECT event_id FROM mobile_push_deliveries WHERE state='accepted' ORDER BY event_id").all().map(r=>r.event_id),[e1]);assert.ok(e2); // événement sans profil : jamais poussé vers un appareil lié à un profil
 x.advance(31000);await p.tick();assert.equal(calls.length,1);
 notifications.configure({...DEFAULT_NOTIFICATIONS,mutedTypes:["offer.discovered"]});x.emit("p1");await p.tick();assert.equal(calls.length,1);
 notifications.configure(DEFAULT_NOTIFICATIONS);x.emit("p1");pairing.revoke(d.id);x.advance(31000);await p.tick();assert.equal(calls.length,1);assert.equal(p.deviceSubscribed(d.id),false);db.close();
});
test("push : 429 borné, ambiguïté sans rejeu, alertes différées, expiration du fournisseur",async()=>{
 const x=fixture(),{db,notifications,calls}=x,d=x.pair("p1");let p=pushRepository(db,x.opts);p.subscribe(d,{confirm:true,subscription:sub()});
 const e=x.emit("p1");x.setResponse({status:429,retryAfter:"60"});await p.tick();assert.equal(p.status(d).last.state,"retry");x.advance(31000);await p.tick();assert.equal(calls.length,1);
 x.advance(30000);x.setResponse({status:201});await p.tick();assert.equal(calls.length,2);assert.equal(p.status(d).last.state,"accepted");assert.equal(db.prepare("SELECT attempt FROM mobile_push_deliveries WHERE event_id=?").get(e).attempt,2);
 x.advance(31000);const uncertain=x.emit("p1");x.setResponse(Error("synthetic transport timeout"));await p.tick();assert.equal(p.status(d).last.state,"uncertain");
 p=pushRepository(db,x.opts);x.advance(60000);await p.tick();assert.equal(calls.length,3);assert.equal(db.prepare("SELECT state FROM mobile_push_deliveries WHERE event_id=?").get(uncertain).state,"uncertain");
 notifications.configure({...DEFAULT_NOTIFICATIONS,mode:"digest",digestMinutes:15});x.emit("p1");x.setResponse({status:410});await p.tick();assert.equal(calls.length,3);
 x.advance(16*60000);await p.tick();assert.equal(calls.length,4);assert.equal(p.deviceSubscribed(d.id),false);assert.equal(p.status(d).last.state,"expired");db.close();
});
test("push : heures silencieuses, lecture mobile avant envoi et limite de trois tentatives",async()=>{
 const x=fixture(),{db,notifications,calls}=x,d=x.pair("p1"),p=pushRepository(db,x.opts);p.subscribe(d,{confirm:true,subscription:sub()});
 const hhmm=t=>new Date(t).toISOString().slice(11,16),now=x.clock();
 notifications.configure({...DEFAULT_NOTIFICATIONS,timezone:"UTC",quiet:true,quietFrom:hhmm(now-60000),quietTo:hhmm(now+120000)});
 const muted=x.emit("p1");await p.tick();assert.equal(calls.length,0);
 x.advance(180000);db.prepare("INSERT INTO mobile_alert_reads(device_id,event_id) VALUES(?,?)").run(d.id,muted);
 await p.tick();assert.equal(calls.length,0);
 notifications.configure(DEFAULT_NOTIFICATIONS);
 const e=x.emit("p1");x.setResponse({status:429,retryAfter:"60"});await p.tick();x.advance(61000);await p.tick();x.advance(61000);await p.tick();x.advance(61000);await p.tick();
 assert.equal(calls.length,3);const row=db.prepare("SELECT state,attempt FROM mobile_push_deliveries WHERE event_id=?").get(e);assert.equal(row.state,"failed");assert.equal(row.attempt,3);
 x.emit("p1");x.setResponse({status:429,retryAfter:"172800"});await p.tick();assert.equal(p.status(d).last.state,"failed");db.close();
});
test("push : service worker ne révèle aucun contenu reçu et n'intercepte pas les API",async()=>{
 const vm=await import("node:vm"),fs=await import("node:fs/promises"),code=await fs.readFile(new URL("../mobile/sw.js",import.meta.url),"utf8");
 const listeners={},shown=[],opened=[],self={location:{origin:"https://jobpilot.invalid"},addEventListener:(name,fn)=>{listeners[name]=fn;},registration:{showNotification:async(...a)=>shown.push(a)},clients:{matchAll:async()=>[],openWindow:async url=>opened.push(url)}};
 vm.runInNewContext(code,{self,URL});
 let waiting;listeners.push({data:{json:()=>({kind:"jobpilot.activity",version:1,secret:"CV_PRIVÉ_FIXTURE"})},waitUntil:p=>{waiting=p;}});await waiting;
 assert.equal(shown.length,1);assert.ok(!JSON.stringify(shown).includes("CV_PRIVÉ_FIXTURE"));
 listeners.push({data:{json:()=>({kind:"other",version:1})},waitUntil:()=>assert.fail("payload inattendu")});
 listeners.fetch({request:{url:"https://jobpilot.invalid/api/v1/profile",method:"GET"},respondWith:()=>assert.fail("API mise en cache")});
 listeners.notificationclick({notification:{close(){}},waitUntil:p=>{waiting=p;}});await waiting;assert.deepEqual(opened,["/"]);
});
