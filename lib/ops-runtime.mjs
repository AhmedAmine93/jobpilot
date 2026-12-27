// Redis facultatif (V1) : un battement et des compteurs, périmés après 45 secondes. Rien d'autre n'y est écrit.
// SQLite remains the durable queue and sole source of truth.
import net from "node:net";
import tls from "node:tls";
import fs from "node:fs";
import http from "node:http";
import {randomUUID,timingSafeEqual,createHash} from "node:crypto";
import {renderMetrics} from "./metrics.mjs";
const states=["queued","running","succeeded","failed","interrupted","canceled"];
// Un code par situation : les règles Prometheus les portent dans l'étiquette `incident`.
export const INCIDENT_CODES=Object.freeze(["redis_unreachable","queue_backlog","connector_issue","agent_issue","restart_loop","disk_low","backup_late","service_slow","other"]);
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
export function opsRuntime(db,{dataDir,env=process.env,clock=Date.now,redis=redisRoundtrip,extras=()=>({}),alive=()=>true}={}){
 db.exec("CREATE TABLE IF NOT EXISTS ops_incidents(id TEXT PRIMARY KEY,code TEXT NOT NULL,state TEXT NOT NULL,opened TEXT NOT NULL,updated TEXT NOT NULL); CREATE UNIQUE INDEX IF NOT EXISTS ops_incident_active ON ops_incidents(code) WHERE state IN ('open','acknowledged')");
 if(!db.prepare("PRAGMA table_info(ops_incidents)").all().some(c=>c.name==="source"))db.exec("ALTER TABLE ops_incidents ADD COLUMN source TEXT NOT NULL DEFAULT 'local'");
 let config=null,redisState={enabled:false,reachable:false,lastCheck:null},inflight=false,monitor=null;
 try{config=redisConfig(env);redisState.enabled=!!config;}catch{redisState={enabled:true,reachable:false,lastCheck:null,configurationError:true};}
 function incident(code,source="local"){if(!INCIDENT_CODES.includes(code))throw Object.assign(Error("Catégorie inconnue."),{status:400});const id=randomUUID(),at=new Date(clock()).toISOString();db.prepare("INSERT OR IGNORE INTO ops_incidents(id,code,state,opened,updated,source) VALUES(?,?,'open',?,?,?)").run(id,code,at,at,source);return db.prepare("SELECT * FROM ops_incidents WHERE code=? AND state IN ('open','acknowledged')").get(code);}
 // Alertmanager : ouvre ou referme un incident. Seuls le code et l'état sont lus, jamais le texte de l'alerte.
 function alerts(b){
  if(!b||typeof b!=="object"||!Array.isArray(b.alerts)||b.alerts.length>50)throw Object.assign(Error("Alerte illisible."),{status:400});
  const states=new Map();for(const a of b.alerts){const code=a?.labels?.incident;if(!INCIDENT_CODES.includes(code)||!["firing","resolved"].includes(a.status))continue;if(states.get(code)!=="firing")states.set(code,a.status);}
  for(const [code,state] of states){if(state==="firing")incident(code,"alertmanager");else db.prepare("UPDATE ops_incidents SET state='resolved',updated=? WHERE code=? AND source='alertmanager' AND state IN ('open','acknowledged')").run(new Date(clock()).toISOString(),code);}
  return {received:states.size};
 }
 function action(b){if(!b||b.confirm!==true||Object.keys(b).some(k=>!["action","code","id","confirm"].includes(k)))throw Object.assign(Error("Confirmation requise."),{status:400});if(b.action==="open")return incident(b.code);if(!["acknowledged","resolved"].includes(b.action)||typeof b.id!=="string")throw Object.assign(Error("Action inconnue."),{status:400});if(!db.prepare("UPDATE ops_incidents SET state=?,updated=? WHERE id=? AND state IN ('open','acknowledged')").run(b.action,new Date(clock()).toISOString(),b.id).changes)throw Object.assign(Error("Incident absent ou clôturé."),{status:404});return {state:b.action};}
 function summary(){const counts=Object.fromEntries(db.prepare("SELECT state,COUNT(*) AS n FROM career_tasks GROUP BY state").all().filter(r=>states.includes(r.state)).map(r=>[r.state,r.n]));return {uptimeSeconds:Math.floor(process.uptime()),memoryBytes:process.memoryUsage().rss,queue:counts,paused:!!db.prepare("SELECT paused FROM career_queue_config WHERE id=1").get()?.paused,redis:{...redisState},databaseBytes:["jobpilot.sqlite","jobpilot.base"].map(f=>dataDir+"/"+f).filter(f=>fs.existsSync(f)).map(f=>fs.statSync(f).size)[0]??null,metricsEnabled:!!monitor,incidents:db.prepare("SELECT * FROM ops_incidents ORDER BY CASE WHEN state='resolved' THEN 1 ELSE 0 END,updated DESC LIMIT 50").all()};}
 async function tick(){if(inflight)return;inflight=true;try{const s=summary();if((s.queue.queued||0)>20)incident("queue_backlog");if(!config){if(redisState.enabled)incident("redis_unreachable");return;}const r=await redis(config,[["PING"],["SET","jobpilot:ops:heartbeat",JSON.stringify({uptimeSeconds:s.uptimeSeconds,queue:s.queue,paused:s.paused}),"EX","45"]]);redisState={enabled:true,reachable:r[0]==="PONG"&&r[1]==="OK",lastCheck:new Date(clock()).toISOString()};if(redisState.reachable)db.prepare("UPDATE ops_incidents SET state='resolved',updated=? WHERE code='redis_unreachable' AND source='local' AND state IN ('open','acknowledged')").run(redisState.lastCheck);else incident("redis_unreachable");}catch{redisState={enabled:true,reachable:false,lastCheck:new Date(clock()).toISOString()};try{incident("redis_unreachable");}catch{}}finally{inflight=false;}}
 const metrics=()=>{const s=summary();return renderMetrics({...s,openIncidents:s.incidents.filter(i=>i.state!=="resolved").length,...extras()});};
 // Le jeton partagé avec Alertmanager est un fichier : sans lui, la réception reste fermée.
 const digest=v=>createHash("sha256").update(v).digest();
 function receive(req,res){
  const end=(status,text="")=>{if(!res.headersSent)res.writeHead(status,{"Content-Type":"text/plain; charset=utf-8"});res.end(text);};
  let expected="";try{expected=env.JOBPILOT_ALERT_TOKEN_FILE?fs.readFileSync(env.JOBPILOT_ALERT_TOKEN_FILE,"utf8").trim():"";}catch{}
  if(expected.length<20)return end(404);
  if(!timingSafeEqual(digest(req.headers.authorization||""),digest("Bearer "+expected)))return end(401);
  const chunks=[];let size=0;req.on("data",c=>{size+=c.length;if(size<=100_000)return chunks.push(c);chunks.length=0;end(413);if(size>2_000_000)req.destroy();});
  req.on("end",()=>{try{alerts(JSON.parse(Buffer.concat(chunks).toString("utf8")));end(200,"ok\n");}catch(e){end(e.status||(e instanceof SyntaxError?400:503));}});req.on("error",()=>end(400));
 }
 const every=Math.max(1000,Number(env.JOBPILOT_OPS_EVERY_MS)||15000);
 function start(){tick().catch(()=>{});const timer=setInterval(()=>tick().catch(()=>{}),every);timer.unref();
  if(env.JOBPILOT_METRICS==="1"){const bind=env.JOBPILOT_METRICS_BIND||"127.0.0.1",port=Number(env.JOBPILOT_METRICS_PORT||9464);if(!["127.0.0.1","0.0.0.0"].includes(bind)||!Number.isInteger(port)||port<1024||port>65535||bind==="0.0.0.0"&&env.JOBPILOT_CONTAINER!=="1")throw Error("Écoute métriques privée requise.");
   monitor=http.createServer({requestTimeout:5000,headersTimeout:3000,maxHeaderSize:4096},(req,res)=>{if(req.method==="POST"&&req.url==="/alerts")return receive(req,res);if(req.method!=="GET"||!["/metrics","/healthz"].includes(req.url)){res.writeHead(404);return res.end();}try{const up=req.url==="/metrics"||alive(),body=req.url==="/metrics"?metrics():up?"ok\n":"battement perdu\n";res.writeHead(up?200:503,{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store"});res.end(body);}catch{if(!res.headersSent)res.writeHead(503);res.end();}});monitor.maxConnections=16;monitor.on("error",()=>{monitor=null;console.warn("Métriques privées indisponibles.");});monitor.listen(port,bind);}
  return ()=>{clearInterval(timer);monitor?.close();};
 }
 return {summary,metrics,tick,start,action,alerts,incident};
}
