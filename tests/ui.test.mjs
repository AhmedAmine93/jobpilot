import test from "node:test";
import assert from "node:assert/strict";

test("interface : les pages veille, CV, messagerie et paramètres se rendent sans erreur",async()=>{
 const nodes=new Map(),events={};const node=id=>{if(!nodes.has(id))nodes.set(id,{innerHTML:"",textContent:"",classList:{add(){},remove(){},toggle(){}},addEventListener(){}});return nodes.get(id);};
 const bootstrap={profile:{name:"Démo",cv:"CV fictif"},jobs:[],csrf:"test",watch:{configured:false,keywords:"",location:"",pages:1,days:14,intervalHours:24},outlook:{accountType:"consumers",connected:false},ai:{configured:false,model:"test"},versions:[],events:[],metadata:{importedRows:0,duplicates:0}};
 globalThis.document={querySelector:node,querySelectorAll:()=>[],addEventListener(){}};
 globalThis.location={hash:"#watch",port:"4375"};
 globalThis.window={addEventListener:(name,fn)=>{events[name]=fn;},scrollTo(){}};
 globalThis.fetch=async url=>Response.json(url==="/api/bootstrap"?bootstrap:{messages:[]});
 await import("../public/app.mjs");
 assert.match(node("#content").innerHTML,/Recherche Adzuna France/);
 assert.match(node("#content").innerHTML,/watch-auto/);
 for(const [page,label] of [["cv","Télécharger PDF"],["mail","Synchroniser Outlook"],["settings","Type de compte Microsoft"]]){
  location.hash="#"+page;events.hashchange();await new Promise(r=>setImmediate(r));assert.ok(node("#content").innerHTML.includes(label),page);
 }
});
