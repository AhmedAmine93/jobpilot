import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import {gpuLabel,gpuWatch} from "./gpu.mjs";
export const HARDWARE_PRESETS=Object.freeze({
 "ultra-light":{label:"Ultra-léger",context:1024,localLimit:1,maxDrafts:2,modelHint:"Aucun modèle nécessaire"},
 light:{label:"Léger",context:1024,localLimit:1,maxDrafts:3,modelHint:"1–3B quantifié, si compatible"},
 balanced:{label:"Équilibré",context:2048,localLimit:3,maxDrafts:5,modelHint:"3–7B quantifié, si compatible"},
 powerful:{label:"Puissant",context:4096,localLimit:5,maxDrafts:10,modelHint:"7–14B quantifié, si compatible"}
});
let shared=null;
/** Un seul relevé pour tout le serveur. */
export const machineGpus=()=>shared??=gpuWatch();
export function linuxGpu(root="/sys/class/drm"){
 try{const names=fs.readdirSync(root).filter(n=>/^card[0-9]+$/.test(n));const vendors=names.map(n=>{try{return fs.readFileSync(root+"/"+n+"/device/vendor","utf8").trim();}catch{return "";}}).filter(Boolean);return [...new Set(vendors.map(v=>({"0x10de":"NVIDIA","0x1002":"AMD","0x8086":"Intel"})[v]||"Autre GPU"))].join(", ")||"Non détecté";}catch{return "Non détecté";}
}
// Passive inventory: do not spawn runtimes or send hardware fingerprints.
export function runtimeInventory(env=process.env,platform=os.platform()){
 const names=["ollama","nvidia-smi","pdftotext","tesseract"],entries=String(env.PATH||"").split(path.delimiter).filter(Boolean).slice(0,200);
 return Object.fromEntries(names.map(name=>[name,entries.some(dir=>{try{return fs.statSync(path.join(dir,name+(platform==="win32"?".exe":""))).isFile();}catch{return false;}})]));
}
export function hardwareInfo({totalBytes=os.totalmem(),freeBytes=os.freemem(),cores=os.availableParallelism(),platform=os.platform(),arch=os.arch(),dataDir=null,gpus=machineGpus().cards(),gpu=gpuLabel(gpus)}={}){
 const gib=n=>Math.round(n/1073741824*10)/10;
 const totalGiB=gib(totalBytes),availableGiB=gib(freeBytes);
 let diskFreeGiB=null;if(dataDir)try{const stats=fs.statfsSync(dataDir);diskFreeGiB=gib(stats.bavail*stats.bsize);}catch{}
 const recommended=totalGiB<8||availableGiB<4?"ultra-light":totalGiB<16||availableGiB<7?"light":totalGiB<32||availableGiB<15?"balanced":"powerful";
 return {totalGiB,availableGiB,diskFreeGiB,cores,platform,arch,gpu,gpus:gpus??[],runtimeCandidates:runtimeInventory(),node:process.version,recommended,presets:HARDWARE_PRESETS,note:"Estimation d’après la RAM et la carte graphique, pas une mesure. Moteur local dit, après un premier calcul, si le modèle tourne vraiment sur la carte."};
}
