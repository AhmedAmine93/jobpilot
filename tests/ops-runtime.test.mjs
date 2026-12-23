import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import net from "node:net";
import {redisRoundtrip,redisConfig,opsRuntime} from "../lib/ops-runtime.mjs";
test("Télémétrie : protocole Redis borné et authentification, sans données personnelles",async()=>{
 let received="";const server=net.createServer(s=>s.on("data",b=>{received+=b.toString();s.write("+OK\r\n+PONG\r\n+OK\r\n");}));await new Promise(r=>server.listen(0,"127.0.0.1",r));
 try{const c={host:"127.0.0.1",port:server.address().port,tls:false,password:"fixture"};assert.deepEqual(await redisRoundtrip(c,[["PING"],["SET","fake","0","EX","45"]]),["PONG","OK"]);assert.match(received,/AUTH/);}finally{await new Promise(r=>server.close(r));}
 assert.throws(()=>redisConfig({JOBPILOT_REDIS_URL:"http://example.org"}),/invalide/);
 const db=new DatabaseSync(":memory:");db.exec("CREATE TABLE career_tasks(state TEXT); INSERT INTO career_tasks VALUES('queued'),('failed'); CREATE TABLE career_queue_config(id INTEGER,paused INTEGER); INSERT INTO career_queue_config VALUES(1,0)");let commands;const ops=opsRuntime(db,{dataDir:"/nonexistent",env:{JOBPILOT_REDIS_URL:"redis://redis:6379"},redis:async(c,cmd)=>{commands=cmd;return ["PONG","OK"];}});await ops.tick();assert.equal(ops.summary().redis.reachable,true);assert.match(ops.metrics(),/jobpilot_queue_tasks\{state="queued"\} 1/);assert.deepEqual(commands[0],["PING"]);assert.doesNotMatch(JSON.stringify(commands),/profile|email|token/);db.close();
});
