import {isRefusal,readDelay} from "./deferral.mjs";
import {UNTIL_CHECKED} from "./provider-pauses.mjs";
import {sourcesOf,boardReference,canonicalJobUrl} from "./job-identity.mjs";
const boardLabel=b=>(b.provider==="greenhouse"?"Greenhouse":"Lever")+" · "+b.company;
const segment=(v,max=100)=>typeof v==="string"&&v.length<=max&&/^[A-Za-z0-9_-]+$/.test(v);
const boardName=b=>b.provider==="greenhouse"?"Greenhouse":b.provider==="lever-eu"?"Lever EU":"Lever";
export const CLOSED_AVAILABILITY=Object.freeze(["Retirée présumée","Date limite dépassée"]);
const stamp=clock=>new Date(clock()).toISOString();
const unknown=reason=>({state:"unknown",reason});
export const sourceSignature=j=>JSON.stringify(sourcesOf(j));
export function verificationPlan(job,boards=[],ftEnabled=false){
 const result=[],keys=new Set(),covered=new Set(),others=[];
 const add=x=>{if(!keys.has(x.key)){keys.add(x.key);result.push(x);}};
 for(const x of sourcesOf(job)){
  let ref=boardReference(x.providerRef,x.sourceId);
  if(!ref&&x.sourceId.includes(":")){
   // Legacy imports: infer only when a single configured board has the original label and slug.
   const [slug,id,...rest]=x.sourceId.split(":");
   const candidates=boards.filter(b=>b.slug===slug&&boardLabel(b)===x.source);
   if(!rest.length&&candidates.length===1)ref=boardReference({provider:candidates[0].provider,board:slug,externalId:id},x.sourceId);
  }
  if(ref){
   const b=boards.find(b=>b.provider===ref.provider&&b.slug===ref.board);
   if(b&&x.url)covered.add(x.url);
   const key=ref.provider+":"+ref.board+":"+ref.externalId;
   add({key,source:boardName(ref)+" · "+(b?.company||ref.board),provider:ref.provider,ref,allowed:!!b,reason:b?"":"Tableau non configuré."});
   continue;
  }
  const ftId=x.source==="France Travail"&&segment(x.sourceId)?x.sourceId:"";
  if(ftId&&x.url===canonicalJobUrl("https://candidat.francetravail.fr/offres/recherche/detail/"+ftId)){
   add({key:"france-travail:"+ftId,source:"France Travail",provider:"france-travail",ref:{externalId:ftId},allowed:ftEnabled,reason:ftEnabled?"":"Accès France Travail non configuré."});
   continue;
  }
  others.push(x);
 }
 // Le lien d'origine donné par France Travail peut être l'annonce déjà vérifiée sur le tableau de l'entreprise.
 for(const x of others)if(!x.url||!covered.has(x.url))add({key:"unverified:"+JSON.stringify([x.source,x.sourceId,x.url]),source:x.source,provider:null,allowed:false,reason:"Pas de vérification automatique pour cette référence."});
 if(!result.length)add({key:"unverified:no-source",source:"Annonce",provider:null,allowed:false,reason:"Aucune référence vérifiable."});
 return result;
}
function deadline(value,clock){
 if(typeof value!=="string"||!/^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value))return null;
 const n=Date.parse(value),date=value.slice(0,10);if(!Number.isFinite(n)||new Date(date).toISOString().slice(0,10)!==date)return null;
 return n<=clock()?new Date(n).toISOString():null;
}
const retryAfter=(header,clock)=>readDelay(header,{now:clock(),fallbackMs:900000});
export async function checkBoardReference(ref,{fetcher=fetch,clock=Date.now}={}){
 const x=boardReference(ref,ref?.board+":"+ref?.externalId);if(!x)return unknown("Identifiant ATS invalide.");
 const gh=x.provider==="greenhouse",domain=gh?"https://boards-api.greenhouse.io":x.provider==="lever-eu"?"https://api.eu.lever.co":"https://api.lever.co";
 const url=gh?domain+"/v1/boards/"+x.board+"/jobs/"+x.externalId:domain+"/v0/postings/"+x.board+"/"+x.externalId;
 let r;try{r=await fetcher(url,{method:"GET",headers:{Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(8000)});}catch{return unknown("Connexion à la source indisponible.");}
 if([404,410].includes(r.status))return {state:"missing",reason:"Référence indisponible (HTTP "+r.status+")."};
 if(!r.ok){
  return {...unknown("Source non vérifiée (HTTP "+r.status+")."),httpStatus:r.status,...(r.status===429?retryAfter(r.headers.get("Retry-After"),clock):{})};
 }
 let d;try{d=await r.json();}catch{return unknown("Réponse de la source invalide.");}
 if(String(d?.id??"")!==x.externalId||typeof (gh?d.title:d.text)!=="string"||!(gh?d.title:d.text).trim())return unknown("Référence non confirmée par la réponse.");
 const passed=gh?deadline(d.application_deadline,clock):null;
 if(passed)return {state:"deadline",reason:"Échéance explicite du fournisseur dépassée.",deadline:passed};
 return {state:"published",reason:"Annonce retournée par l’API ATS."};
}
export function summarizeChecks(checks){
 if(checks.some(x=>x.state==="published"))return {summary:"published",availability:"Consultable"};
 if(checks.length&&checks.every(x=>x.state==="deadline"))return {summary:"deadline",availability:"Date limite dépassée"};
 if(checks.length&&checks.every(x=>["missing","deadline"].includes(x.state)))return {summary:"missing",availability:"Retirée présumée"};
 return {summary:"unknown",availability:"Non confirmée"};
}
// Mêmes pauses que la recherche : un quota vaut pour le service, un refus pour ce tableau. France Travail n'a qu'une clé.
const pauseKey=x=>x.provider==="france-travail"?"francetravail":x.provider,accessKey=x=>x.provider==="france-travail"?"francetravail":x.provider+":"+x.ref.board;
/** Ce service attend-il encore, à cause d'un quota ou d'un refus non vérifié ? */
export const onHold=(x,pauses,now)=>[pauseKey(x),accessKey(x)].some(k=>(pauses.get(k)||0)>now);
export function verificationContext(max=20,pauseUntil=new Map()){return {remaining:max,cache:new Map(),paused:new Set(),pauseUntil};}
export async function verifyJobAvailability(job,{boards=[],franceTravail=null,fetcher=fetch,clock=Date.now,context=verificationContext(),canContinue=()=>true}={}){
 const checks=[];
 for(const x of verificationPlan(job,boards,!!franceTravail)){
  if(!canContinue())return {interrupted:true};
  let r;
  if(!x.allowed)r=unknown(x.reason);
  else if(context.cache.has(x.key))r=context.cache.get(x.key);
  else if(context.paused.has(x.provider)||onHold(x,context.pauseUntil,clock()))r=unknown("Fournisseur temporairement en pause dans ce lot.");
  else if(context.remaining<=0)r=unknown("Limite de vérifications du lot atteinte.");
  else{
   context.remaining--;
   try{r=x.provider==="france-travail"?await franceTravail.checkOffer(x.ref.externalId):await checkBoardReference(x.ref,{fetcher,clock});}
   catch(e){r={...unknown("Vérification de la source non aboutie"+(Number.isInteger(e.status)?" (HTTP "+e.status+")":"")+"."),httpStatus:e.status,retryAt:e.retryAt,doubtful:e.doubtful};}
   if([401,403,429].includes(r.httpStatus))context.paused.add(x.provider);
   if(r.httpStatus===429)context.pauseUntil.set(pauseKey(x),Number.isFinite(r.retryAt)?r.retryAt:clock()+900000,{kind:"quota",reason:r.reason,doubtful:!!r.doubtful});
   if(isRefusal({status:r.httpStatus}))context.pauseUntil.set(accessKey(x),UNTIL_CHECKED,{kind:"access",reason:r.reason});
   context.cache.set(x.key,r);
  }
  const {state,reason,deadline}=r;checks.push({source:x.source,provider:x.provider,state,reason,...(deadline?{deadline}:{})});
 }
 return {...summarizeChecks(checks),checkedAt:stamp(clock),checks};
}
export function applyVerification(job,report){
 const entry={checkedAt:report.checkedAt,summary:report.summary,availability:report.availability};
 const history=[...(Array.isArray(job.health?.history)?job.health.history:[]),entry].slice(-20);
 return {...job,availability:report.availability,health:{...report,history},...(report.summary==="published"?{lastSeenAt:report.checkedAt}:{})};
}
// Positive observation from a server-side search is weaker than a detail check.
export function observeSearchResult(job,incoming,checkedAt){
 const seen=sourcesOf(incoming).map(x=>x.source).filter(Boolean);
 const availability=CLOSED_AVAILABILITY.includes(job.availability)?"À revérifier":job.availability;
 return {...job,availability,lastSeenAt:checkedAt,lastSeenSources:[...new Set(seen)].slice(0,12)};
}
