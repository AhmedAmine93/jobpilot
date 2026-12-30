import {currentRun} from "./run-context.mjs";
// Fixed server-side capabilities. Model outputs and HTTP inputs cannot add a role,
// capability or arbitrary callback. This is a dispatch guard, not an OS sandbox.
export const CONTRACTS=Object.freeze({
 watcher:Object.freeze(["scanPublications"]),predictive:Object.freeze(["score","modelStatus"]),hunter:Object.freeze(["hunt","checkAvailability"]),availability:Object.freeze(["checkAvailability"]),analyst:Object.freeze(["rank"]),
 cv:Object.freeze(["rank","prepare","refineLocal","refineCloud"]),
 mail:Object.freeze(["mailReport"]),skills:Object.freeze(["skillsReport","planLearning"]),
 performance:Object.freeze(["performance"]),interview:Object.freeze(["prepareInterview","reviewAnswer"]),negotiation:Object.freeze(["compareOffers","prepareNegotiation"]),
 reply:Object.freeze(["prepare"]),application:Object.freeze(["plan","prepare"]),calendar:Object.freeze(["check","sync"]),
 quality:Object.freeze(["inspectDossier"]),antifraud:Object.freeze(["assessOffer"]),maintenance:Object.freeze(["inspectServices"]),diagnostic:Object.freeze(["explainFailures"]),documentation:Object.freeze(["searchDocs"]),security:Object.freeze(["watchAudit"]),
 daily:Object.freeze(["rank","prepare","refineLocal","refineCloud","mailReport","skillsReport","performance","supervise","coordinate"]),
 reporting:Object.freeze(["brief","converse"])
});
const invalid=(message,status=403)=>{throw Object.assign(Error(message),{status});};
export function agentInput(role,input={}){
 if(!Object.hasOwn(CONTRACTS,role))invalid("Agent inconnu.",400);
 if(!input||typeof input!=="object"||Array.isArray(input))invalid("Entrée de tâche invalide.",400);
 const known={hunter:["presetId","sources"],daily:["team"]}[role]??[];
 for(const key of Object.keys(input))if(!known.includes(key)&&(key!=="presetId"||input[key]!==undefined))invalid("Paramètre hors contrat.",400);
 if(role==="daily"){if(input.team!==undefined&&input.team!==true)invalid("Paramètre hors contrat.",400);return Object.freeze(input.team?{team:true}:{});}
 if(role==="hunter"&&(typeof input.presetId!=="string"||!input.presetId||input.presetId.length>100))invalid("Sélectionne une recherche enregistrée.",400);
 if(input.sources!==undefined&&(!Array.isArray(input.sources)||!input.sources.length||input.sources.length>30||input.sources.some(x=>typeof x!=="string"||!/^[a-z0-9:_-]{1,80}$/.test(x))))invalid("Sources invalides.",400);
 return role==="hunter"?Object.freeze({presetId:input.presetId,...(input.sources?{sources:[...input.sources]}:{})}):Object.freeze({});
}
// Un appel venu de l'interface n'a pas de tâche : le serveur branche ici la même vérification, avec le profil actif.
let direct=null;
export const setDirectRun=(create)=>{direct=create;};
export function agentContext(role,handlers,run=null){
 if(!Object.hasOwn(CONTRACTS,role))invalid("Agent inconnu.",400);
 const callbacks=new Map(CONTRACTS[role].filter(k=>typeof handlers[k]==="function").map(k=>[k,handlers[k]]));
 return Object.freeze({role,capabilities:Object.freeze([...callbacks.keys()]),call(capability,...args){
  // Une action inconnue passe aussi par le contrôle : il la refuse et le note.
  const owner=run??currentRun()??direct?.(role),work=()=>callbacks.has(capability)?callbacks.get(capability)(...args):invalid("Action hors périmètre de l’agent.");
  return owner?owner.call(role,capability,work):work();}});
}

// Validate the transport envelope before the queue persists a reference.
// The deterministic role implementation retains responsibility for its own typed payload.
export function agentResult(role,result){
 if(!Object.hasOwn(CONTRACTS,role)||!result||typeof result!=="object"||Array.isArray(result)||typeof result.id!=="string"||!result.id||result.id.length>120||result.kind!==role||!["terminé","échec","interrompu"].includes(result.status)||!result.result||typeof result.result!=="object"||Array.isArray(result.result))invalid("Résultat hors contrat.",422);
 const bytes=Buffer.byteLength(JSON.stringify(result.result));if(bytes>2_000_000)invalid("Résultat d’agent trop volumineux.",422);
 return Object.freeze({runId:result.id,status:result.status});
}
