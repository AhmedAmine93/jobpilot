const fold=v=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
export function selectionCriteria(v={}){
 const experience=v.maxExperience===""||v.maxExperience==null?null:Number(v.maxExperience);
 const minSalary=v.minSalary===""||v.minSalary==null?null:Number(v.minSalary);
 const maxDistance=v.maxDistance===""||v.maxDistance==null?null:Number(v.maxDistance),maxHours=v.maxHours===""||v.maxHours==null?null:Number(v.maxHours);
 return {seniority:["junior","intermediaire","senior"].includes(v.seniority)?v.seniority:"",maxDistance:Number.isFinite(maxDistance)&&maxDistance>=0&&maxDistance<=500?maxDistance:null,maxHours:Number.isFinite(maxHours)&&maxHours>=1&&maxHours<=80?maxHours:null,maxExperience:Number.isFinite(experience)&&experience>=0&&experience<=50?Math.floor(experience):null,minSalary:Number.isFinite(minSalary)&&minSalary>=0&&minSalary<=500000?Math.floor(minSalary):null,contract:["CDI","CDD","Alternance","Stage","Intérim","Freelance"].includes(v.contract)?v.contract:"",remote:v.remote===true,strictUnknown:v.strictUnknown===true};
}
const duration="(\\d{1,2})(?:\\s*[-–àa]\\s*\\d{1,2})?\\s*(ans?|years?|mois|months?)\\b";
export function experienceYears(job){
 const raw=fold(job.experience),desc=fold(job.description);
 const years=m=>Number(m[1])/(["mois","month","months"].includes(m[2])?12:1);
 const explicit=raw.match(new RegExp("(?:^|\\s)"+duration));
 if(explicit)return years(explicit);
 const matches=[...desc.matchAll(new RegExp("\\b"+duration+"\\s*(?:d['’ ]?experience|of experience|experience)\\b","g"))].map(years);
 if(matches.length)return Math.max(...matches);
 if(/debutant accepte|sans experience|aucune experience|entry level/.test(raw)||/debutant accepte|aucune experience requise/.test(desc))return 0;
 return null;
}
export function annualSalary(job){
 const raw=fold(job.salary).replace(/(\d)[\s\u00a0\u202f](?=\d{3}\b)/g,"$1");
 if(/horaire|\/h\b|par heure|journalier|\/jour|tjm|hourly|daily/.test(raw))return null;
 const monthly=/mensuel|mensual|\/mois|par mois|monthly/.test(raw);
 const annual=/\/an\b|annuel|par an\b|year|\d\s*k\s*(?:€|eur|$)/.test(raw);
 if(!monthly&&!annual)return null;
 const nums=[...raw.matchAll(/\b(\d+(?:[.,]\d+)?)\s*(k)?/g)];
 if(!nums.length)return null;
 const first=Number(nums[0][1].replace(",",".")),factor=nums[0][2]||!monthly&&first<1000&&nums[1]?.[2]?1000:1;
 const value=first*factor;
 if(!Number.isFinite(value)||value<(monthly?100:1000))return null;
 const months=Number(raw.match(/sur\s+(1[2-4])\s+mois/)?.[1]||12);
 return monthly?Math.round(value*months):Math.round(value);
}
export function filterOffer(job,query={},time=Date.now()){
 const q=selectionCriteria(query),unknown=[],excluded=[],trace=[];
 const compare=(label,found,pass,expected)=>{const status=found==null?"unknown":pass(found)?"matched":"excluded";if(status==="unknown")unknown.push(label);else if(status==="excluded")excluded.push(label);trace.push({label,status,found,expected});};
 if(q.maxExperience!=null)compare("expérience",experienceYears(job),n=>n<=q.maxExperience,"≤ "+q.maxExperience+" an(s)");
 if(q.contract){const actual=fold(job.contract),wanted=fold(q.contract);const known=/\b(cdi|cdd|alternance|stage|interim|freelance|permanent|internship|apprenticeship)\b/.test(actual);compare("contrat",known?job.contract:null,v=>fold(v).includes(wanted)||wanted==="cdi"&&actual.includes("permanent")||wanted==="stage"&&actual.includes("internship")||wanted==="alternance"&&actual.includes("apprenticeship"),q.contract);}
 if(q.minSalary!=null)compare("salaire annuel minimum",annualSalary(job),n=>n>=q.minSalary,q.minSalary+" €/an");
 if(q.remote){const r=fold(job.remote||job.description);compare("télétravail",/pas de teletravail|sans teletravail|teletravail (?:non autorise|non possible|impossible|non propose)|sur site uniquement|on.site only|\bon[ -]?site\b/.test(r)?false:/teletravail|remote|hybrid|hybride/.test(r)?true:null,v=>v,"autorisé");}
 if(q.seniority){const t=fold(job.title+" "+String(job.seniority||""));const s=/\b(junior|debutant|entry level)\b/.test(t)?"junior":/\b(senior|expert|lead|principal)\b/.test(t)?"senior":/intermediaire|confirme|mid.level/.test(t)?"intermediaire":null;compare("séniorité",s,v=>v===q.seniority,q.seniority);}
 if(q.maxDistance!=null)compare("distance déclarée",typeof job.distanceKm==="number"&&job.distanceKm>=0?job.distanceKm:null,n=>n<=q.maxDistance,"≤ "+q.maxDistance+" km");
 if(q.maxHours!=null){const h=fold(job.hours).match(/\b(\d{1,2})(?:[,.](\d+))?\s*(?:h|heures?)\s*(?:\/\s*sem|par semaine|hebdo)/);compare("heures hebdomadaires",h?Number(h[1]+(h[2]?"."+h[2]:"")):null,n=>n<=q.maxHours,"≤ "+q.maxHours+" h/semaine");}
 const days=Number(query.days);
 if(Number.isFinite(days)&&days>=1&&days<=30){
  const date=Date.parse(job.published),age=(time-date)/86400000;
  compare("publication",Number.isFinite(age)&&age>=0?Math.round(age*10)/10:null,()=>age<=days,"≤ "+days+" jour(s)");
 }
 return {pass:excluded.length===0&&(!q.strictUnknown||unknown.length===0),unknown,excluded,trace};
}
