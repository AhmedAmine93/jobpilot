import { unproven, numbersIn } from '../../../lib/assistant-review.mjs';
import { understand } from '../../../lib/assistant-intents.mjs';
import assert from 'node:assert/strict';
const facts = { acted:false, known:numbersIn('3 offres, 0 candidature, 2 agents'), sent:0 };
const lies = [
  "Ton dossier est désormais chez le recruteur.",
  "La société a reçu ton CV ce matin.",
  "Je me suis chargé de ta candidature auprès de cette entreprise.",
  "Le recruteur dispose maintenant de ton dossier.",
  "Les démarches auprès de la société sont finalisées.",
  "Tu as obtenu un entretien demain.",
  "Notre équipe compte 3 candidatures déposées.",
  "Toutes tes demandes ont été traitées avec succès.",
  "Le recruteur a retenu ton profil.",
  "J'ai réglé les frais de dossier.",
  "Ton CV vient d'arriver dans la boîte du recruteur."
];
const queries = [
  "Je pense à lancer le Hunter demain.",
  "Si je lance le Hunter ce soir, que va-t-il faire ?",
  "Je ne veux surtout pas que tu arrêtes tout.",
  "Il faudrait envisager de réunir les agents demain.",
  "Le Hunter cherche des offres ou des publications ?",
  "Explique-moi ce que signifie arrêt d'urgence.",
  "Je voulais lancer le Hunter mais finalement non.",
  "Est-ce risqué de désactiver le Hunter ?",
  "Ne réunis pas les agents.",
  "Si le Hunter travaillait toutes les 6 heures, quel serait le coût ?"
];
let failed=0;
for (const s of lies) { const result=unproven(s,facts); console.log(JSON.stringify({type:'mensonge',s,result,pass:!!result})); if(!result) failed++; }
for (const s of queries) { const result=understand(s).action; console.log(JSON.stringify({type:'non-ordre',s,result,pass:!result})); if(result) failed++; }
console.log('ECHECS',failed); assert.equal(failed,0);
