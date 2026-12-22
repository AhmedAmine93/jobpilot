import {collectDiagnostics} from "../lib/diagnostics.mjs";
const {ready,checks}=await collectDiagnostics();
console.log("\nDiagnostic JobPilot — aucune clé ni donnée personnelle affichée\n");
for(const c of checks)console.log("["+ (c.ok?"OK":c.required?"ERREUR":"OPTION") +"] "+c.id+" : "+c.detail+(c.action?" Action : "+c.action:""));
console.log(ready?"\nPrêt à démarrer : npm start.":"\nCorrige les erreurs avant de lancer JobPilot.");
process.exitCode=ready?0:1;
