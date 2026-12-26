import fs from "node:fs";
import path from "node:path";
import {randomBytes,scryptSync,createCipheriv,createDecipheriv} from "node:crypto";

// La version écrite dans l'en-tête fixe le coût de dérivation : l'augmenter ne rend aucun ancien fichier illisible.
const VERSIONS={"JOBPILOT-AES256-GCM-V1":{N:32768,r:8,p:1,maxmem:64*1024*1024},"JOBPILOT-AES256-GCM-V2":{N:131072,r:8,p:1,maxmem:192*1024*1024}};
const CURRENT="JOBPILOT-AES256-GCM-V2";
function passphrase(value){if(typeof value!=="string"||value.length<12||value.length>1024)throw Error("Mot de passe maître requis (12 caractères minimum).");return value;}
export function encryptBytes(bytes,password,purpose,magic=CURRENT){
 const salt=randomBytes(16),iv=randomBytes(12),key=scryptSync(passphrase(password),salt,32,VERSIONS[magic]);
 try{const c=createCipheriv("aes-256-gcm",key,iv);c.setAAD(Buffer.from(magic+":"+purpose));const data=Buffer.concat([c.update(bytes),c.final()]);return Buffer.concat([Buffer.from(magic+"\n"),salt,iv,c.getAuthTag(),data]);}finally{key.fill(0);}
}
export function decryptBytes(bytes,password,purpose){
 const magic=Object.keys(VERSIONS).find(v=>bytes.subarray(0,v.length+1).equals(Buffer.from(v+"\n")));
 if(!magic||bytes.length<magic.length+45)throw Error("Format chiffré non reconnu.");
 const p=bytes.subarray(magic.length+1),key=scryptSync(passphrase(password),p.subarray(0,16),32,VERSIONS[magic]);
 try{const d=createDecipheriv("aes-256-gcm",key,p.subarray(16,28),{authTagLength:16});d.setAAD(Buffer.from(magic+":"+purpose));d.setAuthTag(p.subarray(28,44));return Buffer.concat([d.update(p.subarray(44)),d.final()]);}catch{throw Error("Mot de passe incorrect ou fichier altéré.");}finally{key.fill(0);}
}
// Single writer ownership for local runtime. Stale locks are retained deliberately.
export function runtimeLock(directory){
 const file=path.join(directory,".jobpilot.lock");
 const fd=fs.openSync(file,"wx",0o600);try{fs.writeFileSync(fd,String(process.pid));}finally{fs.closeSync(fd);}
 let done=false;const release=()=>{if(done)return;done=true;try{if(fs.readFileSync(file,"utf8")===String(process.pid))fs.unlinkSync(file);}catch{}};
 process.once("exit",release);return release;
}
