import fs from "node:fs";
import path from "node:path";
import {randomBytes,scryptSync,createCipheriv,createDecipheriv} from "node:crypto";

const MAGIC="JOBPILOT-AES256-GCM-V1";
const parameters={N:32768,r:8,p:1,maxmem:64*1024*1024};
function passphrase(value){if(typeof value!=="string"||value.length<12||value.length>1024)throw Error("Mot de passe maître requis (12 caractères minimum).");return value;}
export function encryptBytes(bytes,password,purpose){
 const salt=randomBytes(16),iv=randomBytes(12),key=scryptSync(passphrase(password),salt,32,parameters);
 try{const c=createCipheriv("aes-256-gcm",key,iv);c.setAAD(Buffer.from(MAGIC+":"+purpose));const data=Buffer.concat([c.update(bytes),c.final()]);return Buffer.concat([Buffer.from(MAGIC+"\n"),salt,iv,c.getAuthTag(),data]);}finally{key.fill(0);}
}
export function decryptBytes(bytes,password,purpose){
 const head=Buffer.from(MAGIC+"\n");if(bytes.length<head.length+44||!bytes.subarray(0,head.length).equals(head))throw Error("Format chiffré non reconnu.");
 const p=bytes.subarray(head.length),key=scryptSync(passphrase(password),p.subarray(0,16),32,parameters);
 try{const d=createDecipheriv("aes-256-gcm",key,p.subarray(16,28));d.setAAD(Buffer.from(MAGIC+":"+purpose));d.setAuthTag(p.subarray(28,44));return Buffer.concat([d.update(p.subarray(44)),d.final()]);}catch{throw Error("Mot de passe incorrect ou fichier altéré.");}finally{key.fill(0);}
}
export function loadKey(directory,{password=process.env.JOBPILOT_MASTER_PASSWORD,create=true}={}){
 const wrapped=path.join(directory,"local.key.enc"),plain=path.join(directory,"local.key");
 let key;
 if(fs.existsSync(wrapped))key=decryptBytes(fs.readFileSync(wrapped),password,"vault");
 else if(fs.existsSync(plain))key=fs.readFileSync(plain);
 else if(create){key=randomBytes(32);if(password)fs.writeFileSync(wrapped,encryptBytes(key,password,"vault"),{mode:0o600,flag:"wx"});else fs.writeFileSync(plain,key,{mode:0o600,flag:"wx"});}
 else throw Error("Clé locale absente.");
 if(key.length!==32)throw Error("Clé locale invalide.");
 return key;
}
export function protectKey(directory,password){
 const wrapped=path.join(directory,"local.key.enc"),plain=path.join(directory,"local.key");
 if(fs.existsSync(wrapped))throw Error("Coffre déjà protégé. Utilise la rotation du mot de passe.");
 const key=loadKey(directory,{create:false});
 try{fs.writeFileSync(wrapped,encryptBytes(key,password,"vault"),{mode:0o600,flag:"wx"});const read=decryptBytes(fs.readFileSync(wrapped),password,"vault");if(!read.equals(key))throw Error("Contrôle de la clé impossible.");read.fill(0);fs.unlinkSync(plain);}finally{key.fill(0);}
}
export function changePassword(directory,oldPassword,newPassword){
 const filename=path.join(directory,"local.key.enc"),key=loadKey(directory,{password:oldPassword,create:false}),tmp=filename+".new";
 if(!fs.existsSync(filename)){key.fill(0);throw Error("Protège d’abord le coffre.");}
 try{fs.writeFileSync(tmp,encryptBytes(key,newPassword,"vault"),{mode:0o600,flag:"wx"});const check=decryptBytes(fs.readFileSync(tmp),newPassword,"vault");if(!check.equals(key))throw Error("Contrôle impossible.");check.fill(0);fs.renameSync(tmp,filename);}finally{key.fill(0);if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
}
// Single writer ownership for local runtime. Stale locks are retained deliberately.
export function runtimeLock(directory){
 const file=path.join(directory,".jobpilot.lock");
 const fd=fs.openSync(file,"wx",0o600);try{fs.writeFileSync(fd,String(process.pid));}finally{fs.closeSync(fd);}
 let done=false;const release=()=>{if(done)return;done=true;try{if(fs.readFileSync(file,"utf8")===String(process.pid))fs.unlinkSync(file);}catch{}};
 process.once("exit",release);return release;
}
