import {randomUUID} from "node:crypto";
import {SCOPE,dispatchScopedMessage} from "./agent-scope.mjs";
import {activitySummary} from "./activity.mjs";
import {dailyReportingProjection} from "./reporting-projection.mjs";

export const ROOM_ROLES=Object.freeze({
 reporting:"Reporting",watcher:"Guetteur",hunter:"Scout",analyst:"Analyste",cv:"Atelier CV",application:"Candidatures",mail:"Messagerie",reply:"Réponses",calendar:"Agenda",interview:"Coach entretien",skills:"Certifications",predictive:"Prédiction",performance:"Performance",negotiation:"Négociation",availability:"Disponibilité",quality:"Qualité",antifraud:"Anti-arnaque",maintenance:"Maintenance",diagnostic:"Diagnostic",documentation:"Documentation",security:"Cybersécurité",daily:"Orchestrateur"
});
const ROLES=Object.keys(ROOM_ROLES);
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const keys=(b,allowed)=>{if(!b||typeof b!=="object"||Array.isArray(b)||Object.keys(b).some(k=>!allowed.includes(k)))fail("Commande hors contrat.");};
const goalsDefault={analyses:10,prepared:10,submissions:10,handoffs:60};
const goalKeys=Object.keys(goalsDefault);
// Only trusted, committed activity facts become inter-agent messages. No raw offer,
// email, prompt or model output enters this bus. A handoff is a deposited notice,
// not an acknowledgement, permission, or scheduled execution.
const ROUTES=Object.freeze({
 "watcher.lead.detected":[null,"analyst","Une publication de recrutement potentielle attend vérification."],
 "watcher.contact.saved":[null,"application","Un canal professionnel a été enregistré ; aucune prise de contact automatique."],
 "watcher.quarantined":[null,"reporting","Une publication suspecte a été isolée."],
 "offer.discovered":["hunter","analyst","Une nouvelle offre a été enregistrée ; analyse à examiner."],
 "offer.analyzed":["analyst","cv","Une offre a été analysée ; adaptation à examiner."],
 "cv.review.requested":["cv","application","Un CV attend la validation du candidat ; ne pas envoyer."],
 "application.dossier.prepared":["application","reporting","Un dossier est préparé ; validation requise."],
 "application.dossier.accepted":["application","reporting","Le fournisseur a accepté un envoi (livraison non vérifiée)."],
 "application.dossier.recorded":["application","reporting","Un dépôt a été déclaré par le candidat."],
 "interview.detected":["mail","calendar","Un entretien potentiel est détecté ; créneau à confirmer."],
 "mail.recruiter.received":["mail","reply","Un contact potentiel est détecté ; réponse à vérifier."],
 "mail.security.quarantined":["mail","reporting","Un message suspect a été isolé."],
 "quality.dossier.blocked":["quality","reporting","Un dossier est bloqué par le contrôle Qualité ; décision du candidat requise."],
 "quality.finding.resolved":["quality","application","Une anomalie a été levée par le candidat pour une révision précise ; aucun envoi autorisé par ce message."],
 "incident.opened":[null,"reporting","Un incident est ouvert ; nouvelles actions externes suspendues dans son périmètre."],
 "incident.resolved":[null,"reporting","Un incident est clos par le candidat."],
 "security.alert.raised":["security","reporting","Une anomalie de sécurité locale est signalée ; aucune sanction automatique."],
 "agent.failed":[null,"reporting","Un cycle a échoué ; vérifier le journal."],
 "agent.completed":[null,"reporting","Un cycle est terminé ; résultat disponible."]
});
export function controlRoom(db,{queue,clock=()=>new Date(),timezone="Europe/Paris"}={}){
 const fmt=new Intl.DateTimeFormat("en-CA",{timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit"});
 const day=d=>fmt.format(new Date(d)),today=()=>day(clock()),now=()=>clock().toISOString();
 db.exec(`CREATE TABLE IF NOT EXISTS room_settings(profile_id TEXT PRIMARY KEY,goals TEXT NOT NULL,cursor INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS room_messages(seq INTEGER PRIMARY KEY AUTOINCREMENT,profile_id TEXT NOT NULL,kind TEXT NOT NULL,sender TEXT NOT NULL,recipient TEXT NOT NULL,text TEXT NOT NULL,occurred_at TEXT NOT NULL,local_day TEXT NOT NULL,source_event TEXT,meeting_id TEXT);
 CREATE UNIQUE INDEX IF NOT EXISTS room_handoff_unique ON room_messages(profile_id,source_event) WHERE source_event IS NOT NULL;
 CREATE INDEX IF NOT EXISTS room_messages_profile ON room_messages(profile_id,seq);
 CREATE TABLE IF NOT EXISTS room_meetings(id TEXT PRIMARY KEY,profile_id TEXT NOT NULL,participants TEXT NOT NULL,opened_at TEXT NOT NULL,closed_at TEXT);
 CREATE UNIQUE INDEX IF NOT EXISTS room_open_meeting ON room_meetings(profile_id) WHERE closed_at IS NULL;`);
 if(!db.prepare("PRAGMA table_info(room_messages)").all().some(c=>c.name==="received_at"))db.exec("ALTER TABLE room_messages ADD COLUMN received_at TEXT");
 db.exec("CREATE INDEX IF NOT EXISTS room_activity_actor ON career_activity(profile_id,actor,sequence DESC); CREATE INDEX IF NOT EXISTS room_activity_date ON career_activity(profile_id,occurred_at)");
 const tx=fn=>{db.exec("SAVEPOINT room_change");try{const r=fn();db.exec("RELEASE room_change");return r;}catch(e){db.exec("ROLLBACK TO room_change; RELEASE room_change");throw e;}};
 const settings=p=>{let r=db.prepare("SELECT * FROM room_settings WHERE profile_id=?").get(p);if(!r){const max=db.prepare("SELECT COALESCE(MAX(sequence),0) AS n FROM career_activity WHERE profile_id=?").get(p).n;db.prepare("INSERT OR IGNORE INTO room_settings VALUES(?,?,?)").run(p,JSON.stringify(goalsDefault),max);r=db.prepare("SELECT * FROM room_settings WHERE profile_id=?").get(p);}return {...r,goals:JSON.parse(r.goals)};};
 const add=(p,kind,sender,recipient,text,{event=null,meeting=null,at=now()}={})=>db.prepare("INSERT OR IGNORE INTO room_messages(profile_id,kind,sender,recipient,text,occurred_at,local_day,source_event,meeting_id) VALUES(?,?,?,?,?,?,?,?,?)").run(p,kind,sender,recipient,text,at,day(at),event,meeting);
 const meeting=p=>{const r=db.prepare("SELECT id,participants,opened_at FROM room_meetings WHERE profile_id=? AND closed_at IS NULL").get(p);return r?{...r,participants:JSON.parse(r.participants)}:null;};
 function materialize(p){
  return tx(()=>{const s=settings(p);let used=db.prepare("SELECT COUNT(*) AS n FROM room_messages WHERE profile_id=? AND kind='handoff' AND local_day=?").get(p,today()).n;
   const events=db.prepare("SELECT sequence,event_id,event_type,actor,occurred_at FROM career_activity WHERE profile_id=? AND sequence>? ORDER BY sequence LIMIT 300").all(p,s.cursor);
   for(const e of events){const route=ROUTES[e.event_type];if(!route||day(e.occurred_at)!==today()||used>=s.goals.handoffs)continue;const from=e.actor;if(!ROLES.includes(from)&&!["connector","candidate","system"].includes(from)||from===route[1])continue;if(add(p,"handoff",from,route[1],route[2],{event:e.event_id,at:e.occurred_at}).changes)used++;}
   if(events.length){db.prepare("UPDATE room_settings SET cursor=? WHERE profile_id=?").run(events.at(-1).sequence,p);used=idleReview(p,s.goals,used);prune(p);}
   return used;
  });
 }
 // Le bilan du jour relit toute l'activité récente : une seconde après l'import de 10 000 offres. La salle le demande
 // toutes les 2,5 s ; il n'est refait que si le journal du profil a changé, ou le jour.
 const known=new Map();
 function progress(p){
  const {last,n}=db.prepare("SELECT MAX(sequence) AS last,COUNT(*) AS n FROM career_activity WHERE profile_id=?").get(p),key=[today(),last,n].join(":");
  if(known.get(p)?.key!==key){if(known.size>=50)known.clear();known.set(p,{key,value:measured(p)});}
  return {...known.get(p).value};
 }
 function measured(p){
  const {metrics}=dailyReportingProjection(db,{profileId:p,asOf:clock(),timezone});
  // Preserve the established room API and do not expose evidence IDs in snapshots.
  return Object.fromEntries(["analyses","prepared","submissions","accepted","declared","offers","interviews","mails"].map(k=>[k,metrics[k].count]));
 }
 function prune(p){db.prepare("DELETE FROM room_messages WHERE profile_id=? AND NOT (kind='handoff' AND local_day=?) AND seq NOT IN (SELECT seq FROM room_messages WHERE profile_id=? ORDER BY seq DESC LIMIT 3000)").run(p,today(),p);db.prepare("DELETE FROM room_meetings WHERE profile_id=? AND closed_at IS NOT NULL AND closed_at<?").run(p,new Date(clock().getTime()-90*86400000).toISOString());}
 function idleReview(p,goals,used){
  if(used+2>goals.handoffs||!["analyses","prepared","submissions"].some(k=>goals[k]>0))return used;
  const marker="idle-review:"+today();if(db.prepare("SELECT 1 FROM room_messages WHERE profile_id=? AND source_event=?").get(p,marker))return used;
  const n=progress(p);if(!["analyses","prepared","submissions"].every(k=>n[k]>=goals[k]))return used;
  const live=statuses(p);if(live.pending||live.distributed.queued||live.distributed.leased)return used;
  // Actual goal completion permits a bounded deterministic review, not random
  // conversation and not an instruction to submit additional applications.
  if(add(p,"handoff","reporting","performance","Objectifs atteints ; bilan de pause demandé (règle locale).",{event:marker}).changes)used++;
  if(add(p,"handoff","performance","reporting",`Bilan de pause : ${n.analyses} analyses, ${n.prepared} CV préparés et ${n.submissions} dossiers transmis ou déclarés. Aucun nouveau travail déclenché.`,{event:marker+":answer"}).changes)used++;
  return used;
 }
 function statuses(p){
  const q=(queue.roomStatus||queue.status)(p);const distributed=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='distributed_tasks'").get()?db.prepare("SELECT state,COUNT(*) AS n FROM distributed_tasks WHERE profile_id=? AND state IN ('queued','leased') GROUP BY state").all(p):[];
  return {paused:q.paused,pending:q.tasks.filter(t=>["queued","running"].includes(t.state)).length,distributed:Object.fromEntries(distributed.map(r=>[r.state,r.n])),agents:ROLES.map(role=>{
   const t=q.tasks.find(t=>t.role===role&&["running","queued"].includes(t.state));const last=db.prepare("SELECT event_type,occurred_at,actor FROM career_activity WHERE profile_id=? AND actor=? ORDER BY sequence DESC LIMIT 1").get(p,role);
   return {role,label:ROOM_ROLES[role],state:t?.state==="running"?"working":t?.state==="queued"?(q.paused?"paused":"queued"):q.paused?"paused":"idle",last:last?{at:last.occurred_at,text:activitySummary(last.event_type,null)}:null};
  })};
 }
 const facts=(p,role,intent,context=null)=>{
  const n=context?.n||progress(p),s=context?.s||statuses(p),agent=s.agents.find(a=>a.role===role);
  if(role!=="reporting")return `${agent.label} : ${({working:"en cours",queued:"en attente de traitement",paused:"file suspendue",idle:"aucune tâche active"})[agent.state]}. ${agent.last?"Dernière activité : "+agent.last.text+".":"Aucune activité enregistrée."}`;
  if(intent==="offers")return `${n.offers} nouvelle(s) offre(s) enregistrée(s) aujourd'hui.`;
  if(intent==="applications")return `${n.submissions} dossier(s) distinct(s) transmis ou déclarés aujourd'hui : ${n.accepted} accepté(s) par le fournisseur (livraison non vérifiée), ${n.declared} déclaré(s) par le candidat. Un dossier peut figurer dans les deux catégories.`;
  if(intent==="interviews")return `${n.interviews} entretien(s) potentiel(s) détecté(s) aujourd'hui.`;
  if(intent==="mail")return `${n.mails} contact(s) recruteur potentiel(s) journalisé(s) aujourd'hui. Les mails ne sont pas transmis à ce dialogue.`;
  if(intent==="agents")return `${s.agents.filter(a=>a.state==="working").length} agent(s) en cours ; ${s.agents.filter(a=>a.state==="queued").length} en attente. File ${s.paused?"suspendue":"active"}.`;
  return `Bilan du jour : ${n.offers} offre(s), ${n.analyses} CV analysé(s) sur des offres distinctes, ${n.prepared} CV préparé(s), ${n.submissions} dossier(s) transmis ou déclarés. ${s.paused?"File suspendue.":"File active."}`;
 };
 function snapshot(p){
  const handoffs=materialize(p),s=statuses(p);
  return {day:today(),timezone,goals:settings(p).goals,progress:{...progress(p),handoffs},...s,meeting:meeting(p),messages:db.prepare("SELECT seq,kind,sender,recipient,text,occurred_at,meeting_id,received_at FROM room_messages WHERE profile_id=? ORDER BY seq DESC LIMIT 120").all(p).reverse(),commands:Object.fromEntries(Object.entries(SCOPE).map(([r,v])=>[r,Object.values(v).flat().slice(0,20)]))};
 }
 function saveGoals(p,b){keys(b,goalKeys);if(goalKeys.some(k=>!Number.isSafeInteger(b[k])||b[k]<0||b[k]>(k==="handoffs"?200:100)))fail("Objectifs de 0 à 100 ; échanges de 0 à 200.");settings(p);tx(()=>{db.prepare("UPDATE room_settings SET goals=? WHERE profile_id=?").run(JSON.stringify(b),p);idleReview(p,b,db.prepare("SELECT COUNT(*) AS n FROM room_messages WHERE profile_id=? AND kind='handoff' AND local_day=?").get(p,today()).n);});return snapshot(p);}
 function checkChatLimit(p){if(db.prepare("SELECT COUNT(*) AS n FROM room_messages WHERE profile_id=? AND kind='question' AND occurred_at>=?").get(p,new Date(clock().getTime()-60_000).toISOString()).n>=20)fail("Limite de 20 demandes par minute.",429);}
 function ask(p,b){
  keys(b,["role","message","meetingId"]);const role=b.role;
  // Refusal happens before any DB callback, storage or inference.
  const handlers=role==="reporting"?Object.fromEntries(["summary","offers","applications","interviews","mail","agents"].map(i=>[i,()=>facts(p,role,i)])):{status:()=>facts(p,role,"status")};
  const r=dispatchScopedMessage(role,b.message,Object.fromEntries(Object.entries(handlers).map(([k,v])=>[k,()=>{checkChatLimit(p);if(b.meetingId!==undefined){const m=meeting(p);if(!m||m.id!==b.meetingId||!m.participants.includes(role))fail("Réunion ou participant non autorisé.",403);}return v();}])));
  if(!r.accepted)return r;
  tx(()=>{const canonical=SCOPE[role][r.intent].find(x=>x)||r.intent;add(p,"question","candidate",role,canonical,{meeting:b.meetingId||null});add(p,"answer",role,"candidate",r.result,{meeting:b.meetingId||null});prune(p);});
  return r;
 }
 function convene(p,b){
  keys(b,["roles"]);if(!Array.isArray(b.roles)||!b.roles.length||b.roles.length>ROLES.length||b.roles.some(r=>!ROLES.includes(r)))fail("Participants invalides.");
  const participants=[...new Set(["reporting",...b.roles])];if(meeting(p))fail("Clôture la réunion en cours avant d'en convoquer une autre.",409);
  if(db.prepare("SELECT COUNT(*) AS n FROM room_meetings WHERE profile_id=? AND opened_at>=?").get(p,new Date(clock().getTime()-3600000).toISOString()).n>=10)fail("Limite de dix réunions par heure.",429);
  return tx(()=>{const id=randomUUID();db.prepare("INSERT INTO room_meetings VALUES(?,?,?,?,NULL)").run(id,p,JSON.stringify(participants),now());add(p,"meeting","reporting","candidate","Réunion ouverte. Les agents répondent à partir du journal réel ; aucune tâche n'est interrompue.",{meeting:id});const context={n:progress(p),s:statuses(p)};for(const role of participants)add(p,"answer",role,"candidate",facts(p,role,role==="reporting"?"summary":"status",context),{meeting:id});return meeting(p);});
 }
 // A real agent execution can acknowledge at most its own typed notices.
 // Never call a tool or change the execution plan based on the content.
 function consume(p,role){
  if(!ROLES.includes(role))return 0;
  materialize(p);
  return tx(()=>{const rows=db.prepare("SELECT seq FROM room_messages WHERE profile_id=? AND kind='handoff' AND recipient=? AND received_at IS NULL ORDER BY seq LIMIT 30").all(p,role);if(!rows.length)return 0;
   const update=db.prepare("UPDATE room_messages SET received_at=? WHERE profile_id=? AND seq=? AND recipient=? AND received_at IS NULL");let n=0;for(const r of rows)n+=Number(update.run(now(),p,r.seq,role).changes);
   if(n)add(p,"receipt",role,"reporting",n+" transmission(s) prise(s) en compte à l'entrée de l'agent ; aucune action externe autorisée.");return n;});
 }
 function close(p,b){keys(b,["id"]);const m=meeting(p);if(!m||m.id!==b.id)fail("Réunion introuvable.",404);return tx(()=>{db.prepare("UPDATE room_meetings SET closed_at=? WHERE profile_id=? AND id=?").run(now(),p,m.id);add(p,"meeting","reporting","candidate","Réunion clôturée.",{meeting:m.id});return {closed:true};});}
 // Déclaration factuelle calculée côté serveur, réservée à une réunion ouverte et à ses participants.
 function statement(p,meetingId,role,text){const m=meeting(p);if(!m||m.id!==meetingId||!m.participants.includes(role))fail("Réunion ou participant non autorisé.",403);add(p,"answer",role,"candidate",String(text).slice(0,1500),{meeting:m.id});}
 // Parole libre du candidat : conservée dans la réunion, jamais interprétée comme une commande.
 function note(p,b){keys(b,["meetingId","text"]);const m=meeting(p);if(!m||m.id!==b.meetingId)fail("Réunion introuvable.",404);if(typeof b.text!=="string"||!b.text.trim()||b.text.length>1000||/[\u0000-\u0008\u000b-\u001f]/.test(b.text))fail("Texte de 1 à 1000 caractères requis.");checkChatLimit(p);add(p,"question","candidate","reporting",b.text.trim(),{meeting:m.id});return {recorded:true};}
 return {snapshot,statuses,saveGoals,ask,convene,close,materialize,consume,statement,note};
}
