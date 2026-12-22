const ROOT="https://graph.microsoft.com/v1.0";
export function graphUrl(endpoint){
 const u=new URL(endpoint.startsWith("/")?ROOT+endpoint:endpoint);
 if(u.origin!=="https://graph.microsoft.com"||!u.pathname.startsWith("/v1.0/")||u.username||u.password)throw Error("Lien de pagination Graph non autorisé.");
 return u.toString();
}
export function retryDelay(value,now=Date.now()){
 if(value==null)return 1000;
 const n=Number(value);return Math.max(1000,Math.min(8000,Number.isFinite(n)?n*1000:(Date.parse(value)-now)||1000));
}
export async function graphRequest(endpoint,options={},deps={}){
 const {fetcher=fetch,token,refresh,sleep=ms=>new Promise(r=>setTimeout(r,ms))}=deps;
 const url=graphUrl(endpoint),read=!options.method||options.method==="GET";
 let access=await token(),refreshed=false,retries=0;
 while(true){
  const existing=options.headers?.Prefer;
  let r;try{r=await fetcher(url,{...options,headers:{"Content-Type":"application/json",...options.headers,Prefer:[existing,'IdType="ImmutableId"'].filter(Boolean).join(", "),Authorization:"Bearer "+access},signal:AbortSignal.timeout(30000),redirect:"error"});}catch{throw Object.assign(Error("Microsoft Graph : connexion interrompue."),{status:502});}
  if(read&&r.status===401&&refresh&&!refreshed){refreshed=true;access=await refresh();continue;}
  if(read&&[429,503,504].includes(r.status)&&retries<2){retries++;const wait=r.headers.get("Retry-After"),requested=wait?(Number.isFinite(Number(wait))?Number(wait)*1000:Date.parse(wait)-Date.now()):0;if(requested>8000)throw Object.assign(Error("Microsoft demande une pause avant la prochaine synchronisation."),{status:429});await sleep(retryDelay(wait));continue;}
  const raw=await r.text();let data={};try{data=raw?JSON.parse(raw):{};}catch{}
  if(!r.ok)throw Object.assign(Error("Microsoft Graph : HTTP "+r.status),{status:r.status===401||r.status===429? r.status:502});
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
