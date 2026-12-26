import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {FEATURES,VIEW_FEATURES,actionFeatures,createFeatures} from "../public/features.mjs";

const app=fs.readFileSync(new URL("../public/app.mjs",import.meta.url),"utf8");

test("chaque écran de l'application déclare ses modules, et chaque module existe",async()=>{
 const views=[...app.match(/const pageNames=\{(.*?)\};/)[1].matchAll(/(\w+):"/g)].map(m=>m[1]);
 assert.deepEqual(views.filter(v=>!VIEW_FEATURES[v]),[]);
 for(const names of Object.values(VIEW_FEATURES))for(const name of names)assert.ok(FEATURES[name],name);
 const features=createFeatures(()=>({}),Object.fromEntries(Object.entries(FEATURES).map(([n,f])=>[n,{...f,create:undefined}])));
 await features.need(...Object.keys(FEATURES));
 assert.ok(features.ready(Object.keys(FEATURES)));
});

test("app.mjs n'importe statiquement aucun écran",()=>{
 const imports=[...app.matchAll(/^import .* from "\.\/([\w-]+)\.mjs";/gm)].map(m=>m[1]);
 assert.deepEqual(imports.sort(),["core","features","help","mount","reauth"]);
});

test("un module n'est chargé qu'une fois, après ses dépendances, et un échec peut être retenté",async()=>{
 const calls=[];let broken=true;
 const features=createFeatures(()=>({}),{
  base:{load:async()=>{calls.push("base");return {};}},
  child:{needs:["base"],load:async()=>{calls.push("child");if(broken)throw Error("réseau");return {ok:true};}},
 });
 await assert.rejects(features.need("child"),/réseau/);assert.equal(features.ready(["child"]),false);
 broken=false;await Promise.all([features.need("child"),features.need("child")]);
 assert.deepEqual(calls,["base","child","child"]);assert.equal(features.loaded.child.ok,true);
 assert.deepEqual(actionFeatures("dossier-open"),["application"]);assert.deepEqual(actionFeatures("favorite"),[]);
});
