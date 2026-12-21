import {createHash,randomUUID,ECDH} from "node:crypto";
import {notificationReadyAt} from "./notifications.mjs";
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const sha=v=>createHash("sha256").update(v).digest("hex");
const DAY=86400000,MIN_GAP=30000,MAX_BATCH=100;
export const PUSH_PAYLOAD=JSON.stringify({kind:"jobpilot.activity",version:1});

function bytes(v,n){if(typeof v!=="string"||!/^[A-Za-z0-9_-]+$/.test(v)||Buffer.from(v,"base64url").length!==n||Buffer.from(v,"base64url").toString("base64url")!==v)fail("Clé d’abonnement invalide.");return Buffer.from(v,"base64url");}
export function pushEndpoint(v){
 if(typeof v!=="string"||v.length>2048||/[\x00-\x20\\]/.test(v))fail("Adresse de service push invalide.");
 let u;try{u=new URL(v);}catch{fail("Adresse de service push invalide.");}
 if(u.protocol!=="https:"||u.username||u.password||u.port||u.hash||u.href!==v)fail("Adresse HTTPS push non autorisée.");
 const h=u.hostname,p=u.pathname;
 const google=h==="fcm.googleapis.com"&&(/^\/fcm\/send\/[^/]+$/.test(p)||/^\/wp\/[^/]+$/.test(p));
 const mozilla=h==="updates.push.services.mozilla.com"&&/^\/wpush\/v[12]\/[^/]+$/.test(p);
 const apple=(h==="web.push.apple.com"||h.endsWith(".push.apple.com"))&&p.length>1;
 if(!google&&!mozilla&&!apple)fail("Fournisseur push non pris en charge.");
 return u.href;
}
export function validateSubscription(v,now=Date.now()){
 if(!v||typeof v!=="object"||Array.isArray(v)||!v.keys||typeof v.keys!=="object")fail("Abonnement invalide.");
 const endpoint=pushEndpoint(v.endpoint),p=bytes(v.keys.p256dh,65);bytes(v.keys.auth,16);
 try{if(p[0]!==4||!ECDH.convertKey(p,"prime256v1",undefined,undefined,"uncompressed").equals(p))fail("Clé de courbe invalide.");}catch{fail("Clé publique push invalide.");}
 const expirationTime=v.expirationTime??null;
 if(expirationTime!==null&&(!Number.isSafeInteger(expirationTime)||expirationTime<=now))fail("Abonnement push expiré.");
 return {endpoint,expirationTime,keys:{p256dh:v.keys.p256dh,auth:v.keys.auth}};
}
export function validSubject(s){
 if(typeof s!=="string"||s.length>250||/[\x00-\x20]/.test(s))return false;
 if(/^mailto:[^@?<>]+@[^@?<>]+\.[^@?<>]+$/.test(s))return true;
 try{const u=new URL(s);return u.protocol==="https:"&&!!u.hostname&&!["localhost","127.0.0.1","[::1]"].includes(u.hostname)&&!u.username&&!u.password&&!u.search&&!u.hash;}catch{return false;}
}
// Let the optional audited library create VAPID/aes128gcm material; the transport
// itself explicitly rejects redirects, bounds total elapsed time, and never logs endpoints.
export async function makePushDriver({enabled,subject,getKeys,saveKeys,loadLibrary=()=>import("web-push"),fetcher=fetch}){
 if(!enabled)return {enabled:false,reason:"Push désactivé sur le PC."};
 if(!validSubject(subject))return {enabled:false,reason:"Renseigne JOBPILOT_PUSH_SUBJECT (contact VAPID valide)."};
 try{
  const lib=(await loadLibrary()).default;
  if(!lib?.generateVAPIDKeys||!lib?.generateRequestDetails)throw Error("lib");
  let keys=getKeys();if(!keys){keys=lib.generateVAPIDKeys();saveKeys(keys);}
  bytes(keys.publicKey,65);bytes(keys.privateKey,32);
  return {enabled:true,publicKey:keys.publicKey,send:async(subscription)=>{
   const endpoint=pushEndpoint(subscription.endpoint);
   const request=lib.generateRequestDetails(subscription,PUSH_PAYLOAD,{vapidDetails:{subject,publicKey:keys.publicKey,privateKey:keys.privateKey},TTL:600,urgency:"normal",topic:"jobpilot-activity",contentEncoding:"aes128gcm"});
   if(request.endpoint!==endpoint||request.method!=="POST")throw Error("Invalid push transport");
   const r=await fetcher(endpoint,{method:"POST",headers:request.headers,body:request.body,redirect:"error",signal:AbortSignal.timeout(10000)});
   const retryAfter=r.headers.get("retry-after");await r.body?.cancel().catch(()=>{});
   return {status:r.status,retryAfter};
  }};
 }catch{return {enabled:false,reason:"Module web-push absent ou configuration VAPID invalide. Consulte le guide."};}
}
const retryDelay=(s,now)=>{const n=typeof s==="string"&&/^\d+$/.test(s)?Number(s)*1000:Date.parse(s)-now;return Math.max(60000,Number.isFinite(n)?n:60000);};

export function pushRepository(db,{driver,seal,unseal,notifications,clock=()=>Date.now()}){
 db.exec(`CREATE TABLE IF NOT EXISTS mobile_push_subscriptions(device_id TEXT PRIMARY KEY,endpoint_hash TEXT UNIQUE NOT NULL,subscription_hash TEXT NOT NULL,encrypted TEXT NOT NULL,generation TEXT NOT NULL,start_sequence INTEGER NOT NULL,created INTEGER NOT NULL,expires INTEGER,last_attempt INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS mobile_push_deliveries(device_id TEXT NOT NULL,generation TEXT NOT NULL,event_id TEXT NOT NULL,state TEXT NOT NULL,attempt INTEGER NOT NULL,next_at INTEGER NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(device_id,generation,event_id));
 CREATE INDEX IF NOT EXISTS mobile_push_delivery_state ON mobile_push_deliveries(device_id,generation,state,next_at);`);
 // An interrupted network call may already have reached the service. Never replay it.
 db.prepare("UPDATE mobile_push_deliveries SET state='uncertain' WHERE state='sending'").run();
 let busy=false;
 const lookup=id=>db.prepare("SELECT * FROM mobile_push_subscriptions WHERE device_id=?").get(id);
 const active=id=>db.prepare("SELECT id,profile_id,scopes FROM mobile_devices WHERE id=? AND revoked IS NULL AND expires>?").get(id,clock());
 const access=d=>{if(!d?.scopes?.includes("activity")||!active(d.id))fail("Appareil non autorisé.",403);};
 const enabled=()=>driver.enabled===true;
 function remove(id){db.prepare("DELETE FROM mobile_push_subscriptions WHERE device_id=?").run(id);db.prepare("UPDATE mobile_push_deliveries SET state='canceled',updated=? WHERE device_id=? AND state='retry'").run(clock(),id);}
 function prune(){
  const t=clock();
  for(const s of db.prepare("SELECT device_id,expires FROM mobile_push_subscriptions").all())if(!active(s.device_id)||s.expires!==null&&s.expires<=t)remove(s.device_id);
  db.prepare("DELETE FROM mobile_push_deliveries WHERE updated<?").run(t-7*DAY);
 }
 function status(d){
  access(d);prune();const s=lookup(d.id),last=db.prepare("SELECT state,updated FROM mobile_push_deliveries WHERE device_id=? ORDER BY updated DESC LIMIT 1").get(d.id);
  return {available:enabled(),reason:enabled()?null:driver.reason,publicKey:enabled()?driver.publicKey:null,subscribed:!!s,last:last?{state:last.state,at:new Date(last.updated).toISOString()}:null};
 }
 function subscribe(d,b){
  access(d);if(!enabled())fail("Push non activé sur le PC.",409);if(b?.confirm!==true)fail("Consentement explicite requis.");
  prune();const sub=validateSubscription(b.subscription,clock()),digest=sha(JSON.stringify(sub)),old=lookup(d.id),endpointHash=sha(sub.endpoint);
  const conflict=db.prepare("SELECT device_id FROM mobile_push_subscriptions WHERE endpoint_hash=? AND device_id<>?").get(endpointHash,d.id);if(conflict)fail("Abonnement déjà lié à un autre appareil. Révoque l’ancien appareil.",409);
  if(old?.subscription_hash===digest)return status(d);
  const start=db.prepare("SELECT COALESCE(MAX(sequence),0) AS n FROM career_activity").get().n,generation=randomUUID();
  db.exec("SAVEPOINT mobile_push_subscribe");try{
   remove(d.id);db.prepare("INSERT INTO mobile_push_subscriptions(device_id,endpoint_hash,subscription_hash,encrypted,generation,start_sequence,created,expires) VALUES(?,?,?,?,?,?,?,?)").run(d.id,endpointHash,digest,seal(sub),generation,start,clock(),sub.expirationTime);db.exec("RELEASE mobile_push_subscribe");
  }catch(e){db.exec("ROLLBACK TO mobile_push_subscribe; RELEASE mobile_push_subscribe");throw e;}
  return status(d);
 }
 function unsubscribe(d,b){access(d);if(b?.confirm!==true)fail("Confirme la désactivation.");remove(d.id);return status(d);}
 function due(s,d,now){
  // Read only already-routed alerts, including delayed summaries. New subscriptions
  // intentionally do not replay events produced before their consent.
  const at=new Date(now).toISOString(),recent=new Date(now-DAY).toISOString();
  return db.prepare(`SELECT a.event_id,COALESCE(p.attempt,0) AS attempt
    FROM career_notifications n JOIN career_activity a ON a.event_id=n.event_id
    LEFT JOIN mobile_push_deliveries p ON p.device_id=? AND p.generation=? AND p.event_id=a.event_id
    LEFT JOIN mobile_alert_reads r ON r.device_id=? AND r.event_id=a.event_id
    WHERE (a.profile_id IS NULL OR a.profile_id=?) AND a.sequence>? AND a.occurred_at>=? AND n.ready_at<=?
    AND r.event_id IS NULL AND (p.event_id IS NULL OR (p.state='retry' AND p.next_at<=? AND p.attempt<3))
    ORDER BY n.ready_at,a.sequence LIMIT ?`).all(s.device_id,s.generation,s.device_id,d.profile_id,s.start_sequence,recent,at,now,MAX_BATCH);
 }
 function mark(s,rows,state,now,next=0){
  const stmt=db.prepare("INSERT INTO mobile_push_deliveries(device_id,generation,event_id,state,attempt,next_at,updated) VALUES(?,?,?,?,?,?,?) ON CONFLICT(device_id,generation,event_id) DO UPDATE SET state=excluded.state,attempt=excluded.attempt,next_at=excluded.next_at,updated=excluded.updated");
  db.exec("SAVEPOINT mobile_push_mark");try{for(const r of rows)stmt.run(s.device_id,s.generation,r.event_id,state,r.attempt+1,next,now);db.exec("RELEASE mobile_push_mark");}catch(e){db.exec("ROLLBACK TO mobile_push_mark; RELEASE mobile_push_mark");throw e;}
 }
 async function tick(){
  if(busy)return;busy=true;try{
   prune();if(!enabled())return;notifications.route();
   const initial=clock(),p=notifications.preferences();
   if(notificationReadyAt(initial,{...p,mode:"all"})>initial)return;
   for(const s of db.prepare("SELECT * FROM mobile_push_subscriptions ORDER BY last_attempt LIMIT 10").all()){
    const now=clock(),d=active(s.device_id),cur=lookup(s.device_id);
    if(!d||!cur||cur.generation!==s.generation||s.last_attempt&&now-s.last_attempt<MIN_GAP)continue;
    if(notificationReadyAt(now,{...notifications.preferences(),mode:"all"})>now)break;
    const rows=due(s,d,now);if(!rows.length)continue;
    // Before contacting a provider, mark the exact event set as attempted.
    mark(s,rows,"sending",now);db.prepare("UPDATE mobile_push_subscriptions SET last_attempt=? WHERE device_id=? AND generation=?").run(now,s.device_id,s.generation);
    let response;try{const sub=validateSubscription(unseal(s.encrypted),now);response=await driver.send(sub);}catch{mark(s,rows,"uncertain",clock());continue;}
    const ts=clock(),still=lookup(s.device_id),valid=active(s.device_id)&&still?.generation===s.generation;
    if(response.status>=200&&response.status<300){mark(s,rows,"accepted",ts);continue;}
    if(response.status===404||response.status===410){mark(s,rows,"expired",ts);if(valid)remove(s.device_id);continue;}
    if(response.status===429&&valid){const delay=retryDelay(response.retryAfter,ts),retry=rows.filter(r=>r.attempt+1<3&&delay<DAY),terminal=rows.filter(r=>r.attempt+1>=3||delay>=DAY);
     mark(s,retry,"retry",ts,ts+delay);mark(s,terminal,"failed",ts);continue;}
    mark(s,rows,response.status>=500?"uncertain":"failed",ts);
   }
  }finally{busy=false;}
 }
 return {status,subscribe,unsubscribe,remove,tick,prune,available:enabled,adminStatus:()=>({available:enabled(),reason:enabled()?null:driver.reason}),deviceSubscribed:id=>!!lookup(id)};
}
