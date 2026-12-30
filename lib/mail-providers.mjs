import {outgoing} from "./agent-runtime.mjs";
import {quotaReached} from "./deferral.mjs";
import {inspectMailBody,secureMail} from "./mail-security.mjs";
import {googleBusy,calendarRange} from "./calendar.mjs";
import {randomBytes,createHash} from "node:crypto";
const BASE="https://gmail.googleapis.com/gmail/v1/users/me";
const SCOPE="https://www.googleapis.com/auth/gmail.readonly";
const CALENDAR_SCOPE="https://www.googleapis.com/auth/calendar.freebusy";
const fail=(msg,status=400)=>{throw Object.assign(Error(msg),{status});};
const clip=(v,n)=>String(v??"").slice(0,n);
const digest=v=>createHash("sha256").update(String(v)).digest("hex").slice(0,24);
async function gmailJson(fetcher,url,init){
 let r;try{r=await fetcher(url,{...init,signal:AbortSignal.timeout(20000),redirect:"error"});}catch{fail("Google : connexion indisponible.",502);}
 if(r.status===429)throw quotaReached("Google : HTTP 429.",r.headers?.get?.("Retry-After"));
 if(!r.ok)throw Object.assign(Error("Google : HTTP "+r.status),{status:[401,403].includes(r.status)?r.status:502,http:r.status});
 try{return await r.json();}catch{fail("Google : réponse invalide.",502);}
}
export function gmailMail(row,account){
 const headers=new Map((row.payload?.headers||[]).map(h=>[String(h.name).toLowerCase(),h.value]));
 const from=clip(headers.get("from"),500),address=from.match(/<([^<>]+)>/)?.[1]||from;
 const time=Number(row.internalDate);
 return {id:"gmail-"+digest(account)+":"+row.id,provider:"gmail",providerId:row.id,threadId:clip(row.threadId,250),internetMessageId:clip(headers.get("message-id"),300),subject:clip(headers.get("subject")||"(sans objet)",500),sender:from,address,preview:clip(row.snippet,10000),received:Number.isFinite(time)&&time>=0&&time<=8.64e15?new Date(time).toISOString():"",webLink:"",isRead:!(row.labelIds||[]).includes("UNREAD")};
}
export function gmailBody(payload){
 const texts=[],html=[];let remaining=100000,htmlPresent=false,incomplete=false,nodes=0;
 function visit(p,depth=0){
  if(!p||p.filename)return;
  if(depth>12||remaining<=0||++nodes>200){incomplete=true;return;}
  if(p.mimeType==="text/html")htmlPresent=true;
  if(p.body?.attachmentId&&["text/plain","text/html"].includes(p.mimeType))incomplete=true;
  if((p.parts||[]).length>50)incomplete=true;
  if(["text/plain","text/html"].includes(p.mimeType)&&typeof p.body?.data==="string"){
   const text=Buffer.from(p.body.data.slice(0,Math.ceil(remaining*1.4)),"base64url").toString("utf8").slice(0,remaining);remaining-=text.length;(p.mimeType==="text/plain"?texts:html).push(text);
  }
  for(const part of (p.parts||[]).slice(0,50))visit(part,depth+1);
 }
 visit(payload);if(incomplete)return {text:"",linkText:"",security:{version:1,state:"quarantine",flags:["incomplete-mime"]}};return inspectMailBody({text:texts.join("\n"),html:html.join("\n"),htmlPresent});
}
export async function gmailInbox(request,account){
 const d=await request("/messages?"+new URLSearchParams({labelIds:"INBOX",maxResults:"50"}));
 const ids=(d.messages||[]).map(x=>x.id).filter(x=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,150}$/.test(x)).slice(0,50),messages=[];
 for(let i=0;i<ids.length;i+=5){
  const rows=await Promise.all(ids.slice(i,i+5).map(id=>request("/messages/"+encodeURIComponent(id)+"?format=metadata")));
  for(const row of rows)if(row.id)messages.push(gmailMail(row,account));
 }
 return {messages,truncated:!!d.nextPageToken};
}
export function gmailService({get,set,secrets,storeSecret,origin,persist,clear,clearCalendar=()=>{},fetcher=fetch}){
 const redirect=origin+"/oauth/gmail/callback";
 let pending=null,busy=false,refreshing=null;
 const config=()=>secrets("gmailConfig");
 const status=()=>({configured:!!config()?.clientId,clientId:config()?.clientId||"",connected:!!get("gmailToken"),auto:config()?.auto===true,calendar:config()?.calendar===true,calendarGranted:String(secrets("gmailToken")?.scope||"").split(/\s+/).includes(CALENDAR_SCOPE),account:get("gmailAccount"),lastSync:get("gmailLastSync"),error:get("gmailError",""),redirect});
 const idle=()=>{if(busy)fail("Attends la fin de la synchronisation Google.",409);};
 function configure(b){
  idle();const old=config(),id=clip(b.clientId,250).trim(),secret=clip(b.clientSecret,500).trim()||(id===old?.clientId?old?.clientSecret:null);
  if(!/^[a-zA-Z0-9_.-]+\.apps\.googleusercontent\.com$/.test(id)||!secret)fail("ID client Google et secret client requis.");
  const calendar=b.calendar===true;
  if(id!==old?.clientId||secret!==old?.clientSecret||calendar!==(old?.calendar===true)){clearCalendar();pending=null;storeSecret("gmailToken",null);set("gmailAccount",null);clear("gmail");set("gmailLastSync",null);set("gmailError","");}
  storeSecret("gmailConfig",{clientId:id,clientSecret:secret,auto:b.auto===true,calendar});return status();
 }
 function connect(){
  idle();const c=config();if(!c)fail("Configure Google avant la connexion.");
  const state=randomBytes(32).toString("base64url"),verifier=randomBytes(48).toString("base64url");pending={state,verifier,expires:Date.now()+600000};
  const q=new URLSearchParams({client_id:c.clientId,redirect_uri:redirect,response_type:"code",scope:SCOPE+(c.calendar?" "+CALENDAR_SCOPE:""),access_type:"offline",prompt:"consent select_account",state,code_challenge:createHash("sha256").update(verifier).digest("base64url"),code_challenge_method:"S256"});
  return {url:"https://accounts.google.com/o/oauth2/v2/auth?"+q};
 }
 const exchange=(params)=>gmailJson(fetcher,"https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({...params,client_id:config().clientId,client_secret:config().clientSecret})});
 const saveToken=(d,previous)=>{if(!d.access_token)fail("Jeton Google invalide.",401);storeSecret("gmailToken",{access_token:d.access_token,refresh_token:d.refresh_token||previous?.refresh_token,expires:Date.now()+Number(d.expires_in||3600)*1000,scope:typeof d.scope==="string"?d.scope:previous?.scope||""});return d.access_token;};
 const request=(access,endpoint)=>gmailJson(fetcher,BASE+endpoint,{headers:{Authorization:"Bearer "+access}});
 async function callback(q){
  idle();const p=pending;pending=null;if(!p||p.state!==q.get("state")||p.expires<Date.now()||!q.get("code")||q.get("error"))fail("Autorisation Google expirée ou refusée.",401);
  busy=true;
  try{
   const d=await exchange({grant_type:"authorization_code",code:q.get("code"),redirect_uri:redirect,code_verifier:p.verifier});
   if(!d.access_token)fail("Jeton Google invalide.",401);
   const account=await request(d.access_token,"/profile");if(!account.emailAddress)fail("Compte Google non vérifié.",502);
   // Never reuse a refresh token from a previous identity.
   if(!d.refresh_token)fail("Google n'a pas fourni de jeton de rafraîchissement. Réautorise JobPilot.",401);
   clearCalendar();if(get("gmailAccount")!==account.emailAddress)clear("gmail");
   saveToken(d);set("gmailAccount",account.emailAddress);set("gmailLastSync",null);set("gmailError","");return status();
  }finally{busy=false;}
 }
 async function access(force=false){
  const t=secrets("gmailToken");if(!t)fail("Connecte Gmail dans Paramètres.",401);if(!force&&t.expires>Date.now()+60000)return t.access_token;
  if(!t.refresh_token)fail("Reconnecte Gmail.",401);
  if(!refreshing)refreshing=exchange({grant_type:"refresh_token",refresh_token:t.refresh_token}).catch(e=>{if(e.http===400)fail("Autorisation Google retirée : reconnecte Gmail.",401);throw e;}).then(d=>saveToken(d,t)).finally(()=>{refreshing=null;});return refreshing;
 }
 async function authorized(endpoint){try{return await request(await access(),endpoint);}catch(e){if(e.status!==401)throw e;return request(await access(true),endpoint);}}
 async function sync(){
  idle();busy=true;
  try{const r=await gmailInbox(authorized,get("gmailAccount"));persist(r.messages);set("gmailLastSync",new Date().toISOString());set("gmailError","");return {count:r.messages.length,truncated:r.truncated};}
  catch(e){set("gmailError",e.message);throw e;}finally{busy=false;}
 }
 async function content(m){
  idle();if(m.provider!=="gmail"||!m.id.startsWith("gmail-"+digest(get("gmailAccount"))+":"))fail("Message Google hors compte.",403);
  busy=true;try{return gmailBody((await authorized("/messages/"+encodeURIComponent(m.providerId)+"?format=full")).payload);}finally{busy=false;}
 }
 async function freeBusy(start,end){
  idle();const window=calendarRange(start,end,14);if(!status().calendar||!status().connected||!status().calendarGranted)fail("Autorise la lecture des disponibilités Google et reconnecte le compte.",403);
  busy=true;try{
   const call=async accessToken=>gmailJson(fetcher,"https://www.googleapis.com/calendar/v3/freeBusy",{method:"POST",headers:{Authorization:"Bearer "+accessToken,"Content-Type":"application/json"},body:JSON.stringify({timeMin:window.start,timeMax:window.end,timeZone:"UTC",items:[{id:"primary"}]})});
   let data;try{data=await call(await access());}catch(e){if(e.status!==401)throw e;data=await call(await access(true));}
   return googleBusy(data,window.start,window.end);
  }finally{busy=false;}
 }
 function disconnect(){idle();clearCalendar();pending=null;storeSecret("gmailToken",null);set("gmailAccount",null);set("gmailLastSync",null);set("gmailError","");clear("gmail");return status();}
 return {status,configure,connect,callback,sync,content,freeBusy,disconnect};
}
export const IMAP_HOSTS={yahoo:"imap.mail.yahoo.com",icloud:"imap.mail.me.com",orange:"imap.orange.fr",free:"imap.free.fr",laposte:"imap.laposte.net",gmx:"imap.gmx.com",fastmail:"imap.fastmail.com",zoho:"imap.zoho.com"};
export async function imapInbox(cfg,{clientFactory,parse}={}){
 if(!Object.hasOwn(IMAP_HOSTS,cfg.provider))fail("Fournisseur IMAP non pris en charge.");
 if(!clientFactory||!parse){
  try{const {ImapFlow}=await import("imapflow"),{simpleParser}=await import("mailparser");clientFactory=opts=>new ImapFlow(opts);parse=simpleParser;}catch{fail("Module IMAP optionnel absent. Installe imapflow et mailparser (voir README).",503);}
 }
 const pass=outgoing("Messagerie IMAP");
 const client=clientFactory({host:IMAP_HOSTS[cfg.provider],port:993,secure:true,auth:{user:cfg.user,pass:cfg.password},logger:false,connectionTimeout:15000,greetingTimeout:15000,socketTimeout:30000,tls:{rejectUnauthorized:true}});
 client.on?.("error",()=>{});
 pass.signal.addEventListener("abort",()=>client.close?.(),{once:true});
 try{
  await client.connect();const lock=await client.getMailboxLock("INBOX",{readOnly:true});
  try{
   const total=client.mailbox.exists||0,messages=[];
   if(!total)return {messages,truncated:false};
   const prefix="imap-"+digest(cfg.provider+"|"+cfg.user+"|"+String(client.mailbox.uidValidity))+":";
   for await(const row of client.fetch(Math.max(1,total-49)+":*",{uid:true,envelope:true,flags:true,internalDate:true,source:{start:0,maxLength:128000}})){
    const env=row.envelope||{},from=env.from?.[0]||{};let preview="",bodySecurity=null;
    try{if(!row.source||row.source.length>=128000)throw Error("incomplete MIME");const parsed=await parse(row.source,{skipHtmlToText:true,skipTextToHtml:true});const checked=inspectMailBody({text:parsed.text||"",html:typeof parsed.html==="string"?parsed.html:"",htmlPresent:!!parsed.html});preview=clip(checked.text,10000);bodySecurity=checked.security;}catch{bodySecurity={version:1,state:"quarantine",flags:["incomplete-mime"]};}
    messages.push(secureMail({id:prefix+row.uid,provider:"imap",internetMessageId:clip(env.messageId,300),subject:clip(env.subject||"(sans objet)",500),sender:clip(from.name||from.address,250),address:clip(from.address,250),preview,received:row.internalDate instanceof Date?row.internalDate.toISOString():"",isRead:row.flags?.has("\\Seen")||false,webLink:""},{source:bodySecurity?.state==="plain"?"plain":"preview",bodySecurity}));
    if(messages.length>=50)break;
   }
   return {messages,truncated:total>50};
  }finally{lock.release();}
 }catch(e){if(e.authenticationFailed)fail("IMAP : identifiants refusés par la messagerie.",401);fail("IMAP : connexion ou lecture impossible. Vérifie le fournisseur, le mot de passe d’application et l'accès IMAP.",502);}finally{pass.done();try{await client.logout();}catch{client.close?.();}}
}
