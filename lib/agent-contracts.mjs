// Fixed server-side capabilities. Model outputs and HTTP inputs cannot add a role,
// capability or arbitrary callback. This is a dispatch guard, not an OS sandbox.
export const CONTRACTS=Object.freeze({
 hunter:Object.freeze(["hunt","checkAvailability"]),availability:Object.freeze(["checkAvailability"]),analyst:Object.freeze(["rank"]),
 cv:Object.freeze(["rank","prepare","refineLocal","refineCloud"]),
 mail:Object.freeze(["mailReport"]),skills:Object.freeze(["skillsReport","planLearning"]),
 performance:Object.freeze(["performance"]),interview:Object.freeze(["prepareInterview","reviewAnswer"]),negotiation:Object.freeze(["compareOffers","prepareNegotiation"]),
 reply:Object.freeze(["prepare"]),application:Object.freeze(["plan","prepare"]),calendar:Object.freeze(["check","sync"]),
 daily:Object.freeze(["rank","prepare","refineLocal","refineCloud","mailReport","skillsReport","performance","supervise"])
});
const invalid=(message,status=403)=>{throw Object.assign(Error(message),{status});};
export function agentInput(role,input={}){
 if(!Object.hasOwn(CONTRACTS,role))invalid("Agent inconnu.",400);
 if(!input||typeof input!=="object"||Array.isArray(input))invalid("Entrée de tâche invalide.",400);
 for(const key of Object.keys(input))if(key!=="presetId"||role!=="hunter"&&input[key]!==undefined)invalid("Paramètre hors contrat.",400);
 if(role==="hunter"&&(typeof input.presetId!=="string"||!input.presetId||input.presetId.length>100))invalid("Sélectionne une recherche enregistrée.",400);
 return role==="hunter"?Object.freeze({presetId:input.presetId}):Object.freeze({});
}
export function agentContext(role,handlers){
 if(!Object.hasOwn(CONTRACTS,role))invalid("Agent inconnu.",400);
 const callbacks=new Map(CONTRACTS[role].filter(k=>typeof handlers[k]==="function").map(k=>[k,handlers[k]]));
 return Object.freeze({role,capabilities:Object.freeze([...callbacks.keys()]),call(capability,...args){if(!callbacks.has(capability))invalid("Action hors périmètre de l’agent.");return callbacks.get(capability)(...args);}});
}
