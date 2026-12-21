import {randomUUID} from "node:crypto";
import {graphUrl} from "./outlook.mjs";
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const iso=v=>{if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,7})?)?(?:Z|[+-]\d{2}:\d{2})$/i.test(v)||!Number.isFinite(Date.parse(v)))fail("Date et heure avec fuseau requises.");const day=v.slice(0,10),midnight=new Date(day+"T00:00:00Z");if(!Number.isFinite(+midnight)||midnight.toISOString().slice(0,10)!==day)fail("Date civile invalide.");return new Date(v).toISOString();};
const providerIds=["outlook","google"];
const ms=v=>Date.parse(v);
export function calendarRange(start,end,maxDays=31){const a=iso(start),b=iso(end);if(ms(b)<=ms(a)||ms(b)-ms(a)>maxDays*86400000)fail("Intervalle invalide.");return {start:a,end:b};}
function graphTime(value){if(value?.timeZone!=="UTC"||typeof value.dateTime!=="string")fail("Fuseau Outlook inattendu.",502);return iso(value.dateTime.replace(/Z$/i,"")+"Z");}
export async function outlookBusy(graph,start,end,{maxPages=5}={}){
 const window=calendarRange(start,end,14),intervals=[];
 let next="/me/calendarView?"+new URLSearchParams({startDateTime:window.start,endDateTime:window.end,"$select":"start,end,showAs,isCancelled","$top":"100"}),pages=0;
 while(next&&pages<maxPages){
  const u=new URL(graphUrl(next));if(u.pathname!="/v1.0/me/calendarView")fail("Pagination calendrier non autorisée.",502);
  const {data}=await graph(next,{headers:{Prefer:'outlook.timezone="UTC"'}});if(!Array.isArray(data.value))fail("Réponse calendrier invalide.",502);pages++;
  for(const item of data.value){if(item.isCancelled===true||item.showAs==="free")continue;const range=calendarRange(graphTime(item.start),graphTime(item.end),366);if(ms(range.start)<ms(window.end)&&ms(range.end)>ms(window.start))intervals.push({start:new Date(Math.max(ms(range.start),ms(window.start))).toISOString(),end:new Date(Math.min(ms(range.end),ms(window.end))).toISOString()});}
  next=data["@odata.nextLink"]||"";
 }
 if(next)fail("Calendrier trop volumineux : couverture incomplète.",502);
 return {...window,intervals};
}
export function googleBusy(data,start,end){
 const window=calendarRange(start,end,14);
 if(!data||typeof data!=="object"||data.error||Object.keys(data.calendars||{}).length!==1||ms(data.timeMin)!==ms(window.start)||ms(data.timeMax)!==ms(window.end))fail("Réponse de disponibilité Google incomplète.",502);
 const cal=Object.values(data.calendars)[0];if(!cal||cal.errors?.length||!Array.isArray(cal.busy)||cal.busy.length>1000)fail("Calendrier Google indisponible.",502);
 return {...window,intervals:cal.busy.map(x=>calendarRange(x.start,x.end,366)).filter(x=>ms(x.start)<ms(window.end)&&ms(x.end)>ms(window.start))};
}
export function calendarRepository(db,{activity=null,clock=()=>Date.now(),providers=()=>[]}={}){
 db.exec(`CREATE TABLE IF NOT EXISTS career_calendar_blocks(id TEXT PRIMARY KEY,kind TEXT NOT NULL,start TEXT NOT NULL,end TEXT NOT NULL,label TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS career_calendar_snapshots(provider TEXT PRIMARY KEY,snapshot_id TEXT NOT NULL,start TEXT NOT NULL,end TEXT NOT NULL,synced_at TEXT NOT NULL,intervals TEXT NOT NULL);`);
 const now=()=>new Date(clock()).toISOString(),txn=fn=>{db.exec("SAVEPOINT calendar_change");try{const r=fn();db.exec("RELEASE calendar_change");return r;}catch(e){db.exec("ROLLBACK TO calendar_change; RELEASE calendar_change");throw e;}};
 const rows=()=>db.prepare("SELECT * FROM career_calendar_blocks ORDER BY start,id").all();
 function snapshotList(){return db.prepare("SELECT * FROM career_calendar_snapshots ORDER BY provider").all().map(r=>({...r,intervals:JSON.parse(r.intervals)}));}
 function status(){return {blocks:rows(),sources:providers(),snapshots:snapshotList(),freshMinutes:15};}
 function add(v){const range=calendarRange(v?.start,v?.end,31);if(!["busy","interview"].includes(v.kind)||typeof v.label!=="string"||v.label.length>150||!v.label.trim())fail("Type et libellé requis.");const id=randomUUID();if(rows().length>=1000)fail("Maximum de 1000 créneaux locaux.");db.prepare("INSERT INTO career_calendar_blocks VALUES(?,?,?,?,?)").run(id,v.kind,range.start,range.end,v.label.trim());return {id,...range,kind:v.kind,label:v.label.trim()};}
 function remove(id){if(!db.prepare("DELETE FROM career_calendar_blocks WHERE id=?").run(id).changes)fail("Créneau introuvable.",404);return {ok:true};}
 function clear(provider){if(!providerIds.includes(provider))fail("Fournisseur calendrier inconnu.");db.prepare("DELETE FROM career_calendar_snapshots WHERE provider=?").run(provider);}
 function store(provider,snapshot){
  if(!providerIds.includes(provider)||!Array.isArray(snapshot.intervals)||snapshot.intervals.length>1000)fail("Snapshot invalide.");
  const win=calendarRange(snapshot.start,snapshot.end,14),intervals=snapshot.intervals.map(x=>calendarRange(x.start,x.end,366)),id=randomUUID(),synced=now();
  return txn(()=>{db.prepare("INSERT INTO career_calendar_snapshots VALUES(?,?,?,?,?,?) ON CONFLICT(provider) DO UPDATE SET snapshot_id=excluded.snapshot_id,start=excluded.start,end=excluded.end,synced_at=excluded.synced_at,intervals=excluded.intervals").run(provider,id,win.start,win.end,synced,JSON.stringify(intervals));
   activity?.emit("calendar.sync.completed",{actor:"calendar",entityKind:"calendar",entityId:id,dedup:id});return status();});
 }
 function check(v){
  const range=calendarRange(v?.start,v?.end,1),checkId=randomUUID(),snapshots=snapshotList(),sources=providers(),missing=[],conflicts=[];
  const overlaps=x=>ms(x.start)<ms(range.end)&&ms(x.end)>ms(range.start);
  for(const b of rows().filter(overlaps))conflicts.push({source:"local",start:b.start,end:b.end});
  const required=sources.filter(x=>x.enabled);
  // Never claim availability without a freshly fetched, complete snapshot of each enabled provider.
  for(const p of required){const s=snapshots.find(x=>x.provider===p.id);if(!p.connected||!s||clock()-ms(s.synced_at)>15*60000||ms(range.start)<ms(s.start)||ms(range.end)>ms(s.end)){missing.push(p.id);continue;}
   for(const b of s.intervals.filter(overlaps))conflicts.push({source:p.id,start:b.start,end:b.end});
  }
  const state=conflicts.length?"conflict":required.length&&missing.length===0?"no-conflict-in-synced-calendars":"unknown";
  activity?.emit("calendar.check.completed",{actor:"calendar",entityKind:"calendar",entityId:checkId,dedup:checkId});
  if(conflicts.length)activity?.emit("calendar.conflict.detected",{actor:"calendar",entityKind:"calendar",entityId:checkId,dedup:checkId});
  return {id:checkId,...range,state,conflicts,missing,coverage:required.map(x=>x.id),warning:"Ne constitue pas une confirmation de disponibilité. Seuls les agendas principaux synchronisés et créneaux locaux sont consultés."};
 }
 function reminders(){const t=clock(),through=t+30*60000;return txn(()=>{let count=0;for(const b of rows())if(b.kind==="interview"&&ms(b.start)>=t&&ms(b.start)<=through){if(activity?.emit("interview.reminder.due",{actor:"calendar",entityKind:"calendar",entityId:b.id,dedup:b.id+":"+b.start}))count++;}return count;});}
 return {status,add,remove,store,clear,check,reminders,backup:()=>({blocks:rows(),snapshots:snapshotList()})};
}
