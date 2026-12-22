import {randomUUID,createHash} from "node:crypto";
import {makeLetter} from "../public/core.mjs";
import {spontaneousDraft} from "./recruitment-tools.mjs";
const fail=(m,s=400)=>{throw Object.assign(Error(m),{status:s});};
const stamp=()=>new Date().toISOString();
const text=(v,n)=>String(v??"").trim().slice(0,n);
const day=v=>{if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)fail("Date invalide.");return v;};
export function workspaceTools(db,{profiles,activity,allJobs,mailById,jobById}){
 db.exec(`CREATE TABLE IF NOT EXISTS workspace_notes(id TEXT PRIMARY KEY,profile_id TEXT NOT NULL,kind TEXT NOT NULL,entity_id TEXT NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS workspace_deadlines(id TEXT PRIMARY KEY,profile_id TEXT NOT NULL,kind TEXT NOT NULL,label TEXT NOT NULL,due TEXT NOT NULL,done INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS workspace_mail_links(id TEXT PRIMARY KEY,mail_id TEXT NOT NULL,previous_job TEXT,new_job TEXT,at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS workspace_followups(id TEXT PRIMARY KEY,profile_id TEXT NOT NULL,job_id TEXT NOT NULL,due TEXT NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(profile_id,job_id,due));
 CREATE TABLE IF NOT EXISTS workspace_spontaneous(id TEXT PRIMARY KEY,profile_id TEXT NOT NULL,fingerprint TEXT NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(profile_id,fingerprint));`);
 const list=p=>({followupDrafts:db.prepare("SELECT * FROM workspace_followups WHERE profile_id=? ORDER BY created_at DESC LIMIT 50").all(p.id).map(r=>({...r,payload:JSON.parse(r.payload)})),notes:db.prepare("SELECT * FROM workspace_notes WHERE profile_id=? ORDER BY created_at DESC LIMIT 100").all(p.id).map(r=>({...r,payload:JSON.parse(r.payload)})),deadlines:db.prepare("SELECT * FROM workspace_deadlines WHERE profile_id=? ORDER BY done,due LIMIT 100").all(p.id),spontaneous:db.prepare("SELECT * FROM workspace_spontaneous WHERE profile_id=? ORDER BY created_at DESC LIMIT 30").all(p.id).map(r=>({...r,payload:JSON.parse(r.payload)})),followups:allJobs().filter(j=>j.appliedAt&&j.nextAction&&j.nextAction<=new Date().toLocaleDateString("en-CA")&&!["Refus","Offre reçue","Archivée"].includes(j.status)).slice(0,50).map(j=>({jobId:j.id,title:j.title,company:j.company,due:j.nextAction}))});
 function createNote(p,b){
  const kind=b.kind;if(!["job","qualification","profile"].includes(kind))fail("Type de référence invalide.");let ref=kind==="profile"?p.id:text(b.entityId,100);
  if(kind==="job"&&!jobById(ref))fail("Offre inconnue.");if(kind==="qualification"&&!(p.candidate?.certifications||[]).some(c=>c.id===ref))fail("Qualification inconnue.");
  if(!text(b.note,1000))fail("Note requise.");const id=randomUUID();db.prepare("INSERT INTO workspace_notes VALUES(?,?,?,?,?,?)").run(id,p.id,kind,ref,JSON.stringify({note:text(b.note,1000),source:text(b.source,300),profileVersion:p.version}),stamp());return list(p);
 }
 function removeNote(p,id){db.prepare("DELETE FROM workspace_notes WHERE id=? AND profile_id=?").run(id,p.id);return list(p);}
 function deadline(p,b){if(!["entretien","formation","relance","candidature","autre"].includes(b.kind)||!text(b.label,150))fail("Échéance invalide.");const id=randomUUID();db.prepare("INSERT INTO workspace_deadlines VALUES(?,?,?,?,?,0)").run(id,p.id,b.kind,text(b.label,150),day(b.due));return list(p);}
 function complete(p,b){if(typeof b.done!=="boolean")fail("État invalide.");db.prepare("UPDATE workspace_deadlines SET done=? WHERE id=? AND profile_id=?").run(b.done?1:0,b.id,p.id);return list(p);}
 function prepareSpontaneous(p,b){if(b.confirm!==true||b.expectedVersion!==p.version)fail("Confirme le brouillon pour le profil actuel.",409);const d=spontaneousDraft(b,p),fingerprint=createHash("sha256").update(JSON.stringify([d.company.toLowerCase(),d.role.toLowerCase(),d.contact.toLowerCase()])).digest("hex");if(db.prepare("SELECT COUNT(*) AS n FROM workspace_spontaneous WHERE profile_id=? AND created_at>=?").get(p.id,new Date(Date.now()-86400000).toISOString()).n>=5)fail("Limite de cinq brouillons spontanés par jour.",429);
  db.prepare("INSERT OR IGNORE INTO workspace_spontaneous VALUES(?,?,?,?,?)").run(randomUUID(),p.id,fingerprint,JSON.stringify(d),stamp());return list(p);
 }
 function followup(p,b){const j=jobById(b.jobId);if(!j||!j.appliedAt||!j.nextAction||j.nextAction>new Date().toLocaleDateString("en-CA")||["Refus","Offre reçue","Archivée"].includes(j.status)||b.confirm!==true||b.expectedVersion!==p.version)fail("Relance non due ou profil modifié.",409);
  const dossier=db.prepare("SELECT profile_id FROM career_applications WHERE job_id=?").get(j.id);if(dossier&&dossier.profile_id!==p.id)fail("Candidature associée à un autre profil.",409);
  const letter=makeLetter(j,p.cv||"","relance",p.name),payload={...letter,jobId:j.id,profileVersion:p.version,due:j.nextAction,note:"Brouillon uniquement. Relire le destinataire et autoriser séparément tout envoi."};db.prepare("INSERT OR IGNORE INTO workspace_followups VALUES(?,?,?,?,?,?)").run(randomUUID(),p.id,j.id,j.nextAction,JSON.stringify(payload),stamp());return list(p);}
 function linkMail(b){const m=mailById(b.mailId);if(!m)fail("Mail introuvable.",404);const old=m.linkedJob||null,newJob=b.jobId||null;if(b.confirm!==true||b.expectedJobId!==old)fail("Confirme le lien actuel avant modification.",409);if(newJob&&!jobById(newJob))fail("Offre inconnue.",404);
  if(old===newJob)return {mailId:m.id,linkedJob:old};db.exec("SAVEPOINT link_mail");try{m.linkedJob=newJob;db.prepare("UPDATE mails SET payload=? WHERE id=?").run(JSON.stringify(m),m.id);db.prepare("INSERT INTO workspace_mail_links VALUES(?,?,?,?,?)").run(randomUUID(),m.id,old,newJob,stamp());activity?.emit("mail.link.updated",{actor:"candidate",entityKind:"mail",entityId:m.id,dedup:randomUUID()});db.exec("RELEASE link_mail");}catch(e){db.exec("ROLLBACK TO link_mail; RELEASE link_mail");throw e;}return {mailId:m.id,linkedJob:newJob};
 }
 function reminders(){const today=new Date().toLocaleDateString("en-CA");for(const r of db.prepare("SELECT * FROM workspace_deadlines WHERE done=0 AND due<=?").all(today))activity?.emit("calendar.deadline.due",{actor:"calendar",profileId:r.profile_id,entityKind:"deadline",entityId:r.id,dedup:r.id+":"+r.due});}
 return {list,createNote,removeNote,deadline,complete,prepareSpontaneous,followup,linkMail,reminders};
}
