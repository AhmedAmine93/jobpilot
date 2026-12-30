import {EVENT_TYPES,activitySummary} from "./activity.mjs";
const fail=message=>{throw Object.assign(Error(message),{status:400});};
const timeRe=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
// Une équipe de 22 agents produit des dizaines d’étapes par passage : par défaut, seules celles qui te concernent alertent.
export const DEFAULT_NOTIFICATIONS={mode:"important",mutedTypes:[],digestMinutes:30,quiet:false,quietFrom:"22:00",quietTo:"07:00",timezone:"Europe/Paris"};
const IMPORTANT=new Set(["emergency.engaged","team.completed","watcher.lead.detected","watcher.publications.collected","incident.opened","quality.dossier.blocked","security.alert.raised","reporting.digest.ready","reporting.call.requested","calendar.deadline.due","task.deferred","task.waiting","agent.failed","agent.interrupted","task.failed","task.interrupted","search.failed","search.browser.blocked","search.browser.waiting","search.browser.failed","search.browser.partial","offer.discovered","offer.availability.unavailable","offer.availability.restored","cv.review.requested","mail.recruiter.received","interview.detected","application.offer.received","application.rejection.received","application.submission.accepted","mail.reply.uncertain","mail.reply.sent","reply.draft.created","application.dossier.prepared","application.dossier.approved","application.dossier.accepted","application.dossier.recorded","application.dossier.uncertain","negotiation.proposal.recorded","negotiation.draft.prepared","negotiation.deadline.due","interview.practice.created","interview.practice.completed","interview.practice.review_due","learning.plan.saved","certification.obtained","learning.exam.week","learning.exam.soon","calendar.conflict.detected","interview.reminder.due"]);
export function validateNotifications(v){
 if(!v||typeof v!=="object"||Array.isArray(v))fail("Préférences invalides.");
 if(!["all","important","digest"].includes(v.mode)||!Array.isArray(v.mutedTypes)||v.mutedTypes.length>Object.keys(EVENT_TYPES).length||new Set(v.mutedTypes).size!==v.mutedTypes.length||v.mutedTypes.some(t=>!Object.hasOwn(EVENT_TYPES,t)))fail("Types ou mode de notification invalides.");
 if(![15,30,60,120].includes(v.digestMinutes)||typeof v.quiet!=="boolean"||!timeRe.test(v.quietFrom)||!timeRe.test(v.quietTo)||v.quiet&&v.quietFrom===v.quietTo)fail("Horaires ou fréquence invalides.");
 if(typeof v.timezone!=="string"||v.timezone.length>100)fail("Fuseau invalide.");try{new Intl.DateTimeFormat("fr-FR",{timeZone:v.timezone}).format();}catch{fail("Fuseau horaire invalide.");}
 return {mode:v.mode,mutedTypes:[...v.mutedTypes],digestMinutes:v.digestMinutes,quiet:v.quiet,quietFrom:v.quietFrom,quietTo:v.quietTo,timezone:v.timezone};
}
const minute=s=>Number(s.slice(0,2))*60+Number(s.slice(3,5));
function localMinute(at,timezone){const parts=new Intl.DateTimeFormat("en-GB",{timeZone:timezone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date(at));return Number(parts.find(p=>p.type==="hour").value)*60+Number(parts.find(p=>p.type==="minute").value);}
export function notificationReadyAt(now,p){
 let at=Number(now);
 if(p.mode==="digest"){const step=p.digestMinutes*60000;at=(Math.floor(at/step)+1)*step;}
 if(!p.quiet)return at;
 const start=minute(p.quietFrom),end=minute(p.quietTo);
 // Test in local time across midnight and DST; no assumption that a day is 24h.
 const quiet=t=>{const m=localMinute(t,p.timezone);return start<end?m>=start&&m<end:m>=start||m<end;};
 const formatter=new Intl.DateTimeFormat("en-GB",{timeZone:p.timezone,hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
 const isQuiet=t=>{const parts=formatter.formatToParts(new Date(t)),m=Number(parts.find(p=>p.type==="hour").value)*60+Number(parts.find(p=>p.type==="minute").value);return start<end?m>=start&&m<end:m>=start||m<end;};
 if(!quiet(at))return at;
 at=Math.ceil(at/60000)*60000;
 for(let i=0;i<26*60;i++,at+=60000)if(!isQuiet(at))return at;
 return at;
}
export function notificationRepository(db,{get,set,clock=()=>Date.now()}){
 db.exec(`CREATE TABLE IF NOT EXISTS career_notifications(event_id TEXT PRIMARY KEY,ready_at TEXT NOT NULL,mode TEXT NOT NULL,read_at TEXT);
 CREATE INDEX IF NOT EXISTS career_notifications_due ON career_notifications(ready_at,read_at);`);
 const txn=fn=>{db.exec("SAVEPOINT notify_route");try{const r=fn();db.exec("RELEASE notify_route");return r;}catch(e){db.exec("ROLLBACK TO notify_route; RELEASE notify_route");throw e;}};
 // Existing 1.5 events stay in the journal and are not replayed as a flood of new alerts.
 if(!get("notificationsInitialized"))txn(()=>{db.prepare("UPDATE career_activity_outbox SET state='historical' WHERE state='pending'").run();set("notificationsInitialized",true);});
 const preferences=()=>validateNotifications({...DEFAULT_NOTIFICATIONS,...get("notificationPreferences",{})});
 function configure(v){const next=validateNotifications(v);set("notificationPreferences",next);return next;}
 function route(){
  const p=preferences(),at=clock();const rows=db.prepare("SELECT a.event_id,a.event_type FROM career_activity_outbox o JOIN career_activity a ON a.event_id=o.event_id WHERE o.state='pending' ORDER BY a.sequence LIMIT 250").all();
  if(!rows.length)return {routed:0,suppressed:0};
  return txn(()=>{let routed=0,suppressed=0;const due=new Date(notificationReadyAt(at,p)).toISOString();
   for(const r of rows){
    if(p.mutedTypes.includes(r.event_type)||p.mode==="important"&&!IMPORTANT.has(r.event_type)){db.prepare("UPDATE career_activity_outbox SET state='suppressed' WHERE event_id=? AND state='pending'").run(r.event_id);suppressed++;continue;}
    db.prepare("INSERT OR IGNORE INTO career_notifications(event_id,ready_at,mode) VALUES(?,?,?)").run(r.event_id,due,p.mode);
    db.prepare("UPDATE career_activity_outbox SET state='routed' WHERE event_id=? AND state='pending'").run(r.event_id);routed++;
   }return {routed,suppressed};
  });
 }
 // Un profil ne voit que ses alertes et celles du PC. Celles des autres sont comptées, jamais décrites.
 const MINE="(a.profile_id IS NULL OR ? IS NULL OR a.profile_id=?)";
 function status(profileId=null){route();const at=new Date(clock()).toISOString(),who=[profileId,profileId];
  // Un seul passage pour les trois totaux.
  const sum=db.prepare("SELECT SUM(ready AND mine) AS unread,SUM(NOT ready AND mine) AS deferred,SUM(ready AND NOT mine) AS elsewhere FROM (SELECT n.ready_at<=? AS ready,"+MINE+" AS mine FROM career_notifications n JOIN career_activity a ON a.event_id=n.event_id WHERE n.read_at IS NULL)").get(at,...who);
  const rows=db.prepare("SELECT n.event_id,n.ready_at,n.mode,n.read_at,a.event_type,a.actor,a.entity_kind,a.entity_id,a.occurred_at FROM career_notifications n JOIN career_activity a ON a.event_id=n.event_id WHERE n.ready_at<=? AND "+MINE+" ORDER BY n.read_at IS NOT NULL,n.ready_at DESC,a.sequence DESC LIMIT 100").all(at,...who);
  return {preferences:preferences(),types:Object.entries(EVENT_TYPES).map(([id,[label,severity]])=>({id,label,severity,important:IMPORTANT.has(id)})),unread:sum.unread??0,deferred:sum.deferred??0,elsewhere:sum.elsewhere??0,items:rows.map(r=>({...r,summary:activitySummary(r.event_type,r.entity_id),severity:EVENT_TYPES[r.event_type][1]}))};
 }
 function read(ids,profileId=null){
  if(!Array.isArray(ids)||ids.length>100||ids.some(x=>typeof x!=="string"||x.length>80))fail("Sélection d’alertes invalide.");
  const at=new Date(clock()).toISOString();txn(()=>{for(const id of new Set(ids))db.prepare("UPDATE career_notifications SET read_at=COALESCE(read_at,?) WHERE event_id=? AND ready_at<=? AND event_id IN (SELECT a.event_id FROM career_activity a WHERE a.event_id=career_notifications.event_id AND "+MINE+")").run(at,id,at,profileId,profileId);});return status(profileId);
 }
 return {preferences,configure,route,status,read,backup:()=>({preferences:preferences(),items:db.prepare("SELECT * FROM career_notifications").all()})};
}
