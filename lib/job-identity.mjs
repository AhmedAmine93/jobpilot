import {normalize,safeUrl} from "../public/core.mjs";

const clip=(v,n)=>String(v??"").trim().slice(0,n);
export function canonicalJobUrl(value){
 const valid=safeUrl(value);if(!valid)return "";
 try{
  const u=new URL(valid);
  if(u.username||u.password||/^(?:www\.)?google\.[a-z.]+$/i.test(u.hostname)&&u.pathname==="/search")return "";
  u.hash="";
  for(const key of [...u.searchParams.keys()])if(/^utm_|^(?:trk|trackingId|fbclid|gclid)$/i.test(key))u.searchParams.delete(key);
  u.searchParams.sort();
  return u.toString();
 }catch{return "";}
}
export function sourcesOf(job){
 const rows=[{source:job.source,sourceId:job.sourceId,url:job.linkType==="search"?"":job.url},...(Array.isArray(job.sources)?job.sources.slice(0,15):[])],out=[],seen=new Set();
 for(const x of rows){
  if(!x||typeof x!=="object")continue;
  const source=clip(x.source,200),sourceId=clip(x.sourceId,150),url=canonicalJobUrl(x.url);
  if(!source||(!sourceId&&!url))continue;
  const key=JSON.stringify([source,sourceId,url]);
  if(!seen.has(key)){seen.add(key);out.push({source,sourceId,url});}
 }
 return out.slice(0,12);
}
function keys(job){
 const out=new Set();
 for(const x of sourcesOf(job)){
  if(x.sourceId)out.add("id:"+normalize(x.source)+":"+x.sourceId);
  if(x.url)out.add("url:"+x.url);
 }
 const url=job.linkType==="search"?"":canonicalJobUrl(job.url);if(url)out.add("url:"+url);
 // Legacy imports without links/IDs only: don't collapse distinct identified vacancies.
 const title=[job.company,job.title,job.location].map(normalize).join("|");
 if(!out.size&&job.title&&job.company)out.add("legacy:"+title);
 return out;
}
export function offerIndex(initial=[]){
 const index=new Map();
 function add(job){for(const k of keys(job))if(!index.has(k))index.set(k,job);}
 for(const j of initial)add(j);
 return {find(job){for(const k of keys(job)){const match=index.get(k);if(match)return match;}return null;},add};
}
export function mergeSources(previous,incoming){
 return sourcesOf({...previous,sources:[...sourcesOf(previous),...sourcesOf(incoming)]});
}
