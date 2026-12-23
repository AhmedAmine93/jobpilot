import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {activityRepository} from "../lib/activity.mjs";
import {recruiterWatch,discoveryLinks} from "../lib/recruiter-watch.mjs";
import {parsePublicFeed,publicIPv4,fetchPublicFeed} from "../lib/public-feeds.mjs";
import {featuresFor} from "../lib/predictive.mjs";
const now=Date.parse("2026-12-23T12:00:00Z");
function make(){const db=new DatabaseSync(":memory:");const activity=activityRepository(db);let sent=0,imported=[],prepared=null;const r=recruiterWatch(db,{seal:JSON.stringify,unseal:JSON.parse,activity,importOffer:rows=>{imported.push(...rows);return {added:1}},profile:id=>({id,name:"Fictif",version:1}),accounts:{prepare:(p,a,b)=>{prepared=b;return {id:"intent",digest:"digest",payload:b}},execute:async()=>{sent++;return {state:"accepted"}}},clock:()=>now,fetchFeed:async()=>[{url:"https://example.org/post/1",title:"Nous recrutons SQL",summary:"Contactez notre cabinet",published:"2026-12-22"}]});return {db,activity,r,sent:()=>sent,prepared:()=>prepared,imported};}
test("Guetteur : dédoublonnage, injection bloquée, notification et validation",()=>{
 const {db,r,activity,imported}=make();r.config("p",{keywords:"SQL",location:"Paris"});
 const b={url:"https://example.org/post/1?utm_source=x",company:"Entreprise fictive",author:"Recruteur fictif",text:"Nous recrutons un support SQL. Contactez notre cabinet.",confirmPublic:true};
 const x=r.capture("p",b);assert.equal(r.capture("p",{...b,url:"https://example.org/post/1"}).duplicate,true);
 assert.equal(r.capture("p",{...b,url:"https://example.org/post/2",text:"<span style='color:white'>SECRET</span>"}).state,"quarantine");
 assert.equal(r.scan("p").leads,1);assert.equal(activity.list({profileId:"p",eventType:"watcher.lead.detected",strictProfile:true}).events.length,1);assert.equal(r.list("q").publications.length,0);assert.equal(r.list("p").publications.find(x=>x.state==="quarantine").text,"");
 assert.throws(()=>r.promote("q",x.id,{title:"Support",company:"Fictif",description:"SQL",category:"Support / SI",confirm:true}),{status:409});
 assert.equal(r.promote("p",x.id,{title:"Support",company:"Fictif",description:"SQL",category:"Support / SI",confirm:true}).added,1);assert.equal(imported[0].url,"https://example.org/post/1");assert.ok(discoveryLinks("SQL","Paris")[0].url.includes("search/results/content"));db.close();
});
test("Contacts : provenance, validation individuelle, opposition et isolation",async()=>{
 const {db,r,sent,prepared}=make();const b={company:"Fictif",name:"Exemple",role:"Recruteur",sourceUrl:"https://example.org/contact",channel:"email",destination:"recrutement@example.org",confirmProfessional:true};
 assert.throws(()=>r.addContact("p",{...b,confirmProfessional:false}),{status:403});const c=r.addContact("p",b);assert.equal(r.addContact("p",b).duplicate,true);assert.throws(()=>r.draft("q",c.id),{status:404});assert.equal(r.features("p","Fictif").contactAvailability,1);assert.equal(r.features("q","Fictif").contactAvailability,null);
 const intent=r.prepareEmail("p",c.id,{accountId:"a",expectedVersion:1,subject:"Candidature",body:"Bonjour",confirm:true});assert.equal(prepared().to,b.destination);assert.equal(sent(),0);
 await assert.rejects(r.executeEmail("q",intent.id,{digest:"digest",confirm:true}),{status:409});await assert.rejects(r.executeEmail("p",intent.id,{digest:"digest",confirm:false}),{status:403});
 assert.equal((await r.executeEmail("p",intent.id,{digest:"digest",confirm:true})).state,"accepted");assert.equal(sent(),1);await assert.rejects(r.executeEmail("p",intent.id,{digest:"digest",confirm:true}),{status:409});assert.throws(()=>r.draft("p",c.id),{status:409});
 r.outcome("p",intent.id,{outcome:"replied",confirm:true});assert.equal(r.features("p","Fictif").responseHistory,null);r.block("p",c.id,{confirm:true});assert.throws(()=>r.draft("p",c.id),{status:403});assert.equal(r.features("p","Fictif").contactAvailability,0);db.close();
});
test("Flux : extraction sans entités, interdiction IP internes, collecte autorisée et cadence",async()=>{
 const {db,r}=make();assert.equal(publicIPv4("127.0.0.1"),false);assert.equal(publicIPv4("10.2.3.4"),false);assert.equal(publicIPv4("169.254.169.254"),false);assert.equal(publicIPv4("93.184.216.34"),true);
 assert.throws(()=>parsePublicFeed('<!DOCTYPE rss SYSTEM "file:///etc/passwd"><rss/>'),/non pris en charge/);assert.equal(parsePublicFeed('<rss><channel><item><title>Nous recrutons</title><link>https://example.org/a</link><description>SQL</description></item></channel></rss>')[0].title,"Nous recrutons");
 await assert.rejects(fetchPublicFeed("https://example.org/rss",{resolve:async()=>["127.0.0.1"]}),/privée/);
 r.addFeed("p",{url:"https://example.org/rss",company:"Fictif",auto:true,confirmAuthorized:true});assert.equal(r.due("p"),true);assert.equal((await r.collect("p",true)).collected,1);assert.equal(r.due("p"),false);assert.equal((await r.collect("p",true)).collected,0);assert.equal(r.scan("p").leads,1);db.close();
});
test("Signaux prédictifs agrégés : ni identité ni coordonnées",()=>{
 const f=featuresFor({id:"j",company:"Fictif",title:"Support",description:"SQL"},{id:"p",cv:"SQL"},{clock:now,recruiterSignals:{contactAvailability:1,responseHistory:.7,contactSample:8,name:"SECRET",email:"secret@example.org"}});assert.equal(f.vector.length,18);assert.equal(f.signals.find(s=>s.id==="recruiterChannel").value,1);assert.doesNotMatch(JSON.stringify(f),/SECRET|secret@example/);
});
