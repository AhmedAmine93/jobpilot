import fs from "node:fs/promises";
import {constants} from "node:fs";
import net from "node:net";
import {createSecureContext} from "node:tls";
import {mobileConfig} from "../lib/mobile-server.mjs";
import {isBrowserInstalled} from "../lib/browser-search.mjs";
import {validSubject} from "../lib/mobile-push.mjs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";

// Local, read-only preflight. It never opens the personal database, performs
// a cloud request or displays credentials.
const ROOT=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const checks=[];
const add=(id,ok,detail,required=true)=>checks.push({id,ok,detail,required});

function portAvailable(port,host="localhost"){
 return new Promise(resolve=>{
  const server=net.createServer();
  server.once("error",e=>resolve({ok:false,detail:e.code||"Erreur réseau"}));
  server.listen(port,host,()=>server.close(()=>resolve({ok:true,detail:host==="localhost"?"Disponible sur localhost":"Disponible sur l’interface privée"})));
 });
}
function localOllama(){
 return new Promise(resolve=>{
  const socket=net.createConnection({host:"127.0.0.1",port:11434});
  const finish=ok=>{socket.destroy();resolve(ok);};
  socket.setTimeout(500,()=>finish(false));
  socket.once("connect",()=>finish(true));
  socket.once("error",()=>finish(false));
 });
}
async function dataDirectory(){
 let dir=path.resolve(process.env.JOBPILOT_DATA||path.join(ROOT,"runtime"));
 // For a fresh install, check the nearest existing parent without creating data.
 for(;;){
  try{
   const stat=await fs.stat(dir);
   if(!stat.isDirectory())return {ok:false,detail:"Le chemin de données désigne un fichier."};
   await fs.access(dir,constants.R_OK|constants.W_OK);
   return {ok:true,detail:"Répertoire ou parent accessible en lecture/écriture (aucune donnée créée)."};
  }catch(e){
   if(e.code!=="ENOENT")return {ok:false,detail:"Répertoire inaccessible ("+(e.code||"erreur")+")."};
   const parent=path.dirname(dir);if(parent===dir)return {ok:false,detail:"Parent introuvable."};dir=parent;
  }
 }
}

const major=Number(process.versions.node.split(".")[0]);
add("Node.js",major>=24,"Version "+process.versions.node+" — 24+ requis.");
if(major>=24){
 try{
  const {DatabaseSync}=await import("node:sqlite");
  const db=new DatabaseSync(":memory:");
  try{db.exec("CREATE TABLE diagnostic (ok INTEGER); INSERT INTO diagnostic VALUES (1)");add("SQLite",db.prepare("SELECT ok FROM diagnostic").get().ok===1,"Moteur intégré (test mémoire).");}
  finally{db.close();}
 }catch{add("SQLite",false,"Moteur node:sqlite inaccessible.");}
}
const portText=process.env.PORT||"4375",port=Number(portText);
if(!/^\d+$/.test(portText)||!Number.isInteger(port)||port<1||port>65535)add("Port",false,"PORT doit être un entier de 1 à 65535.");
else{const r=await portAvailable(port);add("Port "+port,r.ok,r.detail+(r.ok?"":" — fermer l'autre serveur ou choisir un port libre."));}
if(process.env.JOBPILOT_MOBILE==="1"){
 try{const c=mobileConfig();createSecureContext({key:c.key,cert:c.cert,minVersion:"TLSv1.2"});const r=await portAvailable(c.port,c.host);add("Compagnon HTTPS",r.ok,r.ok?"Certificat, clé, nom SAN et écoute privée vérifiés ; confiance du téléphone à vérifier séparément.":r.detail);}
 catch{add("Compagnon HTTPS",false,"Configuration invalide : vérifie l’adresse privée, l’origine, le port, les fichiers TLS et le nom SAN.");}
}else add("Compagnon HTTPS",false,"Désactivé ; application PC autonome disponible.",false);
if(process.env.JOBPILOT_PUSH==="1"){
 let installed=false;try{const m=await import("web-push");installed=typeof m.default?.generateRequestDetails==="function";}catch{}
 const ok=installed&&process.env.JOBPILOT_MOBILE==="1"&&validSubject(process.env.JOBPILOT_PUSH_SUBJECT);
 add("Push web",ok,ok?"Module de transport et contact VAPID détectés ; aucun appel externe réalisé.":"Active le compagnon, installe web-push et renseigne un contact VAPID valide.");
}else add("Push web",false,"Désactivé ; journal et alertes locales restent disponibles.",false);
const browserInstalled=isBrowserInstalled();add("Playwright",browserInstalled,browserInstalled?"Module détecté ; Chromium et les sites sont à tester.":"Facultatif : npm run setup:browser pour la recherche navigateur.",false);
const data=await dataDirectory();add("Données",data.ok,data.detail);
const ollama=await localOllama();add("Ollama",ollama,ollama?"Port local détecté, modèle à vérifier dans JobPilot.":"Non détecté ; mode léger disponible.",false);
const poppler=spawnSync("pdftotext",["-v"],{stdio:"ignore",timeout:3000,windowsHide:true});
add("Poppler",poppler.status===0,poppler.status===0?"Commande détectée.":"Facultatif : coller le texte d'un CV ou installer Poppler.",false);
const optional=["imapflow","mailparser"].map(name=>{try{import.meta.resolve(name);return true;}catch{return false;}});
add("IMAP",optional.every(Boolean),optional.every(Boolean)?"Modules détectés (connexion non testée).":"Modules optionnels absents ; Gmail/Outlook et imports restent disponibles.",false);

console.log("\nDiagnostic JobPilot — aucune clé ni donnée personnelle affichée\n");
for(const c of checks)console.log("["+ (c.ok?"OK":c.required?"ERREUR":"OPTION") +"] "+c.id+" : "+c.detail);
const ready=checks.every(c=>c.ok||!c.required);
console.log(ready?"\nPrêt à démarrer : npm start.":"\nCorrige les erreurs avant de lancer JobPilot.");
process.exitCode=ready?0:1;
