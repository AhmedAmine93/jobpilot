import {randomUUID,createHash} from "node:crypto";

// The journal is deliberately restricted to fixed messages and opaque references,
// never provider response bodies, CVs, mail previews, prompts, addresses or secrets.
export const EVENT_TYPES=Object.freeze({
 "watcher.publications.collected":["Nouvelles publications publiques à trier","info"],"watcher.lead.detected":["Publication de recrutement potentielle détectée","info"],"watcher.lead.promoted":["Publication ajoutée aux offres après vérification","success"],"watcher.quarantined":["Publication suspecte isolée","warning"],"watcher.contact.saved":["Canal professionnel enregistré","info"],"watcher.outreach.accepted":["Prise de contact acceptée par le fournisseur","success"],"watcher.outreach.uncertain":["Prise de contact incertaine : vérifier avant réessai","warning"],"watcher.outreach.declared":["Prise de contact déclarée par le candidat","info"],
 "mail.security.quarantined":["Message suspect placé en quarantaine","warning"],
 "task.deferred":["Tâche reportée : elle reprendra seule","warning"],"task.waiting":["Un agent attend une action de ta part","warning"],
 "team.started":["Équipe d’agents lancée","info"],"team.completed":["Passage de l’équipe terminé","success"],"team.settings.saved":["Réglages de l’équipe modifiés","info"],"offer.risk.flagged":["Offre risquée écartée de la préparation","warning"],
 "mail.link.updated":["Association mail corrigée","success"],"calendar.deadline.due":["Échéance locale à traiter","warning"],"cv.document.reviewed":["Import CV confirmé","success"],"profile.evidence.updated":["Preuves du profil mises à jour","success"],
 "mail.account.sync.failed":["Synchronisation de compte en échec","warning"],
 "mail.account.accepted":["Envoi accepté par le fournisseur (livraison non garantie)","success"],
 "agent.started":["Agent démarré","info"],"agent.completed":["Agent terminé","success"],"agent.failed":["Agent en échec","error"],"agent.interrupted":["Agent interrompu avant la fin","warning"],
 "search.browser.started":["Navigation du site démarrée","info"],"search.browser.completed":["Navigation du site terminée","success"],"search.browser.partial":["Navigation du site : résultats partiels","warning"],"search.browser.blocked":["Navigation du site bloquée ou en pause","warning"],"search.browser.failed":["Navigation du site non aboutie","error"],"search.browser.waiting":["Un site demande ton intervention dans la fenêtre ouverte","warning"],
 "search.source.reopened":["Source vérifiée et réactivée par le candidat","success"],"search.started":["Recherche lancée","info"],"search.completed":["Recherche terminée","success"],"search.failed":["Recherche non aboutie","error"],"offer.discovered":["Nouvelle offre enregistrée","success"],"offer.availability.checked":["Vérification de référence terminée","info"],"offer.availability.schedule.saved":["Planification des vérifications mise à jour","info"],"offer.availability.unavailable":["Annonce possiblement retirée ou échéance dépassée","warning"],"offer.availability.restored":["Annonce retrouvée dans la source","success"],"offer.availability.review":["Source à revérifier","warning"],"offer.analyzed":["Offre analysée","success"],
 "cv.analysis.completed":["CV comparé à une offre","success"],"cv.revision.completed":["Brouillon de CV préparé","success"],"cv.review.requested":["Brouillon à vérifier","warning"],"cv.review.resolved":["Décision sur un brouillon enregistrée","success"],
 "profile.updated":["Profil professionnel modifié","success"],"profile.created":["Profil professionnel créé","success"],"mail.sync.completed":["Synchronisation de messagerie terminée","success"],"mail.recruiter.received":["Message de recrutement potentiel détecté","info"],"mail.reply.sent":["Envoi accepté par Outlook (livraison non garantie)","success"],"mail.reply.uncertain":["Envoi non confirmé : vérifier avant réessai","warning"],
 "interview.detected":["Entretien potentiel détecté dans un message","warning"],"application.offer.received":["Proposition potentielle détectée dans un message","warning"],"application.rejection.received":["Refus potentiel détecté dans un message","warning"],"application.status.updated":["Statut de candidature enregistré par le candidat","info"],"application.submission.recorded":["Dépôt déclaré par le candidat (non vérifié)","success"],"application.submission.accepted":["Envoi de candidature accepté par Outlook (pas une preuve de dépôt portail)","success"],
 "task.queued":["Tâche ajoutée à la file","info"],"task.started":["Tâche prise en charge","info"],"task.completed":["Tâche terminée","success"],"task.failed":["Tâche en échec","error"],"task.interrupted":["Tâche interrompue : reprise manuelle","warning"],"task.canceled":["Tâche annulée","info"],"queue.paused":["File d’attente suspendue","warning"],"queue.resumed":["File d’attente reprise","success"],
 "interview.reminder.due":["Entretien local dans les 30 prochaines minutes","warning"],"calendar.check.completed":["Créneau vérifié selon les disponibilités enregistrées","success"],"calendar.conflict.detected":["Conflit de calendrier détecté","warning"],"calendar.sync.completed":["Disponibilités du calendrier synchronisées","success"],"calendar.sync.failed":["Consultation du calendrier en échec","error"],
 "reply.draft.created":["Brouillon de réponse au recruteur disponible","info"],"reply.draft.updated":["Brouillon de réponse modifié","success"],"reply.draft.discarded":["Brouillon de réponse écarté","info"],
 "application.dossier.prepared":["Dossier de candidature préparé : validation requise","warning"],"application.dossier.updated":["Dossier de candidature mis à jour","info"],"application.dossier.approved":["Dossier et version CV validés (aucun envoi)","success"],"application.dossier.sending":["Tentative d’envoi de candidature autorisée","info"],"application.dossier.recorded":["Dépôt du dossier déclaré par le candidat (non vérifié)","success"],"application.dossier.accepted":["Envoi du dossier accepté par Outlook (livraison non vérifiée)","success"],"application.dossier.uncertain":["Envoi du dossier incertain : vérifier avant toute action","warning"],
 "mobile.device.paired":["Appareil mobile associé","success"],"mobile.device.revoked":["Appareil mobile révoqué","warning"],
 "quality.dossier.blocked":["Dossier bloqué par le contrôle Qualité","warning"],"quality.finding.resolved":["Anomalie de dossier levée par le candidat","info"],
 "incident.opened":["Incident ouvert : actions externes suspendues","warning"],"incident.resolved":["Incident clos par le candidat","success"],"incident.meeting.reserved":["Créneau de réunion d’urgence réservé","info"],"incident.meeting.opened":["Réunion d’urgence ouverte","info"],"incident.plan.updated":["Plan correctif mis à jour","info"],"incident.rule.applied":["Critères du profil modifiés après accord du candidat","warning"],"incident.rule.rolled_back":["Critères du profil restaurés","info"],
 "emergency.engaged":["Arrêt d’urgence : tous les envois sont bloqués","warning"],"emergency.released":["Fin de l’arrêt d’urgence : validations à refaire","info"],
 "reporting.call.requested":["Reporting voudrait te parler : un agent est bloqué","warning"],"reporting.digest.ready":["Synthèse périodique disponible dans Reporting","info"],"security.alert.raised":["Anomalie de sécurité locale à vérifier","warning"],
 "certification.recommended":["Analyse des compétences et certifications terminée","info"],
 "negotiation.proposal.recorded":["Proposition d’emploi déclarée et enregistrée","success"],"negotiation.proposal.updated":["Conditions de proposition mises à jour","info"],"negotiation.preferences.saved":["Critères de comparaison enregistrés","info"],"negotiation.draft.prepared":["Brouillon de négociation disponible","success"],"negotiation.deadline.due":["Échéance de proposition proche","warning"],
 "interview.practice.created":["Séance de préparation à l’entretien créée","success"],"interview.practice.answered":["Réponse d’entraînement enregistrée et retour disponible","info"],"interview.practice.completed":["Séance d’entraînement terminée","success"],"interview.practice.review_due":["Révision d’entretien à reprendre","warning"],
 "learning.plan.saved":["Plan de formation local enregistré","success"],"learning.progress.updated":["Suivi d’un programme de formation mis à jour","info"],"certification.obtained":["Obtention d’une qualification déclarée par le candidat","success"],"learning.exam.week":["Examen prévu dans les sept prochains jours","warning"],"learning.exam.soon":["Examen prévu aujourd’hui ou demain","warning"]
});
const BROWSER_LABELS=Object.freeze({"browser:hellowork":"HelloWork","browser:francetravail":"France Travail","browser:wttj":"Welcome to the Jungle","browser:indeed":"Indeed"});
export function activitySummary(type,entityId){
 const base=EVENT_TYPES[type]?.[0]||"Activité JobPilot",label=type.startsWith("search.browser.")&&Object.hasOwn(BROWSER_LABELS,entityId)?BROWSER_LABELS[entityId]:"";
 return label?base+" · "+label:base;
}
const ref=v=>{if(v==null||v==="")return null;if(typeof v!=="string"||v.length>500)throw Error("Référence d’événement invalide.");return v;};
const actorNames=new Set(["watcher","hunter","availability","analyst","cv","mail","skills","performance","daily","candidate","connector","system","calendar","reply","application","interview","negotiation","quality","antifraud","reporting","security","predictive","maintenance","diagnostic","documentation"]);
export function activityRepository(db,{audit=null,trace=null}={}){
 db.exec(`CREATE TABLE IF NOT EXISTS career_activity(sequence INTEGER PRIMARY KEY AUTOINCREMENT,event_id TEXT UNIQUE NOT NULL,profile_id TEXT,run_id TEXT,event_type TEXT NOT NULL,schema_version INTEGER NOT NULL DEFAULT 1,actor TEXT NOT NULL,entity_kind TEXT,entity_id TEXT,occurred_at TEXT NOT NULL,dedup_key TEXT UNIQUE);
 CREATE INDEX IF NOT EXISTS career_activity_profile ON career_activity(profile_id,sequence);
 CREATE TABLE IF NOT EXISTS career_activity_reads(scope TEXT PRIMARY KEY,sequence INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS career_activity_outbox(event_id TEXT PRIMARY KEY,created_at TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'pending');`);
 if(!db.prepare("PRAGMA table_info(career_activity)").all().some(c=>c.name==="schema_version"))db.exec("ALTER TABLE career_activity ADD COLUMN schema_version INTEGER NOT NULL DEFAULT 1");
 const write=db.prepare("INSERT INTO career_activity(event_id,profile_id,run_id,event_type,actor,entity_kind,entity_id,occurred_at,dedup_key) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(dedup_key) DO NOTHING");
 const queue=db.prepare("INSERT INTO career_activity_outbox(event_id,created_at) VALUES(?,?)");
 function emit(type,{profileId=null,runId=null,actor="system",entityKind=null,entityId=null,dedup=null,version=null,auditTarget=null}={}){
  if(!Object.hasOwn(EVENT_TYPES,type)||!actorNames.has(actor)||entityKind&&!["recruiter","profile","job","draft","mail","run","search","send","task","calendar","reply","device","certification","interview","proposal","deadline","incident","dossier","alert","team","message"].includes(entityKind))throw Error("Événement non autorisé.");
  const key=dedup==null?null:createHash("sha256").update(JSON.stringify([type,profileId,entityKind,entityId,String(dedup)])).digest("hex"),eventId=randomUUID(),created=new Date().toISOString();
  // Savepoint works both standalone and within the caller's mutation transaction.
  db.exec("SAVEPOINT activity_emit");
  try{const r=write.run(eventId,ref(profileId),ref(runId),type,actor,ref(entityKind),ref(entityId),created,key);if(r.changes)queue.run(eventId,created);if(r.changes){audit?.act(type,{profileId,target:auditTarget||entityId,targetVersion:version});trace?.event(type,{profileId});}db.exec("RELEASE activity_emit");return r.changes?eventId:null;}catch(e){db.exec("ROLLBACK TO activity_emit; RELEASE activity_emit");throw e;}
 }
 function scope(profileId){return profileId||"all";}
 function readCursor(profileId){return db.prepare("SELECT sequence FROM career_activity_reads WHERE scope=?").get(scope(profileId))?.sequence||0;}
 const queryScope=profileId=>profileId?["(profile_id IS NULL OR profile_id=?)",[profileId]]:["1=1",[]];
 function list({profileId=null,after=null,limit=60,actor=null,eventType=null,entityId=null,strictProfile=false}={}){
  // Événements du profil et événements du PC : deux lectures par index. Un seul « OU » relirait tout le journal, à
  // chaque passage de l'interface.
  const parts=profileId===null?[["1=1",[]]]:[["profile_id=?",[profileId]],...(strictProfile?[]:[["profile_id IS NULL",[]]])];
  let where="",args=[];const read=readCursor(profileId);
  if(actor!==null){if(!actorNames.has(actor))throw Object.assign(Error("Agent inconnu."),{status:400});where+=" AND actor=?";args.push(actor);}
  if(eventType!==null){if(!Object.hasOwn(EVENT_TYPES,eventType))throw Object.assign(Error("Type inconnu."),{status:400});where+=" AND event_type=?";args.push(eventType);}
  if(entityId!==null){if(typeof entityId!=="string"||entityId.length>500)throw Object.assign(Error("Entité invalide."),{status:400});where+=" AND entity_id=?";args.push(entityId);}
  if(!Number.isSafeInteger(limit)||limit<1||limit>200||after!==null&&(!Number.isSafeInteger(after)||after<0))throw Object.assign(Error("Curseur ou limite invalide."),{status:400});
  const each=(select,tail="",more=[])=>parts.map(([mine,who])=>db.prepare(select+" FROM career_activity WHERE "+mine+where+tail).all(...who,...args,...more));
  const rows=(after===null?each("SELECT *"," ORDER BY sequence DESC LIMIT ?",[limit]).flat().sort((a,b)=>b.sequence-a.sequence).slice(0,limit).reverse():each("SELECT *"," AND sequence>? ORDER BY sequence LIMIT ?",[after,limit]).flat().sort((a,b)=>a.sequence-b.sequence).slice(0,limit));
  const latest=Math.max(...each("SELECT COALESCE(MAX(sequence),0) AS n").map(([r])=>r.n));
  const unread=each("SELECT COUNT(*) AS n"," AND sequence>?",[read]).reduce((n,[r])=>n+r.n,0);
  return {events:rows.map(({dedup_key,...r})=>({...r,schemaVersion:r.schema_version,summary:activitySummary(r.event_type,r.entity_id),severity:EVENT_TYPES[r.event_type]?.[1]||"info",read:r.sequence<=read})),cursor:rows.at(-1)?.sequence??after??0,latest,readThrough:read,unread,hasMore:after!==null&&latest>(rows.at(-1)?.sequence??after)};
 }
 function markRead(profileId,through){
  if(!Number.isSafeInteger(through)||through<0)throw Object.assign(Error("Curseur invalide."),{status:400});
  const [where,args]=queryScope(profileId),latest=db.prepare("SELECT COALESCE(MAX(sequence),0) AS n FROM career_activity WHERE "+where).get(...args).n;
  if(through>latest)throw Object.assign(Error("Curseur inconnu."),{status:400});
  db.prepare("INSERT INTO career_activity_reads VALUES(?,?) ON CONFLICT(scope) DO UPDATE SET sequence=MAX(sequence,excluded.sequence)").run(scope(profileId),through);
  return list({profileId});
 }
 function health(){return {schemaVersion:1,pending:db.prepare("SELECT COUNT(*) AS n FROM career_activity_outbox WHERE state='pending'").get().n,orphaned:db.prepare("SELECT COUNT(*) AS n FROM career_activity_outbox o LEFT JOIN career_activity a ON a.event_id=o.event_id WHERE a.event_id IS NULL").get().n,unknownVersions:db.prepare("SELECT COUNT(*) AS n FROM career_activity WHERE schema_version<>1").get().n};}
 return {emit,list,markRead,health,backup:()=>db.prepare("SELECT sequence,event_id,profile_id,run_id,event_type,schema_version,actor,entity_kind,entity_id,occurred_at FROM career_activity ORDER BY sequence").all()};
}
