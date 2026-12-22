import {normalize,safeUrl} from "../public/core.mjs";
import {searchAdzuna,mapAdzuna} from "./watch.mjs";
const clip=(v,n)=>String(v??"").trim().slice(0,n);
import {offerIndex,mergeSources,sourcesOf} from "./job-identity.mjs";
import {BROWSER_SITES,searchBrowser} from "./browser-search.mjs";
import {filterOffer} from "./criteria.mjs";
export function boardSettings(input){
 const seen=new Set(),out=[];
 for(const line of String(input??"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean)){
  const [provider,slug,...label]=line.split(":");if(!["greenhouse","lever","lever-eu"].includes(provider)||!/^[a-zA-Z0-9_-]{1,80}$/.test(slug||"")||!label.join(":").trim())throw Object.assign(Error("Format : greenhouse:identifiant:Entreprise ou lever(-eu):identifiant:Entreprise."),{status:400});
  const key=provider+":"+slug;if(!seen.has(key)){seen.add(key);out.push({provider,slug,company:clip(label.join(":"),120)});}
  if(out.length>10)throw Object.assign(Error("10 tableaux d'entreprise maximum."),{status:400});
 }return out;
}
const cleanHtml=(v)=>clip(v,80000).replace(/&amp;/g,"&").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim().slice(0,40000);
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
 const rows=[],seen=new Set();let limited=false,partialError="",retryAt=null;
 const pages=gh?1:Math.max(1,Math.min(3,Number.isInteger(q.pages)?q.pages:1));
 for(let page=0;page<pages;page++){
  const url=gh?host+"/v1/boards/"+board.slug+"/jobs?content=true":host+"/v0/postings/"+board.slug+"?mode=json&limit=100"+(page?"&skip="+page*100:"");
  let batch;
  try{
   let r;try{r=await fetcher(url,{headers:{Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(20000)});}catch{throw Error("Tableau d'entreprise indisponible.");}
   if(!r.ok){const e=Object.assign(Error("Tableau d'entreprise : HTTP "+r.status),{status:r.status});
    if(r.status===429){const now=Date.now(),header=r.headers.get("Retry-After"),seconds=header==null?NaN:Number(header),until=Number.isFinite(seconds)?now+Math.max(0,seconds)*1000:Date.parse(header);e.retryAt=Math.max(now+60000,Number.isFinite(until)?until:now+900000);}
    throw e;}
   const data=await r.json();batch=gh?data.jobs:data;if(!Array.isArray(batch))throw Error("Format de tableau d'entreprise inattendu.");
  }catch(e){if(!rows.length)throw e;limited=true;partialError="Page suivante indisponible (HTTP "+(e.status||"inconnu")+").";retryAt=e.retryAt||null;break;}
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
 return {results,total:results.length,limited,...(partialError?{partialError}:{}),...(retryAt?{retryAt}:{})};
}
export async function searchSources({credentials,franceTravail,boards=[],browserSites=[],query,fetcher=fetch,providerPause=new Map(),browserSearch=searchBrowser,onBrowserEvent=()=>{}}){
 const sources=[],rows=[];let total=0;
 const one=async(name,fn)=>{try{const r=await fn();rows.push(...r.results);total+=r.total;sources.push({name,found:r.results.length,limited:!!r.limited,...(r.partialError?{partialError:r.partialError}:{}),...(r.diagnostics?{diagnostics:r.diagnostics}:{})});}catch(e){sources.push({name,error:String(e.message||"Erreur").slice(0,200),status:e.status||502,...(e.diagnostics?{diagnostics:e.diagnostics}:{})});}};
 for(const id of browserSites){
  const site=BROWSER_SITES.find(s=>s.id===id);if(!site)continue;
  const key="browser:"+id,name=site.name+" · Navigateur";
  if((providerPause.get(key)||0)>Date.now()){sources.push({name,error:"Navigation temporairement en pause.",status:429});onBrowserEvent(id,"blocked");continue;}
  onBrowserEvent(id,"started");
  await one(name,async()=>{try{const r=await browserSearch(id,query);if(r.retryAt)providerPause.set(key,r.retryAt);onBrowserEvent(id,r.retryAt?"blocked":r.partialError?"partial":"completed");return r;}catch(e){const blocked=[401,403,429].includes(e.status);if(blocked)providerPause.set(key,Date.now()+3600000);onBrowserEvent(id,blocked?"blocked":"failed");throw e;}});

 }
 if(credentials)await one("Adzuna",()=>searchAdzuna(credentials,query,{fetcher}));
 if(franceTravail)await one("France Travail",()=>franceTravail.search(query));
 for(const board of boards){
  const name=board.provider+" · "+board.company;
  if((providerPause.get(board.provider)||0)>Date.now()){sources.push({name,error:"Fournisseur temporairement en pause.",status:429});continue;}
  await one(name,async()=>{try{const r=await searchBoard(board,query,{fetcher});if(r.retryAt)providerPause.set(board.provider,r.retryAt);return r;}catch(e){if(e.retryAt)providerPause.set(board.provider,e.retryAt);throw e;}});
 }
 if(!sources.length)throw Object.assign(Error("Configure au moins une source dans Veille."),{status:400});
 if(sources.every(x=>x.error))throw Object.assign(Error(sources.map(x=>x.name+": "+x.error).join(" ; ").slice(0,400)),{status:sources.find(x=>x.status===429)?.status||sources[0].status,sources});
 const index=offerIndex(),results=[],conflictDetails=[];let rejected=0,duplicates=0,conflicts=0;
 for(const job of rows){
  const result=filterOffer(job,query);if(!result.pass){rejected++;continue;}
  const incoming={...job,sources:sourcesOf(job),selectionUnknown:result.unknown,selectionTrace:result.trace};
  const {match,ambiguous,candidateCount}=index.inspect(incoming);if(ambiguous){conflicts++;if(conflictDetails.length<10)conflictDetails.push({title:clip(incoming.title,300),company:clip(incoming.company,200),candidateCount});continue;}if(match){duplicates++;match.sources=mergeSources(match,incoming);index.add(match);continue;}
  results.push(incoming);index.add(incoming);
 }
 return {results:results.slice(0,300),total,sources,rejected,duplicates,conflicts,...(conflicts?{conflictDetails}:{}),unknown:results.filter(x=>x.selectionUnknown.length).length,limited:results.length>300};
}
