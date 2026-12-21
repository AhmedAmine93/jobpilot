import {normalize,safeUrl} from "../public/core.mjs";
import {searchAdzuna,mapAdzuna} from "./watch.mjs";
const clip=(v,n)=>String(v??"").trim().slice(0,n);
import {offerIndex,mergeSources,sourcesOf} from "./job-identity.mjs";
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
 const url=gh?host+"/v1/boards/"+board.slug+"/jobs?content=true":host+"/v0/postings/"+board.slug+"?mode=json&limit=100";
 let r;try{r=await fetcher(url,{headers:{Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(20000)});}catch{throw Error("Tableau d'entreprise indisponible.");}
 if(!r.ok)throw Error("Tableau d'entreprise : HTTP "+r.status);
 const data=await r.json(),rows=gh?data.jobs:data;if(!Array.isArray(rows))throw Error("Format de tableau d'entreprise inattendu.");
 const results=[];
 for(const x of rows.slice(0,500)){
  const title=clip(gh?x.title:x.text,300),location=clip(gh?x.location?.name:x.categories?.location,200),url=safeUrl(gh?x.absolute_url:x.hostedUrl);
  if(!title||!url||!x.id)continue;
  const description=cleanHtml(gh?x.content:x.descriptionPlain||x.description);
  const mapped=mapAdzuna({title,company:{display_name:board.company},location:{display_name:location},redirect_url:url,description,id:x.id});
  if(!mapped)continue;
  const job={...mapped,source:(gh?"Greenhouse":"Lever")+" · "+board.company,sourceId:board.slug+":"+x.id,published:!gh&&x.createdAt&&Number.isFinite(Number(x.createdAt))?new Date(Number(x.createdAt)).toISOString():"",contract:clip(gh?"":x.categories?.commitment,100),remote:clip(x.workplaceType,50)};
  if(matchesSearch(job,q))results.push(job);
 }
 return {results,total:results.length,limited:rows.length>= (gh?500:100)};
}
export async function searchSources({credentials,franceTravail,boards=[],query,fetcher=fetch}){
 const sources=[],rows=[];let total=0;
 const one=async(name,fn)=>{try{const r=await fn();rows.push(...r.results);total+=r.total;sources.push({name,found:r.results.length,limited:!!r.limited});}catch(e){sources.push({name,error:String(e.message||"Erreur").slice(0,200),status:e.status||502});}};
 if(credentials)await one("Adzuna",()=>searchAdzuna(credentials,query,{fetcher}));
 if(franceTravail)await one("France Travail",()=>franceTravail.search(query));
 for(const board of boards)await one(board.provider+" · "+board.company,()=>searchBoard(board,query,{fetcher}));
 if(!sources.length)throw Object.assign(Error("Configure au moins une source dans Veille."),{status:400});
 if(sources.every(x=>x.error))throw Object.assign(Error(sources.map(x=>x.name+": "+x.error).join(" ; ").slice(0,400)),{status:sources.find(x=>x.status===429)?.status||sources[0].status});
 const index=offerIndex(),results=[];let rejected=0,duplicates=0;
 for(const job of rows){
  const result=filterOffer(job,query);if(!result.pass){rejected++;continue;}
  const incoming={...job,sources:sourcesOf(job),selectionUnknown:result.unknown,selectionTrace:result.trace};
  const match=index.find(incoming);if(match){duplicates++;match.sources=mergeSources(match,incoming);index.add(match);continue;}
  results.push(incoming);index.add(incoming);
 }
 return {results:results.slice(0,300),total,sources,rejected,duplicates,unknown:results.filter(x=>x.selectionUnknown.length).length,limited:results.length>300};
}
