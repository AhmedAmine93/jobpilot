import {outgoing} from "./agent-runtime.mjs";
import {atomically} from "./audit.mjs";
import {isRefusal,quotaReached} from "./deferral.mjs";
import {providerPauses} from "./provider-pauses.mjs";
import {secureMail,secureStoredMail} from "./mail-security.mjs";
import {classifyMail} from "../public/core.mjs";
import {randomUUID,randomBytes,createHash,timingSafeEqual} from "node:crypto";
import {gmailMail,IMAP_HOSTS} from "./mail-providers.mjs";
const fail=(s,status=400)=>{throw Object.assign(Error(s),{status});};
const clip=(v,n)=>String(v??"").trim().slice(0,n);
const digest=v=>createHash("sha256").update(Buffer.isBuffer(v)?v:String(v)).digest("hex");
const email=v=>typeof v==="string"&&v.length<=250&&/^[^\s@<>(),;:]+@[^\s@<>(),;:]+\.[^\s@<>(),;:]+$/.test(v);
const equal=(a,b)=>typeof a==="string"&&typeof b==="string"&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const GMAIL="https://gmail.googleapis.com/gmail/v1/users/me",GRAPH="https://graph.microsoft.com/v1.0";
const gs=["https://www.googleapis.com/auth/gmail.readonly","https://www.googleapis.com/auth/gmail.send"];
const ms=["openid","profile","offline_access","https://graph.microsoft.com/User.Read","https://graph.microsoft.com/Mail.Read","https://graph.microsoft.com/Mail.Send"];
const SMTP_HOSTS={yahoo:"smtp.mail.yahoo.com",icloud:"smtp.mail.me.com",orange:"smtp.orange.fr",free:"smtp.free.fr",laposte:"smtp.laposte.net",gmx:"mail.gmx.com",fastmail:"smtp.fastmail.com",zoho:"smtp.zoho.com"};
function parseConfig(b){
 if(!["gmail","outlook","imap"].includes(b.provider)||typeof b.label!=="string"||!b.label.trim()||b.label.length>100)fail("Fournisseur ou libellé invalide.");
 const send=b.send===true,base={provider:b.provider,label:b.label.trim(),send,auto:b.auto===true};
 if(b.provider==="gmail"){if(!/^[a-zA-Z0-9_.-]+\.apps\.googleusercontent\.com$/.test(b.clientId||"")||!b.clientSecret||typeof b.clientSecret!=="string"||b.clientSecret.length>500)fail("Identifiants OAuth Google requis.");return {...base,clientId:b.clientId,clientSecret:b.clientSecret};}
 if(b.provider==="outlook"){if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(b.clientId||""))fail("ID d'application Microsoft invalide.");return {...base,clientId:b.clientId,tenant:b.tenant==="common"?"common":"consumers"};}
 if(!Object.hasOwn(IMAP_HOSTS,b.host)||!email(b.user)||typeof b.password!=="string"||!b.password||b.password.length>500)fail("Fournisseur IMAP, adresse et mot de passe d’application requis.");
 return {...base,host:b.host,user:b.user,password:b.password,port:b.smtpPort===587?587:465};
}
function allowedGraph(url){
 const u=new URL(url,GRAPH);if(u.origin!=="https://graph.microsoft.com"||!u.pathname.startsWith("/v1.0/me/")&&u.pathname!=="/v1.0/me")fail("Lien Graph hors périmètre.",403);return u.href;
}
async function requestJson(url,init={},fetcher=fetch){
 let r;try{r=await fetcher(url,{...init,signal:AbortSignal.timeout(25000),redirect:"error"});}catch{fail("Connexion fournisseur indisponible.",502);}
 if(r.status===429)throw quotaReached("Fournisseur : HTTP 429.",r.headers.get("Retry-After"));
 if(!r.ok)throw Object.assign(Error("Fournisseur : HTTP "+r.status),{status:[401,403,404,410].includes(r.status)?r.status:502,http:r.status});
 if(r.status===204||r.status===202)return {};
 try{const chunks=[];let size=0;for await(const chunk of r.body){size+=chunk.byteLength;if(size>8_000_000){await r.body.cancel().catch(()=>{});fail("Réponse fournisseur trop volumineuse.",502);}chunks.push(Buffer.from(chunk));}return JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch(e){if(e.status)throw e;fail("Réponse fournisseur invalide.",502);}
}
function mailShape(a,row){
 if(a.provider==="gmail"){const m=gmailMail(row,a.identity);return {...m,id:a.id+":"+row.id,externalId:row.id,accountId:a.id};}
 const addr=row.from?.emailAddress||{};return {id:a.id+":"+row.id,externalId:row.id,accountId:a.id,provider:"outlook",threadId:clip(row.conversationId,250),internetMessageId:clip(row.internetMessageId,300),subject:clip(row.subject,500),sender:clip(addr.name,200),address:clip(addr.address,250),received:clip(row.receivedDateTime,40),preview:clip(row.bodyPreview,10000),isRead:row.isRead===true};
}
const b64=v=>Buffer.from(v).toString("base64").match(/.{1,76}/g)?.join("\r\n")||"";
function mimeMessage(payload,from,attachment){
 const subject="=?UTF-8?B?"+Buffer.from(payload.subject).toString("base64")+"?=",head=["From: "+from,"To: "+payload.to,"Subject: "+subject,"MIME-Version: 1.0"];
 if(!attachment)return Buffer.from([...head,"Content-Type: text/plain; charset=UTF-8","Content-Transfer-Encoding: base64","",b64(payload.body)].join("\r\n")).toString("base64url");
 const boundary="jp-"+randomBytes(20).toString("hex");
 return Buffer.from([...head,'Content-Type: multipart/mixed; boundary="'+boundary+'"',"","--"+boundary,"Content-Type: text/plain; charset=UTF-8","Content-Transfer-Encoding: base64","",b64(payload.body),"--"+boundary,'Content-Type: application/pdf; name="CV.pdf"','Content-Disposition: attachment; filename="CV.pdf"',"Content-Transfer-Encoding: base64","",b64(attachment),"--"+boundary+"--",""].join("\r\n")).toString("base64url");
}
export function mailAccountRepository(db,{seal,unseal,profiles,origin,attachment,activity,fetcher=fetch,mailer=async()=>(await import("nodemailer")).default,disabled=false,assertAllowed=()=>{},clock=()=>Date.now()}){
 db.exec(`CREATE TABLE IF NOT EXISTS mailbox_accounts(id TEXT PRIMARY KEY,profile_id TEXT NOT NULL,provider TEXT NOT NULL,label TEXT NOT NULL,revision INTEGER NOT NULL,encrypted TEXT NOT NULL,identity TEXT NOT NULL DEFAULT '',token TEXT,cursor TEXT,last_sync TEXT);
 CREATE INDEX IF NOT EXISTS mailbox_account_profile ON mailbox_accounts(profile_id);
 CREATE TABLE IF NOT EXISTS mailbox_messages(id TEXT PRIMARY KEY,account_id TEXT NOT NULL,received TEXT NOT NULL,payload TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS mailbox_messages_account ON mailbox_messages(account_id,received);
 CREATE TABLE IF NOT EXISTS mailbox_send_intents(id TEXT PRIMARY KEY,account_id TEXT NOT NULL,profile_id TEXT NOT NULL,profile_version INTEGER NOT NULL,account_revision INTEGER NOT NULL,digest TEXT NOT NULL UNIQUE,payload TEXT NOT NULL,expires INTEGER NOT NULL,state TEXT NOT NULL,created TEXT NOT NULL,updated TEXT NOT NULL,reference TEXT);`);
 // Arrêt en plein envoi : état incertain et trace d'audit, dans la même transaction, sans aucun réessai.
 atomically(db,()=>{for(const r of db.prepare("SELECT id,profile_id FROM mailbox_send_intents WHERE state='sending'").all()){db.prepare("UPDATE mailbox_send_intents SET state='uncertain' WHERE id=?").run(r.id);activity?.emit("mail.reply.uncertain",{profileId:r.profile_id,actor:"connector",entityKind:"send",entityId:r.id,dedup:r.id});}});
 const pending=new Map(),busy=new Set(),holds=providerPauses(db,{clock}),holdKey=id=>"mail:"+id;
 const now=()=>new Date(clock()).toISOString(),redirect=origin+"/oauth/accounts/callback";
 const requireLive=()=>{if(disabled)fail("Connecteurs externes désactivés dans la démonstration.",403);assertAllowed();};
 const find=(id,profile)=>{const a=db.prepare("SELECT * FROM mailbox_accounts WHERE id=? AND profile_id=?").get(id,profile);if(!a)fail("Compte inconnu dans ce profil.",404);return a;};
 const secret=a=>unseal(a.encrypted),tokens=a=>unseal(a.token),view=a=>({id:a.id,profileId:a.profile_id,provider:a.provider,label:a.label,revision:a.revision,identity:a.identity,connected:a.provider==="imap"||!!a.token,send:secret(a).send,auto:secret(a).auto===true,lastSync:a.last_sync,refused:refusal(a.id),redirect:a.provider==="imap"?null:redirect});
 // Accès refusé : la lecture automatique s'arrête, sinon le fournisseur finit par bloquer le compte.
 const refusal=id=>{const h=holds.detail(holdKey(id));return h?.kind==="access"?"Accès refusé par la messagerie : lecture automatique arrêtée. Reconnecte le compte ou lis-le à la main.":null;};
 const list=profile=>db.prepare("SELECT * FROM mailbox_accounts WHERE profile_id=? ORDER BY label,id").all(profile).map(view);
 const idle=a=>{if(busy.has(a.id))fail("Opération du compte en cours.",409);};
 const clear=a=>{db.exec("SAVEPOINT account_clear");try{db.prepare("DELETE FROM mailbox_messages WHERE account_id=?").run(a.id);db.prepare("UPDATE mailbox_accounts SET cursor=NULL,last_sync=NULL WHERE id=?").run(a.id);db.prepare("UPDATE mailbox_send_intents SET state='cancelled',updated=? WHERE account_id=? AND state='pending'").run(now(),a.id);db.exec("RELEASE account_clear");}catch(e){db.exec("ROLLBACK TO account_clear; RELEASE account_clear");throw e;}};
 function create(profile,b){
  requireLive();profiles.requireProfile(profile);if(b.confirm!==true)fail("Confirme la connexion séparée du compte.");if(list(profile).length>=12)fail("Limite de douze comptes par profil.",409);
  const c=parseConfig(b),id=randomUUID();db.prepare("INSERT INTO mailbox_accounts(id,profile_id,provider,label,revision,encrypted,identity) VALUES(?,?,?,?,?,?,?)").run(id,profile,c.provider,c.label,1,seal(c),c.provider==="imap"?c.user:"");return view(find(id,profile));
 }
 function remove(profile,id,b){requireLive();const a=find(id,profile);idle(a);if(b.confirm!==true||b.expectedRevision!==a.revision)fail("Confirme la révocation de ce compte.",409);
  clear(a);db.prepare("UPDATE mailbox_send_intents SET payload=?,reference=NULL WHERE account_id=?").run(seal({removed:true}),a.id);db.prepare("DELETE FROM mailbox_accounts WHERE id=?").run(a.id);holds.forget(holdKey(a.id));for(const [k,v] of pending)if(v.id===id)pending.delete(k);return {removed:true,notice:"Révocation locale ; révoque également l’accès dans les paramètres du fournisseur."};
 }
 const tokenEndpoint=c=>c.provider==="gmail"?"https://oauth2.googleapis.com/token":"https://login.microsoftonline.com/"+c.tenant+"/oauth2/v2.0/token";
 const scope=c=>(c.provider==="gmail"?gs.slice(0,c.send?2:1):ms.slice(0,c.send?ms.length:ms.length-1)).join(" ");
 function connect(profile,id,b){
  requireLive();const a=find(id,profile),c=secret(a);idle(a);if(a.provider==="imap"||b.confirm!==true)fail("Confirmation OAuth requise.");
  for(const [k,v] of pending)if(v.expires<=clock()||v.id===a.id)pending.delete(k);
  if(pending.size>=20)fail("Trop de demandes OAuth.",429);
  const state=randomBytes(32).toString("base64url"),verifier=randomBytes(48).toString("base64url");
  pending.set(state,{id:a.id,profile,revision:a.revision,verifier,expires:clock()+600000});
  const q=new URLSearchParams({client_id:c.clientId,redirect_uri:redirect,response_type:"code",scope:scope(c),state,code_challenge:digestBase(verifier),code_challenge_method:"S256",prompt:"select_account"});
  if(c.provider==="gmail"){q.set("access_type","offline");q.set("prompt","consent select_account");}
  return {url:(c.provider==="gmail"?"https://accounts.google.com/o/oauth2/v2/auth":"https://login.microsoftonline.com/"+c.tenant+"/oauth2/v2.0/authorize")+"?"+q};
 }
 const exchange=(c,params)=>requestJson(tokenEndpoint(c),{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({...params,client_id:c.clientId,...(c.provider==="gmail"?{client_secret:c.clientSecret}:{})})},fetcher);
 function tokenData(d,prior={}){if(!d.access_token)fail("Jeton non fourni.",401);return {access:d.access_token,refresh:d.refresh_token||prior.refresh,scope:d.scope||prior.scope||"",expires:clock()+Math.min(86400,Number(d.expires_in)||3600)*1000};}
 const authorized=(a,t,url,init={})=>requestJson(a.provider==="gmail"?url:allowedGraph(url),{...init,headers:{Authorization:"Bearer "+t,...(a.provider==="outlook"?{Prefer:'IdType="ImmutableId"'}:{}),...init.headers}},fetcher);
 async function callback(q){
  requireLive();const state=q.get("state"),p=pending.get(state);pending.delete(state);if(!p||p.expires<=clock()||!q.get("code")||q.get("error"))fail("Autorisation expirée ou refusée.",401);
  const a=find(p.id,p.profile),c=secret(a);idle(a);if(p.revision!==a.revision)fail("Compte modifié.",409);busy.add(a.id);
  try{const t=tokenData(await exchange(c,{grant_type:"authorization_code",code:q.get("code"),redirect_uri:redirect,code_verifier:p.verifier}));if(!t.refresh)fail("Réautorisation requise : jeton de rafraîchissement absent.",401);
   const pinfo=await authorized(a,t.access,a.provider==="gmail"?GMAIL+"/profile":GRAPH+"/me?$select=id,mail,userPrincipalName");
   const identity=a.provider==="gmail"?pinfo.emailAddress:pinfo.mail||pinfo.userPrincipalName;if(!email(identity))fail("Identité du compte non confirmée.",502);
   if(a.identity&&a.identity!==identity)clear(a);
   db.prepare("UPDATE mailbox_accounts SET identity=?,token=?,revision=revision+1,cursor=NULL WHERE id=?").run(identity,seal(t),a.id);holds.forget(holdKey(a.id));db.prepare("UPDATE mailbox_send_intents SET state='cancelled',updated=? WHERE account_id=? AND state='pending'").run(now(),a.id);return view(find(a.id,p.profile));
  }finally{busy.delete(a.id);}
 }
 async function access(a,force=false){let t=tokens(a);if(!t?.refresh)fail("Connecte le compte OAuth.",401);if(force||t.expires<clock()+60000){t=tokenData(await exchange(secret(a),{grant_type:"refresh_token",refresh_token:t.refresh}).catch(e=>{if(e.http===400)fail("Autorisation retirée : reconnecte ce compte.",401);throw e;}),t);db.prepare("UPDATE mailbox_accounts SET token=? WHERE id=?").run(seal(t),a.id);}return t;}
 function persist(a,rows,cursor){db.exec("SAVEPOINT mailbox_sync");try{
  for(const row of rows){
   const existing=db.prepare("SELECT payload FROM mailbox_messages WHERE id=? AND account_id=?").get(row.id,a.id),prior=existing?unseal(existing.payload):null;const m=secureMail({...row,security:prior?.security});const exists=!!existing;
   db.prepare("INSERT INTO mailbox_messages VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET received=excluded.received,payload=excluded.payload").run(m.id,a.id,m.received||"",seal(m));
   if(m.security.state==="quarantine"&&prior?.security?.state!=="quarantine")activity?.emit("mail.security.quarantined",{profileId:a.profile_id,actor:"mail",entityKind:"mail",entityId:m.id,dedup:m.id});
   else if(!exists&&m.category&&m.category!=="Autre"&&m.category!=="Alerte d’offres"){const c=m.category.toLowerCase(),type=c.includes("entretien")?"interview.detected":c.includes("refus")?"application.rejection.received":c==="offre reçue"||c.includes("proposition")?"application.offer.received":"mail.recruiter.received";activity?.emit(type,{profileId:a.profile_id,actor:"mail",entityKind:"mail",entityId:m.id,dedup:m.id});}
  }
  db.prepare("UPDATE mailbox_accounts SET cursor=?,last_sync=? WHERE id=?").run(seal(cursor),now(),a.id);activity?.emit("mail.sync.completed",{profileId:a.profile_id,actor:"connector"});db.exec("RELEASE mailbox_sync");
 }catch(e){db.exec("ROLLBACK TO mailbox_sync; RELEASE mailbox_sync");throw e;}}
 async function readGmail(a,t,cursor){
  const read=url=>authorized(a,t,GMAIL+url),p=cursor||{initial:true};
  let rows=[],next;
  if(p.initial){
   const baseline=p.baseline||(await read("/profile")).historyId;if(!baseline)fail("Curseur Gmail absent.",502);
   const q=new URLSearchParams({labelIds:"INBOX",maxResults:"50",...(p.page?{pageToken:p.page}:{})}),d=await read("/messages?"+q);
   rows=(d.messages||[]).map(x=>x.id);next=d.nextPageToken?{initial:true,page:d.nextPageToken,baseline}:{history:baseline};
  }else{
   const q=new URLSearchParams({startHistoryId:p.history,historyTypes:"messageAdded",labelId:"INBOX",maxResults:"50",...(p.page?{pageToken:p.page}:{})}),d=await read("/history?"+q);
   rows=(d.history||[]).flatMap(h=>(h.messagesAdded||[]).map(x=>x.message?.id));
   next=d.nextPageToken?{history:p.history,page:d.nextPageToken}:{history:d.historyId||p.history};
  }
  const ids=[...new Set(rows)].filter(x=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,150}$/.test(x));if(ids.length>500)fail("Page historique trop grande ; utiliser une reprise manuelle.",429);
  const messages=[];for(let i=0;i<ids.length;i+=5){const batch=await Promise.all(ids.slice(i,i+5).map(id=>read("/messages/"+encodeURIComponent(id)+"?format=metadata").catch(e=>{if(e.status===404)return null;throw e;})));messages.push(...batch.filter(Boolean).map(r=>mailShape(a,r)));}
  return {messages,cursor:next,hasMore:!!next.page};
 }
 async function readOutlook(a,t,cursor){
  const select="id,conversationId,internetMessageId,subject,from,receivedDateTime,bodyPreview,isRead";
  const first=GRAPH+"/me/mailFolders/inbox/messages/delta?"+new URLSearchParams({"$select":select});
  const d=await authorized(a,t,cursor?.next||cursor?.delta||first,{headers:{Prefer:'IdType="ImmutableId", odata.maxpagesize=50'}});
  if(!Array.isArray(d.value)||d.value.length>500)fail("Page Graph invalide.",502);
  const n=d["@odata.nextLink"],delta=d["@odata.deltaLink"];if(!n&&!delta)fail("Curseur Graph non fourni.",502);
  return {messages:d.value.filter(r=>r.id&&!r["@removed"]).map(r=>mailShape(a,r)),cursor:n?{next:allowedGraph(n)}:{delta:allowedGraph(delta)},hasMore:!!n};
 }
 async function readImap(a,cursor){
  const c=secret(a);let ImapFlow;try{({ImapFlow}=await import("imapflow"));}catch{fail("Module optionnel imapflow absent.",503);}
  const pass=outgoing("Messagerie IMAP");
  const client=new ImapFlow({host:IMAP_HOSTS[c.host],port:993,secure:true,auth:{user:c.user,pass:c.password},logger:false,connectionTimeout:15000,greetingTimeout:15000,socketTimeout:30000,tls:{rejectUnauthorized:true}});client.on("error",()=>{});
  pass.signal.addEventListener("abort",()=>client.close?.(),{once:true});
  try{await client.connect();const lock=await client.getMailboxLock("INBOX",{readOnly:true});try{
   const validity=String(client.mailbox.uidValidity),nextUid=Number(client.mailbox.uidNext)||1,start=cursor?.validity===validity?cursor.uid+1:Math.max(1,nextUid-50),messages=[];let last=start-1;
   if(start>=nextUid)return {messages,cursor:{validity,uid:last},hasMore:false};
   // Bound each UID window, even when the mailbox is large. Never delete or mark read.
   const end=Math.min(nextUid-1,start+99);
   for await(const row of client.fetch(start+":"+end,{uid:true,envelope:true,flags:true,internalDate:true},{uid:true})){
    if(!Number.isSafeInteger(row.uid)||row.uid<start||row.uid>end)continue;
    const env=row.envelope||{},from=env.from?.[0]||{};messages.push({id:a.id+":"+validity+":"+row.uid,accountId:a.id,provider:"imap",externalId:String(row.uid),subject:clip(env.subject,500),address:clip(from.address,250),sender:clip(from.name,250),internetMessageId:clip(env.messageId,300),received:row.internalDate instanceof Date?row.internalDate.toISOString():"",preview:"",isRead:row.flags?.has("\\Seen")===true});last=Math.max(last,row.uid);
   }
   return {messages,cursor:{validity,uid:end},hasMore:end<nextUid-1};
  }finally{lock.release();}}catch(e){if(e.status)throw e;if(pass.signal.aborted)throw pass.signal.reason;if(e.authenticationFailed)fail("Identifiants refusés par la messagerie.",401);fail("Connexion ou lecture IMAP impossible.",502);}finally{pass.done();try{await client.logout();}catch{client.close?.();}}
 }
 async function sync(profile,id,b){requireLive();const a=find(id,profile);idle(a);if(b.confirm!==true)fail("Confirme la lecture du compte.");busy.add(a.id);
  try{const cursor=unseal(a.cursor);let r;if(a.provider==="imap")r=await readImap(a,cursor);else{
    let t=await access(a);const run=from=>a.provider==="gmail"?readGmail(a,t.access,from):readOutlook(a,t.access,from);
    // Après une longue absence, le fournisseur a oublié le point de reprise (Gmail 404, Outlook 410) : on relit du début.
    // Les messages gardent leur identifiant, donc aucun doublon et aucune annonce répétée.
    const read=()=>run(cursor).catch(e=>{if(!cursor||![404,410].includes(e.status))throw e;return run(null);});
    try{r=await read();}catch(e){if(e.status!==401)throw e;t=await access(a,true);r=await read();}
   }
   persist(a,r.messages,r.cursor);holds.forget(holdKey(a.id));return {count:r.messages.length,hasMore:r.hasMore};
  }finally{busy.delete(a.id);}
 }
 const autoCooldown=new Map();let autoBusy=false;
 async function autoSync(){if(disabled||autoBusy)return;autoBusy=true;try{
  const a=db.prepare("SELECT * FROM mailbox_accounts ORDER BY COALESCE(last_sync,'') LIMIT 100").all().find(x=>secret(x).auto===true&&(x.provider==="imap"||x.token)&&!busy.has(x.id)&&!holds.has(holdKey(x.id))&&Math.max(Date.parse(x.last_sync)||0,autoCooldown.get(x.id)||0)+300000<=clock());
  if(a){if(autoCooldown.size>1000)autoCooldown.clear();autoCooldown.set(a.id,clock());try{await sync(a.profile_id,a.id,{confirm:true});}catch(e){if(isRefusal(e))holds.refuse(holdKey(a.id),e.message);else if(e.status===429&&Number.isFinite(e.retryAt))holds.set(holdKey(a.id),e.retryAt,{reason:e.message,doubtful:!!e.doubtful});activity?.emit("mail.account.sync.failed",{profileId:a.profile_id,actor:"connector"});}}
 }finally{autoBusy=false;}}
 function configureAuto(profile,id,b){requireLive();const a=find(id,profile);idle(a);if(b.confirm!==true||typeof b.auto!=="boolean"||b.expectedRevision!==a.revision)fail("Confirme la synchronisation automatique et la révision actuelle.",409);const c=secret(a);db.prepare("UPDATE mailbox_accounts SET encrypted=?,revision=revision+1 WHERE id=?").run(seal({...c,auto:b.auto}),a.id);return view(find(id,profile));}
 function resetCursor(profile,id,b){const a=find(id,profile);idle(a);if(b.confirm!==true)fail("Confirme le nouveau parcours de lecture.");db.prepare("UPDATE mailbox_accounts SET cursor=NULL WHERE id=?").run(a.id);return {ok:true};}
 function messages(profile,id,before=null){const a=find(id,profile);return db.prepare("SELECT payload FROM mailbox_messages WHERE account_id=? AND received<=? ORDER BY received DESC,id DESC LIMIT 100").all(a.id,before||"9999").map(r=>secureStoredMail(unseal(r.payload)));}
 const intents=(profile,id)=>{find(id,profile);return db.prepare("SELECT id,state,expires,created,updated FROM mailbox_send_intents WHERE account_id=? ORDER BY created DESC LIMIT 30").all(id);};
 function prepare(profile,id,b){
  requireLive();const a=find(id,profile),c=secret(a),p=profiles.requireProfile(profile);idle(a);
  if(!c.send||!a.identity||a.provider!=="imap"&&!a.token||b.confirm!==true||b.expectedVersion!==p.version)fail("Autorisation d’envoi distincte et profil actuel requis.",403);
  if(!email(b.to)||typeof b.subject!=="string"||!b.subject.trim()||b.subject.length>150||/[\r\n]/.test(b.subject)||typeof b.body!=="string"||!b.body.trim()||b.body.length>12000)fail("Destinataire unique, objet et message valides requis.");
  const versionId=b.versionId||null,file=versionId?attachment(profile,versionId):null;
  const payload={to:b.to,subject:b.subject,body:b.body,versionId,attachmentHash:file?digest(file):null,identity:a.identity};
  const fingerprint=digest(JSON.stringify([id,profile,p.version,a.revision,payload]));
  if(db.prepare("SELECT id FROM mailbox_send_intents WHERE digest=?").get(fingerprint))fail("Ce message a déjà été préparé. Vérifie le journal avant toute nouvelle action.",409);
  const intent=randomUUID(),expires=clock()+5*60000;db.prepare("INSERT INTO mailbox_send_intents(id,account_id,profile_id,profile_version,account_revision,digest,payload,expires,state,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?)").run(intent,a.id,profile,p.version,a.revision,fingerprint,seal(payload),expires,"pending",now(),now());return {id:intent,digest:fingerprint,payload,expires};
 }
 async function execute(profile,id,intentId,b){
  requireLive();const a=find(id,profile),c=secret(a);idle(a);const r=db.prepare("SELECT * FROM mailbox_send_intents WHERE id=? AND account_id=? AND profile_id=?").get(intentId,id,profile);
  if(!r||r.state!=="pending"||r.expires<=clock()||b.confirm!==true||!equal(b.digest,r.digest)||r.profile_version!==profiles.requireProfile(profile).version||r.account_revision!==a.revision||!c.send)fail("Approbation périmée ou non valide.",409);
  const used=db.prepare("SELECT COUNT(*) AS n FROM mailbox_send_intents WHERE account_id=? AND created>=? AND state IN ('sending','accepted','uncertain')").get(id,new Date(clock()-86400000).toISOString()).n;if(used>=10)fail("Limite de dix envois sur 24 heures.",429);
  const p=unseal(r.payload),file=p.versionId?attachment(profile,p.versionId):null;if(p.identity!==a.identity||(file?digest(file):null)!==p.attachmentHash)fail("Identité ou pièce jointe modifiée.",409);
  busy.add(a.id);
  try{
   let t=null;if(a.provider!=="imap"){t=await access(a);const required=a.provider==="gmail"?gs[1]:"Mail.Send";if(!String(t.scope).split(/\s+/).some(s=>s===required||s.endsWith("/"+required)))fail("Permission d’envoi non accordée.",403);}
   let transport=null;if(a.provider==="imap"){let nodemailer;try{nodemailer=await mailer();}catch{fail("Module optionnel nodemailer absent.",503);}transport=nodemailer.createTransport({host:SMTP_HOSTS[c.host],port:c.port,secure:c.port===465,requireTLS:c.port===587,auth:{user:c.user,pass:c.password},tls:{rejectUnauthorized:true},connectionTimeout:15000,greetingTimeout:15000,socketTimeout:30000,disableFileAccess:true,disableUrlAccess:true});}
   outgoing("Messagerie",{sending:true}).done(); // arrêt d'urgence relu avant de quitter l'état « en attente »
   if(!db.prepare("UPDATE mailbox_send_intents SET state='sending',updated=? WHERE id=? AND state='pending'").run(now(),r.id).changes)fail("Déjà traité.",409);
   try{let reference="";
    if(a.provider==="gmail"){const response=await authorized(a,t.access,GMAIL+"/messages/send",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({raw:mimeMessage(p,a.identity,file)})});reference=clip(response.id,200);}
    else if(a.provider==="outlook"){const message={subject:p.subject,body:{contentType:"Text",content:p.body},toRecipients:[{emailAddress:{address:p.to}}],...(file?{attachments:[{"@odata.type":"#microsoft.graph.fileAttachment",name:"CV.pdf",contentType:"application/pdf",contentBytes:file.toString("base64")}]}:{})};await authorized(a,t.access,GRAPH+"/me/sendMail",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message,saveToSentItems:true})});}
    else {const pass=outgoing("Messagerie IMAP",{sending:true});const response=await transport.sendMail({from:a.identity,to:p.to,subject:p.subject,text:p.body,...(file?{attachments:[{filename:"CV.pdf",content:file,contentType:"application/pdf"}]}:{})}).finally(pass.done);if(!response.accepted?.length)fail("Le serveur n’a pas confirmé le destinataire.",502);reference=clip(response.messageId,200);}
    atomically(db,()=>{db.prepare("UPDATE mailbox_send_intents SET state='accepted',updated=?,reference=? WHERE id=?").run(now(),reference,r.id);activity?.emit("mail.account.accepted",{profileId:profile,actor:"connector",entityKind:"send",entityId:r.id,dedup:r.id});});return {state:"accepted",notice:"Accepté par le fournisseur, livraison non garantie."};
   }catch{atomically(db,()=>{db.prepare("UPDATE mailbox_send_intents SET state='uncertain',updated=? WHERE id=?").run(now(),r.id);activity?.emit("mail.reply.uncertain",{profileId:profile,actor:"connector",entityKind:"send",entityId:r.id,dedup:r.id});});return {state:"uncertain",notice:"Ne pas réessayer automatiquement ; vérifier les éléments envoyés."};}finally{transport?.close?.();}
  }finally{busy.delete(a.id);}
 }
 function attachmentList(profile,id,messageId){const a=find(id,profile);const row=db.prepare("SELECT payload FROM mailbox_messages WHERE account_id=? AND id=?").get(id,messageId);if(!row)fail("Message hors compte.",404);return {a,m:unseal(row.payload)};}
 async function files(profile,id,messageId){requireLive();const {a,m}=attachmentList(profile,id,messageId);idle(a);if(a.provider==="imap")return {available:false,files:[]};busy.add(a.id);try{const t=await access(a);
  if(a.provider==="outlook"){const d=await authorized(a,t.access,GRAPH+"/me/messages/"+encodeURIComponent(m.externalId)+"/attachments?$select=id,name,contentType,size,isInline&$top=30");return {available:true,files:(d.value||[]).filter(f=>!f.isInline).slice(0,30).map(f=>({id:f.id,name:clip(f.name,120),type:clip(f.contentType,100),size:f.size}))};}
  const d=await authorized(a,t.access,GMAIL+"/messages/"+encodeURIComponent(m.externalId)+"?format=full"),out=[];function visit(p,depth=0){if(!p||depth>10||out.length>=30)return;if(p.filename&&p.body?.attachmentId)out.push({id:p.body.attachmentId,name:clip(p.filename,120),type:clip(p.mimeType,100),size:p.body.size});for(const part of (p.parts||[]).slice(0,30))visit(part,depth+1);}visit(d.payload);return {available:true,files:out};
 }finally{busy.delete(a.id);}}
 async function download(profile,id,b){
  if(b.confirm!==true||typeof b.attachmentId!=="string"||b.attachmentId.length>500)fail("Confirme la pièce sélectionnée.");
  const listed=await files(profile,id,b.messageId),entry=listed.files.find(f=>f.id===b.attachmentId);
  if(!entry||!Number.isFinite(entry.size)||entry.size<0||entry.size>2_000_000)fail("Pièce absente ou supérieure à 2 Mo.",413);
  const {a,m}=attachmentList(profile,id,b.messageId);idle(a);busy.add(a.id);
  try{const t=await access(a),base=a.provider==="gmail"?GMAIL+"/messages/"+encodeURIComponent(m.externalId)+"/attachments/":GRAPH+"/me/messages/"+encodeURIComponent(m.externalId)+"/attachments/";
   const row=await authorized(a,t.access,base+encodeURIComponent(entry.id)),raw=a.provider==="gmail"?row.data:row.contentBytes;
   if(typeof raw!=="string"||raw.length>2_700_000||!/^[A-Za-z0-9+/_=-]*$/.test(raw))fail("Pièce non prise en charge.",502);
   const bytes=Buffer.from(raw,a.provider==="gmail"?"base64url":"base64");if(bytes.length>2_000_000)fail("Pièce trop volumineuse.",413);
   return {name:entry.name,base64:bytes.toString("base64"),size:bytes.length,type:"application/octet-stream"};
  }finally{busy.delete(a.id);}
 }
 return {list,create,connect,callback,sync,autoSync,configureAuto,resetCursor,messages,remove,prepare,execute,intents,files,download};
}
function digestBase(v){return createHash("sha256").update(v).digest("base64url");}
