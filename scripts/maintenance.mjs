// Offline only: stop JobPilot before running this command.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {createHash,randomUUID} from "node:crypto";
import {DatabaseSync} from "node:sqlite";
import {encryptBytes,decryptBytes,protectKey,changePassword,runtimeLock} from "../lib/vault.mjs";
const [command,target]=process.argv.slice(2);
const root=path.resolve(process.env.JOBPILOT_DATA||"runtime"),password=process.env.JOBPILOT_BACKUP_PASSWORD;
const maxBytes=150*1024*1024;
const hash=x=>createHash("sha256").update(x).digest("hex");
const allowed=n=>/^(?:jobpilot\.sqlite(?:-wal|-shm)?|local\.key(?:\.enc)?|CV-original\.pdf|cv-[a-zA-Z0-9_-]+\.pdf)$/.test(n);
function integrity(folder){
 const db=new DatabaseSync(path.join(folder,"jobpilot.sqlite"),{readOnly:true});
 try{if(db.prepare("PRAGMA quick_check").get().quick_check!=="ok")throw Error("Base SQLite endommagée.");if(!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='cv_profiles'").get())throw Error("Base JobPilot non reconnue.");}finally{db.close();}
}
function unpack(file){
 if(fs.statSync(file).size>maxBytes*2)throw Error("Sauvegarde trop volumineuse.");
 const data=JSON.parse(decryptBytes(fs.readFileSync(file),password,"backup").toString("utf8"));
 if(data.format!=="jobpilot-runtime-1"||!Array.isArray(data.files)||data.files.length>100)throw Error("Format invalide.");
 const names=new Set();let size=0;
 const files=data.files.map(f=>{
  if(!allowed(f.name)||names.has(f.name)||typeof f.data!=="string")throw Error("Entrée de sauvegarde invalide.");names.add(f.name);
  const bytes=Buffer.from(f.data,"base64");size+=bytes.length;if(size>maxBytes||hash(bytes)!==f.sha256)throw Error("Intégrité de la sauvegarde invalide.");
  return {name:f.name,bytes};
 });
 if(!names.has("jobpilot.sqlite")||!names.has("local.key")&&!names.has("local.key.enc"))throw Error("Sauvegarde incomplète.");
 return {date:data.date,files};
}
function backup(file){
 if(!file)throw Error("Chemin de sauvegarde requis.");
 const out=path.resolve(file);if(out.startsWith(root+path.sep))throw Error("Place la sauvegarde hors du runtime.");
 integrity(root);
 const files=[];let size=0;
 for(const entry of fs.readdirSync(root,{withFileTypes:true})){
  if(!allowed(entry.name))continue;
  if(!entry.isFile()||entry.isSymbolicLink())throw Error("Fichier runtime non régulier.");
  const bytes=fs.readFileSync(path.join(root,entry.name));size+=bytes.length;if(size>maxBytes)throw Error("Runtime trop volumineux.");
  files.push({name:entry.name,sha256:hash(bytes),data:bytes.toString("base64")});
 }
 const data=Buffer.from(JSON.stringify({format:"jobpilot-runtime-1",date:new Date().toISOString(),files}));
 fs.writeFileSync(out,encryptBytes(data,password,"backup"),{mode:0o600,flag:"wx"});
 // Date seule, pour que l’agent Maintenance puisse rappeler une sauvegarde trop ancienne.
 fs.writeFileSync(path.join(root,"last-backup.json"),JSON.stringify({date:new Date().toISOString()}),{mode:0o600});
 console.log("Sauvegarde chiffrée créée, "+files.length+" fichiers.");
}
function restore(file,preview){
 if(!file)throw Error("Chemin de sauvegarde requis.");
 const data=unpack(path.resolve(file));
 const stage=path.join(path.dirname(root),".jobpilot-restore-"+randomUUID());
 fs.mkdirSync(stage,{mode:0o700});
 try{
  for(const f of data.files)fs.writeFileSync(path.join(stage,f.name),f.bytes,{mode:0o600,flag:"wx"});
  integrity(stage);
  console.log("Sauvegarde du "+data.date+" : "+data.files.length+" fichiers, intégrité SQLite OK.");
  if(preview)return;
  // Never replace an existing runtime. Restore to a new empty directory.
  if(fs.existsSync(root))throw Error("Destination existante. Choisis un nouveau JOBPILOT_DATA (dossier inexistant).");
  fs.renameSync(stage,root);console.log("Restauration déposée dans un nouveau runtime. L'ancien n'a pas été modifié.");
 }finally{if(fs.existsSync(stage))fs.rmSync(stage,{recursive:true,force:true});}
}
// Exercice de reprise : restauration réelle dans un dossier temporaire, puis effacement.
function drill(file){
 if(!file)throw Error("Chemin de sauvegarde requis.");
 const started=Date.now(),data=unpack(path.resolve(file)),stage=fs.mkdtempSync(path.join(os.tmpdir(),"jobpilot-drill-"));
 try{
  for(const f of data.files)fs.writeFileSync(path.join(stage,f.name),f.bytes,{mode:0o600,flag:"wx"});
  integrity(stage);
  const db=new DatabaseSync(path.join(stage,"jobpilot.sqlite"),{readOnly:true});let jobs;
  try{jobs=db.prepare("SELECT COUNT(*) AS n FROM jobs").get().n;}finally{db.close();}
  const age=Math.max(0,Math.floor((Date.now()-Date.parse(data.date))/86400000));
  console.log("Exercice réussi en "+(Date.now()-started)+" ms : "+jobs+" offre(s), sauvegarde de "+age+" jour(s). Rien n'a été installé.");
 }finally{fs.rmSync(stage,{recursive:true,force:true});}
}
let unlock;
try{
 if(["backup","protect","rotate"].includes(command)){if(!fs.existsSync(root))throw Error("Runtime absent.");unlock=runtimeLock(root);}
 if(command==="backup")backup(target);
 else if(command==="preview")restore(target,true);
 else if(command==="restore")restore(target,false);
 else if(command==="drill")drill(target);
 else if(command==="protect"){protectKey(root,process.env.JOBPILOT_MASTER_PASSWORD);console.log("Coffre protégé.");}
 else if(command==="rotate"){changePassword(root,process.env.JOBPILOT_MASTER_PASSWORD,process.env.JOBPILOT_NEW_MASTER_PASSWORD);console.log("Mot de passe maître renouvelé.");}
 else throw Error("Commandes : backup / preview / drill / restore / protect / rotate.");
}catch(e){console.error("Maintenance refusée : "+e.message);process.exitCode=1;}finally{unlock?.();}
