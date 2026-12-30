// Produce a portable source bundle, never scan runtime or user files.
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import {zipStored} from "../lib/office-docs.mjs";
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url))),pkg=JSON.parse(fs.readFileSync(path.join(root,"package.json"))),files=[];
function visit(dir){
 for(const e of fs.readdirSync(path.join(root,dir),{withFileTypes:true})){
  if(e.name.startsWith(".")||["node_modules","voix","runtime","private","data","dist","android","ios","build"].includes(e.name))continue;
  const rel=path.join(dir,e.name);if(e.isDirectory())visit(rel);else if(e.isFile()&&/\.(mjs|cjs|js|ts|tsx|css|html|json|csv|txt|md|sh|ps1|webmanifest|svg|bat|bin)$/.test(e.name))files.push(rel.replaceAll(path.sep,"/"));
 }
}
for(const dir of ["lib","server","public","mobile","scripts","native-app","desktop-ui","optional-deps","docs"])visit(dir);
for(const e of fs.readdirSync(root,{withFileTypes:true}))if(e.isFile()&&/^(server\.mjs|ecosystem\.config\.cjs|package(-lock)?\.json|Lancer-JobPilot\.bat|[A-Z_0-9.]+\.md)$/.test(e.name))files.push(e.name);
const entries=[],manifest=[];
for(const name of [...new Set(files)].sort()){
 const b=fs.readFileSync(path.join(root,name));if(b.length>5_000_000)throw Error("Fichier source trop volumineux : "+name);
 entries.push([name,b]);manifest.push({path:name,sha256:createHash("sha256").update(b).digest("hex")});
}
entries.push(["PACKAGE-MANIFEST.json",JSON.stringify({name:pkg.name,version:pkg.version,kind:"source portable non signé",files:manifest},null,2)]);
const dest=path.resolve(process.argv[2]||("jobpilot-"+pkg.version+".zip"));fs.writeFileSync(dest,zipStored(entries),{flag:"wx",mode:0o600});console.log(dest);
