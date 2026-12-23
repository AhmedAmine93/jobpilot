// Optional Redis transport for ephemeral aggregate operational telemetry only.
// SQLite remains the durable queue and sole source of truth.
import net from "node:net";
import tls from "node:tls";
import fs from "node:fs";
import http from "node:http";
import {randomUUID} from "node:crypto";
const states=["queued","running","succeeded","failed","interrupted","canceled"];
const wire=parts=>Buffer.concat([Buffer.from("*"+parts.length+"\r\n"),...parts.flatMap(x=>{const b=Buffer.from(String(x));return [Buffer.from("$"+b.length+"\r\n"),b,Buffer.from("\r\n")];})]);
export function redisConfig(env=process.env){
 if(!env.JOBPILOT_REDIS_URL)return null;const u=new URL(env.JOBPILOT_REDIS_URL);if(!["redis:","rediss:"].includes(u.protocol)||!u.hostname||u.search||u.hash||!["","/","/0"].includes(u.pathname))throw Error("Configuration Redis invalide.");
 const password=env.JOBPILOT_REDIS_PASSWORD_FILE?fs.readFileSync(env.JOBPILOT_REDIS_PASSWORD_FILE,"utf8").trim():decodeURIComponent(u.password||"");
 if(password.length>512||u.username&&!password)throw Error("Configuration Redis invalide.");
 return {host:u.hostname.replace(/^\[|\]$/g,""),port:Number(u.port||6379),tls:u.protocol==="rediss:",username:decodeURIComponent(u.username||""),password};
}
export function redisRoundtrip(config,commands,{timeout=1500}={}){
 return new Promise((resolve,reject)=>{
  const all=[...(config.password?[config.username?["AUTH",config.username,config.password]:["AUTH",config.password]]:[]),...commands];
  const options={host:config.host,port:config.port,...(config.tls?{servername:net.isIP(config.host)?undefined:config.host,rejectUnauthorized:true}:{})};
  const socket=config.tls?tls.connect(options):net.createConnection(options);let buffer="",replies=[],finished=false;
  const done=(error)=>{if(finished)return;finished=true;clearTimeout(timer);socket.destroy();error?reject(Error("Redis indisponible")):resolve(replies.slice(all.length-commands.length));};
  const timer=setTimeout(()=>done(true),timeout);socket.once("error",()=>done(true));socket.once("close",()=>done(true));socket.once(config.tls?"secureConnect":"connect",()=>socket.write(Buffer.concat(all.map(wire))));
  socket.on("data",chunk=>{buffer+=chunk.toString("utf8");if(buffer.length>4096)return done(true);let i;while((i=buffer.indexOf("\r\n"))>=0){const line=buffer.slice(0,i);buffer=buffer.slice(i+2);if(!line.startsWith("+")&&!line.startsWith(":"))return done(true);replies.push(line.slice(1));if(replies.length===all.length)return done(false);}});
 });
}
export function opsRuntime(db,{dataDir,env=process.env,clock=Date.now,redis=redisRoundtrip}={}){
 db.exec("CREATE TABLE IF NOT EXISTS ops_incidents(id TEXT PRIMARY KEY,code TEXT NOT NULL,state TEXT NOT NULL,opened TEXT NOT NULL,updated TEXT NOT NULL); CREATE UNIQUE INDEX IF NOT EXISTS ops_incident_active ON ops_incidents(code) WHERE state IN ('open','acknowledged')");
 const incidentCodes=["redis_unreachable","queue_backlog","connector_issue","agent_issue","other"];
 let config=null,redisState={enabled:false,reachable:false,lastCheck:null},inflight=false,monitor=null;
 try{config=redisConfig(env);redisState.enabled=!!config;}catch{redisState={enabled:true,reachable:false,lastCheck:null,configurationError:true};}
 function incident(code){if(!incidentCodes.includes(code))throw Object.assign(Error("Catégorie inconnue."),{status:400});const id=randomUUID(),at=new Date(clock()).toISOString();db.prepare("INSERT OR IGNORE INTO ops_incidents VALUES(?,?,'open',?,?)").run(id,code,at,at);return db.prepare("SELECT * FROM ops_incidents WHERE code=? AND state IN ('open','acknowledged')").get(code);}
 function action(b){if(!b||b.confirm!==true||Object.keys(b).some(k=>!["action","code","id","confirm"].includes(k)))throw Object.assign(Error("Confirmation requise."),{status:400});if(b.action==="open")return incident(b.code);if(!["acknowledged","resolved"].includes(b.action)||typeof b.id!=="string")throw Object.assign(Error("Action inconnue."),{status:400});if(!db.prepare("UPDATE ops_incidents SET state=?,updated=? WHERE id=? AND state IN ('open','acknowledged')").run(b.action,new Date(clock()).toISOString(),b.id).changes)throw Object.assign(Error("Incident absent ou clôturé."),{status:404});return {state:b.action};}
 function summary(){const counts=Object.fromEntries(db.prepare("SELECT state,COUNT(*) AS n FROM career_tasks GROUP BY state").all().filter(r=>states.includes(r.state)).map(r=>[r.state,r.n]));return {uptimeSeconds:Math.floor(process.uptime()),memoryBytes:process.memoryUsage().rss,queue:counts,paused:!!db.prepare("SELECT paused FROM career_queue_config WHERE id=1").get()?.paused,redis:{...redisState},databaseBytes:fs.existsSync(dataDir+"/jobpilot.sqlite")?fs.statSync(dataDir+"/jobpilot.sqlite").size:null,metricsEnabled:!!monitor,incidents:db.prepare("SELECT * FROM ops_incidents ORDER BY CASE WHEN state='resolved' THEN 1 ELSE 0 END,updated DESC LIMIT 50").all()};}
 async function tick(){if(inflight)return;inflight=true;try{const s=summary();if((s.queue.queued||0)>20)incident("queue_backlog");if(!config){if(redisState.enabled)incident("redis_unreachable");return;}const r=await redis(config,[["PING"],["SET","jobpilot:ops:heartbeat",JSON.stringify({uptimeSeconds:s.uptimeSeconds,queue:s.queue,paused:s.paused}),"EX","45"]]);redisState={enabled:true,reachable:r[0]==="PONG"&&r[1]==="OK",lastCheck:new Date(clock()).toISOString()};if(!redisState.reachable)incident("redis_unreachable");}catch{redisState={enabled:true,reachable:false,lastCheck:new Date(clock()).toISOString()};try{incident("redis_unreachable");}catch{}}finally{inflight=false;}}
 function metrics(){const s=summary();return [
 "# TYPE jobpilot_process_uptime_seconds gauge","jobpilot_process_uptime_seconds "+s.uptimeSeconds,
 "# TYPE jobpilot_process_resident_memory_bytes gauge","jobpilot_process_resident_memory_bytes "+s.memoryBytes,
 "# TYPE jobpilot_queue_tasks gauge",...states.map(k=>'jobpilot_queue_tasks{state="'+k+'"} '+(s.queue[k]||0)),
 "# TYPE jobpilot_queue_paused gauge","jobpilot_queue_paused "+Number(s.paused),
 "# TYPE jobpilot_redis_enabled gauge","jobpilot_redis_enabled "+Number(s.redis.enabled),
 "# TYPE jobpilot_redis_reachable gauge","jobpilot_redis_reachable "+Number(s.redis.reachable)
 ].join("\n")+"\n";}
 function start(){tick().catch(()=>{});const timer=setInterval(()=>tick().catch(()=>{}),15000);timer.unref();
  if(env.JOBPILOT_METRICS==="1"){const bind=env.JOBPILOT_METRICS_BIND||"127.0.0.1",port=Number(env.JOBPILOT_METRICS_PORT||9464);if(!["127.0.0.1","0.0.0.0"].includes(bind)||!Number.isInteger(port)||port<1024||port>65535||bind==="0.0.0.0"&&env.JOBPILOT_CONTAINER!=="1")throw Error("Écoute métriques privée requise.");
   monitor=http.createServer({requestTimeout:5000,headersTimeout:3000,maxHeaderSize:4096},(req,res)=>{if(req.method!=="GET"||!["/metrics","/healthz"].includes(req.url)){res.writeHead(404);return res.end();}try{const body=req.url==="/metrics"?metrics():"ok\n";res.writeHead(200,{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store"});res.end(body);}catch{if(!res.headersSent)res.writeHead(503);res.end();}});monitor.maxConnections=16;monitor.on("error",()=>{monitor=null;console.warn("Métriques privées indisponibles.");});monitor.listen(port,bind);}
  return ()=>{clearInterval(timer);monitor?.close();};
 }
 return {summary,metrics,tick,start,action};
}
