import {retryAfter} from "./deferral.mjs";
import {safeUrl,normalize} from "../public/core.mjs";
import {watchSettings,mapAdzuna} from "./watch.mjs";

const TOKEN="https://entreprise.francetravail.fr/connexion/oauth2/access_token?realm=/partenaire";
const SEARCH="https://api.francetravail.io/partenaire/offresdemploi/v2/offres/search";
const PAGE=50;
const clip=(v,n)=>String(v??"").trim().slice(0,n);
const error=(message,status=502)=>Object.assign(Error(message),{status});
const dept=/^(?:0[1-9]|[1-8][0-9]|9[0-5]|2[AB]|97[1-6])$/;
export const frenchLocation=loc=>{
 const normalized=normalize(loc);
 if(!normalized||normalized==="france")return {};
 if(["ile de france","idf"].includes(normalized))return {region:"11"};
 const codes=String(loc).trim().toUpperCase().split(/[,;\s]+/);
 if(codes.length<=8&&codes.every(x=>dept.test(x)))return {departement:codes.join(",")};
 return {local:normalized};
};
export function mapFranceTravail(row){
 const id=clip(row?.id,100);
 if(!/^[a-zA-Z0-9_-]+$/.test(id))return null;
 const official="https://candidat.francetravail.fr/offres/recherche/detail/"+id;
 const base=mapAdzuna({title:row.intitule,company:{display_name:row.entreprise?.nom||"Entreprise non communiquée"},location:{display_name:row.lieuTravail?.libelle},redirect_url:official,description:row.description,id});
 if(!base)return null;
 const requirements=Array.isArray(row.competences)?row.competences.slice(0,40).map(x=>clip(x?.libelle,200)).filter(Boolean):[];
 const origin=safeUrl(row.origineOffre?.urlOrigine);
 const experience=clip(row.experienceLibelle,200)||(row.experienceExige==="D"?"Débutant accepté":"À vérifier");
 const code=clip(row.typeContrat,20);
 return {...base,source:"France Travail",sourceId:id,published:clip(row.dateCreation,50),contract:clip([code,row.typeContratLibelle].filter(Boolean).join(" · "),100),experience,salary:clip(row.salaire?.libelle,150),skills:clip(requirements.join(", "),2000),postalCode:clip(row.lieuTravail?.codePostal,10),communeCode:clip(row.lieuTravail?.commune,10),sources:[{source:"France Travail",sourceId:id,url:official},...(origin&&origin!==official?[{source:"Annonce d’origine",url:origin}]:[])]};
}

export function franceTravailClient({credentials,fetcher=fetch,clock=Date.now}={}){
 let cached=null,pausedUntil=0;
 const clear=()=>{cached=null;pausedUntil=0;};
 const request=async(url,options)=>{
  try{return await fetcher(url,{...options,redirect:"error",signal:AbortSignal.timeout(20000)});}
  catch(e){if(e.internal)throw e;throw error("France Travail : connexion indisponible.");}
 };
 const check=r=>{
  if(r.status===429){
   pausedUntil=retryAfter(r.headers.get("Retry-After"),{now:clock()});
  }
  if(!r.ok)throw Object.assign(error(r.status===429?"France Travail : quota atteint, réessaie plus tard.":[401,403].includes(r.status)?"France Travail : identifiants ou autorisation API refusés.":"France Travail : erreur HTTP "+r.status,r.status),r.status===429?{retryAt:pausedUntil}:{});
 };
 const json=async r=>{try{return await r.json();}catch{throw error("France Travail : réponse JSON invalide.");}};
 async function token(){
  const c=credentials?.();
  if(!c?.clientId||!c?.clientSecret)throw error("Configure France Travail dans Veille.",400);
  if(cached&&cached.until>clock()+30000)return cached.value;
  const r=await request(TOKEN,{method:"POST",headers:{Accept:"application/json","Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"client_credentials",client_id:c.clientId,client_secret:c.clientSecret,scope:"api_offresdemploiv2 o2dsoffre"})});
  check(r);const d=await json(r);
  if(typeof d?.access_token!=="string"||!d.access_token||d.access_token.length>10000||/[\r\n]/.test(d.access_token))throw error("France Travail : jeton OAuth invalide.");
  cached={value:d.access_token,until:clock()+Math.max(0,Math.min(Number(d.expires_in)||0,86400))*1000};return cached.value;
 }
 async function search(query){
  if(clock()<pausedUntil)throw Object.assign(error("France Travail : quota atteint, source temporairement en pause.",429),{retryAt:pausedUntil});
  const q=watchSettings(query),loc=frenchLocation(q.location),seen=new Set(),results=[];
  if(!q.keywords)throw error("Indique au moins un mot-clé.",400);
  let total=0,limited=false;
  for(let page=0;page<q.pages;page++){
   const url=new URL(SEARCH);
   url.search=new URLSearchParams({motsCles:q.keywords,publieeDepuis:String(q.days),range:`${page*PAGE}-${(page+1)*PAGE-1}`,...(loc.region?{region:loc.region}:loc.departement?{departement:loc.departement}:{})});
   const get=async()=>request(url,{headers:{Accept:"application/json",Authorization:"Bearer "+await token()}});
   let r=await get();
   if(r.status===401){clear();r=await get();}
   check(r);if(r.status===204)break;
   const d=await json(r);if(!Array.isArray(d?.resultats))throw error("France Travail : format de résultats inattendu.");
   const m=String(r.headers.get("Content-Range")||"").match(/(\d+)\s*-\s*(\d+)\s*\/\s*(\d+)$/);
   total=m?Math.max(total,Number(m[3])):total+d.resultats.length;
   for(const row of d.resultats.slice(0,PAGE)){
    const j=mapFranceTravail(row);
    if(!j||seen.has(j.sourceId))continue;seen.add(j.sourceId);
    if(loc.local&&!normalize(j.location).includes(loc.local))continue;
    results.push(j);
   }
   limited=!!loc.local||(m?Number(m[2])+1<Number(m[3]):d.resultats.length>=PAGE);
   if(d.resultats.length<PAGE||m&&Number(m[2])+1>=Number(m[3]))break;
  }
  return {results,total,limited};
 }
 async function checkOffer(id){
  if(typeof id!=="string"||id.length>100||!/^[A-Za-z0-9_-]+$/.test(id))throw error("Identifiant France Travail invalide.",400);
  if(clock()<pausedUntil)throw Object.assign(error("France Travail : quota atteint, source temporairement en pause.",429),{retryAt:pausedUntil});
  const url=SEARCH.slice(0,-"/search".length)+"/"+encodeURIComponent(id);
  const get=async()=>request(url,{headers:{Accept:"application/json",Authorization:"Bearer "+await token()}});
  let r=await get();if(r.status===401){clear();r=await get();}
  if(r.status===404||r.status===410)return {state:"missing",reason:"Référence indisponible (HTTP "+r.status+")."};
  check(r);if(r.status===204)return {state:"unknown",reason:"Réponse vide."};
  const d=await json(r);if(String(d?.id??"")!==id||typeof d.intitule!=="string"||!d.intitule.trim())return {state:"unknown",reason:"Référence non confirmée par la réponse."};
  return {state:"published",reason:"Annonce retournée par l’API officielle."};
 }
 return {search,checkOffer,clear};
}
