// Explicitly invoked, synthetic CPU rules only. No model or real CV/offers.
import os from "node:os";
import {performance} from "node:perf_hooks";
import {workerComputation} from "../lib/distributed-workers.mjs";
const args=process.argv.slice(2),n=Number(args[0]||10000);
if(!Number.isInteger(n)||n<100||n>250000)throw Error("100 à 250000 itérations maximum.");
const rows=[],cpu=os.cpus()[0]?.model||"inconnu",started=performance.now(),usage=process.cpuUsage();
for(const size of [10,30,80]){
 const skills=Array.from({length:size},(_,i)=>"skill-"+i),input={required:skills,known:skills.filter((_,i)=>i%3===0)},samples=[];
 let peak=process.memoryUsage().rss,t=performance.now();
 for(let i=0;i<n;i++){if(performance.now()-started>30000)break;const start=performance.now();workerComputation("compatibility",input);if(i%100===0){samples.push(performance.now()-start);peak=Math.max(peak,process.memoryUsage().rss);}}
 samples.sort((a,b)=>a-b);rows.push({size,sampled:samples.length,ms:Math.round(performance.now()-t),p95Ms:samples.length?samples[Math.min(samples.length-1,Math.floor(samples.length*.95))]:null,peakRssBytes:peak});
 if(performance.now()-started>30000)break;
}
console.log(JSON.stringify({version:1,platform:os.platform(),arch:os.arch(),node:process.version,cpu,cores:os.availableParallelism(),ramBytes:os.totalmem(),mode:"règles synthétiques CPU",requestedIterationsPerCase:n,rows,elapsedMs:performance.now()-started,cpuUsage:process.cpuUsage(usage),note:"Ne mesure ni GPU, ni modèle, ni latence de sites. Résultats à communiquer uniquement après exécution."},null,2));
