import {plainText} from "./plain-text.mjs";
import {normalize,safeUrl} from "../public/core.mjs";
import {searchAdzuna,mapAdzuna} from "./watch.mjs";
const clip=(v,n)=>String(v??"").trim().slice(0,n);
import {offerIndex,mergeSources,sourcesOf} from "./job-identity.mjs";
import {BROWSER_SITES,searchBrowser} from "./browser-search.mjs";
import {filterOffer} from "./criteria.mjs";
import {Deferred,NeedsUser,isRefusal,quotaReached} from "./deferral.mjs";
import {UNTIL_CHECKED} from "./provider-pauses.mjs";
const MINUTE=60000;
export function boardSettings(input){
 const seen=new Set(),out=[];
 for(const line of String(input??"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean)){
  const [provider,slug,...label]=line.split(":");if(!["greenhouse","lever","lever-eu"].includes(provider)||!/^[a-zA-Z0-9_-]{1,80}$/.test(slug||"")||!label.join(":").trim())throw Object.assign(Error("Format : greenhouse:identifiant:Entreprise ou lever(-eu):identifiant:Entreprise."),{status:400});
  const key=provider+":"+slug;if(!seen.has(key)){seen.add(key);out.push({provider,slug,company:clip(label.join(":"),120)});}
  if(out.length>10)throw Object.assign(Error("10 tableaux d'entreprise maximum."),{status:400});
 }return out;
}
const cleanHtml=(v)=>plainText(clip(v,80000),{encoded:true}).slice(0,40000);
function matchesSearch(job,q){
 const terms=normalize(q.keywords).split(" ").filter(Boolean);
 const t=" "+normalize(job.title+" "+job.description)+" ";
 if(terms.length&&!terms.every(x=>t.includes(" "+x+" ")))return false;
 const l=normalize(q.location);if(l&&l!=="france"&&!normalize(job.location).includes(l))return false;
 if(l==="france"&&!/\b(france|paris|lyon|marseille|lille|nantes|bordeaux|toulouse|nice|rennes|strasbourg|ile de france)\b/.test(normalize(job.location)))return false;
 // Board APIs do not always provide publication date. Do not equate an update with publication.
 if(job.published&&Number.isFinite(Date.parse(job.published))&&(Date.now()-Date.parse(job.published))/86400000>q.days)return false;
 return true;
}
export async function searchBoard(board,q,{fetcher=fetch}={}){
 // Never fetch a user-provided URL; provider domains and path segments are validated.
 board=boardSettings(board.provider+":"+board.slug+":"+board.company)[0];
 const gh=board.provider==="greenhouse",host=gh?"https://boards-api.greenhouse.io":board.provider==="lever-eu"?"https://api.eu.lever.co":"https://api.lever.co";
 const rows=[],seen=new Set();let limited=false,partialError="",stopped=null;
 const pages=gh?1:Math.max(1,Math.min(3,Number.isInteger(q.pages)?q.pages:1));
 for(let page=0;page<pages;page++){
  const url=gh?host+"/v1/boards/"+board.slug+"/jobs?content=true":host+"/v0/postings/"+board.slug+"?mode=json&limit=100"+(page?"&skip="+page*100:"");
  let batch;
  try{
   let r;try{r=await fetcher(url,{headers:{Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(20000)});}catch(e){if(e.internal)throw e;throw Error("Tableau d'entreprise indisponible.");}
   if(r.status===429)throw quotaReached("Tableau d'entreprise : HTTP 429.",r.headers.get("Retry-After"),{fallbackMs:15*MINUTE});
   if(!r.ok)throw Object.assign(Error("Tableau d'entreprise : HTTP "+r.status+"."),{status:r.status});
   const data=await r.json();batch=gh?data.jobs:data;if(!Array.isArray(batch))throw Error("Format de tableau d'entreprise inattendu.");
  }catch(e){if(!rows.length)throw e;limited=true;partialError="Page suivante indisponible (HTTP "+(e.status||"inconnu")+").";stopped=e;break;}
  if(gh){rows.push(...batch.slice(0,500));limited=batch.length>=500;break;}
  let added=0;
  for(const x of batch.slice(0,100)){const id=String(x?.id??"");if(!id||seen.has(id))continue;seen.add(id);rows.push(x);added++;}
  limited=batch.length>=100;
  if(batch.length<100)break;
  if(!added){limited=true;partialError="Pagination répétée : résultats incomplets.";break;}
 }
 const results=[];
 for(const x of rows.slice(0,500)){
  if(!x||typeof x!=="object")continue;
  const title=clip(gh?x.title:x.text,300),location=clip(gh?x.location?.name:x.categories?.location,200),url=safeUrl(gh?x.absolute_url:x.hostedUrl);
  if(!title||!url||!x.id)continue;
  const description=cleanHtml(gh?x.content:x.descriptionPlain||x.description);
  const mapped=mapAdzuna({title,company:{display_name:board.company},location:{display_name:location},redirect_url:url,description,id:x.id});
  if(!mapped)continue;
  const externalId=String(x.id);const job={...mapped,providerRef:{provider:board.provider,board:board.slug,externalId},source:(gh?"Greenhouse":"Lever")+" · "+board.company,sourceId:board.slug+":"+x.id,published:gh&&typeof x.first_published==="string"&&Number.isFinite(Date.parse(x.first_published))?x.first_published:!gh&&x.createdAt&&Number.isFinite(new Date(Number(x.createdAt)).getTime())?new Date(Number(x.createdAt)).toISOString():"",contract:clip(gh?"":x.categories?.commitment,100),remote:clip(x.workplaceType,50)};
  if(matchesSearch(job,q))results.push(job);
 }
 return {results,total:results.length,limited,...(partialError?{partialError}:{}),...(stopped?{stopped}:{})};
}
// Une source à l'arrêt n'arrête qu'elle. Chaque ligne dit son état, sa raison et l'heure à laquelle elle peut repartir.
function setback(e,now){
 // Une heure absente ou hors calendrier ne fait jamais échouer la recherche : un quart d'heure par défaut.
 const at=n=>new Date(Number.isFinite(n)&&Math.abs(n)<UNTIL_CHECKED?n:now+15*MINUTE).toISOString();
 // Fenêtre fermée par le candidat : on ne la rouvre pas sans lui. Fermée par une panne : on y reviendra.
 if(e.code==="session_closed"&&e.byUser)return {state:"stopped",kind:"user",resumeAt:null};
 if(e.internal)return {state:"paused",kind:"internal",resumeAt:at(e.retryAt||now+15*MINUTE)};
 if(e.status===429)return {state:"paused",kind:"quota",resumeAt:at(e.retryAt||now+60*MINUTE)};
 // Un site qui demande un contrôle, ou une clé refusée : rien ne repart sans le candidat.
 if(isRefusal(e))return {state:"refused",kind:"access",resumeAt:null};
 if(e.status===400)return {state:"refused",kind:"setup",resumeAt:null};
 return {state:"failed",kind:"outage",resumeAt:at(now+15*MINUTE)};
}
export async function searchSources({credentials,franceTravail,boards=[],browserSites=[],query,fetcher=fetch,providerPause=new Map(),browserSearch=searchBrowser,onBrowserEvent=()=>{},only=null,careerSites=[],careerSearch=async()=>({results:[],total:0})}){
 const sources=[],rows=[];let total=0;
 // `only` : reprise d'une seule source reportée, sans redemander aux autres.
 const wanted=key=>!only||only.includes(key);
 const describe=(key,name,r)=>({key,name,found:r.results.length,limited:!!r.limited,state:r.partialError?"partial":"ok",...(r.partialError?{partialError:r.partialError}:{}),...(r.diagnostics?{diagnostics:r.diagnostics}:{})});
 /** Ce qu'une réponse impose ensuite : un quota vaut pour le service, un refus d'accès pour ce tableau ou ce site, sans date de fin. */
 function hold(e,row,pauseKey,accessKey){
  const reason=String(e.message||"Erreur").slice(0,200);
  if(row.kind==="access")providerPause.set(accessKey,UNTIL_CHECKED,{kind:"access",reason});
  if(row.kind==="quota")providerPause.set(pauseKey,Date.parse(row.resumeAt),{kind:"quota",reason,doubtful:!!e.doubtful});
 }
 async function one(key,name,fn,{pauseKey=key,accessKey=pauseKey,paused="Fournisseur temporairement en pause."}={}){
  const held=[accessKey,pauseKey].find(k=>(providerPause.get(k)||0)>Date.now());
  if(held){const until=providerPause.get(held),why=providerPause.detail?.(held),refused=until===UNTIL_CHECKED;sources.push({key,name,error:why?.reason||(refused?"Accès refusé.":paused),status:refused?403:429,state:refused?"refused":"paused",kind:refused?"access":why?.kind||"quota",resumeAt:refused?null:new Date(until).toISOString()});return false;}
  try{const r=await fn();rows.push(...r.results);total+=r.total;const after=r.stopped?setback(r.stopped,Date.now()):{};if(r.stopped)hold(r.stopped,after,pauseKey,accessKey);sources.push({...describe(key,name,r),...(["quota","access"].includes(after.kind)?{kind:after.kind,resumeAt:after.resumeAt}:{})});}
  catch(e){
   if(e?.code&&["stopped","emergency","profile_changed","timeout","refused"].includes(e.code))throw e;
   const row=setback(e,Date.now()),error=String(e.message||"Erreur").slice(0,200);
   hold(e,row,pauseKey,accessKey);
   sources.push({key,name,error,status:e.status||502,...row,...(e.diagnostics?{diagnostics:e.diagnostics}:{})});
  }
  return true;
 }
 for(const id of browserSites){
  const site=BROWSER_SITES.find(s=>s.id===id),key="browser:"+id;if(!site||!wanted(key))continue;
  const ran=await one(key,site.name+" · Navigateur",async()=>{
   onBrowserEvent(id,"started");
   try{const r=await browserSearch(id,query);onBrowserEvent(id,[401,403,429].includes(r.stopped?.status)?"blocked":r.partialError?"partial":"completed");return r;}
   catch(e){onBrowserEvent(id,[401,403,429].includes(e.status)?"blocked":"failed");throw e;}
  },{paused:"Navigation temporairement en pause."});
  if(!ran)onBrowserEvent(id,"blocked");
 }
 for(const site of careerSites){
  const key="careers:"+site.id;
  if(wanted(key))await one(key,site.company+" · Page carrières",()=>careerSearch(site,query),{paused:"Site temporairement en pause."});
 }
 if(credentials&&wanted("adzuna"))await one("adzuna","Adzuna",()=>searchAdzuna(credentials,query,{fetcher}));
 if(franceTravail&&wanted("francetravail"))await one("francetravail","France Travail",()=>franceTravail.search(query));
 for(const board of boards)if(wanted(board.provider))await one(board.provider,board.provider+" · "+board.company,()=>searchBoard(board,query,{fetcher}),{accessKey:board.provider+":"+board.slug});
 if(!sources.length)throw new NeedsUser("Configure au moins une source dans Veille.",{status:400,action:"Ouvre Veille et choisis une source."});
 if(sources.every(x=>x.error)){
  const message=sources.map(x=>x.name+" : "+x.error).join(" ; ").slice(0,400),status=sources.find(x=>x.status===429)?.status||sources[0].status;
  const waiting=sources.filter(x=>x.resumeAt&&x.state!=="refused");
  if(!waiting.length)throw new NeedsUser(message,{status,sources,source:sources.map(x=>x.name).join(", "),action:"Vérifie l’accès ou la clé de cette source dans Veille, puis choisis « J’ai vérifié »."});
  const first=waiting.sort((a,b)=>a.resumeAt.localeCompare(b.resumeAt))[0];
  throw new Deferred(message,{until:Date.parse(first.resumeAt),source:first.name,kind:first.kind==="internal"?"internal":"provider",status,sources});
 }
 const index=offerIndex(),results=[],conflictDetails=[];let rejected=0,duplicates=0,conflicts=0;
 for(const job of rows){
  const result=filterOffer(job,query);if(!result.pass){rejected++;continue;}
  const incoming={...job,sources:sourcesOf(job),selectionUnknown:result.unknown,selectionTrace:result.trace};
  const {match,ambiguous,candidateCount}=index.inspect(incoming);if(ambiguous){conflicts++;if(conflictDetails.length<10)conflictDetails.push({title:clip(incoming.title,300),company:clip(incoming.company,200),candidateCount});continue;}if(match){duplicates++;match.sources=mergeSources(match,incoming);index.add(match);continue;}
  results.push(incoming);index.add(incoming);
 }
 return {results:results.slice(0,300),total,sources,rejected,duplicates,conflicts,...(conflicts?{conflictDetails}:{}),unknown:results.filter(x=>x.selectionUnknown.length).length,limited:results.length>300};
}
