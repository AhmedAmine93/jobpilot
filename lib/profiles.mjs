import {randomUUID} from "node:crypto";
import {CATEGORIES,analyze} from "../public/core.mjs";
import path from "node:path";
import fs from "node:fs";
import {emptyCandidate,validatedCandidate,candidateSkillEvidence} from "./candidate-profile.mjs";
const text=(v,n)=>String(v??"").trim().slice(0,n);
const stamp=()=>new Date().toISOString();
export const DEFAULT_PROFILE="principal";
const BASE={name:"Candidat",headline:"",location:"",cv:"",source:"Saisie locale"};
function invalid(message,status=400){throw Object.assign(Error(message),{status});}
export function profileRepository(db,{get,set,dataDir}){
 db.exec("CREATE TABLE IF NOT EXISTS cv_profiles(id TEXT PRIMARY KEY, payload TEXT NOT NULL)");
 const hydrate=p=>({...p,version:p.version??1,candidate:p.candidate??emptyCandidate()});
 const write=p=>db.prepare("INSERT INTO cv_profiles VALUES(?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload").run(p.id,JSON.stringify(p));
 const all=()=>db.prepare("SELECT payload FROM cv_profiles ORDER BY rowid").all().map(row=>hydrate(JSON.parse(row.payload)));
 const find=id=>{const row=db.prepare("SELECT payload FROM cv_profiles WHERE id=?").get(id);return row?hydrate(JSON.parse(row.payload)):null;};
 if(!all().length){const old=get("profile",BASE)||BASE;write({...BASE,...old,id:DEFAULT_PROFILE,label:"CV principal",family:"",createdAt:stamp(),updatedAt:stamp()});set("activeProfileId",DEFAULT_PROFILE);}
 const active=()=>find(get("activeProfileId",DEFAULT_PROFILE))||find(DEFAULT_PROFILE)||all()[0];
 const requireProfile=id=>{if(id&&typeof id!=="string")invalid("Identifiant de profil invalide.");const p=id?find(id):active();if(!p)invalid("Profil CV introuvable.",404);return p;};
 /** Refuse un autre profil que l'actif. Un identifiant inconnu ne désigne personne : la route répond comme avant. */
 const refuseOther=id=>{const p=typeof id==="string"&&id?find(id):null;if(p&&p.id!==active().id)invalid("Active le profil « "+p.label+" » pour lire ou modifier ses données.",403);};
 /** Profil nommé par une requête du PC : l'actif, ou un refus. */
 const own=id=>{const p=requireProfile(id);refuseOther(p.id);return p;};
 function create(input={}){
  if(all().length>=20)invalid("Maximum de 20 profils CV.");
  const label=text(input.label,90);if(!label)invalid("Donne un nom au nouveau profil.");
  const template=input.copyFrom?requireProfile(input.copyFrom):active();
  const p={...BASE,version:1,candidate:input.copyFrom?structuredClone(template.candidate):emptyCandidate(),id:randomUUID(),label,family:CATEGORIES.includes(input.family)?input.family:"",name:template.name,location:template.location,headline:input.copyFrom?template.headline:"",cv:input.copyFrom?template.cv:"",createdAt:stamp(),updatedAt:stamp()};
  write(p);if(input.activate!==false)set("activeProfileId",p.id);return p;
 }
 function update(id,input={}){
  const old=requireProfile(id),next={...old};
  if(input.expectedVersion!==undefined&&input.expectedVersion!==old.version)invalid("Profil modifié : recharge-le avant d’enregistrer.",409);
  for(const [k,max] of Object.entries({label:90,name:150,headline:150,location:200,cv:60000})){
   if(Object.hasOwn(input,k)){if(typeof input[k]!=="string")invalid("Champ CV invalide : "+k);next[k]=text(input[k],max);}
  }
  if(!next.label||!next.name)invalid("Nom du candidat et nom du profil requis.");
  if(Object.hasOwn(input,"family")){if(input.family!==""&&!CATEGORIES.includes(input.family))invalid("Famille de métier invalide.");next.family=input.family;}
  next.version=old.version+1;next.updatedAt=stamp();write(next);
  // Keep the legacy principal text available for an older local backup.
  if(next.id===DEFAULT_PROFILE)set("profile",{name:next.name,headline:next.headline,location:next.location,cv:next.cv,source:next.source});
  return next;
 }
 function updateCandidate(id,input){
  const old=requireProfile(id);
  if(!Number.isInteger(input?.expectedVersion)||input.expectedVersion!==old.version)invalid("Le profil a changé : recharge-le avant d’enregistrer.",409);
  const next={...old,candidate:validatedCandidate({...input.candidate,languages:input.candidate?.languages??old.candidate?.languages??[],target:{...old.candidate?.target,...input.candidate?.target}}),version:old.version+1,updatedAt:stamp()};
  write(next);return next;
 }
 function activate(id){const p=requireProfile(id);set("activeProfileId",p.id);return p;}
 function pdfPath(id){const p=requireProfile(id);return path.join(dataDir,p.id===DEFAULT_PROFILE?"CV-original.pdf":"cv-"+p.id+".pdf");}
 function summary(p){const {cv,candidate,...meta}=p;return {...meta,hasText:!!cv.trim(),hasOriginalPDF:fs.existsSync(pdfPath(p.id))};}
 function compare(job){return all().map(p=>{const a=candidateSkillEvidence(p,job);return {id:p.id,label:p.label,family:p.family,hasText:!!p.cv.trim(),index:a.index,profileCoverage:a.profileCoverage,criteria:a.criteria,matched:a.matched.length,gaps:a.gaps.length,familyMatch:p.family===job.category};}).sort((a,b)=>b.hasText-a.hasText||b.index-a.index||b.familyMatch-a.familyMatch||a.label.localeCompare(b.label,"fr"));}
 return {all,active,requireProfile,refuseOther,own,create,update,updateCandidate,activate,pdfPath,summary,compare};
}
