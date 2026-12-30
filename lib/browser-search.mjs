// Public, authorized recruitment pages only. No account, CV, mail, model or API key.
import {outgoing} from "./agent-runtime.mjs";
import {mapAdzuna,watchSettings} from "./watch.mjs";
import {normalize} from "../public/core.mjs";
import {readBrowserDocument} from "./browser-dom.mjs";
import {frenchLocation} from "./france-travail.mjs";
import {quotaReached} from "./deferral.mjs";
const clip=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"";
const bad=(message,status=400)=>Object.assign(Error(message),{status});
const site=(id,name,origin,searchPath,detail,params)=>Object.freeze({id,name,origin,searchPath,detail,params});
// HelloWork, Welcome to the Jungle et Indeed interdisent la lecture automatisée dans leurs conditions : retirés en V1.
// Le registre (recruitment-tools.mjs) garde la référence de chaque clause et le chemin qui reste permis.
export const BROWSER_SITES=Object.freeze([
 site("francetravail","France Travail","https://candidat.francetravail.fr","/offres/recherche",/^\/offres\/recherche\/detail\/[a-zA-Z0-9]+\/?$/,(q)=>{const {region,departement}=frenchLocation(q.location);return {motsCles:q.keywords,lieux:region?region+"R":/^\w{2,3}$/.test(departement||"")?departement+"D":"",typeContrat:/\bcdi\b/i.test(q.contract||"")?"CDI":/\bcdd\b/i.test(q.contract||"")?"CDD":"",emission:String([1,3,7,14,31].find(n=>n>=q.days)??31),offresPartenaires:"true"};})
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
export function parsedJobs(doc){
 const found=[];
 function walk(x,depth=0){if(!x||typeof x!=="object"||depth>5||found.length>=10)return;if(Array.isArray(x)){for(const y of x.slice(0,100))walk(y,depth+1);return;}
  if([x["@type"]].flat().some(t=>t==="JobPosting"||t==="https://schema.org/JobPosting"))found.push(x);
  if(x["@graph"])walk(x["@graph"],depth+1);
 }
 for(const s of (doc.jsonld||[]).slice(0,10)){try{if(s.length<=200000)walk(JSON.parse(s));}catch{/* invalid schema is not an offer */}}
 return found;
}
const IDF=/\b(?:ile de france|idf|paris|seine saint denis|hauts de seine|val de marne|val d oise|yvelines|essonne|seine et marne)\b/;
const FRENCH_REGION=/\b(?:auvergne rhone alpes|bourgogne franche comte|bretagne|centre val de loire|corse|grand est|hauts de france|normandie|nouvelle aquitaine|occitanie|pays de la loire|provence alpes cote d azur|lyon|marseille|toulouse|bordeaux|lille|nantes|strasbourg|rennes|montpellier|grenoble|nice|rouen|dijon|reims|orleans|clermont ferrand)\b/;
const idfPostal=/\b(?:75|77|78|91|92|93|94|95)\d{3}\b/;
function locationOf(x){
 const list=[x.jobLocation].flat().slice(0,8).filter(Boolean).map(y=>y.address);
 return list.map(a=>{
  const country=clip(typeof a?.addressCountry==="string"?a.addressCountry:a?.addressCountry?.name,60);
  const label=typeof a==="string"?clip(a,200):[clip(a?.postalCode,20),clip(a?.addressLocality,80),clip(a?.addressRegion,80),country].filter(Boolean).join(", ");
  return {label,country};
 }).filter(x=>x.label);
}
export function browserLocationMatches(entries,location){
 const place=normalize(location);
 const france=e=>/^(fr|fra|france)$/i.test(e.country)||!e.country&&(/\bfrance\b/.test(normalize(e.label))||IDF.test(normalize(e.label))||FRENCH_REGION.test(normalize(e.label))||idfPostal.test(e.label));
 const local=entries.filter(e=>!e.country||/^(fr|fra|france)$/i.test(e.country));
 if(!place)return !entries.length||local.length>0;
 if(place==="france")return local.some(france);
 if(["ile de france","idf"].includes(place))return local.some(e=>IDF.test(normalize(e.label))||idfPostal.test(e.label));
 return local.some(e=>(" "+normalize(e.label)+" ").includes(" "+place+" "));
}
function salaryOf(x){
 const b=x.baseSalary,v=b?.value,unit=clip(v?.unitText,30).toUpperCase();
 if(!["YEAR","MONTH"].includes(unit)||b.currency!=="EUR")return "";
 const min=typeof v.value==="number"?v.value:v.minValue,max=typeof v.value==="number"?v.value:v.maxValue;
 if(!Number.isFinite(min)||min<=0||!Number.isFinite(max)||max<min)return "";
 return min+(max===min?"":"–"+max)+" €/"+(unit==="YEAR"?"an":"mois");
}
export function extractBrowserJob(siteId,url,doc,query){
 const s=byId(siteId),q=watchSettings(query),u=s&&allowed(s,url,"detail");if(!u)return null;
 // Never guess among conflicting structured jobs. When JSON-LD is absent,
 // the page reader can supply one explicitly labelled or microdata job.
 const jobs=parsedJobs(doc);
 if(jobs.length>1||doc.ambiguous)return null;
 const x=jobs[0]||(["microdata","labelled"].includes(doc.domKind)?doc.domJob:null);if(!x)return null;
 const extraction=jobs.length?"jsonld":doc.domKind;
 const entries=locationOf(x),location=entries.map(e=>e.label).join(" · ").slice(0,200);
 if(!browserLocationMatches(entries,q.location)||Number.isFinite(Date.parse(x.validThrough))&&Date.parse(x.validThrough)<Date.now())return null;
 if(x.url){const canonical=allowed(s,x.url,"detail");if(!canonical||canonical.href!==u.href)return null;}
 const company=clip(x.hiringOrganization?.name,200),title=clip(x.title,300),description=clip(x.description,40000);
 if(!company||!title||!description)return null;
 const mapped=mapAdzuna({title,company:{display_name:company},location:{display_name:location},redirect_url:u.href,description});
 if(!mapped?.description)return null;
 const terms=normalize(q.keywords).split(" ").filter(Boolean),hay=" "+normalize(title+" "+mapped.description)+" ";
 if(!terms.every(t=>hay.includes(" "+t+" ")))return null;
 const published=clip(x.datePosted,50),contract=[x.employmentType].flat().filter(v=>typeof v==="string").join(", ").slice(0,100);
 return {...mapped,source:s.name+" · Navigateur",sourceId:u.pathname+u.search,published:Number.isFinite(Date.parse(published))?published:"",contract,salary:salaryOf(x)||(extraction==="labelled"?clip(x.salaryText,150):""),experience:extraction==="labelled"?clip(x.experienceText,200)||mapped.experience:mapped.experience,remote:x.jobLocationType==="TELECOMMUTE"?"Télétravail":""};
}
/** Une annonce décrite par le site lui-même, quel que soit ce site. Null si elle est absente, expirée ou ambiguë. */
export function extractPosting(url,doc,company=""){
 const jobs=parsedJobs(doc);if(jobs.length>1||doc.ambiguous)return null;
 const x=jobs[0]||(["microdata","labelled"].includes(doc.domKind)?doc.domJob:null);if(!x)return null;
 if(Number.isFinite(Date.parse(x.validThrough))&&Date.parse(x.validThrough)<Date.now())return null;
 const title=clip(x.title,300),description=clip(x.description,40000),employer=clip(x.hiringOrganization?.name,200)||clip(company,200);
 if(!title||!description||!employer)return null;
 const mapped=mapAdzuna({title,company:{display_name:employer},location:{display_name:locationOf(x).map(e=>e.label).join(" · ").slice(0,200)},redirect_url:url,description});
 if(!mapped?.description)return null;
 const u=new URL(url),published=clip(x.datePosted,50);
 return {...mapped,source:"Page carrières",sourceId:(u.hostname+u.pathname+u.search).slice(0,300),published:Number.isFinite(Date.parse(published))?new Date(published).toISOString():"",contract:[x.employmentType].flat().filter(v=>typeof v==="string").join(", ").slice(0,100),salary:salaryOf(x)||clip(x.salaryText,150),experience:clip(x.experienceText,200)||mapped.experience,remote:x.jobLocationType==="TELECOMMUTE"?"Télétravail":""};
}
export function nextBrowserPage(siteId,initial,current,value){
 const s=byId(siteId);if(!s||!value)return null;
 const first=allowed(s,initial,"search"),prev=allowed(s,current,"search"),next=allowed(s,value,"search");
 if(!first||!prev||!next)return null;
 // Follow explicit pagination only, not a link that changes the candidate's search,
 // has additional opaque tracking parameters, or revisits an earlier page.
 const keys=["page","p","pageNumber","start","offset"];
 const base=[...first.searchParams.keys()];
 if([...next.searchParams.keys()].some(k=>next.searchParams.getAll(k).length!==1||!base.includes(k)&&!keys.includes(k)))return null;
 if(base.some(k=>next.searchParams.get(k)!==first.searchParams.get(k)))return null;
 const paging=keys.filter(k=>next.searchParams.has(k));
 if(paging.length!==1)return null;
 const k=paging[0],raw=next.searchParams.get(k),old=prev.searchParams.get(k)||(["start","offset"].includes(k)?"0":"1");
 if(!/^\d{1,4}$/.test(raw)||Number(raw)<=Number(old)||Number(raw)>1000)return null;
 return next;
}
export function browserDetailLinks(siteId,values){
 const s=byId(siteId);return s?[...new Set(values.slice(0,1000).map(v=>allowed(s,v,"detail")?.href).filter(Boolean))].slice(0,10):[];
}
export function isBrowserInstalled(){try{import.meta.resolve("playwright");return true;}catch{return false;}}
export async function launchChromium(options={}){return (await loadChromium()).launch({chromiumSandbox:true,timeout:15000,...options});}
async function loadChromium(){try{return (await import("playwright")).chromium;}catch{throw bad("Navigateur absent : lance npm run setup:browser.",503);}}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// Navigation lecture seule sur une seule origine : robots.txt, rythme, pas de connexion, arrêt sur contrôle d'accès.
// `session` : fenêtre suivie par le candidat (browser-service.mjs). Le temps passé en pause est rendu à la lecture.
export async function openPublicSite(origin,{permit,ready=async()=>{},transport=null,launch,wait=sleep,timeout=60000,session=null}){
 let stopAt=Date.now()+timeout;const remaining=()=>Math.min(12000,stopAt-Date.now());
 let browser,policy=null,nextAt=0;const permitted=new Set([origin+"/robots.txt"]);
 const start=session?()=>session.launch():launch,chromium=start?null:await loadChromium(),pass=outgoing("Navigateur");
 try{browser=await (start?start():chromium.launch({headless:true,chromiumSandbox:true,timeout:15000}));}
 catch(e){pass.done();if(session?.closing())throw session.closing();if(e.status)throw e;throw bad("Chromium indisponible : vérifie npm run setup:browser, les dépendances système et le sandbox.",503);}
 let timer=null;const arm=()=>{clearTimeout(timer);timer=setTimeout(()=>{browser.close().catch(()=>{});},Math.max(1,stopAt-Date.now()));timer.unref?.();};arm();
 // Pause ou intervention : le minuteur s'arrête, puis reprend avec le temps qui restait.
 const off=async work=>{clearTimeout(timer);const from=Date.now();try{return await work();}finally{stopAt+=Date.now()-from;arm();}};
 pass.signal.addEventListener("abort",()=>{browser.close().catch(()=>{});},{once:true});
 const close=async()=>{clearTimeout(timer);pass.done();session?.leaving();await browser.close().catch(()=>{});};
 try{
  const context=await browser.newContext({acceptDownloads:false,serviceWorkers:"block",locale:"fr-FR",userAgent:"JobPilot/2.7 (public job search)",permissions:[]});
  // No third-party requests, form writes, media or WebSockets in this context.
  await context.routeWebSocket("**/*",ws=>ws.close());
  await context.route("**/*",async route=>{
   const req=route.request(),u=permit(req.url());
   if(!u||!["GET","HEAD"].includes(req.method())||(session?.visible?["media"]:["image","media","font"]).includes(req.resourceType())||(req.isNavigationRequest()&&!permitted.has(u.href)))return route.abort();
   // Do not let Chromium follow a redirect outside this policy, including for
   // subresources. Render the original HTTP response; no direct job API is called.
   try{
    // Site choisi par l'utilisateur : la page vient par l'adresse que nous avons vérifiée, pas par celle du navigateur.
    if(transport){const page=await transport(u);return page.status>=300&&page.status<400?await route.abort():await route.fulfill(page);}
    const response=await route.fetch({maxRedirects:0,maxRetries:0,timeout:Math.max(1,remaining())});
    try{if(response.status()>=300&&response.status()<400)return await route.abort();return await route.fulfill({response});}finally{await response.dispose();}}
   catch{await route.abort().catch(()=>{});}
  });
  const page=await context.newPage();
  // Fenêtre visible : un bandeau dit qui lit. Il vit hors du texte de la page, qui n'est donc pas modifié.
  if(session?.visible)await page.addInitScript(()=>{addEventListener("DOMContentLoaded",()=>{const host=document.createElement("div");host.attachShadow({mode:"closed"}).innerHTML='<div style="position:fixed;inset:auto 0 0 0;z-index:2147483647;padding:8px 14px;font:600 14px system-ui;background:#16243f;color:#fff">JobPilot lit cette page pour toi. Pause, reprise et fermeture : écran Navigateur de JobPilot.</div>';document.documentElement.append(host);});}).catch?.(()=>{});
  async function visit(url,{read=readBrowserDocument,isRobots=false}={}){
   const u=permit(url);if(!u||!isRobots&&!policy?.allows(u))throw bad("Navigation non autorisée par robots.txt.",403);
   if(session)await off(()=>session.step(isRobots?"Lecture des règles du site":"Lecture d’une page",u.href));
   if(Date.now()<nextAt)await wait(nextAt-Date.now());
   if(remaining()<=0)throw bad("Budget de navigation atteint.",504);
   if(pass.signal.aborted)throw pass.signal.reason;outgoing("Navigateur").done(); // droit relu à chaque page
   permitted.clear();permitted.add(u.href);
   let response;try{response=await page.goto(u.href,{waitUntil:"domcontentloaded",timeout:remaining()});}catch{if(session?.closing())throw session.closing();throw bad("Page indisponible ou redirection bloquée.",502);}
   nextAt=Date.now()+(policy?.delay||1000);
   if(!response||page.url()!==u.href)throw bad("Redirection ou réponse non vérifiée.",403);
   if(isRobots&&[404,410].includes(response.status()))return "";
   if(response.status()===429)throw quotaReached("Accès navigateur : HTTP 429.",response.headers?.()["retry-after"]);
   if(!response.ok())throw bad("Accès navigateur : HTTP "+response.status(),response.status());
   if(isRobots){const body=await response.text();if(body.length>200000||/<html|<!doctype/i.test(body))throw bad("robots.txt non vérifiable.",403);return body;}
   // Hydration may insert structured data or links after DOMContentLoaded.
   await ready(page,u,remaining);
   let doc=await page.evaluate(read);
   const controlled=d=>/captcha|access denied|verify you are human|vérifiez que vous êtes humain|connexion requise|just a moment/i.test(d.title+" "+d.body);
   if(controlled(doc)){
    // Le candidat agit lui-même dans la fenêtre, puis demande de relire. JobPilot ne résout rien et ne réessaie pas seul.
    const again=session&&await off(()=>session.intervene("Le site demande de vérifier que tu es humain ou de te connecter."));
    if(again&&permit(page.url()))doc=await page.evaluate(read);
    if(controlled(doc))throw bad("Contrôle d’accès détecté. Intervention manuelle nécessaire.",403);
   }
   return doc;
  }
  policy=robotsPolicy(await visit(origin+"/robots.txt",{isRobots:true}));
  if(policy.delay>5000)throw bad("Délai robots.txt trop long pour le budget local ; recherche arrêtée.",403);
  return {visit,close};
 }catch(e){await close();throw e;}
}
export async function searchBrowser(siteId,query,{launch,wait=sleep,timeout=60000,session=null}={}){
 const s=byId(siteId),q=watchSettings(query);if(!s||!q.keywords)throw bad("Site ou mots-clés invalides.");
 let site=null;const results=[];let limited=true,partialError="",stopped=null;
 const diagnostics={pages:0,links:0,details:0,skipped:0,parsed:0,pagination:"not-needed"};
 const ready=async(page,u,remaining)=>{if(page.waitForFunction)await page.waitForFunction(({detail,pattern})=>detail?!!document.querySelector('script[type="application/ld+json"],[itemtype*="JobPosting"],main h1'):[...document.querySelectorAll("a[href]")].slice(0,1000).some(a=>new RegExp(pattern).test(a.pathname)),{detail:s.detail.test(u.pathname),pattern:s.detail.source},{timeout:Math.max(1,Math.min(2500,remaining()))}).catch(()=>{});};
 try{
  site=await openPublicSite(s.origin,{permit:url=>allowed(s,url),ready,launch,wait,timeout,session});const {visit}=site;
  const search=new URL(s.searchPath,s.origin);search.search=new URLSearchParams(Object.entries(s.params(q)).filter(([,v])=>v));
  const links=new Set();let next=search;
  for(let i=0;i<q.pages&&next;i++){
   const doc=await visit(next.href);diagnostics.pages++;
   const batch=browserDetailLinks(siteId,doc.links).filter(l=>!links.has(l)).slice(0,10-links.size);
   for(const l of batch)links.add(l);
   diagnostics.links=links.size;
   // Process each page before continuing. If a later page is blocked, the
   // already-read compatible offers survive, and no further visits are made.
   for(const link of batch){
    const detail=await visit(link);diagnostics.details++;
    const job=extractBrowserJob(siteId,link,detail,q);
    if(job){results.push(job);diagnostics.parsed++;}else diagnostics.skipped++;
    session?.progress({seen:1,kept:job?1:0});
   }
   if(links.size===10||i+1===q.pages){diagnostics.pagination="budget";break;}
   const n=nextBrowserPage(siteId,search.href,next.href,doc.next);
   diagnostics.pagination=n?"followed":doc.next||doc.nextAmbiguous?"rejected":"unavailable";
   next=n;
  }
  // An empty schema or a selector mismatch is not proof of no vacancies.
  if(!results.length)partialError="Aucune annonce explicite compatible récupérée ; couverture non vérifiée.";
  else if(diagnostics.skipped)partialError=diagnostics.skipped+" fiche(s) non récupérables ou non compatibles.";
 }catch(e){if(!results.length){session?.end(e);throw Object.assign(e,{diagnostics});}partialError=e.message;stopped=e;}
 finally{await site?.close();}
 session?.end(null,partialError);
 return {results,total:results.length,limited,diagnostics,...(partialError?{partialError}:{}),...(stopped?{stopped,...(stopped.retryAt?{retryAt:stopped.retryAt}:{})}:{})};
}
