import fs from "node:fs";
import {createHash} from "node:crypto";
import path from "node:path";
const pkg=JSON.parse(fs.readFileSync("package.json")),lock=fs.existsSync("package-lock.json")?JSON.parse(fs.readFileSync("package-lock.json")):null;
const packages=Object.entries(lock?.packages||{}).filter(([p])=>p).map(([p,v])=>({name:v.name||p.split("node_modules/").at(-1),version:v.version,license:v.license||"à vérifier",integrity:v.integrity||null}));
const paths=[];function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){if(["runtime","node_modules",".git"].includes(e.name)||e.name.startsWith("."))continue;const p=path.join(dir,e.name);if(e.isDirectory())walk(p);else if(e.isFile()&&/\.(?:mjs|js|json|md|html|css|bat|ps1|sh|ts|tsx)$/.test(p))paths.push(p);}}walk(".");
const warnings=[];const hashes=paths.map(p=>{const b=fs.readFileSync(p);if(!p.endsWith("inventory.mjs")&&/(?:sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{24,}|gh[pousr]_[A-Za-z0-9]{24,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/.test(b.toString("utf8")))warnings.push(p);return {path:p,sha256:createHash("sha256").update(b).digest("hex")};});
const native=fs.existsSync("native-app/package.json")?JSON.parse(fs.readFileSync("native-app/package.json")):null;
const optional=["playwright","web-push","imapflow","mailparser","nodemailer","qrcode","Poppler","Tesseract","Ollama"];
if(process.argv.includes("--cyclonedx")){
 const components=packages.map(x=>({type:"library",name:x.name,version:x.version||"unknown",properties:[{name:"jobpilot:licenseDeclared",value:x.license}]}));
 for(const [name,version] of Object.entries(native?.dependencies||{}))components.push({type:"library",name,version,properties:[{name:"jobpilot:resolution",value:"declared range; lockfile/build absent"}]});
 for(const name of optional)components.push({type:"library",name,version:"unknown",properties:[{name:"jobpilot:resolution",value:"optional; installation not inspected"}]});
 console.log(JSON.stringify({bomFormat:"CycloneDX",specVersion:"1.5",version:1,metadata:{component:{type:"application",name:pkg.name,version:pkg.version}},components},null,2));
}else console.log(JSON.stringify({format:"jobpilot-inventory-v2",app:pkg.name,version:pkg.version,packages,optional,nativeDeclared:native?.dependencies||{},files:hashes,secretPatternFindings:warnings,limitations:"Inventaire local, aucune consultation CVE ni validation de licences ; vérifier les dépendances avant diffusion."},null,2));
if(warnings.length)process.exitCode=1;
