import {normalize,extractSkills,analyze} from "../public/core.mjs";
import {filterOffer} from "./criteria.mjs";
import {watchSettings} from "./watch.mjs";

const invalid=message=>{throw Object.assign(Error(message),{status:400});};
const record=v=>v&&typeof v==="object"&&!Array.isArray(v);
const text=(v,max,label,required=false)=>{
 if(v==null)v="";
 if(typeof v!=="string"||v.length>max||required&&!v.trim())invalid(label+" : champ invalide.");
 return v.trim();
};
const list=(v,max,label)=>{if(!Array.isArray(v)||v.length>max)invalid(label+" : maximum "+max+" éléments.");return v;};
const id=v=>{if(typeof v!=="string"||!/^[a-zA-Z0-9_-]{1,80}$/.test(v))invalid("Identifiant de référence invalide.");return v;};
const date=v=>{const s=text(v,10,"Date");if(s&&(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s))invalid("Date invalide.");return s;};
const period=(start,end)=>{if(start&&end&&start>end)invalid("La date de fin précède la date de début.");};
const unique=(values,label)=>{if(new Set(values).size!==values.length)invalid(label+" : doublon.");};
export const SKILL_LEVELS=["Aucune pratique","Notions","Pratique assistée","Autonome","Avancé","Expert"];
export const QUALIFICATION_STATES=["visée","en cours","obtenue","expirée"];
export const emptyCandidate=()=>({skills:[],experiences:[],degrees:[],certifications:[],languages:[],target:{keywords:"",location:"",days:14,maxExperience:null,minSalary:null,contract:"",remote:false,strictUnknown:false,coverageGoal:90}});
export function validatedCandidate(input){
 if(!record(input))invalid("Profil structuré invalide.");
 const {skills=[],experiences=[],degrees=[],certifications=[],languages=[],target={}}=input;
 const checkedSkills=list(skills,80,"Compétences").map(s=>{
  if(!record(s))invalid("Compétence invalide.");
  if(s.level!==null&&(!Number.isInteger(s.level)||s.level<0||s.level>5))invalid("Niveau : 0 à 5 ou inconnu.");
  return {id:id(s.id),name:text(s.name,100,"Compétence",true),level:s.level};
 });
 unique(checkedSkills.map(s=>s.id),"Identifiants de compétence");unique(checkedSkills.map(s=>normalize(s.name)),"Compétences");
 if(checkedSkills.some(s=>!normalize(s.name)))invalid("Nom de compétence invalide.");
 const skillIds=new Set(checkedSkills.map(s=>s.id));
 const links=v=>{const ids=list(v??[],80,"Compétences liées").map(id);unique(ids,"Compétences liées");if(ids.some(x=>!skillIds.has(x)))invalid("Compétence associée inexistante.");return ids;};
 const exp=list(experiences,40,"Expériences").map(e=>{if(!record(e))invalid("Expérience invalide.");const start=date(e.start),end=date(e.end);period(start,end);return {id:id(e.id),title:text(e.title,150,"Intitulé",true),organization:text(e.organization,150,"Organisation"),start,end,description:text(e.description,1500,"Missions"),skillIds:links(e.skillIds)};});
 const qualifications=(rows,label)=>list(rows,40,label).map(q=>{
  if(!record(q)||!QUALIFICATION_STATES.includes(q.status))invalid(label+" : statut invalide.");
  const obtained=date(q.obtained),expiry=date(q.expiry);period(obtained,expiry);
  if(["obtenue","expirée"].includes(q.status)&&!obtained)invalid(label+" : date d’obtention requise.");
  if(["visée","en cours"].includes(q.status)&&obtained)invalid(label+" : une qualification non obtenue ne peut avoir une date d’obtention.");
  return {id:id(q.id),title:text(q.title,180,label,true),organization:text(q.organization,150,"Organisme"),status:q.status,obtained,expiry,skillIds:links(q.skillIds)};
 });
 const lang=list(languages,20,"Langues").map(l=>{if(!record(l)||!["A1","A2","B1","B2","C1","C2","natif","inconnu"].includes(l.level))invalid("Niveau de langue invalide.");return {name:text(l.name,60,"Langue",true),level:l.level,proof:text(l.proof,300,"Justification")};});unique(lang.map(l=>normalize(l.name)),"Langues");
 const ds=qualifications(degrees,"Diplômes"),cs=qualifications(certifications,"Certifications");
 unique([...checkedSkills,...exp,...ds,...cs].map(x=>x.id),"Identifiants");
 if(!record(target))invalid("Critères invalides.");
 for(const k of ["maxExperience","minSalary","days"]){const v=target[k];if(v!=null&&v!==""&&(!Number.isInteger(v)||v< (k==="days"?1:0)||v>({maxExperience:50,minSalary:500000,days:30}[k])))invalid("Critère numérique invalide : "+k);}
 if(target.contract&&!["CDI","CDD","Alternance","Stage","Intérim","Freelance"].includes(target.contract))invalid("Contrat invalide.");
 for(const k of ["remote","strictUnknown"])if(target[k]!==undefined&&typeof target[k]!=="boolean")invalid("Critère booléen invalide : "+k);
 const q=watchSettings({...target,keywords:text(target.keywords,180,"Mots-clés"),location:text(target.location,150,"Zone")});
 const {keywords,location,days,maxExperience,minSalary,contract,remote,strictUnknown,seniority,maxDistance,maxHours}=q;
 const coverageGoal=target.coverageGoal??90;if(!Number.isInteger(coverageGoal)||coverageGoal<1||coverageGoal>100)invalid("Objectif de couverture : 1 à 100.");
 return {skills:checkedSkills,experiences:exp,degrees:ds,certifications:cs,languages:lang,target:{keywords,location,days,maxExperience,minSalary,contract,remote,strictUnknown,coverageGoal,seniority,maxDistance,maxHours}};
}
export function candidateSkillEvidence(profile,job,today=new Date().toLocaleDateString("en-CA")){
 const a=analyze(job,String(profile.cv||"")),c=profile.candidate||emptyCandidate();
 const evidence=c.skills.filter(s=>Number.isInteger(s.level)&&s.level>0).flatMap(s=>{
  const names=new Set([normalize(s.name),...extractSkills(s.name).map(normalize)]);
  const wanted=a.wanted.filter(w=>names.has(normalize(w)));
  if(!wanted.length)return [];
  const sources=[
   ...c.experiences.filter(x=>x.skillIds.includes(s.id)).map(x=>({kind:"experience",id:x.id,title:x.title})),
   ...[["degree",c.degrees],["certification",c.certifications]].flatMap(([kind,rows])=>rows.filter(x=>x.skillIds.includes(s.id)&&x.status==="obtenue"&&(!x.expiry||x.expiry>=today)&&x.obtained<=today).map(x=>({kind,id:x.id,title:x.title})))
  ];
  return [{id:s.id,name:s.name,level:s.level,wanted,linkedSources:sources}];
 });
 const declaredMatches=[...new Set(evidence.flatMap(x=>x.wanted))],combined=[...new Set([...a.matched,...declaredMatches])];
 const coverageGoal=c.target?.coverageGoal??90,needed=Math.ceil(a.wanted.length*coverageGoal/100);
 return {...a,coverageGoal,coverageAssessment:{needed,sourceMatches:a.matched.length,possibleMatches:combined.length,state:!a.wanted.length?"unknown":a.matched.length>=needed?"met":combined.length>=needed?"review-evidence":"missing",missing:a.wanted.filter(x=>!combined.includes(x)),note:"Objectif de mots-clés reconnus, jamais une garantie ATS ; ne pas inventer d’acquis."},declaredMatches,profileCoverage:a.wanted.length?Math.round(combined.length/a.wanted.length*100):0,skillEvidence:evidence,criteria:filterOffer(job,c.target),profileVersion:profile.version??1};
}
export function candidateSearch(profile){
 const q=profile.candidate?.target||emptyCandidate().target;
 if(!q.keywords)invalid("Renseigne les métiers ou mots-clés du profil avant de créer une recherche.");
 return {...q,auto:false,label:"Profil : "+profile.label.slice(0,85),create:true};
}
