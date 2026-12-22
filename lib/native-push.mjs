import {createHash} from "node:crypto";
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const tokenFormat=/^(ExpoPushToken|ExponentPushToken)\[[A-Za-z0-9_-]{10,150}\]$/;
export function nativePushRepository(db,{seal,unseal,enabled=false,clock=()=>Date.now(),fetcher=fetch}){
 db.exec(`CREATE TABLE IF NOT EXISTS native_push_tokens(device_id TEXT PRIMARY KEY,hash TEXT UNIQUE NOT NULL,token TEXT NOT NULL,created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS native_push_deliveries(device_id TEXT NOT NULL,event_id TEXT NOT NULL,state TEXT NOT NULL,at INTEGER NOT NULL,PRIMARY KEY(device_id,event_id));
 UPDATE native_push_deliveries SET state='uncertain' WHERE state='sending';`);
 const remove=id=>{db.prepare("DELETE FROM native_push_tokens WHERE device_id=?").run(id);db.prepare("DELETE FROM native_push_deliveries WHERE device_id=?").run(id);};
 const status=d=>({available:enabled,subscribed:!!db.prepare("SELECT 1 FROM native_push_tokens WHERE device_id=?").get(d.id),transport:"Expo (FCM/APNs via relais facultatif)",notice:"Notification générique, acceptation du relais et non preuve de livraison."});
 function subscribe(d,b){
  if(!enabled)fail("Relais natif désactivé sur le PC.",403);
  if(b.confirm!==true||typeof b.token!=="string"||!tokenFormat.test(b.token))fail("Consentement et jeton natif requis.");
  const hash=createHash("sha256").update(b.token).digest("hex");
  if(db.prepare("SELECT 1 FROM native_push_tokens WHERE hash=? AND device_id<>?").get(hash,d.id))fail("Jeton associé à un autre appareil. Révoque-le d’abord.",409);
  db.prepare("INSERT INTO native_push_tokens VALUES(?,?,?,?) ON CONFLICT(device_id) DO UPDATE SET hash=excluded.hash,token=excluded.token,created=excluded.created").run(d.id,hash,seal(b.token),clock());return status(d);
 }
 let busy=false;
 async function tick(){
  if(busy)return;busy=true;try{
   const n=clock();for(const t of db.prepare("SELECT t.device_id FROM native_push_tokens t LEFT JOIN mobile_devices d ON d.id=t.device_id WHERE d.id IS NULL OR d.revoked IS NOT NULL OR d.expires<=?").all(n))remove(t.device_id);
   db.prepare("DELETE FROM native_push_deliveries WHERE at<?").run(n-7*86400000);
   if(!enabled)return;
   for(const t of db.prepare("SELECT t.*,d.profile_id,d.read_through FROM native_push_tokens t JOIN mobile_devices d ON t.device_id=d.id WHERE d.revoked IS NULL AND d.expires>? LIMIT 10").all(n)){
    if(db.prepare("SELECT 1 FROM native_push_deliveries WHERE device_id=? AND at>? LIMIT 1").get(t.device_id,n-60000))continue;
    const event=db.prepare("SELECT a.event_id FROM career_activity a JOIN career_notifications k ON k.event_id=a.event_id LEFT JOIN native_push_deliveries x ON x.device_id=? AND x.event_id=a.event_id WHERE a.profile_id=? AND a.sequence>? AND a.occurred_at>=? AND a.occurred_at>=? AND k.ready_at<=? AND x.event_id IS NULL ORDER BY a.sequence LIMIT 1").get(t.device_id,t.profile_id,t.read_through,new Date(t.created).toISOString(),new Date(n-86400000).toISOString(),new Date(n).toISOString());
    if(!event)continue;
    // At most one attempt per event. No mail subject, name, job, id or CV in the push.
    db.prepare("INSERT INTO native_push_deliveries VALUES(?,?, 'sending',?)").run(t.device_id,event.event_id,n);
    let state="uncertain";try{const token=unseal(t.token);const r=await fetcher("https://exp.host/--/api/v2/push/send",{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({to:token,title:"JobPilot",body:"Nouvelle activité. Ouvre l’application pour consulter le journal.",priority:"normal",ttl:3600}),signal:AbortSignal.timeout(10000),redirect:"error"});if(r.ok){const j=await r.json();if(j.data?.status==="ok")state="accepted";else if(j.data?.details?.error==="DeviceNotRegistered"){remove(t.device_id);continue;}else state="rejected";}}catch{}
    db.prepare("UPDATE native_push_deliveries SET state=? WHERE device_id=? AND event_id=?").run(state,t.device_id,event.event_id);
   }
  }finally{busy=false;}
 }
 return {status,subscribe,remove,tick};
}
