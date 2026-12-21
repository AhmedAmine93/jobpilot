import {createECDH,randomBytes} from "node:crypto";
import assert from "node:assert/strict";
import {makePushDriver} from "../lib/mobile-push.mjs";

// Optional smoke test of the actual installed library. No provider is contacted,
// no persistent keys created, no credentials logged.
let keys=null,requestCount=0;
const driver=await makePushDriver({enabled:true,subject:"mailto:test@example.invalid",getKeys:()=>keys,saveKeys:v=>{keys=v;},fetcher:async(url,options)=>{
 assert.equal(url,"https://fcm.googleapis.com/fcm/send/fixture");
 assert.equal(options.method,"POST");assert.equal(options.redirect,"error");
 const headers=new Headers(options.headers);
 assert.equal(headers.get("Content-Encoding"),"aes128gcm");
 assert.ok(headers.get("Authorization"));
 assert.equal(headers.get("TTL"),"600");
 assert.ok(Buffer.isBuffer(options.body)&&options.body.length>16);
 assert.ok(!options.body.includes(Buffer.from("jobpilot.activity")));
 requestCount++;
 return new Response(null,{status:201});
}});
if(!driver.enabled){console.error("Module web-push indisponible. Exécute npm run setup:push avant ce test facultatif.");process.exitCode=1;}
else{
 const peer=createECDH("prime256v1");peer.generateKeys();
 try{
  const result=await driver.send({endpoint:"https://fcm.googleapis.com/fcm/send/fixture",expirationTime:null,keys:{p256dh:peer.getPublicKey().toString("base64url"),auth:randomBytes(16).toString("base64url")}});
  assert.equal(result.status,201);assert.equal(requestCount,1);
  console.log("OK — VAPID, chiffrement aes128gcm et construction de requête vérifiés avec le module installé ; aucun appel externe.");
 }catch{console.error("La construction Web Push réelle n'a pas passé la vérification locale. Aucun fournisseur contacté.");process.exitCode=1;}
}
