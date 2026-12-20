const fold=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
export function selectionCriteria(v={}){
 const experience=v.maxExperience===""||v.maxExperience==null?null:Number(v.maxExperience);
 const minSalary=v.minSalary===""||v.minSalary==null?null:Number(v.minSalary);
 return {maxExperience:Number.isFinite(experience)&&experience>=0&&experience<=50?Math.floor(experience):null,minSalary:Number.isFinite(minSalary)&&minSalary>=0&&minSalary<=500000?Math.floor(minSalary):null,contract:["CDI","CDD","Alternance","Stage","Intérim","Freelance"].includes(v.contract)?v.contract:"",remote:v.remote===true,strictUnknown:v.strictUnknown===true};
}
export function experienceYears(job){
 const raw=fold(job.experience),desc=fold(job.description);
 if(/debutant accepte|sans experience|aucune experience|entry level/.test(raw))return 0;
 // Only explicit minima or experience fields, never numbers in arbitrary descriptions (e.g. salary, project duration).
 const explicit=raw.match(/(?:^|\s)(\d{1,2})(?:\s*[-–àa]\s*\d{1,2})?\s*(?:ans?|years?)\b/);
 if(explicit)return Number(explicit[1]);
 const matches=[...desc.matchAll(/\b(\d{1,2})(?:\s*[-–àa]\s*\d{1,2})?\s*(?:ans?|years?)\s*(?:d['’ ]?experience|of experience|experience)\b/g)].map(m=>Number(m[1]));
 return matches.length?Math.max(...matches):null;
}
export function filterOffer(job,query={}){
 const q=selectionCriteria(query),unknown=[],excluded=[];
 const compare=(label,found,pass)=>{if(found==null)unknown.push(label);else if(!pass(found))excluded.push(label);};
 if(q.maxExperience!=null)compare("expérience",experienceYears(job),n=>n<=q.maxExperience);
 if(q.contract){const actual=fold(job.contract),wanted=fold(q.contract);const known=/\b(cdi|cdd|alternance|stage|interim|freelance|permanent|internship|apprenticeship)\b/.test(actual);compare("contrat",known?actual:null,v=>v.includes(wanted)||wanted==="cdi"&&v.includes("permanent")||wanted==="stage"&&v.includes("internship")||wanted==="alternance"&&v.includes("apprenticeship"));}
 if(q.minSalary!=null){
  const raw=fold(job.salary).replace(/(\d)[\s\u00a0](?=\d{3}\b)/g,"$1"),matches=[...raw.matchAll(/\b(\d+(?:[.,]\d+)?)\s*(k)?/g)].map(m=>Number(m[1].replace(",","."))*(m[2]||/\bk\b|\d+k\b/.test(raw)&&Number(m[1].replace(",","."))<1000?1000:1));
  const annual=/\/an|annuel|par an|year|k\b/.test(raw)&&matches.length?matches[0]:null;compare("salaire annuel minimum",annual,n=>n>=q.minSalary);
 }
 if(q.remote){const r=fold(job.remote||job.description);compare("télétravail",/pas de teletravail|sans teletravail|sur site uniquement|on.site only/.test(r)?false:/teletravail|remote|hybrid|hybride/.test(r)?true:null,v=>v);}
 return {pass:excluded.length===0&&(!q.strictUnknown||unknown.length===0),unknown,excluded};
}
