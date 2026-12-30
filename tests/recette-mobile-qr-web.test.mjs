// Exécute le vrai module compagnon dans un DOM simulé ; aucune connexion externe ni vrai téléphone.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import fs from "node:fs";

const source = fs.readFileSync(new URL("../mobile/app.mjs", import.meta.url), "utf8")
  .replace(/^import .*;$/gm, "");
const code = "A".repeat(43);
function element(tag) {
  return {
    tag, children: [], value: "", classList: { toggle() {} }, listeners: {},
    setAttribute(k,v) { this[k] = v; },
    addEventListener(k,v) { this.listeners[k] = v; },
    append(...items) { this.children.push(...items); },
    replaceChildren(...items) { this.children = items; },
  };
}
async function boot(hash) {
  const nodes = new Map(), handlers = {}, calls = [], timeouts = new Map();
  let nextTimer = 0;
  const get = id => { if (!nodes.has(id)) nodes.set(id, element(id)); return nodes.get(id); };
  const location = { hash, pathname: "/", search: "" };
  const context = vm.createContext({
    document: { getElementById: get, createElement: element, createTextNode: String, addEventListener(){}, body: element("body") },
    location, history: { state: null, replaceState(_state,_title,url) { assert.equal(url,"/"); location.hash = ""; } },
    addEventListener: (name, fn) => { handlers[name] = fn; },
    navigator: {}, watcherScreen: () => ({}), teamScreen: () => () => {}, reportingScreen: () => ({ clear() {}, calling: () => false, busy: () => false }), mountRoom() {},
    fetch: async (url, opts) => {
      calls.push({url, opts, hash: location.hash});
      return { ok:false, status:401, json:async()=>({error:"Non associé"}) };
    },
    AbortController, setInterval(){}, setTimeout(fn,ms){const id=++nextTimer;timeouts.set(id,{fn,ms});return id;}, clearTimeout(id){timeouts.delete(id);}, localStorage:{ getItem(){return null;},setItem(){throw Error("Ne doit pas écrire");} },
  });
  vm.runInContext(source, context);
  await new Promise(resolve => setImmediate(resolve));
  const all = function walk(e) { return e && typeof e === "object" ? [e,...e.children.flatMap(walk)] : []; };
  const secret = () => all(get("main")).find(e => e.tag === "input" && e.type === "password");
  return {location, handlers, calls, secret, context, timeouts};
}
test("QR web : code prérempli, fragment effacé avant réseau et aucune association automatique", async () => {
  const b = await boot("#pair=" + code);
  assert.equal(b.location.hash, "");
  assert.equal(b.secret().value, code);
  assert.deepEqual(b.calls.map(c=>[c.url,c.hash]), [["/api/v1/session",""]]);
  assert.equal(b.calls[0].opts.body, undefined);
});
test("QR web : code invalide ou dupliqué effacé, saisie manuelle disponible", async () => {
  for (const bad of ["#pair=abc","#pair="+code+"&pair="+code]) {
    const b = await boot(bad);
    assert.equal(b.location.hash,"");
    assert.equal(b.secret().value,"");
  }
});
test("QR web : scan sur la page déjà ouverte et session existante non remplacée", async () => {
  const b = await boot("");
  b.location.hash = "#pair=" + code;
  b.handlers.hashchange();
  assert.equal(b.secret().value,code);
  assert.equal(b.location.hash,"");
  assert.equal(b.calls.length,1);
  vm.runInContext("state.device={id:'fictif'};pairInput.value=''", b.context);
  b.location.hash="#pair="+code;
  b.handlers.hashchange();
  assert.equal(b.location.hash,"");
  assert.equal(b.secret().value,"");
  assert.equal(b.calls.length,1);
});

test("JP-151 : une réponse HTTP 503 du PC rend l'affichage obsolète", async () => {
  const b = await boot("");
  vm.runInContext("state.device={id:'fictif'};state.online=true;state.lastSync=new Date().toISOString()", b.context);
  b.context.fetch=async()=>({ok:false,status:503,json:async()=>({error:"Indisponible"})});
  await vm.runInContext("poll()",b.context);
  assert.equal(vm.runInContext("state.online",b.context),false);
  assert.equal(vm.runInContext("Boolean(state.device)",b.context),true);
});

test("JP-151 : après quinze minutes sans contact, une erreur HTTP efface les données privées", async () => {
  const b = await boot("");
  vm.runInContext("state.device={id:'fictif'};state.online=true;state.lastSync=new Date(Date.now()-16*60000).toISOString();state.events=[{id:'secret-fictif'}]",b.context);
  b.context.fetch=async()=>({ok:false,status:503,json:async()=>({error:"Indisponible"})});
  await vm.runInContext("poll()",b.context);
  assert.equal(vm.runInContext("state.device",b.context),null);
  assert.equal(vm.runInContext("state.events.length",b.context),0);
  assert.equal(vm.runInContext("state.waiting",b.context),true);
});

function hangUntilAbort(signal) {
  return new Promise((resolve,reject) => {if(signal?.aborted)reject(Error("abort"));else signal?.addEventListener("abort",()=>reject(Error("abort")),{once:true});});
}
function expire(b) {
  const request = [...b.timeouts.values()].find(x=>x.ms===15000);
  assert.ok(request,"délai réseau de 15 secondes");
  request.fn();
}

test("JP-151 : une lecture bloquée par le VPN expire, même pendant la lecture du corps", async () => {
  for (const body of [false,true]) {
    const b = await boot("");
    vm.runInContext("state.device={id:'fictif'};state.online=true;state.lastSync=new Date().toISOString()", b.context);
    let entered;
    const started=new Promise(resolve=>{entered=resolve;});
    b.context.fetch=async (_url,opts)=>{
      if(body)return {ok:true,status:200,json:()=>{entered();return hangUntilAbort(opts.signal);}};
      entered();return hangUntilAbort(opts.signal);
    };
    const pending = vm.runInContext("api('session')",b.context);
    await started;
    expire(b);
    await assert.rejects(pending,/PC inaccessible/);
    assert.equal(vm.runInContext("state.online",b.context),false);
    assert.equal(b.timeouts.size,0);
  }
});
test("JP-151 : écriture interrompue = résultat inconnu et aucun rejeu pendant la coupure", async () => {
  const b = await boot("");
  vm.runInContext("state.device={id:'fictif'};state.online=true",b.context);
  let count=0;
  b.context.fetch=async (_url,opts)=>{count++;assert.equal(opts.redirect,"error");return hangUntilAbort(opts.signal);};
  const pending=vm.runInContext("api('watcher/send','POST',{confirm:true})",b.context);
  expire(b);
  await assert.rejects(pending,/Résultat inconnu/);
  await assert.rejects(vm.runInContext("api('watcher/send','POST',{confirm:true})",b.context),/hors ligne/i);
  assert.equal(count,1);
});
test("JP-150 : une réponse ancienne ne remplace pas l'état après le changement de session", async () => {
  const b = await boot("");
  vm.runInContext("state.device={id:'ancien'};state.online=true",b.context);
  let finish;
  b.context.fetch=()=>new Promise(resolve=>{finish=resolve;});
  const pending=vm.runInContext("api('session')",b.context);
  vm.runInContext("clearPrivate();state.device={id:'nouveau'};status(false)",b.context);
  finish({ok:false,status:401,json:async()=>({error:'ancienne session expirée'})});
  await assert.rejects(pending,/Session modifiée/);
  assert.equal(vm.runInContext("state.device.id",b.context),"nouveau");
  assert.equal(vm.runInContext("state.online",b.context),false);
});
test("JP-150 : un 401 sans JSON efface tout de même l'état privé courant", async () => {
  const b = await boot("");
  vm.runInContext("state.device={id:'fictif'};state.online=true;state.events=[{id:'secret-fictif'}]",b.context);
  b.context.fetch=async()=>({ok:false,status:401,json:async()=>{throw SyntaxError('HTML');}});
  await assert.rejects(vm.runInContext("api('session')",b.context),e=>e.status===401);
  assert.equal(vm.runInContext("state.device",b.context),null);
  assert.equal(vm.runInContext("state.events.length",b.context),0);
});

test("JP-151 : une reconnexion manuelle et automatique simultanées partagent une seule requête", async () => {
  const b=await boot("");
  vm.runInContext("state.waiting=true",b.context);
  const responses=[];
  b.context.fetch=()=>new Promise(resolve=>responses.push(resolve));
  const pending=[vm.runInContext("resume()",b.context),vm.runInContext("resume()",b.context)];
  const count=responses.length;
  for(const resolve of responses)resolve({ok:false,status:401,json:async()=>({error:"Non associé"})});
  await Promise.all(pending);
  assert.equal(count,1);
  assert.equal(vm.runInContext("state.waiting",b.context),false);
});

test("JP-151 : HTTP 429 signale une limitation, pas une coupure ni une nouvelle synchronisation", async () => {
  const b=await boot("");
  // Cinq minutes : au-delà de quinze sans contact réussi, tout serait effacé (A02).
  const last=new Date(Date.now()-5*60000).toISOString();
  vm.runInContext("state.device={id:'fictif'};state.online=true;state.lastSync='"+last+"'",b.context);
  b.context.fetch=async()=>({ok:false,status:429,json:async()=>({error:'Trop de requêtes'})});
  await vm.runInContext("poll()",b.context);
  assert.equal(vm.runInContext("state.online",b.context),true);
  assert.equal(vm.runInContext("state.lastSync",b.context),last);
  assert.doesNotMatch(vm.runInContext("connection.textContent",b.context),/Hors ligne/);
  assert.match(vm.runInContext("connection.textContent",b.context),/limit/i);
  assert.match(vm.runInContext("$('stale').textContent",b.context),/obsolètes/);
  assert.equal(vm.runInContext("state.rateLimited",b.context),true);
  b.context.fetch=async()=>({ok:true,status:200,json:async()=>({})});
  await vm.runInContext("api('session')",b.context);
  assert.equal(vm.runInContext("state.rateLimited",b.context),false);
  assert.equal(vm.runInContext("$('stale').hidden",b.context),true);
});
