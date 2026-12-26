// Chargement à la demande des écrans, à la manière des routes « lazy » d'Angular.
// Ajouter un écran : une entrée dans FEATURES, puis une ligne dans VIEW_FEATURES.
export const FEATURES={
 application:{load:()=>import("./application-pages.mjs"),create:(m,ctx)=>m.applicationPages(ctx)},
 advanced:{load:()=>import("./advanced-pages.mjs"),create:(m,ctx)=>m.advancedPages(ctx)},
 career:{needs:["advanced"],load:()=>import("./career-pages.mjs"),create:(m,ctx,loaded)=>m.careerPages({...ctx,advanced:loaded.advanced})},
 foundation:{load:()=>import("./foundation-pages.mjs"),create:(m,ctx)=>m.foundationPages(ctx)},
 ops:{load:()=>import("./operations-pages.mjs"),create:(m,ctx)=>m.operationsPages(ctx)},
 accounts:{load:()=>import("./account-pages.mjs")},
 interviews:{load:()=>import("./interview-pages.mjs")},
 mobile:{load:()=>import("./mobile-admin.mjs")},
 negotiation:{load:()=>import("./negotiation-pages.mjs")},
 pilotage:{load:()=>import("./pilotage-pages.mjs")},
 room:{load:()=>import("./room-ui.mjs")},
 assurance:{load:()=>import("./assurance-pages.mjs")},
 team:{load:()=>import("./team-pages.mjs")},
 tracking:{load:()=>import("./tracking-export.mjs")},
 watcher:{load:()=>import("./watcher-pages.mjs")},
 workers:{load:()=>import("./worker-pages.mjs")},
 workshop:{load:()=>import("./workshop-pages.mjs")},
};

// Modules nécessaires pour afficher chaque écran (les écrans absents sont dans app.mjs).
export const VIEW_FEATURES={
 dashboard:[],jobs:[],tasks:[],cv:[],
 watch:["advanced"],settings:["advanced"],pipeline:["application"],
 candidate:["foundation"],activity:["foundation"],
 notifications:["ops"],calendar:["ops"],replies:["ops"],queue:["ops"],
 agents:["career","foundation"],certifications:["career"],
 accounts:["accounts"],interviews:["interviews"],mobile:["mobile"],negotiation:["negotiation"],pilotage:["pilotage"],
 report:["assurance"],incidents:["assurance"],assist:["assurance"],command:["assurance"],prepare:["assurance"],messenger:["team"],contacts:["team"],security:["team"],plugins:["team"],workflow:["team"],
 room:["room"],watcher:["watcher"],ops:["watcher"],workers:["workers"],workshop:["workshop"],mail:[],
};

// Actions qui peuvent être déclenchées avant que leur module soit chargé.
const ACTION_FEATURES=[
 [/^dossier-/,"application"],[/^reply-/,"ops"],[/^(agent-draft|cert-)/,"career"],[/^candidate-(add|remove|links|save)$/,"foundation"],
 [/^(neg-|go-negotiation$)/,"negotiation"],[/^pilot-export$/,"tracking"],
];
export const actionFeatures=action=>ACTION_FEATURES.filter(([pattern])=>pattern.test(action)).map(([,name])=>name);

export function createFeatures(context,registry=FEATURES){
 const loaded={},pending=new Map();
 function one(name){
  const feature=registry[name];
  if(!feature)return Promise.reject(Error("Module d’écran inconnu : "+name));
  if(!pending.has(name))pending.set(name,(async()=>{
   await need(...(feature.needs||[]));
   const module=await feature.load();
   return loaded[name]=feature.create?feature.create(module,context(),loaded):module;
  })().catch(error=>{pending.delete(name);throw error;}));
  return pending.get(name);
 }
 const need=(...names)=>Promise.all(names.map(one));
 return {loaded,need,ready:(names=[])=>names.every(name=>loaded[name])};
}
