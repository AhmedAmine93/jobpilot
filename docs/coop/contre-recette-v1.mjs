// Exécuter depuis la racine du candidat #37, code 6bb2cc8. Aucune connexion externe.
// Tests volontaires hors de tests/*.test.mjs : un écart donne un code de sortie 1.
import assert from "node:assert/strict";
import { proposal } from "../../lib/applications.mjs";
import { inspectDossier } from "../../lib/quality-gate.mjs";
import { checkAutomaticSource } from "../../lib/source-policy.mjs";
import vm from "node:vm";
import fs from "node:fs";
function check(id, ok, result) {
  console.log(ok ? "OK" : "ECART", id, JSON.stringify(result));
  if (!ok) process.exitCode = 1;
}
for (const [phrase, skill] of [
  ["SQL et traitement des incidents.", "ITSM / RUN"],
  ["Je ne maîtrise pas Docker.", "Docker"],
  ["Aucune expérience Kubernetes.", "Kubernetes"],
  ["Formation Python souhaitée.", "Python"],
  ["Je ne connais rien à Python.", "Python"],
  ["Objectif : apprendre Python.", "Python"],
  ["No experience with Java.", "Java"]
]) {
  const profile = { id:"p1",version:1,label:"Test",name:"Camille Test",cv:"Camille Test\n"+phrase };
  const job = { id:"j1", title:"Support N2",contact:"test@example.invalid",company:"Entreprise fictive",description:"SQL incidents Docker Kubernetes Python Java" };
  const snapshot = proposal(job,profile,null,"2026-12-27");
  const findings = inspectDossier({dossier:{},snapshot,job,profile,clock:()=>Date.UTC(2026,11,27)}).findings.map(f=>f.code);
  const claims=[snapshot.cv.split("\n").find(x=>x.startsWith("En lien avec l’offre"))||"",snapshot.body,snapshot.answers.find(x=>x.id==="skills")?.answer||""];
  check(phrase,claims.every(x=>!x.includes(skill)) && (skill!=="ITSM / RUN"||claims.every(x=>x.includes("SQL"))),{claims,findings});
}
// Décision de politique uniquement. Aucun téléchargement, DNS ou ouverture de site.
for (const domain of ["indeed.com","indeed.fr","indeed.co.uk","lnkd.in","mastodon.social"]) {
 let status=0;
 try { checkAutomaticSource("https://"+domain+"/"); } catch (e) { status=e.status; }
 check(domain,status===403,status);
}
const source = fs.readFileSync(new URL("../../mobile/app.mjs", import.meta.url), "utf8")
  .replace(/^import .*;$/gm, "");
function element(tag) {
  return {
    tag, children: [], value: "", classList: { toggle() {} }, listeners: {},
    setAttribute(k,v) { this[k] = v; },
    addEventListener(k,v) { this.listeners[k] = v; },
    append(...items) { this.children.push(...items); },
    replaceChildren(...items) { this.children = items; },
  };
}
async function boot(hash, status=401) {
  const nodes = new Map(), handlers = {}, calls = [], timeouts = new Map();
  let nextTimer = 0;
  const get = id => { if (!nodes.has(id)) nodes.set(id, element(id)); return nodes.get(id); };
  const location = { hash, pathname: "/", search: "" };
  const context = vm.createContext({
    document: { getElementById: get, createElement: element, createTextNode: String, addEventListener(){}, body: element("body") },
    location, history: { state: null, replaceState(_state,_title,url) { assert.equal(url,"/"); location.hash = ""; } },
    addEventListener: (name, fn) => { handlers[name] = fn; },
    navigator: {}, watcherScreen: () => ({}), mountRoom() {},
    fetch: async (url, opts) => {
      calls.push({url, opts, hash: location.hash});
      return { ok:false, status, json:async()=>({error:"Non associé"}) };
    },
    AbortController, setInterval(){}, setTimeout(fn,ms){const id=++nextTimer;timeouts.set(id,{fn,ms});return id;}, clearTimeout(id){timeouts.delete(id);}, localStorage:{ getItem(){return null;},setItem(){throw Error("Ne doit pas écrire");} },
  });
  vm.runInContext(source, context);
  await new Promise(resolve => setImmediate(resolve));
  const all = function walk(e) { return e && typeof e === "object" ? [e,...e.children.flatMap(walk)] : []; };
  const secret = () => all(get("main")).find(e => e.tag === "input" && e.type === "password");
  return {location, handlers, calls, secret, context, timeouts};
}
for(const dirty of [false,true]){
 const b=await boot("");
 vm.runInContext("state.device={id:'fictif'};state.online=true;state.lastSync=new Date(Date.now()-16*60000).toISOString();state.events=[{id:'prive-fictif'}];state.dirty="+dirty,b.context);
 b.context.fetch=async()=>({ok:false,status:503,json:async()=>({error:"Indisponible"})});
 await vm.runInContext("poll()",b.context);
 const left=vm.runInContext("state.events.length",b.context);
 check("15 min hors ligne, modification en attente="+dirty,left===0,{events:left});
}
for(const status of [429,403,503]){
 const {context}=await boot("",status);
 const label=vm.runInContext("connection.textContent",context);
 check("Ouverture web HTTP "+status,status===503?label==="Hors ligne":label!=="Hors ligne",label);
}
// Même divergence factuelle placée dans trois champs du dossier fictif.
{
 const profile={id:"p1",label:"Test",version:1,name:"Camille Test",cv:"Camille Test\nSQL"};
 const job={id:"j1",title:"Support",company:"Entreprise fictive",description:"SQL",contact:"test@example.invalid"};
 for(const field of ["cv","body","skills"]){
   const snapshot=proposal(job,profile,null,"2026-12-27");
   const extra="Je maîtrise Kubernetes.";
   if(field==="skills")snapshot.answers.find(q=>q.id==="skills").answer=extra;
   else snapshot[field]+="\n"+extra;
   const findings=inspectDossier({dossier:{},snapshot,job,profile,clock:()=>Date.UTC(2026,11,27)}).findings.map(f=>f.code);
   check("Contrôle des faits dans "+field, findings.includes("unsupported-skill"),findings);
 }
}
