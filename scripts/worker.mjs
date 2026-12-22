// Explicitly launched lightweight worker. No model or credentials other than a leased worker token.
import {setTimeout as delay} from "node:timers/promises";
import {isIP} from "node:net";
import {workerComputation} from "../lib/distributed-workers.mjs";
const host=process.env.JOBPILOT_WORKER_ORIGIN,token=process.env.JOBPILOT_WORKER_TOKEN;
if(!host||!token)throw Error("JOBPILOT_WORKER_ORIGIN (HTTPS privé) et JOBPILOT_WORKER_TOKEN requis.");
const url=new URL(host);if(url.protocol!=="https:"||url.origin!==host||url.username||url.password||url.pathname!=="/")throw Error("Origine HTTPS exacte requise.");
if(isIP(url.hostname)===4){const [a,b]=url.hostname.split(".").map(Number);if(!(a===10||a===127||a===192&&b===168||a===172&&b>=16&&b<=31||a===100&&b>=64&&b<=127))throw Error("Adresse non privée refusée.");}
else if(!url.hostname.endsWith(".local")&&!url.hostname.endsWith(".ts.net")&&url.hostname!=="localhost")throw Error("Utilise un nom VPN/local reconnu ou une IPv4 privée.");
let stopped=false;process.on("SIGINT",()=>{stopped=true;});process.on("SIGTERM",()=>{stopped=true;});
const call=async(op,payload)=>{const r=await fetch(host+"/api/v1/worker/"+op,{method:"POST",headers:{Authorization:"Worker "+token,"Content-Type":"application/json","X-Jobpilot-Mobile":"1",Origin:host},body:JSON.stringify(payload),redirect:"error",signal:AbortSignal.timeout(15000)});if(r.status===401||r.status===403){stopped=true;throw Error("Worker révoqué ou expiré.");}if(!r.ok)throw Error("Hôte indisponible ou tâche rejetée.");return r.json();};
while(!stopped){try{const {task}=await call("claim",{});if(task){const result=workerComputation(task.role,task.input);await call("complete",{id:task.id,lease:task.lease,result});console.log("Tâche déterministe traitée (aucune donnée de candidature affichée).");}}catch(e){console.error(e.message);}if(!stopped)await delay(4000);}
