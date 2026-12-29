import {safeUrl} from "../public/core.mjs";
import {retryAfter} from "./deferral.mjs";
import {selectionCriteria} from "./criteria.mjs";

const text=(v,n=300)=>String(v??"").trim().slice(0,n);
const bounded=(v,d,min,max)=>Math.max(min,Math.min(max,Number.isFinite(Number(v))?Math.trunc(Number(v)):d));
export function watchSettings(input={}){
 const keywords=text(input.keywords,180),location=text(input.location,150);
 return {...selectionCriteria(input),keywords,location,days:bounded(input.days,14,1,30),pages:bounded(input.pages,1,1,2),auto:input.auto===true,intervalHours:bounded(input.intervalHours,24,12,168)};
}
function plain(s){return text(s,40000).replace(/<[^>]*>/g," ").replace(/&(?:amp|lt|gt|quot|#39);/g,x=>({"&amp;":"&","&lt;":"<","&gt;":">","&quot;":'"',"&#39;":"'"}[x])).replace(/\s+/g," ").trim();}
function category(title){const t=title.toLowerCase();if(/\bqa\b|testeur|recette|quality assurance|devops|\bsre\b|cloud|production|exploitation/.test(t))return "QA / Test / DevOps";if(/\bdba\b|database|base de donn/.test(t))return "Bases de données";if(/data|\bbi\b|business intelligence/.test(t))return "Data / BI";if(/développeur|developer|full.?stack|backend|front.?end/.test(t))return "Développement";if(/support|technico.fonctionnel|helpdesk|systeme|système|informatique|\bsi\b/.test(t))return "Support / SI";if(/comptab|finance|controle de gestion|contrôle de gestion/.test(t))return "Finance / gestion";if(/hotel|hôtel|réception|restaur|touris/.test(t))return "Hôtellerie / restauration";if(/logist|magasin|entrepôt|transport/.test(t))return "Logistique / transport";if(/commercial|vente|commerce/.test(t))return "Commerce / vente";if(/rh|ressources humaines|paie/.test(t))return "RH / administration";return "Autres métiers";}
export function mapAdzuna(row){
 if(!row||typeof row!=="object")return null;
 const title=plain(row.title).slice(0,300),company=text(row.company?.display_name,200),url=safeUrl(row.redirect_url);
 if(!title||!company||!url)return null;
 const salary=[false,0,"0"].includes(row.salary_is_predicted)&&Number(row.salary_min)>0&&Number(row.salary_max)>0&&Number(row.salary_min)<=Number(row.salary_max)?Math.round(row.salary_min)+"–"+Math.round(row.salary_max)+" €/an (à vérifier)":"";
 return {title,company,url,location:text(row.location?.display_name,200),description:plain(row.description),category:category(title),source:"Adzuna",sourceId:text(row.id,150),published:text(row.created,50),contract:row.contract_type==="permanent"?"CDI (à vérifier)":row.contract_type==="contract"?"Contrat / mission":"",salary,experience:"À vérifier"};
}
export async function searchAdzuna(credentials,query,{fetcher=fetch}={}){
 if(!credentials?.appId||!credentials?.appKey)throw Error("Configure les identifiants Adzuna dans Veille.");
 const q=watchSettings(query);if(!q.keywords)throw Error("Indique au moins un mot-clé.");
 const results=[],seen=new Set();let total=0;
 for(let page=1;page<=q.pages;page++){
  const u=new URL("https://api.adzuna.com/v1/api/jobs/fr/search/"+page);
  const params={app_id:credentials.appId,app_key:credentials.appKey,what:q.keywords,results_per_page:"20",max_days_old:String(q.days),sort_by:"date"};
  if(q.location)params.where=q.location;
  u.search=new URLSearchParams(params);
  let r;try{r=await fetcher(u,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(20000),redirect:"error"});}catch(e){if(e.internal)throw e;throw Error("Adzuna est indisponible : vérifie la connexion puis réessaie.");}
  if(!r.ok)throw Object.assign(Error(r.status===429?"Quota Adzuna atteint. Réessaie plus tard.":r.status===401||r.status===403?"Identifiants ou accès Adzuna refusés.":"Adzuna : erreur HTTP "+r.status),{status:r.status,...(r.status===429?{retryAt:retryAfter(r.headers?.get?.("Retry-After"))}:{})});
  let d;try{d=await r.json();}catch{throw Error("Réponse Adzuna invalide.");}
  if(!Array.isArray(d.results))throw Error("Réponse Adzuna inattendue.");
  total=Number(d.count)||total;
  for(const item of d.results){const row=mapAdzuna(item);if(row&&!seen.has(row.sourceId||row.url)){seen.add(row.sourceId||row.url);results.push(row);}}
  if(d.results.length<20)break;
 }
 return {results,total};
}

// Only known job-board hosts and vacancy-shaped paths; links are never fetched.
export function offerLinks(value){
 const out=new Set();
 for(let raw of String(value??"").match(/https?:\/\/[^\s<>"'\])]+/gi)||[]){
  raw=raw.replace(/[.,;:]+$/,"").replace(/&amp;/g,"&");
  try{
   const u=new URL(raw),h=u.hostname.toLowerCase(),p=u.pathname.toLowerCase();
   if(u.protocol!=="https:"||u.username||u.password)continue;
   const host=d=>h===d||h.endsWith("."+d);
   if((host("linkedin.com")&&p.startsWith("/jobs/view/"))||(host("hellowork.com")&&/\/emplois\/\d+/.test(p))||(host("francetravail.fr")&&p.includes("/offres/recherche/detail/"))||(host("indeed.com")&&p.includes("/viewjob")&&u.searchParams.has("jk"))||(host("welcometothejungle.com")&&p.includes("/jobs/"))||(host("adzuna.fr")&&p.includes("/details/"))||(host("apec.fr")&&p.includes("/offres-emploi/"))||(host("jobs.lever.co")&&p.split("/").filter(Boolean).length>=2)||(host("boards.greenhouse.io")&&p.includes("/jobs/"))){
    u.hash="";for(const k of [...u.searchParams.keys()])if(/^utm_|^trk$|^trackingId$/i.test(k))u.searchParams.delete(k);out.add(u.toString());
   }
  }catch{}
  if(out.size>=30)break;
 }
 return [...out];
}
