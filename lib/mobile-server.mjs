import https from "node:https";
import {observeRequest} from "./http-observe.mjs";
import {errorFields} from "./logger.mjs";
import fs from "node:fs";
import path from "node:path";
import {isIP} from "node:net";
import {X509Certificate} from "node:crypto";
import {EVENT_TYPES,activitySummary} from "./activity.mjs";

const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const COOKIE="__Host-jobpilot_mobile";
export function privateBind(ip){
 if(isIP(ip)!==4)return false;
 const [a,b]=ip.split(".").map(Number);
 return a===10||a===127||a===192&&b===168||a===172&&b>=16&&b<=31||a===100&&b>=64&&b<=127;
}
// Sans fichier TLS fourni, le certificat créé dans l'écran Compagnon est utilisé (server/modules/mobile/certificate.mjs).
export function mobileConfig(env=process.env,managed=null){
 if(env.JOBPILOT_MOBILE!=="1")return null;
 if(managed&&!env.JOBPILOT_MOBILE_CERT){const authority=managed.name+":"+managed.port;return {host:managed.host,port:managed.port,origin:"https://"+authority,authority,cert:managed.cert,key:managed.key};}
 const host=env.JOBPILOT_MOBILE_HOST,port=Number(env.JOBPILOT_MOBILE_PORT||4376);
 if(!privateBind(host)||!Number.isInteger(port)||port<1024||port>65535)fail("Adresse privée IPv4 et port mobile valides requis.");
 let origin;try{origin=new URL(env.JOBPILOT_MOBILE_ORIGIN);}catch{fail("Origine HTTPS mobile requise.");}
 if(origin.protocol!=="https:"||origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash||Number(origin.port||443)!==port||origin.origin!==env.JOBPILOT_MOBILE_ORIGIN)fail("Origine HTTPS exacte et sans chemin requise.");
 if(isIP(origin.hostname)&&origin.hostname!==host)fail("L’adresse IP de l’origine doit correspondre à l’écoute.");
 if(!env.JOBPILOT_MOBILE_CERT||!env.JOBPILOT_MOBILE_KEY)fail("Certificat et clé TLS requis.");
 const cert=fs.readFileSync(env.JOBPILOT_MOBILE_CERT),key=fs.readFileSync(env.JOBPILOT_MOBILE_KEY),leaf=new X509Certificate(cert);
 const match=isIP(origin.hostname)?leaf.checkIP(origin.hostname):leaf.checkHost(origin.hostname,{subject:"never"});
 if(!match||Date.parse(leaf.validFrom)>Date.now()||Date.parse(leaf.validTo)<=Date.now())fail("Certificat TLS expiré ou sans nom SAN correspondant.");
 return {host,port,origin:origin.origin,authority:origin.host,cert,key};
}
const SECURITY={"Strict-Transport-Security":"max-age=31536000","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","X-Frame-Options":"DENY","Permissions-Policy":"camera=(self), microphone=(self), geolocation=(), on-device-speech-recognition=(self)","Content-Security-Policy":"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; media-src 'self' blob:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'","Cross-Origin-Resource-Policy":"same-origin"};
const json=(res,status,data,headers={})=>{res.writeHead(status,{...SECURITY,"Content-Type":"application/json; charset=utf-8",...headers});res.end(JSON.stringify(data));};
const cookie=(value,seconds)=>COOKIE+"="+value+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+seconds;
function readCookie(req){const values=(req.headers.cookie||"").split(";").map(s=>s.trim()).filter(x=>x.startsWith(COOKIE+"="));return values.length===1?values[0].slice(COOKIE.length+1):null;}
async function body(req,limit=250_000){
 if((req.headers["content-type"]||"").split(";")[0]!=="application/json")fail("JSON requis.",415);
 if(Number(req.headers["content-length"]||0)>limit)fail("Requête trop volumineuse.",413);
 const chunks=[];let n=0;for await(const chunk of req){n+=chunk.length;if(n>limit)fail("Requête trop volumineuse.",413);chunks.push(chunk);}
 let result;try{result=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{fail("JSON invalide.");}
 if(!result||typeof result!=="object"||Array.isArray(result))fail("Objet JSON requis.");return result;
}
const integer=(s,defaultValue,min,max)=>{if(s===null)return defaultValue;if(!/^\d+$/.test(s)||!Number.isSafeInteger(Number(s))||Number(s)<min||Number(s)>max)fail("Curseur ou limite invalide.");return Number(s);};
const scope=(d,s)=>{if(!d.scopes.includes(s))fail("Autorisation non accordée pour cet appareil.",403);};

export function mobileListener({log=null,audit=null,config,db,pairing,activity,notifications,profiles,updateProfile,career,queue,room=null,reporting=null,incidents=null,emergency=null,command=null,timeline=null,watcher=null,team=null,workers=null,hardware=null,applyHardware=null,approvals,applications,learning,interviews,negotiation,push,nativePush=null,assetsDir,icons,clock=()=>Date.now()}){
 let ready=false,error=null;
 const staticFiles=new Map([["/","index.html"],["/app.mjs","app.mjs"],["/style.css","style.css"],["/manifest.webmanifest","manifest.webmanifest"],["/sw.js","sw.js"],["/watcher.mjs","watcher.mjs"],["/team.mjs","team.mjs"],["/reporting.mjs","reporting.mjs"],["/public/voice-call.mjs","../public/voice-call.mjs"],["/voice-capture.js","../public/voice-capture.js"],["/public/room-ui.mjs","../public/room-ui.mjs"],["/room.css","../public/room.css"]]);
 const mime={".html":"text/html; charset=utf-8",".mjs":"application/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".js":"application/javascript; charset=utf-8",".webmanifest":"application/manifest+json; charset=utf-8"};
 const rates=new Map();
 function rate(ip,key,limit){
  const n=clock(),k=ip+":"+key;
  for(const [id,r] of rates)if(r.expires<=n)rates.delete(id);
  if(!rates.has(k)){if(rates.size>=512)fail("Service occupé.",429);rates.set(k,{count:0,expires:n+60_000});}
  const r=rates.get(k);if(++r.count>limit)fail("Trop de requêtes. Réessaie dans une minute.",429);
 }
 function nativeRequest(req){return req.headers["x-jobpilot-native"]==="1"&&!req.headers.cookie&&!req.headers["sec-fetch-site"];}
 function session(req){const auth=req.headers.authorization||"";return pairing.authenticate(nativeRequest(req)&&auth.startsWith("Bearer ")?auth.slice(7):readCookie(req));}
 const readProfile=d=>{const p=profiles.requireProfile(d.profileId);return {id:p.id,label:p.label,version:p.version,candidate:p.candidate};};
 function events(d,u){
  const after=integer(u.searchParams.get("after"),null,0,Number.MAX_SAFE_INTEGER),limit=integer(u.searchParams.get("limit"),60,1,100);
  const a=activity.list({profileId:d.profileId,after,limit,strictProfile:true});
  const unread=db.prepare("SELECT COUNT(*) AS n FROM career_activity WHERE profile_id=? AND sequence>?").get(d.profileId,d.readThrough).n;
  return {events:a.events.map(e=>({sequence:e.sequence,id:e.event_id,type:e.event_type,actor:e.actor,summary:e.summary,severity:e.severity,occurredAt:e.occurred_at,entityKind:e.entity_kind,entityId:e.entity_id,read:e.sequence<=d.readThrough})),latest:a.latest,cursor:a.cursor,hasMore:a.hasMore,readThrough:d.readThrough,unread};
 }
 function alerts(d){
  notifications.route();const now=new Date(clock()).toISOString(),where="a.profile_id=? AND n.ready_at<=? AND r.event_id IS NULL";
  const count=db.prepare("SELECT COUNT(*) AS n FROM career_notifications n JOIN career_activity a ON a.event_id=n.event_id LEFT JOIN mobile_alert_reads r ON r.device_id=? AND r.event_id=n.event_id WHERE "+where).get(d.id,d.profileId,now).n;
  const items=db.prepare("SELECT a.event_id,a.event_type,a.entity_kind,a.entity_id,a.occurred_at,n.ready_at,n.mode FROM career_notifications n JOIN career_activity a ON a.event_id=n.event_id LEFT JOIN mobile_alert_reads r ON r.device_id=? AND r.event_id=n.event_id WHERE "+where+" ORDER BY n.ready_at DESC,a.sequence DESC LIMIT 50").all(d.id,d.profileId,now);
  return {unread:count,items:items.map(x=>({id:x.event_id,type:x.event_type,entityKind:x.entity_kind,entityId:x.entity_id,summary:activitySummary(x.event_type,x.entity_id),severity:EVENT_TYPES[x.event_type]?.[1]||"info",occurredAt:x.occurred_at,readyAt:x.ready_at,mode:x.mode}))};
 }
 function readAlerts(d,ids){
  if(!Array.isArray(ids)||ids.length>50||ids.some(x=>typeof x!=="string"||x.length>80))fail("Alertes invalides.");
  const now=new Date(clock()).toISOString(),stmt=db.prepare("INSERT OR IGNORE INTO mobile_alert_reads(device_id,event_id) SELECT ?,n.event_id FROM career_notifications n JOIN career_activity a ON a.event_id=n.event_id WHERE n.event_id=? AND n.ready_at<=? AND a.profile_id=?");
  db.exec("SAVEPOINT mobile_read");try{for(const id of new Set(ids))stmt.run(d.id,id,now,d.profileId);db.exec("RELEASE mobile_read");}catch(e){db.exec("ROLLBACK TO mobile_read; RELEASE mobile_read");throw e;}return alerts(d);
 }
 const handle=async(req,res)=>{
  try{
   if(req.headers.host!==config.authority)fail("Hôte non autorisé.",403);
   if(req.headers.origin&&req.headers.origin!==config.origin)fail("Origine non autorisée.",403);
   const u=new URL(req.url,config.origin),p=u.pathname,m=req.method;
   if(u.origin!==config.origin)fail("Origine non autorisée.",403);
   if(!p.startsWith("/api/")){
    if(m!=="GET"&&m!=="HEAD")fail("Route introuvable.",404);
    const icon=icons?.[p];if(icon){res.writeHead(200,{...SECURITY,"Content-Type":"image/png"});return res.end(m==="HEAD"?undefined:Buffer.from(icon,"base64"));}
    const name=staticFiles.get(p);if(!name)fail("Route introuvable.",404);
    res.writeHead(200,{...SECURITY,"Content-Type":mime[path.extname(name)]});return res.end(m==="HEAD"?undefined:fs.readFileSync(path.join(assetsDir,name)));
   }
   if(!p.startsWith("/api/v1/"))fail("Route introuvable.",404);
   if(req.headers["sec-fetch-site"]&&!["same-origin","none"].includes(req.headers["sec-fetch-site"]))fail("Requête intersite refusée.",403);
   // No CORS; every mutation requires exact origin and a custom request header.
   if(m!=="GET"&&(req.headers.origin!==config.origin||req.headers["x-jobpilot-mobile"]!=="1"))fail("Origine ou intention non autorisée.",403);
   const ip=req.socket.remoteAddress||"unknown";rate(ip,"api",240);
   if(p==="/api/v1/pair/request"&&m==="POST"){rate(ip,"pair",8);return json(res,201,pairing.request(await body(req)));}
   if(p==="/api/v1/pair/claim"&&m==="POST"){rate(ip,"claim",80);const r=pairing.claim(await body(req));return r.pending?json(res,202,{pending:true}):nativeRequest(req)?json(res,200,{device:r.device,session:r.session}):json(res,200,{device:r.device},{"Set-Cookie":cookie(r.session,pairing.deadline())});}
   if(p.startsWith("/api/v1/worker/")){Object.assign(res.auditActor||{},{actor:"worker"});
    if(!workers||m!=="POST")fail("Route worker inconnue.",404);rate(ip,"worker",60);
    const auth=req.headers.authorization||"",secret=auth.startsWith("Worker ")?auth.slice(7):"";
    const b=await body(req);
    if(p==="/api/v1/worker/claim")return json(res,200,workers.claim(secret));
    if(p==="/api/v1/worker/complete")return json(res,200,workers.complete(secret,b));
    fail("Action worker inconnue.",404);
   }
   // Authenticate before reading any private resource. Enforce scopes server-side.
   let d=session(req);Object.assign(res.auditActor||{},{actor:"mobile",actorId:d.id,profileId:d.profileId});
   if(p==="/api/v1/session"&&m==="GET")return json(res,200,{device:d,profileLabel:profiles.requireProfile(d.profileId).label});
   if(p==="/api/v1/session/rotate"&&m==="POST"){await body(req);const auth=req.headers.authorization||"",native=nativeRequest(req)&&auth.startsWith("Bearer "),r=pairing.rotate(native?auth.slice(7):readCookie(req));return native?json(res,200,{session:r.session}):json(res,200,{ok:true},{"Set-Cookie":cookie(r.session,r.seconds)});}
   if(p==="/api/v1/command"&&m==="GET"){scope(d,"control");if(!command)fail("Commandement indisponible.",404);return json(res,200,command(d.profileId));}
   if(p==="/api/v1/command/timeline"&&m==="GET"){scope(d,"control");if(!timeline)fail("Commandement indisponible.",404);return json(res,200,timeline({profileId:d.profileId,cursor:u.searchParams.get("cursor"),role:u.searchParams.get("role"),limit:Number(u.searchParams.get("limit")??50)}));}
   if(p==="/api/v1/emergency"&&m==="POST"){const b=await body(req);d=session(req);scope(d,"control");if(!emergency)fail("Arrêt d’urgence indisponible.",404);return json(res,200,emergency.engage(b));}
   if(p==="/api/v1/logout"&&m==="POST"){await body(req);d=session(req);pairing.revoke(d.id);push?.remove(d.id);nativePush?.remove(d.id);return json(res,200,{ok:true},{"Set-Cookie":cookie("",0),"Clear-Site-Data":'"cache", "cookies", "storage"'});}
   if(p==="/api/v1/events"&&m==="GET"){scope(d,"activity");return json(res,200,events(d,u));}
   if(p==="/api/v1/events/read"&&m==="POST"){const b=await body(req);d=session(req);scope(d,"activity");return json(res,200,pairing.readThrough(d,b.through,activity.list({profileId:d.profileId,limit:1,strictProfile:true}).latest));}
   if(p==="/api/v1/alerts"&&m==="GET"){scope(d,"activity");return json(res,200,alerts(d));}
   if(p==="/api/v1/alerts/read"&&m==="POST"){const b=await body(req);d=session(req);scope(d,"activity");return json(res,200,readAlerts(d,b.ids));}
   if(p==="/api/v1/native-push"&&m==="GET"){scope(d,"activity");return json(res,200,nativePush?.status(d)||{available:false});}
   if(p==="/api/v1/native-push"&&m==="POST"){if(!nativeRequest(req)||!nativePush)fail("Transport natif indisponible.",403);const b=await body(req);d=session(req);scope(d,"activity");return json(res,200,nativePush.subscribe(d,b));}
   if(p==="/api/v1/native-push"&&m==="DELETE"){const b=await body(req);d=session(req);scope(d,"activity");if(b.confirm!==true)fail("Confirme la désactivation.");nativePush?.remove(d.id);return json(res,200,{ok:true});}
   if(p==="/api/v1/push"&&m==="GET"){scope(d,"activity");return json(res,200,push.status(d));}
   if(p==="/api/v1/push/subscribe"&&m==="POST"){const b=await body(req);d=session(req);scope(d,"activity");return json(res,200,push.subscribe(d,b));}
   if(p==="/api/v1/push"&&m==="DELETE"){const b=await body(req);d=session(req);scope(d,"activity");return json(res,200,push.unsubscribe(d,b));}
   if(p==="/api/v1/approvals"&&m==="GET"){scope(d,"approvals");return json(res,200,{drafts:approvals.list(d)});}
   if(p.startsWith("/api/v1/approvals/")){const parts=p.slice("/api/v1/approvals/".length).split("/");if(parts.length>2)fail("Route introuvable.",404);
    const [id,op]=parts;scope(d,"approvals");
    if(m==="GET"&&!op)return json(res,200,approvals.detail(d,id));
    if(m==="POST"&&(op==="prepare"||op==="execute")){const b=await body(req);d=session(req);scope(d,"approvals");return json(res,200,op==="prepare"?approvals.prepare(d,id,b):approvals.execute(d,id,b));}}
   if(p==="/api/v1/applications"&&m==="GET"){scope(d,"applications");return json(res,200,{dossiers:applications.list(d.profileId)});}
   if(p.startsWith("/api/v1/applications/")){
    const parts=p.slice("/api/v1/applications/".length).split("/");if(parts.length>2)fail("Route introuvable.",404);
    const [id,op]=parts;scope(d,"applications");
    const publicDossier=x=>{const {accountLabel,canSend,...local}=x;return local;};
    if(m==="GET"&&!op)return json(res,200,publicDossier(applications.detail(id,d.profileId)));
    if(m==="POST"&&op==="approve"){const b=await body(req);d=session(req);scope(d,"applications");return json(res,200,publicDossier(applications.approve(id,b,d.profileId)));}
   }
   if(p==="/api/v1/negotiation"&&m==="GET"){scope(d,"negotiation");return json(res,200,negotiation.list(d.profileId));}
   if(p.startsWith("/api/v1/negotiation/")){
    const parts=p.slice("/api/v1/negotiation/".length).split("/");scope(d,"negotiation");if(parts.length===1&&m==="GET")return json(res,200,negotiation.get(d.profileId,parts[0]));
   }
   if(p==="/api/v1/interviews"&&m==="GET"){scope(d,"interview");return json(res,200,interviews.list(d.profileId));}
   if(p.startsWith("/api/v1/interviews/")){
    const parts=p.slice("/api/v1/interviews/".length).split("/");const [id,op]=parts;scope(d,"interview");
    if(parts.length===1&&m==="GET")return json(res,200,interviews.get(d.profileId,id));
    if(parts.length===2&&op==="answer"&&m==="POST"){const b=await body(req);d=session(req);scope(d,"interview");return json(res,200,interviews.answer(d.profileId,id,b));}
   }
   if(p==="/api/v1/learning"&&m==="GET"){scope(d,"learning");return json(res,200,learning.get(d.profileId));}
   if(p.startsWith("/api/v1/learning/")){
    const parts=p.slice("/api/v1/learning/".length).split("/");
    if(parts.length===2&&parts[1]==="progress"&&m==="PATCH"){const b=await body(req);d=session(req);scope(d,"learning");return json(res,200,learning.mobileProgress(d.profileId,parts[0],b));}
   }
   if(p==="/api/v1/career"&&m==="GET"){scope(d,"career");return json(res,200,career(d));}
   if(p==="/api/v1/profile"&&m==="GET"){scope(d,"profile");return json(res,200,readProfile(d));}
   if(p==="/api/v1/profile"&&m==="PATCH"){const b=await body(req);d=session(req);scope(d,"profile");if(Object.keys(b).some(k=>!["expectedVersion","candidate"].includes(k)))fail("Champ hors autorisation.");
    updateProfile(d.profileId,b);return json(res,200,readProfile(d));}
   if(watcher&&(p==="/api/v1/watcher"||p.startsWith("/api/v1/watcher/"))){scope(d,"watcher");const parts=p.slice("/api/v1/watcher".length).split("/").slice(1);if(parts.length&&(parts.length!==2||!/^[0-9a-f-]{36}$/.test(parts[1])))fail("Route introuvable.",404);
    if(m==="GET"&&!parts.length)return json(res,200,watcher.overview(d.profileId));
    if(m==="GET"&&parts[0]==="draft")return json(res,200,watcher.draft(d.profileId,parts[1]));
    if(m==="POST"&&parts.length){const b=await body(req);d=session(req);scope(d,"watcher");return json(res,200,await watcher.act(parts[0],d.profileId,parts[1],b));}}
   if(p==="/api/v1/room"&&m==="GET"){scope(d,"control");if(!room)fail("Salle indisponible.",404);return json(res,200,room.snapshot(d.profileId));}
   if(p.startsWith("/api/v1/room/")&&m==="POST"){const b=await body(req);d=session(req);scope(d,"control");if(!room)fail("Salle indisponible.",404);const op=p.slice("/api/v1/room/".length);if(op==="goals")return json(res,200,room.saveGoals(d.profileId,b));if(op==="ask")return json(res,200,room.ask(d.profileId,b));if(op==="convene")return json(res,201,room.convene(d.profileId,b));if(op==="close")return json(res,200,room.close(d.profileId,b));if(op==="note")return json(res,200,room.note(d.profileId,b));}
   if(p==="/api/v1/reporting"&&m==="GET"){scope(d,"control");if(!reporting)fail("Reporting indisponible.",404);return json(res,200,reporting.conversation(d.profileId));}
   if(p==="/api/v1/reporting/ask"&&m==="POST"){const b=await body(req);d=session(req);scope(d,"control");if(!reporting)fail("Reporting indisponible.",404);return json(res,200,reporting.ask(d.profileId,b));}
   if(p==="/api/v1/incidents"&&m==="GET"){scope(d,"control");if(!incidents)fail("Incidents indisponibles.",404);return json(res,200,incidents.list(d.profileId));}
   if(p.startsWith("/api/v1/incidents/")){const parts=p.slice("/api/v1/incidents/".length).split("/");scope(d,"control");if(!incidents||parts.length>2)fail("Route introuvable.",404);
    if(m==="GET"&&parts.length===1)return json(res,200,incidents.detail(d.profileId,parts[0]));
    // À distance : signaler et parler. Le plan, les critères et la reprise se décident sur le PC.
    if(m==="POST"&&parts[1]==="say"){const b=await body(req);d=session(req);scope(d,"control");return json(res,200,incidents.say(d.profileId,parts[0],b));}}
   if(p==="/api/v1/agents"&&m==="GET"){scope(d,"control");if(profiles.active().id!==d.profileId)fail("Profil PC différent.",409);const q=queue.status(d.profileId);return json(res,200,{paused:q.paused,counts:q.counts,hardware:hardware?.()||null,resource:q.resource,tasks:q.tasks.map(t=>({id:t.id,role:t.role,state:t.state,attempt:t.attempt,createdAt:t.created_at}))});}
   if(p==="/api/v1/agents/hardware"&&m==="POST"){const b=await body(req);d=session(req);scope(d,"control");if(!applyHardware||profiles.active().id!==d.profileId||b.confirm!==true||!["ultra-light","light","balanced","powerful"].includes(b.preset))fail("Préréglage non autorisé pour cet appareil.",403);return json(res,200,applyHardware(b.preset));}
   if(p==="/api/v1/agents/pause"&&m==="POST"){const b=await body(req);d=session(req);scope(d,"control");if(profiles.active().id!==d.profileId)fail("Profil PC différent.",409);if(b.confirm!==true||typeof b.paused!=="boolean")fail("Confirme la modification de la file.");const q=queue.setPaused(b.paused);return json(res,200,{paused:q.paused});}
   if(p==="/api/v1/agents/run"&&m==="POST"){const b=await body(req);d=session(req);scope(d,"control");if(b.confirm!==true||!["analyst","mail","skills","performance"].includes(b.role))fail("Seuls les agents déterministes autorisés peuvent être lancés à distance.",403);if(profiles.active().id!==d.profileId)fail("Le profil actif du PC est différent. Active ton profil sur le PC.",409);const q=queue.enqueue(b.role);return json(res,202,{duplicate:q.duplicate,id:q.task.id});}
   if(team&&await team({p,m,u,req,res,json:(code,data)=>json(res,code,data),headers:SECURITY,read:limit=>body(req,limit),allow:s=>{d=session(req);scope(d,s);return d;}}))return;
   fail("Route introuvable.",404);
  }catch(e){if(!e.status||e.status>=500)res.failure=errorFields(e);if(!res.headersSent)json(res,e.status||500,{error:e.status?e.message:"Erreur interne du compagnon."});else res.end();}
 };
 const server=https.createServer({key:config.key,cert:config.cert,minVersion:"TLSv1.2",requestTimeout:20_000,headersTimeout:10_000,keepAliveTimeout:5_000,maxHeaderSize:8192},(req,res)=>observeRequest(req,res,{log,audit,actor:"anonymous"},()=>handle(req,res)));
 server.maxConnections=32;
 server.on("error",()=>{ready=false;error="Impossible d’ouvrir le canal HTTPS. Vérifie le port, l’IP et le certificat.";});
 server.on("close",()=>{ready=false;});
 const listen=()=>server.listen(config.port,config.host,()=>{ready=true;error=null;});
 // Un certificat renouvelé sert les connexions suivantes, sans redémarrer ni couper personne.
 const renew=({cert,key})=>server.setSecureContext({cert,key,minVersion:"TLSv1.2"});
 return {listen,renew,server,status:()=>({enabled:ready,configured:true,origin:config.origin,error})};
}
