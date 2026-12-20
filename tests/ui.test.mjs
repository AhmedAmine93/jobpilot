import test from "node:test";
import assert from "node:assert/strict";

test("interface : les pages veille, CV, messagerie et paramètres se rendent sans erreur",async()=>{
 const nodes=new Map(),events={};const node=id=>{if(!nodes.has(id))nodes.set(id,{innerHTML:"",textContent:"",classList:{add(){},remove(){},toggle(){}},addEventListener(){}});return nodes.get(id);};
 const profile={id:"principal",name:"Démo",label:"CV SQL fictif",cv:"CV fictif",family:"Bases de données",hasText:true},second={id:"other",name:"Démo",label:"CV QA fictif",family:"QA / Test / DevOps",hasText:true};
 const watch={id:"principale",label:"SQL fictif",configured:false,keywords:"",location:"",pages:1,days:14,intervalHours:24,auto:false};
 const bootstrap={profile,profiles:[profile,second],jobs:[{id:"fixture",title:"Offre fictive",company:"Entreprise fictive",category:"Bases de données",status:"À étudier",location:"Ville fictive",index:60}],csrf:"test",watch:{...watch,presets:[watch,{...watch,id:"other-watch",label:"QA fictif",keywords:"QA",auto:true}]},outlook:{accountType:"consumers",connected:false},ai:{configured:false,model:"test"},versions:[{id:"test-version",job_id:"fixture",label:"CV enregistré",profile_label:"CV SQL fictif",created:"2026-01-01"}],events:[],metadata:{importedRows:0,duplicates:0}};
 globalThis.document={querySelector:node,querySelectorAll:()=>[],addEventListener:(name,fn)=>{events[name]=fn;}};
 globalThis.location={hash:"#watch",port:"4375"};
 globalThis.window={addEventListener:(name,fn)=>{events[name]=fn;},scrollTo(){}};
 globalThis.fetch=async url=>Response.json(url==="/api/bootstrap"?bootstrap:url.startsWith("/api/analysis/")?{index:60,matched:["SQL"],gaps:[],evidence:["SQL"],advice:["Test"],cv:"Brouillon fictif",letter:{subject:"Candidature",body:"Bonjour"},followup:{subject:"Relance",body:"Bonjour"},profileId:"principal",profileLabel:"CV SQL fictif",profileOptions:[{...profile,index:60,matched:1,gaps:0},{...second,index:20,matched:0,gaps:1}]}:{messages:[]});
 await import("../public/app.mjs");
 assert.match(node("#content").innerHTML,/Recherche Adzuna France/);
 assert.match(node("#content").innerHTML,/watch-auto/);
 assert.match(node("#content").innerHTML,/QA fictif/);
 for(const [page,label] of [["cv","Télécharger PDF"],["mail","Synchroniser Outlook"],["settings","Type de compte Microsoft"]]){
  location.hash="#"+page;events.hashchange();await new Promise(r=>setImmediate(r));assert.ok(node("#content").innerHTML.includes(label),page);
 }
 location.hash="#cv";events.hashchange();await new Promise(r=>setImmediate(r));assert.match(node("#content").innerHTML,/CV QA fictif/);
 const click=async(dataset)=>events.click({target:{closest:selector=>selector==="[data-action]"?{dataset}:null},preventDefault(){}});
 await click({action:"open-job",id:"fixture"});
 await click({action:"job-tab",tab:"cv"});assert.match(node("#dialog").innerHTML,/Profil source/);assert.match(node("#dialog").innerHTML,/CV QA fictif/);
 await click({action:"job-tab",tab:"apply"});assert.match(node("#dialog").innerHTML,/CV enregistré à joindre/);assert.match(node("#dialog").innerHTML,/test-version/);
});
