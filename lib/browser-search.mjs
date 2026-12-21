// Public, authorized recruitment pages only. No account, CV, mail, model or API key.
import {mapAdzuna,watchSettings} from "./watch.mjs";
import {normalize} from "../public/core.mjs";
const clip=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"";
const bad=(message,status=400)=>Object.assign(Error(message),{status});
const site=(id,name,origin,searchPath,detail,params)=>Object.freeze({id,name,origin,searchPath,detail,params});
export const BROWSER_SITES=Object.freeze([
 site("hellowork","HelloWork","https://www.hellowork.com","/fr-fr/emploi/recherche.html",/^\/fr-fr\/emplois\/\d+\.html$/,(q)=>({k:q.keywords,l:q.location})),
 site("francetravail","France Travail","https://candidat.francetravail.fr","/offres/recherche",/^\/offres\/recherche\/detail\/[a-zA-Z0-9]+\/?$/,(q)=>({motsCles:q.keywords})),
 site("wttj","Welcome to the Jungle","https://www.welcometothejungle.com","/fr/jobs",/^\/fr\/companies\/[a-zA-Z0-9_-]+\/jobs\/[a-zA-Z0-9_-]+\/?$/,(q)=>({query:q.keywords}))
]);
const byId=id=>BROWSER_SITES.find(s=>s.id===id);
export const browserDefaults=()=>({sites:[],includeApis:true});
export function browserSettings(b){
 if(!b||typeof b!=="object"||Array.isArray(b)||Object.keys(b).some(k=>!["sites","includeApis","authorized"].includes(k))||!Array.isArray(b.sites)||b.sites.length>BROWSER_SITES.length||new Set(b.sites).size!==b.sites.length||b.sites.some(id=>!byId(id))||typeof b.includeApis!=="boolean")throw bad("Configuration navigateur invalide.");
 if(b.sites.length&&b.authorized!==true)throw bad("Confirme que les sites sélectionnés autorisent la navigation automatisée.");
 return {sites:b.sites,includeApis:b.includeApis};
}
function allowed(site,value,kind){
 try{const u=new URL(value,site.origin);if(u.origin!==site.origin||u.username||u.password||u.href.length>2000)return null;
  if(kind==="detail"&&!site.detail.test(u.pathname)||kind==="search"&&u.pathname!==site.searchPath)return null;
  u.hash="";if(kind==="detail")u.search="";return u;
 }catch{return null;}
}
// Conservative subset of robots.txt: standard wildcard / end-anchor rules, longest
// match and allow on ties; apply both wildcard and JobPilot groups, fail closed on errors.
export function robotsPolicy(text){
 const groups=[];let group=null;
 for(const raw of String(text).split(/\r?\n/)){
  const line=raw.split("#")[0].trim(),m=line.match(/^([\w-]+)\s*:\s*(.*)$/);if(!m)continue;
  const key=m[1].toLowerCase(),value=m[2].trim();
  if(key==="user-agent"){if(!group||group.hasRules){group={agents:[],rules:[],delay:0,hasRules:false};groups.push(group);}group.agents.push(value.toLowerCase());}
  else if(group&&(key==="allow"||key==="disallow"||key==="crawl-delay")){group.hasRules=true;if(key==="crawl-delay"){const n=Number(value);if(!Number.isFinite(n)||n<0)throw bad("Règle robots.txt non prise en charge.",403);group.delay=Math.max(group.delay,n*1000);}else if(value){
   if(value.length>1000||group.rules.length>2000)throw bad("Règles robots.txt trop volumineuses.",403);
   const end=value.endsWith("$"),pattern=(end?value.slice(0,-1):value).split("*").map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join(".*");
   group.rules.push({allow:key==="allow",length:value.replace(/[*$]/g,"").length,regex:new RegExp("^"+pattern+(end?"$":""))});
  }}
 }
 const applicable=groups.filter(g=>g.agents.some(a=>a==="*"||a==="jobpilot"));
 const delay=Math.max(1000,...applicable.map(g=>g.delay));
 return {delay,allows(u){return applicable.every(g=>{const hits=g.rules.filter(r=>r.regex.test(u.pathname+u.search)).sort((a,b)=>b.length-a.length||Number(b.allow)-Number(a.allow));return !hits.length||hits[0].allow;});}};
}
function parsedJobs(doc){
 const found=[];
 function walk(x,depth=0){if(!x||typeof x!=="object"||depth>5||found.length>=10)return;if(Array.isArray(x)){for(const y of x.slice(0,100))walk(y,depth+1);return;}
  if([x["@type"]].flat().some(t=>t==="JobPosting"||t==="https://schema.org/JobPosting"))found.push(x);
  if(x["@graph"])walk(x["@graph"],depth+1);
 }
 for(const s of (doc.jsonld||[]).slice(0,10)){try{if(s.length<=200000)walk(JSON.parse(s));}catch{/* invalid schema is not an offer */}}
 return found;
}
function locationOf(x){
 const list=[x.jobLocation].flat().slice(0,8).filter(Boolean).map(y=>y.address);
 return {location:list.map(a=>typeof a==="string"?clip(a,150):[clip(a?.addressLocality,80),clip(a?.addressRegion,80),clip(typeof a?.addressCountry==="string"?a.addressCountry:a?.addressCountry?.name,60)].filter(Boolean).join(", ")).filter(Boolean).join(" · ").slice(0,200),
  foreign:list.length>0&&list.every(a=>typeof a==="object"&&a?.addressCountry&&!/^(fr|fra|france)$/i.test(typeof a.addressCountry==="string"?a.addressCountry:a.addressCountry.name||""))};
}
function salaryOf(x){
 const b=x.baseSalary,v=b?.value,unit=v?.unitText?.toUpperCase?.();
 if(!["YEAR","MONTH"].includes(unit)||b.currency!=="EUR")return "";
 const min=typeof v.value==="number"?v.value:v.minValue,max=typeof v.value==="number"?v.value:v.maxValue;
 if(!Number.isFinite(min)||min<=0||!Number.isFinite(max)||max<min)return "";
 return min+(max===min?"":"–"+max)+" €/"+(unit==="YEAR"?"an":"mois");
}
export function extractBrowserJob(siteId,url,doc,query){
 const s=byId(siteId),q=watchSettings(query),u=s&&allowed(s,url,"detail");if(!u)return null;
 // Detail URLs and structured JobPosting are mandatory in this first increment.
 // If a listing contains several different jobs, do not guess which one is current.
 const jobs=parsedJobs(doc);if(jobs.length!==1)return null;
 const x=jobs[0],{location,foreign}=locationOf(x);if(foreign||Number.isFinite(Date.parse(x.validThrough))&&Date.parse(x.validThrough)<Date.now())return null;
 if(x.url){const canonical=allowed(s,x.url,"detail");if(!canonical||canonical.href!==u.href)return null;}
 const company=clip(x.hiringOrganization?.name,200),title=clip(x.title,300),description=clip(x.description,40000);
 if(!company||!title||!description)return null;
 const mapped=mapAdzuna({title,company:{display_name:company},location:{display_name:location},redirect_url:u.href,description});
 if(!mapped?.description)return null;
 const terms=normalize(q.keywords).split(" ").filter(Boolean),hay=" "+normalize(title+" "+mapped.description)+" ";
 if(!terms.every(t=>hay.includes(" "+t+" ")))return null;
 const place=normalize(q.location);if(place&&place!=="france"&&!normalize(location).includes(place))return null;
 if(place==="france"&&!location)return null;
 const published=clip(x.datePosted,50),contract=[x.employmentType].flat().filter(v=>typeof v==="string").join(", ").slice(0,100);
 return {...mapped,source:s.name+" · Navigateur",sourceId:u.pathname,published:Number.isFinite(Date.parse(published))?published:"",contract,salary:salaryOf(x),remote:x.jobLocationType==="TELECOMMUTE"?"Télétravail":""};
}
export function browserDetailLinks(siteId,values){
 const s=byId(siteId);return s?[...new Set(values.slice(0,1000).map(v=>allowed(s,v,"detail")?.href).filter(Boolean))].slice(0,10):[];
}
export function isBrowserInstalled(){try{import.meta.resolve("playwright");return true;}catch{return false;}}
async function loadChromium(){try{return (await import("playwright")).chromium;}catch{throw bad("Navigateur absent : lance npm run setup:browser.",503);}}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export async function searchBrowser(siteId,query,{launch,wait=sleep,timeout=60000}={}){
 const s=byId(siteId),q=watchSettings(query);if(!s||!q.keywords)throw bad("Site ou mots-clés invalides.");
 let browser,context,timer;const stopAt=Date.now()+timeout,remaining=()=>Math.min(12000,stopAt-Date.now());
 const results=[];let limited=true,partialError="",retryAt=null;
 let policy=null,nextAt=0;
 const permitted=new Set([s.origin+"/robots.txt"]);
 function pauseError(e){return [401,403,429].includes(e.status)?Date.now()+3600000:null;}
 try{
  const chromium=launch?null:await loadChromium();
  try{browser=await (launch?launch():chromium.launch({headless:true,chromiumSandbox:true,timeout:15000}));}
  catch{throw bad("Chromium indisponible : vérifie npm run setup:browser, les dépendances système et le sandbox.",503);}
  timer=setTimeout(()=>{browser.close().catch(()=>{});},Math.max(1,stopAt-Date.now()));timer.unref?.();
  context=await browser.newContext({acceptDownloads:false,serviceWorkers:"block",locale:"fr-FR",userAgent:"JobPilot/2.6 (public job search)",permissions:[]});
  // No third-party requests, form writes, media or WebSockets in this context.
  await context.routeWebSocket("**/*",ws=>ws.close());
  await context.route("**/*",async route=>{
   const req=route.request(),u=allowed(s,req.url());
   if(!u||!["GET","HEAD"].includes(req.method())||["image","media","font"].includes(req.resourceType())||(req.isNavigationRequest()&&!permitted.has(u.href)))return route.abort();
   // Do not let Chromium follow a redirect outside this policy, including for
   // subresources. Render the original HTTP response; no direct job API is called.
   try{const response=await route.fetch({maxRedirects:0,maxRetries:0,timeout:Math.max(1,remaining())});
    try{if(response.status()>=300&&response.status()<400)return await route.abort();return await route.fulfill({response});}finally{await response.dispose();}}
   catch{await route.abort().catch(()=>{});}
  });
  const page=await context.newPage();
  async function visit(url,isRobots=false){
   const u=allowed(s,url);if(!u||!isRobots&&!policy?.allows(u))throw bad("Navigation non autorisée par robots.txt.",403);
   if(Date.now()<nextAt)await wait(nextAt-Date.now());
   if(remaining()<=0)throw bad("Budget de navigation atteint.",504);
   permitted.clear();permitted.add(u.href);
   let response;try{response=await page.goto(u.href,{waitUntil:"domcontentloaded",timeout:remaining()});}catch{throw bad("Page indisponible ou redirection bloquée.",502);}
   nextAt=Date.now()+(policy?.delay||1000);
   if(!response||page.url()!==u.href)throw bad("Redirection ou réponse non vérifiée.",403);
   if(isRobots&&[404,410].includes(response.status()))return "";
   if(!response.ok())throw bad("Accès navigateur : HTTP "+response.status(),response.status());
   if(isRobots){const body=await response.text();if(body.length>200000||/<html|<!doctype/i.test(body))throw bad("robots.txt non vérifiable.",403);return body;}
   // Hydration may insert structured data or links after DOMContentLoaded.
   if(page.waitForFunction)await page.waitForFunction(({detail,pattern})=>detail?!!document.querySelector('script[type="application/ld+json"]'):[...document.querySelectorAll("a[href]")].slice(0,1000).some(a=>new RegExp(pattern).test(a.pathname)),{detail:s.detail.test(u.pathname),pattern:s.detail.source},{timeout:Math.max(1,Math.min(2500,remaining()))}).catch(()=>{});
   const doc=await page.evaluate(()=>({
    title:document.title.slice(0,300),body:(document.body?.innerText||"").slice(0,1800),
    links:[...document.querySelectorAll("a[href]")].slice(0,1000).map(a=>a.href),
    next:document.querySelector('a[rel="next"]')?.href||"",
    jsonld:[...document.querySelectorAll('script[type="application/ld+json"]')].slice(0,10).map(a=>a.textContent.slice(0,200001))
   }));
   if(/captcha|access denied|verify you are human|vérifiez que vous êtes humain|connexion requise|just a moment/i.test(doc.title+" "+doc.body))throw bad("Contrôle d’accès détecté. Intervention manuelle nécessaire.",403);
   return doc;
  }
  policy=robotsPolicy(await visit(s.origin+"/robots.txt",true));
  if(policy.delay>5000)throw bad("Délai robots.txt trop long pour le budget local ; recherche arrêtée.",403);
  const search=new URL(s.searchPath,s.origin);search.search=new URLSearchParams(Object.entries(s.params(q)).filter(([,v])=>v));
  const links=new Set();let next=search;
  for(let i=0;i<q.pages&&next;i++){
   const doc=await visit(next.href);for(const l of browserDetailLinks(siteId,doc.links))if(links.size<10)links.add(l);
   const n=doc.next&&allowed(s,doc.next,"search");next=n&&n.href!==next.href?n:null;
   if(links.size===10)break;
  }
  for(const link of links){
   try{const job=extractBrowserJob(siteId,link,await visit(link),q);if(job)results.push(job);}
   catch(e){if(!results.length)throw e;partialError=e.message;retryAt=pauseError(e);break;}
  }
  // An empty schema or a selector mismatch is not proof of no vacancies.
  if(!results.length)partialError="Aucune annonce structurée compatible récupérée ; couverture non vérifiée.";
 }catch(e){if(!results.length)throw e;partialError=e.message;retryAt=pauseError(e);}
 finally{clearTimeout(timer);if(browser)await browser.close().catch(()=>{});}
 return {results,total:results.length,limited,...(partialError?{partialError}:{}),...(retryAt?{retryAt}:{})};
}
