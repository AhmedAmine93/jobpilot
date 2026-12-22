// Explicit, offline backup before switching to a downloaded release.
// This command never downloads or overwrites source.
import {spawnSync} from "node:child_process";
import path from "node:path";
const file=process.argv[2];if(!file){console.error("Indique un chemin de sauvegarde chiffrée hors runtime.");process.exit(1);}
const r=spawnSync(process.execPath,[path.resolve("scripts/maintenance.mjs"),"backup",file],{stdio:"inherit"});
if(r.status!==0)process.exit(r.status||1);
console.log("Sauvegarde préalable terminée. Copie la nouvelle version du code dans un dossier séparé ; garde JOBPILOT_DATA inchangé. En cas d'échec, restaure dans un nouveau répertoire.");
