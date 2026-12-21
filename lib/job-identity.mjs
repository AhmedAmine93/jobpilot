import {createHash} from "node:crypto";
import {normalize,safeUrl} from "../public/core.mjs";
const clip=(v,n)=>String(v??"").trim().slice(0,n);
const boardProviders=new Set(["greenhouse","lever","lever-eu"]);
const segment=(v,max=100)=>typeof v==="string"&&v.length<=max&&/^[A-Za-z0-9_-]+$/.test(v);
export function boardReference(raw,sourceId){
 if(!raw||!boardProviders.has(raw.provider)||!segment(raw.board,80)||!segment(raw.externalId,100)||raw.provider==="greenhouse"&&!/^\d+$/.test(raw.externalId)||sourceId!==raw.board+":"+raw.externalId)return null;
 return {provider:raw.provider,board:raw.board,externalId:raw.externalId};
}
export function canonicalJobUrl(value){
 const valid=safeUrl(value);if(!valid)return "";
 try{
  const u=new URL(valid);
  if(u.username||u.password||/^(?:www\.)?google\.[a-z.]+$/i.test(u.hostname)&&u.pathname==="/search")return "";
  // A fragment may identify a vacancy on a single-page careers site. Preserve it.
  for(const key of [...u.searchParams.keys()])if(/^utm_|^(?:trk|trackingId|fbclid|gclid)$/i.test(key))u.searchParams.delete(key);
  u.searchParams.sort();
  const path=u.pathname.replace(/\/+$/,"").toLowerCase();
  if((!path||/(?:^|\/)(?:jobs|careers|emploi|emplois|offres-emploi|search)$/.test(path))&&!u.hash&&![...u.searchParams.keys()].some(k=>/^(?:jk|gh_jid|job_?id|posting_?id|position_?id|requisition_?id|id)$/i.test(k)))return "";
  return u.toString();
 }catch{return "";}
}
export function sourcesOf(job){
 const rows=[{source:job.source,sourceId:job.sourceId,url:job.linkType==="search"?"":job.url,providerRef:job.providerRef},...(Array.isArray(job.sources)?job.sources.slice(0,24):[])],out=[],seen=new Map();
 for(const x of rows){
  if(!x||typeof x!=="object")continue;
  const source=clip(x.source,200),sourceId=clip(x.sourceId,150),url=canonicalJobUrl(x.url);
  if(!source||(!sourceId&&!url))continue;
  const providerRef=boardReference(x.providerRef,sourceId);
  const key=JSON.stringify([source,sourceId,url]);
  const old=seen.get(key);
  if(old){if(providerRef&&!old.providerRef)old.providerRef=providerRef;else if(providerRef&&old.providerRef&&JSON.stringify(providerRef)!==JSON.stringify(old.providerRef)){const alternate={source,sourceId,url,providerRef};if(!out.some(r=>JSON.stringify(r)===JSON.stringify(alternate)))out.push(alternate);}continue;}
  const row={source,sourceId,url,...(providerRef?{providerRef}:{})};seen.set(key,row);out.push(row);
 }
 return out.slice(0,12);
}
const namespace=x=>x.providerRef?"board:"+x.providerRef.provider+":"+x.providerRef.board:"source:"+normalize(x.source);
function compatible(a,b){
 const aa=sourcesOf(a).filter(x=>x.sourceId),bb=sourcesOf(b).filter(x=>x.sourceId);
 for(const x of aa)for(const y of bb){
  if(namespace(x)===namespace(y)&&x.sourceId!==y.sourceId)return false;
  // Legacy labels cannot erase the distinction between global and EU ATS boards.
  if(normalize(x.source)===normalize(y.source)){
   if(x.providerRef&&y.providerRef&&namespace(x)!==namespace(y))return false;
   if((!x.providerRef||!y.providerRef)&&x.sourceId!==y.sourceId)return false;
  }
 }
 return true;
}
function keys(job){
 const out=new Set();
 for(const x of sourcesOf(job)){
  if(x.sourceId){out.add("id:"+normalize(x.source)+":"+x.sourceId);if(x.providerRef)out.add("provider:"+namespace(x)+":"+x.providerRef.externalId);}
  if(x.url)out.add("url:"+x.url);
 }
 const url=job.linkType==="search"?"":canonicalJobUrl(job.url);if(url)out.add("url:"+url);
 // No title-only merge for unidentified vacancies; require exact descriptive content.
 if(!out.size&&job.title&&job.company&&String(job.description||"").trim().length>=20)out.add("legacy:"+createHash("sha256").update(JSON.stringify([job.company,job.title,job.location,job.contract,job.description].map(x=>String(x??"").trim()))).digest("hex"));
 return out;
}
export function offerIndex(initial=[]){
 const index=new Map(),items=new Map(),ref=j=>j.id||j;
 function add(job){
  const id=ref(job),previous=items.get(id);
  if(previous)for(const k of previous.keys){const set=index.get(k);set?.delete(id);if(!set?.size)index.delete(k);}
  const kk=keys(job);items.set(id,{job,keys:kk});
  for(const k of kk){if(!index.has(k))index.set(k,new Set());index.get(k).add(id);}
 }
 for(const j of initial)add(j);
 function inspect(job){
  const matches=new Map();
  for(const k of keys(job))for(const id of index.get(k)||[]){const candidate=items.get(id)?.job;if(candidate&&compatible(candidate,job))matches.set(id,candidate);}
  const candidates=[...matches.values()];return {match:candidates.length===1?candidates[0]:null,ambiguous:candidates.length>1,candidateCount:candidates.length};
 }
 return {find:job=>inspect(job).match,inspect,add};
}
export function mergeSources(previous,incoming){
 return sourcesOf({...previous,sources:[...sourcesOf(previous),...sourcesOf(incoming)]});
}
