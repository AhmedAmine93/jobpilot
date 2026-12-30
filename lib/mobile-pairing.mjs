import {randomUUID,randomBytes,randomInt,createHash,timingSafeEqual} from "node:crypto";

export const MOBILE_SCOPES=Object.freeze(["activity","career","profile","control","approvals","applications","learning","interview","negotiation","watcher","team","assistant"]);
const INVITE_MS=5*60_000,SESSION_MS=7*24*60*60_000,IDLE_MS=3*24*60*60_000;
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const token=()=>randomBytes(32).toString("base64url");
const validToken=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{43}$/.test(v);
const hash=v=>createHash("sha256").update(v).digest("hex");
const equal=(a,b)=>typeof a==="string"&&typeof b==="string"&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const label=v=>{if(typeof v!=="string"||!v.trim()||v.length>80||/[\x00-\x1f\x7f]/.test(v))fail("Nom d’appareil invalide.");return v.trim();};

export function mobilePairing(db,{activity=null,clock=()=>Date.now(),profileExists=()=>true}={}){
 db.exec(`CREATE TABLE IF NOT EXISTS mobile_invites(id TEXT PRIMARY KEY,hash TEXT UNIQUE NOT NULL,profile_id TEXT NOT NULL,scopes TEXT NOT NULL,expires INTEGER NOT NULL,state TEXT NOT NULL,claim_hash TEXT,device_label TEXT,comparison TEXT);
 CREATE TABLE IF NOT EXISTS mobile_devices(id TEXT PRIMARY KEY,label TEXT NOT NULL,profile_id TEXT NOT NULL,scopes TEXT NOT NULL,session_hash TEXT UNIQUE NOT NULL,created INTEGER NOT NULL,expires INTEGER NOT NULL,last_seen INTEGER NOT NULL,revoked INTEGER,read_through INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS mobile_alert_reads(device_id TEXT NOT NULL,event_id TEXT NOT NULL,PRIMARY KEY(device_id,event_id));`);
 // Invitations and unclaimed approvals cannot survive a restart; established sessions do.
 db.exec("DELETE FROM mobile_invites");
 const transaction=fn=>{db.exec("SAVEPOINT mobile_change");try{const p=fn();db.exec("RELEASE mobile_change");return p;}catch(e){db.exec("ROLLBACK TO mobile_change; RELEASE mobile_change");throw e;}};
 const allowedProfile=id=>{if(typeof id!=="string"||!id||id.length>100||!profileExists(id))fail("Profil inexistant.",404);};
 const view=d=>({id:d.id,label:d.label,profileId:d.profile_id,scopes:JSON.parse(d.scopes),createdAt:new Date(d.created).toISOString(),expiresAt:new Date(d.expires).toISOString(),lastSeen:new Date(d.last_seen).toISOString(),revoked:d.revoked!==null,expired:d.expires<=clock(),readThrough:d.read_through});
 function clean(){db.prepare("DELETE FROM mobile_invites WHERE expires<=?").run(clock());}
 function invite({profileId,scopes,confirm}={}){
  if(confirm!==true)fail("Confirme la création de l’invitation.");allowedProfile(profileId);
  if(!Array.isArray(scopes)||scopes.length>MOBILE_SCOPES.length||new Set(scopes).size!==scopes.length||!scopes.includes("activity")||scopes.some(x=>!MOBILE_SCOPES.includes(x)))fail("Permissions invalides.");
  clean();if(db.prepare("SELECT COUNT(*) AS n FROM mobile_devices WHERE revoked IS NULL AND expires>?").get(clock()).n>=10)fail("Maximum de 10 appareils actifs.",409);
  const secret=token(),id=randomUUID(),expires=clock()+INVITE_MS;
  transaction(()=>{db.exec("DELETE FROM mobile_invites");db.prepare("INSERT INTO mobile_invites(id,hash,profile_id,scopes,expires,state) VALUES(?,?,?,?,?,?)").run(id,hash(secret),profileId,JSON.stringify(scopes),expires,"open");});
  return {id,secret,expiresAt:new Date(expires).toISOString(),profileId,scopes};
 }
 function request({secret,deviceLabel}={}){
  if(!validToken(secret))fail("Invitation invalide ou expirée.",401);const name=label(deviceLabel);clean();
  return transaction(()=>{const r=db.prepare("SELECT * FROM mobile_invites WHERE hash=? AND state='open'").get(hash(secret));if(!r)fail("Invitation invalide ou expirée.",401);
   const claim=token(),comparison=String(randomInt(0,1_000_000)).padStart(6,"0");
   db.prepare("UPDATE mobile_invites SET state='requested',claim_hash=?,device_label=?,comparison=? WHERE id=?").run(hash(claim),name,comparison,r.id);
   return {requestId:r.id,claim,comparison,expiresAt:new Date(r.expires).toISOString()};});
 }
 function pending(){clean();return db.prepare("SELECT id,profile_id,scopes,expires,state,device_label,comparison FROM mobile_invites WHERE state IN ('requested','approved')").all().map(r=>({id:r.id,profileId:r.profile_id,scopes:JSON.parse(r.scopes),expiresAt:new Date(r.expires).toISOString(),state:r.state,label:r.device_label,comparison:r.comparison}));}
 function confirm({id,comparison,confirm}={}){
  if(confirm!==true||typeof id!=="string"||typeof comparison!=="string"||!/^\d{6}$/.test(comparison))fail("Confirme le code affiché sur le téléphone.");
  clean();return transaction(()=>{const r=db.prepare("SELECT * FROM mobile_invites WHERE id=? AND state='requested'").get(id);if(!r||!equal(r.comparison,comparison))fail("Demande expirée ou code différent.",409);
   allowedProfile(r.profile_id);db.prepare("UPDATE mobile_invites SET state='approved' WHERE id=?").run(id);return {ok:true};});
 }
 function cancel(){db.exec("DELETE FROM mobile_invites");return {ok:true};}
 function claim({requestId,claim}={}){
  if(typeof requestId!=="string"||!validToken(claim))fail("Demande invalide ou expirée.",401);
  clean();return transaction(()=>{const r=db.prepare("SELECT * FROM mobile_invites WHERE id=? AND claim_hash=?").get(requestId,hash(claim));if(!r)fail("Demande invalide ou expirée.",401);
   if(r.state==="requested")return {pending:true};
   if(r.state!=="approved")fail("Association non autorisée.",401);allowedProfile(r.profile_id);
   if(db.prepare("SELECT COUNT(*) AS n FROM mobile_devices WHERE revoked IS NULL AND expires>?").get(clock()).n>=10)fail("Maximum de 10 appareils actifs.",409);
   const session=token(),id=randomUUID(),now=clock();
   db.prepare("INSERT INTO mobile_devices(id,label,profile_id,scopes,session_hash,created,expires,last_seen) VALUES(?,?,?,?,?,?,?,?)").run(id,r.device_label,r.profile_id,r.scopes,hash(session),now,now+SESSION_MS,now);
   db.prepare("DELETE FROM mobile_invites WHERE id=?").run(requestId);
   activity?.emit("mobile.device.paired",{actor:"system",profileId:r.profile_id,entityKind:"device",entityId:id,dedup:id});
   return {session,device:view(db.prepare("SELECT * FROM mobile_devices WHERE id=?").get(id))};});
 }
 function authenticate(t){
  if(!validToken(t))fail("Association requise.",401);const r=db.prepare("SELECT * FROM mobile_devices WHERE session_hash=? AND revoked IS NULL AND expires>? AND last_seen>?").get(hash(t),clock(),clock()-IDLE_MS);
  if(!r)fail("Session expirée ou révoquée.",401);allowedProfile(r.profile_id);
  if(clock()-r.last_seen>=60_000){db.prepare("UPDATE mobile_devices SET last_seen=? WHERE id=?").run(clock(),r.id);r.last_seen=clock();}
  return view(r);
 }
 // Renouvelle le secret d'une session active : l'ancien cesse de fonctionner immédiatement, l'échéance ne bouge pas.
 function rotate(t){const d=authenticate(t),next=token();if(!db.prepare("UPDATE mobile_devices SET session_hash=? WHERE id=? AND session_hash=? AND revoked IS NULL").run(hash(next),d.id,hash(t)).changes)fail("Session expirée ou révoquée.",401);return {session:next,device:d,seconds:Math.max(1,Math.floor((Date.parse(d.expiresAt)-clock())/1000))};}
 function devices(){return db.prepare("SELECT * FROM mobile_devices ORDER BY created DESC LIMIT 100").all().map(view);}
 function revoke(id){if(typeof id!=="string")fail("Appareil invalide.");return transaction(()=>{const r=db.prepare("SELECT * FROM mobile_devices WHERE id=?").get(id);if(!r)fail("Appareil inconnu.",404);
  if(r.revoked===null){db.prepare("UPDATE mobile_devices SET revoked=? WHERE id=?").run(clock(),id);activity?.emit("mobile.device.revoked",{actor:"system",profileId:r.profile_id,entityKind:"device",entityId:id,dedup:id});}return {ok:true};});}
 function readThrough(device,through,latest){if(!Number.isSafeInteger(through)||through<0||through>latest)fail("Curseur invalide.");db.prepare("UPDATE mobile_devices SET read_through=MAX(read_through,?) WHERE id=? AND revoked IS NULL").run(through,device.id);return {through:Math.max(device.readThrough,through)};}
 function deadline(){return SESSION_MS/1000;}
 return {invite,request,pending,confirm,cancel,claim,authenticate,rotate,devices,revoke,readThrough,deadline};
}
