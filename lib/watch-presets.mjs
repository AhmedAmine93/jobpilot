import {randomUUID} from "node:crypto";
import {watchSettings} from "./watch.mjs";
const DEFAULT="principale";
function invalid(message,status=400){throw Object.assign(Error(message),{status});}
export function watchRepository({get,set}){
 if(!get("watchPresets")){
  set("watchPresets",[{id:DEFAULT,label:"Recherche principale",...watchSettings(get("watchConfig",{})||{}),lastRun:get("watchLastRun"),lastError:get("watchLastError",""),lastResult:get("watchLastResult")}]);set("watchSelected",DEFAULT);
 }
 const all=()=>get("watchPresets",[]);
 const selected=()=>all().find(p=>p.id===get("watchSelected"))||all()[0];
 function requirePreset(id){const p=id?all().find(p=>p.id===id):selected();if(!p)invalid("Recherche enregistrée introuvable.",404);return p;}
 function save(input={}){
  const list=all(),old=input.create===true?null:requirePreset(input.id),label=String(input.label??old?.label??"").trim().slice(0,100);
  if(!label)invalid("Donne un nom à la recherche.");
  if(!old&&list.length>=10)invalid("Maximum de 10 recherches enregistrées.");
  const query=watchSettings({...old,...input});
  if(query.auto&&!query.keywords)invalid("Indique les mots-clés avant de planifier.");
  const changed=old&&["keywords","location","days","pages","maxExperience","minSalary","contract","remote","strictUnknown"].some(key=>query[key]!==old[key]);
  const p={...(old||{id:randomUUID(),lastRun:null,lastError:"",lastResult:null}),...query,label,...(changed?{lastRun:null,lastError:"",lastResult:null}:{})};
  set("watchPresets",old?list.map(x=>x.id===p.id?p:x):[...list,p]);set("watchSelected",p.id);return p;
 }
 function select(id){const p=requirePreset(id);set("watchSelected",p.id);return p;}
 function remove(id){const p=requirePreset(id),list=all();if(list.length<=1)invalid("Conserve au moins une recherche.");const rest=list.filter(x=>x.id!==p.id);set("watchPresets",rest);if(get("watchSelected")===p.id)set("watchSelected",rest[0].id);return selected();}
 function mark(id,patch){const p=requirePreset(id);const next={...p,...patch};set("watchPresets",all().map(x=>x.id===p.id?next:x));return next;}
 function disableAll(){set("watchPresets",all().map(p=>({...p,auto:false})));}
 function due(time=Date.now()){return all().filter(p=>p.auto&&p.keywords&&(!p.lastRun||time-Date.parse(p.lastRun)>=p.intervalHours*3600000)).sort((a,b)=>(Date.parse(a.lastRun)||0)-(Date.parse(b.lastRun)||0));}
 return {all,selected,requirePreset,save,select,remove,mark,disableAll,due};
}
