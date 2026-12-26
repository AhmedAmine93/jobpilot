import {normalize} from "../public/core.mjs";
import {filterOffer} from "./criteria.mjs";

export const DEMO_PROFILE={label:"CV fictif · Démonstration",name:"Camille Démonstration",headline:"Support applicatif et SQL",location:"Paris",family:"Support / SI",cv:"CAMILLE DÉMONSTRATION — PERSONNE FICTIVE\nSupport SQL · diagnostic d’incidents · documentation\nExemple de parcours entièrement fictif : maintenance applicative et SQL."};
export const DEMO_CANDIDATE={skills:[{id:"demo-sql",name:"SQL",level:3},{id:"demo-support",name:"Support applicatif",level:3}],experiences:[{id:"demo-experience",title:"Support applicatif fictif",organization:"Atelier Démo (fictif)",start:"2023-01-01",end:"2025-12-31",description:"Diagnostic SQL et résolution d’incidents dans un exemple fictif.",skillIds:["demo-sql","demo-support"]}],degrees:[],certifications:[],target:{keywords:"SQL",location:"Paris",days:14,maxExperience:3,contract:"CDI"}};
export function demoJobs(at=new Date()){
 const published=at.toISOString(),base={location:"Paris",contract:"CDI",published,experience:"2 ans",salary:"35000–40000 €/an",source:"Démonstration fictive",description:"Exemple fictif, aucune offre réelle.",remote:"Télétravail partiel"};
 return [
  {...base,title:"Support SQL — exemple fictif",company:"Atelier Démo (fictif)",category:"Support / SI",skills:"SQL, support applicatif",description:"Offre fictive : diagnostic SQL, suivi des incidents, documentation.",sourceId:"demo-support",url:"https://example.invalid/job/support"},
  {...base,title:"DBA SQL — exemple fictif",company:"Laboratoire Démo (fictif)",category:"Bases de données",skills:"SQL, PostgreSQL, sauvegarde",description:"Offre fictive : optimisation de requêtes SQL et sauvegarde PostgreSQL.",sourceId:"demo-dba",url:"https://example.invalid/job/dba"},
  {...base,title:"Testeur QA — exemple fictif",company:"Studio Démo (fictif)",category:"QA / Test / DevOps",skills:"QA, tests, SQL",description:"Offre fictive : tests fonctionnels, validation SQL et recette.",sourceId:"demo-qa",url:"https://example.invalid/job/qa"}
 ];
}
export function demoSearch(query,at=new Date()){
 const terms=normalize(query.keywords).split(" ").filter(Boolean),place=normalize(query.location),matched=[];
 let rejected=0;
 for(const job of demoJobs(at)){
  const hay=" "+normalize(job.title+" "+job.description+" "+job.skills)+" ";
  if(!terms.every(t=>hay.includes(" "+t+" "))||place&&!["france","ile de france","idf"].includes(place)&&!normalize(job.location).includes(place)){rejected++;continue;}
  const f=filterOffer(job,query,at.getTime());if(!f.pass){rejected++;continue;}
  matched.push({...job,selectionUnknown:f.unknown,selectionTrace:f.trace});
 }
 return {results:matched,total:matched.length,sources:[{name:"Démonstration fictive (hors ligne)",found:matched.length,limited:false}],rejected,duplicates:0,conflicts:0,unknown:matched.filter(j=>j.selectionUnknown.length).length,limited:false};
}
// The demo uses a disposable database even if JOBPILOT_DATA is set. Prevent
// configuring network services or sending external messages in that instance.
export function demoForbidden(p,method){
 if(p==="/api/inference/engine")return false; // Lecture seule ; Ollama n'est jamais contacté en démonstration.
 if(p.startsWith("/oauth/")||/^\/api\/(?:gmail|imap|outlook|ai|inference)(?:\/|$)/.test(p))return true;
 if(/^\/api\/mobile(?:\/|$)/.test(p)&&!["/api/mobile/status","/api/mobile/certificate","/api/mobile/authority"].includes(p))return true;
 if(["/api/calendar/sync","/api/jobs/availability/check","/api/watch/availability","/api/watch/browser","/api/watch/boards","/api/watch/france-travail"].includes(p))return true;
 if(method!=="GET"&&/^\/api\/(?:applications|replies)\/[^/]+\/(?:authorize|send|approval|prefill[a-z-]*)$/.test(p))return true;
 return false;
}
