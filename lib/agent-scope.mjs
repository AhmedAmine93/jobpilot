import {normalize} from "../public/core.mjs";
const freeze=xs=>Object.freeze(xs);
// Exact full utterances, not substring matching; ambiguous requests fail closed.
export const SCOPE=Object.freeze({
 reporting:Object.freeze({
  summary:freeze(["rapport","bilan","résumé","où en sommes nous","donne moi un rapport","fais moi un bilan"]),
  offers:freeze(["combien d offres","nombre d offres","combien d offres trouvées","offres trouvées"]),
  applications:freeze(["combien de candidatures","nombre de candidatures","candidatures envoyées","combien de candidatures envoyées"]),
  interviews:freeze(["combien d entretiens","nombre d entretiens","entretiens détectés"]),
  mail:freeze(["combien de mails","nombre de mails","mails reçus","messages en quarantaine"]),
  agents:freeze(["activité des agents","état des agents","que font les agents"])
 }),
 watcher:Object.freeze({status:freeze(["état du guetteur","publications détectées","état des contacts"])}),
 hunter:Object.freeze({status:freeze(["état de la recherche","offres trouvées"])}),
 analyst:Object.freeze({status:freeze(["état des analyses","analyse des offres"])}),
 cv:Object.freeze({status:freeze(["état des cv","brouillons de cv"])}),
 skills:Object.freeze({status:freeze(["état des compétences","état des certifications"])}),
 mail:Object.freeze({status:freeze(["état des mails","messages en quarantaine"])}),
 performance:Object.freeze({status:freeze(["bilan des candidatures","taux de réponse"])}),
 application:Object.freeze({status:freeze(["état des candidatures","dossiers préparés"])}),
 predictive:Object.freeze({status:freeze(["état du modèle","état du score"])}),
 reply:Object.freeze({status:freeze(["état des réponses","brouillons de réponses"])}),
 calendar:Object.freeze({status:freeze(["état du calendrier","état des disponibilités"])}),
 interview:Object.freeze({status:freeze(["état des entretiens","préparation entretien"])}),
 negotiation:Object.freeze({status:freeze(["état des propositions","état des négociations"])}),
 availability:Object.freeze({status:freeze(["état des offres","disponibilité des offres"])}),
 quality:Object.freeze({status:freeze(["état de la qualité","dossiers bloqués"])}),
 antifraud:Object.freeze({status:freeze(["état de l anti arnaque","annonces suspectes"])}),
 maintenance:Object.freeze({status:freeze(["état de la maintenance","état des services"])}),
 diagnostic:Object.freeze({status:freeze(["état du diagnostic","erreurs récentes"])}),
 documentation:Object.freeze({status:freeze(["état de la documentation"])}),
 security:Object.freeze({status:freeze(["état de la sécurité","alertes de sécurité"])}),
 daily:Object.freeze({status:freeze(["état de l orchestrateur","état des agents"])})
});
const refusal=()=>({accepted:false,code:"OUT_OF_SCOPE",message:"Je suis limité à mon périmètre JobPilot. Utilise une des demandes prévues pour cet agent.",modelCalls:0});
export function scopedIntent(role,message){
 if(typeof role!=="string"||!Object.hasOwn(SCOPE,role)||typeof message!=="string"||message.length>240||/[\p{Cf}\u0000-\u001f]/u.test(message))return null;
 const n=normalize(message.trim());
 for(const [intent,phrases] of Object.entries(SCOPE[role]))if(phrases.some(p=>normalize(p)===n))return intent;
 return null;
}
export function dispatchScopedMessage(role,message,handlers={}){
 const intent=scopedIntent(role,message);
 if(!intent||!Object.hasOwn(handlers,intent)||typeof handlers[intent]!=="function")return refusal();
 // No user message, raw data, arguments, or LLM callback crosses this boundary.
 const result=handlers[intent]();
 return {accepted:true,role,intent,result,modelCalls:0};
}
export function validateAgentRequest(b){
 if(!b||typeof b!=="object"||Array.isArray(b)||Object.keys(b).some(k=>!["agent","confirm","presetId"].includes(k))||typeof b.agent!=="string"||!Object.hasOwn(SCOPE,b.agent)||b.agent!=="hunter"&&b.presetId!==undefined||b.confirm!==undefined&&typeof b.confirm!=="boolean"||b.agent==="hunter"&&(typeof b.presetId!=="string"||!b.presetId||b.presetId.length>100)||b.agent==="reporting")throw Object.assign(Error("Requête hors périmètre : uniquement une tâche structurée."),{status:400});
 return b;
}
