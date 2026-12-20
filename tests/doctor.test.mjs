import test from "node:test";
import assert from "node:assert/strict";
import net from "node:net";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";
import {once} from "node:events";

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const run=(port,dir)=>spawnSync(process.execPath,["scripts/doctor.mjs"],{cwd:root,env:{...process.env,PORT:String(port),JOBPILOT_DATA:dir},encoding:"utf8",timeout:10000,windowsHide:true});

test("doctor : diagnostic local sans création d'une base ni de données personnelles",async()=>{
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),"jp-doctor-"));
 const dir=path.join(folder,"runtime");
 const server=net.createServer();
 try{
  server.listen(0,"localhost");await once(server,"listening");
  const port=server.address().port;await new Promise(r=>server.close(r));
  const result=run(port,dir);
  assert.equal(result.status,0,result.stdout+"\n"+result.stderr);
  assert.match(result.stdout,/\[OK\] SQLite/);
  assert.match(result.stdout,/Prêt à démarrer/);
  assert.equal(fs.existsSync(dir),false);
 }finally{if(server.listening)await new Promise(r=>server.close(r));fs.rmdirSync(folder);}
});

test("doctor : refuse un port invalide ou déjà occupé sans arrêter le service existant",async()=>{
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),"jp-doctor-"));
 const server=net.createServer();
 try{
  const invalid=run("0",folder);assert.equal(invalid.status,1);assert.match(invalid.stdout,/PORT doit être un entier/);
  server.listen(0,"localhost");await once(server,"listening");
  const occupied=run(server.address().port,folder);assert.equal(occupied.status,1);assert.match(occupied.stdout,/EADDRINUSE/);assert.equal(server.listening,true);
 }finally{if(server.listening)await new Promise(r=>server.close(r));fs.rmdirSync(folder);}
});
