import {errorFields} from "./logger.mjs";
import {dirname,join} from "node:path";
import fs from "node:fs";
import {randomUUID} from "node:crypto";
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const PROFILE_TABLES=["versions","career_applications","career_learning_plans","career_interviews","negotiation_offers","negotiation_preferences","negotiation_drafts","certification_profile_progress","agent_drafts","career_activity","mobile_cv_approvals","workspace_notes","workspace_deadlines","workspace_spontaneous","workspace_followups"];
const SEALED_TABLES=["recruiter_publications","recruiter_contacts","recruiter_feeds"];
export const CONSENTS=Object.freeze({
 privacy:"Lecture de la notice sur le stockage local et les données personnelles",
 recruitment:"Accès uniquement aux portails autorisés ; revue des annonces et formulaires",
 mail:"Lecture des boîtes après autorisation fournisseur distincte",
 cloud:"Compréhension des traitements cloud optionnels ; ceci n’autorise aucun appel IA",
 mobile:"Compréhension du compagnon HTTPS et des permissions distinctes"
});
// Retirer un accord arrête vraiment le traitement. Le donner n'en lance aucun : chaque action garde sa confirmation.
const REVOKED={
 cloud:"Tu as retiré ton accord pour les traitements cloud : aucun appel OpenAI n’est possible.",
 mail:"Tu as retiré ton accord pour les messageries : aucune lecture ni aucun envoi n’est possible.",
 mobile:"Tu as retiré ton accord pour le compagnon mobile : aucun appareil ne peut être associé.",
 recruitment:"Tu as retiré ton accord pour les portails : aucune recherche externe n’est possible."
};
const ASIDE=".suppression";

export function privacyRepository(db,{profiles,get,set,activity,audit=null,log=null,readFile=file=>fs.readFileSync(file),unseal=null,onRevoked=()=>{},onDeleted=()=>{},clock=()=>new Date()}){
 db.exec("CREATE TABLE IF NOT EXISTS privacy_consents(id TEXT PRIMARY KEY,kind TEXT NOT NULL,version TEXT NOT NULL,decision TEXT NOT NULL,at TEXT NOT NULL);");
 const version="2026-12-30-v3";
 const profileTables=()=>[...PROFILE_TABLES,...["predictive_outcomes","room_settings","room_messages","room_meetings","recruiter_publications","recruiter_contacts","recruiter_outreach","recruiter_watch_settings","recruiter_feeds","quality_resolutions","career_incidents","career_incident_entries","career_incident_actions","reporting_turns","watch_firms","watch_publication_sources","agent_runs","agent_trace","career_queue_profile_pauses","team_state","team_schedules","team_runs","browser_sessions","assistant_messages","assistant_acts","assistant_conversations","assistant_memories"].filter(t=>db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t))];
 const status=()=>({version,notices:CONSENTS,history:db.prepare("SELECT kind,version,decision,at FROM privacy_consents ORDER BY rowid DESC LIMIT 100").all(),retentionDays:get("privacyRetentionDays",365)});
 function consent(b){if(!Object.hasOwn(CONSENTS,b?.kind)||!["acknowledged","revoked"].includes(b.decision)||b.version!==version||b.confirm!==true)fail("Notice ou confirmation invalide.");
  db.prepare("INSERT INTO privacy_consents VALUES(?,?,?,?,?)").run(randomUUID(),b.kind,version,b.decision,clock().toISOString());if(b.decision==="revoked")onRevoked(b.kind);return status();
 }
 // Une décision vaut quelle que soit la version de la notice : un refus ne s'efface pas quand le texte change.
 const allowed=kind=>db.prepare("SELECT decision FROM privacy_consents WHERE kind=? ORDER BY rowid DESC LIMIT 1").get(kind)?.decision!=="revoked";
 const assertAllowed=kind=>{if(!allowed(kind))fail(REVOKED[kind]||"Accord retiré.",403);};
 function profileExport(id){const p=profiles.requireProfile(id),rows={};for(const table of profileTables())rows[table]=db.prepare("SELECT * FROM "+table+" WHERE profile_id=?").all(p.id);
  // Le carnet est scellé dans la base : l'export du candidat, lui, doit être lisible sans la clé de ce PC.
  if(unseal)for(const table of SEALED_TABLES)for(const row of rows[table]||[])row.payload=unseal(row.payload);
  const dossiers=rows.career_applications;rows.applicationRevisions=dossiers.flatMap(d=>db.prepare("SELECT * FROM career_application_revisions WHERE dossier_id=?").all(d.id));
  const file=profiles.pdfPath(id);return {format:"jobpilot-profile-private-v1",profile:p,rows,originalPdf:fs.existsSync(file)?readFile(file).toString("base64"):null,notice:"Export privé : ne contient pas les clés, jetons ou boîtes mail communes."};
 }
 const has=t=>!!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t);
 function deletionPreview(id){
  const p=profiles.requireProfile(id),counts={};for(const table of profileTables())counts[table]=db.prepare("SELECT COUNT(*) AS n FROM "+table+" WHERE profile_id=?").get(p.id).n;
  const blockers=[];
  if(has("career_tasks")&&db.prepare("SELECT 1 FROM career_tasks WHERE state='running' AND json_extract(CASE WHEN json_valid(scope) THEN scope END,'$.profileId')=? LIMIT 1").get(p.id))blockers.push("Une tâche de ce profil tourne encore : arrête-la dans Commandement.");
  if(has("mailbox_accounts")&&db.prepare("SELECT 1 FROM mailbox_accounts WHERE profile_id=? LIMIT 1").get(p.id))blockers.push("Révoque d’abord les comptes de messagerie de ce profil.");
  if(has("distributed_workers")&&db.prepare("SELECT 1 FROM distributed_workers WHERE profile_id=? AND revoked IS NULL AND expires>? LIMIT 1").get(p.id,Date.now()))blockers.push("Révoque d’abord les workers actifs.");
  if(p.id==="principal")blockers.push("Le profil principal ne peut être supprimé : corrige-le ou utilise un nouveau runtime.");
  if(counts.career_applications||counts.versions)blockers.push("Ce profil a des dossiers ou versions : conserver les preuves de candidature. Exporter et traiter manuellement.");
  if(db.prepare("SELECT 1 FROM mobile_devices WHERE profile_id=? AND revoked IS NULL AND expires>? LIMIT 1").get(p.id,Date.now()))blockers.push("Révoque d’abord les appareils liés ; aucune session ne doit subsister.");
  if(db.prepare("SELECT 1 FROM mobile_invites WHERE profile_id=? AND state IN ('open','requested','approved') LIMIT 1").get(p.id))blockers.push("Invitation mobile en cours.");
  return {id:p.id,version:p.version,label:p.label,counts,blockers,original:fs.existsSync(profiles.pdfPath(p.id))};
 }
 // Un PDF mis de côté est détruit si le profil n’existe plus, restauré sinon (arrêt en cours de suppression).
 // Un échec ne bloque pas le démarrage : le fichier reste en place, est signalé et sera repris au suivant.
 function finishFileRemovals(){
  const folder=dirname(profiles.pdfPath("principal"));let pending=0;
  if(!fs.existsSync(folder))return pending;
  for(const name of fs.readdirSync(folder)){
   const match=/^cv-([A-Za-z0-9_-]+)\.pdf\.suppression$/.exec(name);if(!match)continue;
   const aside=join(folder,name),original=aside.slice(0,-ASIDE.length);
   try{
    if(!db.prepare("SELECT 1 FROM cv_profiles WHERE id=?").get(match[1]))fs.rmSync(aside,{force:true});
    else if(fs.existsSync(original))throw Object.assign(Error("Deux versions du PDF."),{code:"EEXIST"});
    else fs.renameSync(aside,original);
   }catch(e){pending++;log?.error("privacy.file_pending",{...errorFields(e),code:e?.code});}
  }
  return pending;
 }
 finishFileRemovals();
 function deleteProfile(b){
  // Sans nom, « le profil actif » serait visé par défaut.
  if(!b.profileId||typeof b.profileId!=="string")fail("Nomme le profil à supprimer.",400);
  const review=deletionPreview(b.profileId);if(b.confirm!==true||b.expectedVersion!==review.version||b.label!==review.label)fail("Confirmation exacte du profil requise.",409);if(review.blockers.length)fail(review.blockers.join(" "),409);
  const path=profiles.pdfPath(review.id);
  db.exec("SAVEPOINT profile_privacy");try{
   // Dossier revisions also contain frozen prediction features; remove children before parent.
   for(const table of ["career_application_authorizations","career_application_revisions"])if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table))db.prepare("DELETE FROM "+table+" WHERE dossier_id IN (SELECT id FROM career_applications WHERE profile_id=?)").run(review.id);
   // Preserve unrelated global records; only rows explicitly scoped by profile.
   for(const table of profileTables()){if(table==="career_activity"){
    db.prepare("DELETE FROM career_notifications WHERE event_id IN (SELECT event_id FROM career_activity WHERE profile_id=?)").run(review.id);
    db.prepare("DELETE FROM career_activity_outbox WHERE event_id IN (SELECT event_id FROM career_activity WHERE profile_id=?)").run(review.id);
   }db.prepare("DELETE FROM "+table+" WHERE profile_id=?").run(review.id);}
   db.prepare("DELETE FROM mobile_alert_reads WHERE device_id IN (SELECT id FROM mobile_devices WHERE profile_id=?)").run(review.id);
   if(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='mobile_push_subscriptions'").get()){
    db.prepare("DELETE FROM mobile_push_deliveries WHERE device_id IN (SELECT id FROM mobile_devices WHERE profile_id=?)").run(review.id);
    db.prepare("DELETE FROM mobile_push_subscriptions WHERE device_id IN (SELECT id FROM mobile_devices WHERE profile_id=?)").run(review.id);
   }
   for(const table of ["native_push_deliveries","native_push_tokens"])if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table))db.prepare("DELETE FROM "+table+" WHERE device_id IN (SELECT id FROM mobile_devices WHERE profile_id=?)").run(review.id);
   for(const table of ["distributed_events","distributed_tasks","distributed_workers","mailbox_send_intents","certification_link_reviews"])if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table))db.prepare("DELETE FROM "+table+" WHERE profile_id=?").run(review.id);
   // Travaux des agents : tâches, cycles et leurs résultats, chronologie, appels payants rattachés à ses brouillons.
   // Un ancien cycle sans propriétaire connu peut parler de ce profil : il part aussi.
   if(has("career_tasks"))db.prepare("DELETE FROM career_tasks WHERE json_extract(CASE WHEN json_valid(scope) THEN scope END,'$.profileId')=?").run(review.id);
   if(has("agent_runs"))db.prepare("DELETE FROM agent_runs WHERE profile_id IS NULL").run();
   if(has("agent_cloud_calls"))db.prepare("DELETE FROM agent_cloud_calls WHERE draft_id NOT IN (SELECT id FROM agent_drafts)").run();
   db.prepare("DELETE FROM mobile_devices WHERE profile_id=?").run(review.id);
   db.prepare("DELETE FROM mobile_invites WHERE profile_id=?").run(review.id);
   db.prepare("DELETE FROM cv_profiles WHERE id=?").run(review.id);if(profiles.active().id!==get("activeProfileId"))set("activeProfileId",profiles.active().id);
   if(fs.existsSync(path))fs.renameSync(path,path+ASIDE);
   audit?.act("profile.deleted",{profileId:review.id,target:review.id,targetVersion:review.version});
   db.exec("RELEASE profile_privacy");
  }catch(e){db.exec("ROLLBACK TO profile_privacy; RELEASE profile_privacy");if(fs.existsSync(path+ASIDE))fs.renameSync(path+ASIDE,path);throw e;}
  onDeleted(review.id);
  const pending=finishFileRemovals();return {deleted:true,...(pending?{filesPending:pending}:{})};
 }
 function retention(days){if(!Number.isInteger(days)||days<30||days>1095)fail("Rétention : 30 à 1095 jours.");set("privacyRetentionDays",days);return status();}
 function oldMailPreview(provider){if(!["gmail","outlook","imap"].includes(provider))fail("Fournisseur invalide.");const cutoff=clock().getTime()-get("privacyRetentionDays",365)*86400000;
  const ids=db.prepare("SELECT id,payload FROM mails").all().filter(r=>{const m=JSON.parse(r.payload);return !m.manual&&(m.provider||"outlook")===provider&&Date.parse(m.received)<cutoff&&!m.linkedJob&&!db.prepare("SELECT 1 FROM career_reply_drafts WHERE mail_id=? LIMIT 1").get(r.id);}).map(r=>r.id);
  return {provider,cutoff:new Date(cutoff).toISOString(),count:ids.length,ids};
 }
 function pruneMail(b){const p=oldMailPreview(b.provider);if(b.confirm!==true||b.expectedCount!==p.count)fail("Prévisualise et confirme la suppression.",409);
  db.exec("SAVEPOINT mail_privacy");try{for(const id of p.ids)db.prepare("DELETE FROM mails WHERE id=?").run(id);audit?.act("mail.pruned");db.exec("RELEASE mail_privacy");}catch(e){db.exec("ROLLBACK TO mail_privacy; RELEASE mail_privacy");throw e;}return {removed:p.count};}
 // Rétention par type. Les preuves (dossiers, activité, audit, incidents) ne sont jamais purgées ici.
 const PURGEABLE={
  notifications:["career_notifications","read_at IS NOT NULL AND ready_at<?"],
  tasks:["career_tasks","state IN ('succeeded','failed','interrupted','canceled') AND finished_at<?"],
  roomMessages:["room_messages","occurred_at<?"],
  reporting:["reporting_turns","at<?"],
 };
 function purgePreview(){const cutoff=new Date(clock().getTime()-get("privacyRetentionDays",365)*86400000).toISOString(),counts={};
  for(const [name,[table,where]] of Object.entries(PURGEABLE))counts[name]=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table)?db.prepare("SELECT COUNT(*) AS n FROM "+table+" WHERE "+where).get(cutoff).n:0;
  return {cutoff,counts,kept:"Dossiers, versions de CV, journal d’activité, incidents et audit sont conservés comme preuves. Les copies chez les fournisseurs et dans tes sauvegardes ne sont pas concernées."};}
 function purge(b){const p=purgePreview();if(b?.confirm!==true||JSON.stringify(b.expected)!==JSON.stringify(p.counts))fail("Prévisualise et confirme la suppression.",409);
  db.exec("SAVEPOINT privacy_purge");try{for(const [name,[table,where]] of Object.entries(PURGEABLE))if(p.counts[name])db.prepare("DELETE FROM "+table+" WHERE "+where).run(p.cutoff);audit?.act("privacy.pruned");db.exec("RELEASE privacy_purge");}catch(e){db.exec("ROLLBACK TO privacy_purge; RELEASE privacy_purge");throw e;}return {removed:p.counts};}
 return {purgePreview,purge,status,consent,allowed,assertAllowed,profileExport,deletionPreview,deleteProfile,retention,oldMailPreview,pruneMail};
}
