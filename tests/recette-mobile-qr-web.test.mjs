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
  const nodes = new Map(), handlers = {}, calls = [];
  const get = id => { if (!nodes.has(id)) nodes.set(id, element(id)); return nodes.get(id); };
  const location = { hash, pathname: "/", search: "" };
  const context = vm.createContext({
    document: { getElementById: get, createElement: element, createTextNode: String, addEventListener(){}, body: element("body") },
    location, history: { state: null, replaceState(_state,_title,url) { assert.equal(url,"/"); location.hash = ""; } },
    addEventListener: (name, fn) => { handlers[name] = fn; },
    navigator: {}, watcherScreen: () => ({}), mountRoom() {},
    fetch: async (url, opts) => {
      calls.push({url, opts, hash: location.hash});
      return { ok:false, status:401, json:async()=>({error:"Non associé"}) };
    },
    setInterval(){}, setTimeout(){}, clearTimeout(){}, localStorage:{ getItem(){return null;},setItem(){throw Error("Ne doit pas écrire");} },
  });
  vm.runInContext(source, context);
  await new Promise(resolve => setImmediate(resolve));
  const all = function walk(e) { return e && typeof e === "object" ? [e,...e.children.flatMap(walk)] : []; };
  const secret = () => all(get("main")).find(e => e.tag === "input" && e.type === "password");
  return {location, handlers, calls, secret, context};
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
