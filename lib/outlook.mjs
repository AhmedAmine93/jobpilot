import {quotaReached,readDelay} from "./deferral.mjs";
const ROOT="https://graph.microsoft.com/v1.0";
export function graphUrl(endpoint){
 const u=new URL(endpoint.startsWith("/")?ROOT+endpoint:endpoint);
 if(u.origin!=="https://graph.microsoft.com"||!u.pathname.startsWith("/v1.0/")||u.username||u.password)throw Error("Lien de pagination Graph non autorisé.");
 return u.toString();
}
export async function graphRequest(endpoint,options={},deps={}){
 const {fetcher=fetch,token,refresh,sleep=ms=>new Promise(r=>setTimeout(r,ms))}=deps;
 const url=graphUrl(endpoint),read=!options.method||options.method==="GET";
 let access=await token(),refreshed=false,retries=0;
 while(true){
  const existing=options.headers?.Prefer;
  let r;try{r=await fetcher(url,{...options,headers:{"Content-Type":"application/json",...options.headers,Prefer:[existing,'IdType="ImmutableId"'].filter(Boolean).join(", "),Authorization:"Bearer "+access},signal:AbortSignal.timeout(30000),redirect:"error"});}catch{throw Object.assign(Error("Microsoft Graph : connexion interrompue."),{status:502});}
  if(read&&r.status===401&&refresh&&!refreshed){refreshed=true;access=await refresh();continue;}
  if(read&&[429,503,504].includes(r.status)&&retries<2){
   retries++;
   // Une à huit secondes : on attend ici. Au-delà, la synchronisation est remise à l'heure demandée.
   const header=r.headers.get("Retry-After"),wait=readDelay(header,{fallbackMs:1000,shortest:1000}).retryAt-Date.now();
   if(wait>8000)throw quotaReached("Microsoft demande une pause avant la prochaine synchronisation.",header);
   await sleep(Math.max(1000,wait));continue;
  }
  if(r.status===429)throw quotaReached("Microsoft Graph : HTTP 429.",r.headers.get("Retry-After"));
  const raw=await r.text();let data={};try{data=raw?JSON.parse(raw):{};}catch{}
  if(!r.ok)throw Object.assign(Error("Microsoft Graph : HTTP "+r.status),{status:[401,403].includes(r.status)?r.status:502});
  return {data,status:r.status};
 }
}
export async function inboxPages(graph,{maxPages=3}={}){
 const q=new URLSearchParams({"$top":"100","$select":"id,conversationId,internetMessageId,subject,from,receivedDateTime,bodyPreview,webLink,isRead","$orderby":"receivedDateTime desc"});
 let next="/me/mailFolders/inbox/messages?"+q;const messages=[],seen=new Set();let pages=0;
 while(next&&pages<maxPages){
  graphUrl(next);
  const {data}=await graph(next);if(!Array.isArray(data.value))throw Error("Réponse Outlook invalide.");pages++;
  for(const m of data.value){if(m?.id&&!seen.has(m.id)){seen.add(m.id);messages.push(m);}}
  next=data["@odata.nextLink"]||"";
 }
 return {messages,pages,truncated:!!next};
}
