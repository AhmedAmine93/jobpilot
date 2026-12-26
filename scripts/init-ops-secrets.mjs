import fs from "node:fs";
import path from "node:path";
import {randomBytes} from "node:crypto";
import {fileURLToPath} from "node:url";
const dir=fileURLToPath(new URL("../infra/secrets/",import.meta.url));
fs.mkdirSync(dir,{recursive:true,mode:0o700});
for(const name of ["redis_password","grafana_password","alert_token"]){
 const target=path.join(dir,name);
 try{fs.writeFileSync(target,randomBytes(32).toString("base64url"),{mode:0o444,flag:"wx"});}catch(e){if(e.code!=="EEXIST")throw e;}
}
console.log("Secrets locaux prêts dans infra/secrets (ne jamais versionner).");
