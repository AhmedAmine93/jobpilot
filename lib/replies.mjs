import {requireSafeReply,agentMailView} from "./mail-security.mjs";
import {randomUUID,createHash,timingSafeEqual} from "node:crypto";
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const email=v=>typeof v==="string"&&v.length<=250&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v);
const clean=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"";
const mailHash=m=>hash([m.id,m.provider||"outlook",m.address,m.subject,m.preview,m.category,!!m.manual]);
const same=(a,b)=>typeof a==="string"&&typeof b==="string"&&/^[a-f0-9]{64}$/.test(a)&&/^[a-f0-9]{64}$/.test(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
export function replyTemplate(mail,name){
 const endings={
  "Entretien":"Merci pour votre retour et votre proposition d’entretien. Je suis intéressé(e) par cet échange. Pourriez-vous me confirmer les créneaux possibles afin que je puisse vérifier mes disponibilités ?",
  "Refus":"Merci pour votre retour et pour le temps consacré à ma candidature. Je vous remercie de m’avoir informé(e) de votre décision.",
  "Offre reçue":"Je vous remercie pour votre message. Je souhaite prendre connaissance des conditions proposées avant de vous confirmer ma décision.",
  "Accusé de réception":"Merci pour la confirmation de réception de ma candidature. Je reste à votre disposition pour tout complément d’information.",
  "Réponse potentielle":"Merci pour votre message concernant ma candidature. Je reste à votre disposition pour échanger et suis à l’écoute de vos précisions."
 };
 if(!Object.hasOwn(endings,mail.category))fail("Sélectionne un message de recrutement reconnu.");
 const safeSubject=clean(mail.subject,240).replace(/[\r\n\x00-\x1f]+/g," "),subject=/^re:/i.test(safeSubject)?safeSubject:"Re: "+(safeSubject||"Votre message");
 return {subject,body:"Bonjour,\n\n"+endings[mail.category]+"\n\nBien cordialement,\n"+clean(name,150)};
}
export function replyRepository(db,{mailById,activeName,account,send,canSend,activity=null,clock=()=>Date.now()}){
 db.exec(`CREATE TABLE IF NOT EXISTS career_reply_drafts(id TEXT PRIMARY KEY,mail_id TEXT NOT NULL,source_hash TEXT NOT NULL,provider TEXT NOT NULL,account_ref TEXT,to_address TEXT NOT NULL,subject TEXT NOT NULL,body TEXT NOT NULL,revision INTEGER NOT NULL,state TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS career_reply_open_mail ON career_reply_drafts(mail_id) WHERE state<>'discarded';
 CREATE TABLE IF NOT EXISTS career_reply_approvals(id TEXT PRIMARY KEY,draft_id TEXT NOT NULL,digest TEXT NOT NULL,expires_at TEXT NOT NULL,state TEXT NOT NULL);`);
 const now=()=>new Date(clock()).toISOString(),txn=fn=>{db.exec("SAVEPOINT reply_change");try{const r=fn();db.exec("RELEASE reply_change");return r;}catch(e){db.exec("ROLLBACK TO reply_change; RELEASE reply_change");throw e;}};
 const raw=id=>{if(typeof id!=="string")fail("Brouillon invalide.");const d=db.prepare("SELECT * FROM career_reply_drafts WHERE id=?").get(id);if(!d)fail("Brouillon introuvable.",404);return d;};
 const sendable=d=>d.provider==="outlook"&&d.account_ref&&account()===d.account_ref&&canSend()&&mailById(d.mail_id)&&agentMailView(mailById(d.mail_id)).security.state!=="quarantine"&&mailHash(mailById(d.mail_id))===d.source_hash;
 const digest=d=>hash([d.id,d.mail_id,d.source_hash,d.provider,d.account_ref,d.to_address,d.subject,d.body,d.revision]);
 const view=d=>{const {source_hash,account_ref,...rest}=d;return {...rest,digest:digest(d),sendable:Boolean(sendable(d)&&d.state==="draft")};};
 const emit=(type,d,dedup=d.id)=>activity?.emit(type,{actor:"reply",entityKind:"reply",entityId:d.id,dedup});
 // Never retry an interrupted external operation or resurrect a consumed approval.
 txn(()=>{for(const d of db.prepare("SELECT * FROM career_reply_drafts WHERE state='sending'").all()){db.prepare("UPDATE career_reply_drafts SET state='uncertain',updated_at=? WHERE id=?").run(now(),d.id);emit("mail.reply.uncertain",d);}db.prepare("UPDATE career_reply_approvals SET state='expired' WHERE state='pending'").run();});
 let sending=false;
 function create(mailId){const m=mailById(mailId);if(!m)fail("Message introuvable.",404);requireSafeReply(m);if(!email(m.address))fail("Adresse expéditeur invalide : vérifie le message original.");const old=db.prepare("SELECT * FROM career_reply_drafts WHERE mail_id=? AND state<>'discarded'").get(mailId);if(old)return view(old);if(db.prepare("SELECT COUNT(*) AS n FROM career_reply_drafts WHERE state='draft'").get().n>=100)fail("Maximum de 100 brouillons ouverts.",429);
  const t=replyTemplate(m,activeName()),provider=m.manual?"manual":m.provider||"outlook",identity=provider==="outlook"?account():null,id=randomUUID(),at=now();
  return txn(()=>{db.prepare("INSERT INTO career_reply_drafts VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").run(id,m.id,mailHash(m),provider,identity,m.address,t.subject,t.body,1,"draft",at,at);const d=raw(id);emit("reply.draft.created",d);return view(d);});
 }
 function edit(id,b){const d=raw(id);if(d.state!=="draft"||b?.expectedRevision!==d.revision)fail("Brouillon modifié ou traité.",409);if(typeof b.subject!=="string"||!b.subject.trim()||b.subject.length>300||/[\r\n\x00-\x1f]/.test(b.subject)||typeof b.body!=="string"||!b.body.trim()||b.body.length>15000)fail("Objet ou texte invalide.");
  return txn(()=>{db.prepare("UPDATE career_reply_drafts SET subject=?,body=?,revision=revision+1,updated_at=? WHERE id=?").run(b.subject.trim(),b.body.trim(),now(),id);db.prepare("UPDATE career_reply_approvals SET state='expired' WHERE draft_id=? AND state='pending'").run(id);const next=raw(id);emit("reply.draft.updated",next,id+":"+next.revision);return view(next);});}
 function discard(id,confirm){if(confirm!==true)fail("Confirme la suppression du brouillon.");const d=raw(id);if(d.state!=="draft")fail("Brouillon non modifiable.",409);return txn(()=>{db.prepare("UPDATE career_reply_drafts SET state='discarded',updated_at=? WHERE id=?").run(now(),id);db.prepare("UPDATE career_reply_approvals SET state='expired' WHERE draft_id=? AND state='pending'").run(id);emit("reply.draft.discarded",d);return view(raw(id));});}
 function approval(id,b){const d=raw(id);if(d.state!=="draft"||b?.expectedRevision!==d.revision||!same(b.digest,digest(d)))fail("Brouillon modifié : recharge-le.",409);if(!sendable(d))fail("Envoi non autorisé depuis ce compte Outlook. Copie le texte dans la messagerie d’origine.",403);
  const aid=randomUUID(),expiresAt=new Date(clock()+5*60000).toISOString();return txn(()=>{db.prepare("UPDATE career_reply_approvals SET state='expired' WHERE draft_id=? AND state='pending'").run(id);db.prepare("INSERT INTO career_reply_approvals VALUES(?,?,?,?,?)").run(aid,id,digest(d),expiresAt,"pending");return {approvalId:aid,expiresAt,draft:view(d)};});}
 async function execute(id,b){
  if(b?.confirm!==true)fail("Confirmation explicite requise.");if(sending)fail("Un envoi est déjà en cours.",409);
  const d=raw(id),a=typeof b.approvalId==="string"?db.prepare("SELECT * FROM career_reply_approvals WHERE id=? AND draft_id=?").get(b.approvalId,id):null;
  if(d.state!=="draft"||!a||a.state!=="pending"||Date.parse(a.expires_at)<=clock()||!same(a.digest,digest(d))||!same(b.digest,a.digest))fail("Autorisation absente, expirée, modifiée ou déjà utilisée.",409);
  if(!sendable(d))fail("Compte, permission ou message source modifié.",403);
  sending=true;
  try{
   txn(()=>{db.prepare("UPDATE career_reply_approvals SET state='consumed' WHERE id=?").run(a.id);db.prepare("UPDATE career_reply_drafts SET state='sending',updated_at=? WHERE id=?").run(now(),id);});
   try{await send({to:d.to_address,subject:d.subject,body:d.body,accountRef:d.account_ref});
    txn(()=>{db.prepare("UPDATE career_reply_drafts SET state='accepted',updated_at=? WHERE id=?").run(now(),id);emit("mail.reply.sent",d);});return view(raw(id));
   }catch{txn(()=>{db.prepare("UPDATE career_reply_drafts SET state='uncertain',updated_at=? WHERE id=?").run(now(),id);emit("mail.reply.uncertain",d);});return view(raw(id));}
  }finally{sending=false;}
 }
 function list(){return db.prepare("SELECT * FROM career_reply_drafts WHERE state<>'discarded' ORDER BY updated_at DESC LIMIT 100").all().map(view);}
 return {create,edit,discard,approval,execute,list,detail:id=>view(raw(id)),busy:()=>sending,backup:()=>db.prepare("SELECT id,mail_id,provider,to_address,subject,body,revision,state,created_at,updated_at FROM career_reply_drafts").all()};
}
