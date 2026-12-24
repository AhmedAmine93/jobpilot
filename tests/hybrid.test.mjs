import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {ollamaModels,ollamaChat,inferenceService,evidenceInput,assembleEvidence,localModel,parseStrategy,strategyInput} from "../lib/inference.mjs";
import {experienceYears,filterOffer} from "../lib/criteria.mjs";
import {searchSources,searchBoard,boardSettings} from "../lib/sources.mjs";
import {gmailService,gmailInbox,gmailBody,imapInbox} from "../lib/mail-providers.mjs";
import {analyze} from "../public/core.mjs";
import {agentEngine} from "../lib/agents.mjs";
import {certificationRepository} from "../lib/certifications.mjs";
const job={id:"test-1",title:"Test SQL",company:"Entreprise fictive confidentielle",description:"Oracle SQL et Python, 3 ans d'expérience.",category:"Bases de données",status:"À étudier"};
const profile={id:"test-profile",label:"Identité fictive confidentielle",family:job.category,cv:"Candidat de test\n2020–2023 : travail sur Oracle SQL et requêtes complexes.\nExpérience de documentation."};
test("Ollama : localhost uniquement, liste de modèles physiques filtrée et paramètres bornés",async()=>{
 const calls=[],fetcher=async(url,init)=>{calls.push({url,init});return Response.json(url.endsWith("/api/tags")?{models:[{name:"qwen2.5:1.5b",size:500},{name:"x:cloud",size:0},{name:"remote:latest",size:100,remote_host:"example.invalid"}]}:{message:{content:'{"ids":[1]}'},prompt_eval_count:20,eval_count:7});};
 assert.deepEqual(await ollamaModels(fetcher),[{name:"qwen2.5:1.5b",bytes:500}]);
 const r=await ollamaChat({model:"qwen2.5:1.5b",context:1024},[{role:"user",content:"test"}],{fetcher});assert.equal(r.output,7);
 assert.ok(calls.every(c=>new URL(c.url).origin==="http://127.0.0.1:11434"&&c.init.redirect==="error"));
 assert.equal(JSON.parse(calls.at(-1).init.body).options.num_predict,250);
 await assert.rejects(ollamaChat({model:"absent",context:1024},[],{fetcher}),/absent/);
 assert.throws(()=>localModel("qwen:cloud"));assert.throws(()=>localModel("http://example.invalid"));
});
test("CV guidé par preuves : aucun texte inventé par le modèle, source inchangée",()=>{
 const input=evidenceInput(job,profile,2048);assert.ok(input.evidence.length);
 const r=assembleEvidence(job,profile,input,JSON.stringify({ids:[1,1,999],newSkill:"Compétence inventée"}));
 assert.match(r,/2020–2023/);assert.doesNotMatch(r,/Compétence inventée/);assert.ok(r.includes(profile.cv.split("\n")[1]));assert.equal(analyze(job,profile.cv).gaps.includes("Python"),true);
 assert.throws(()=>assembleEvidence(job,profile,input,"invalid"));
});
test("Orchestrateur : local sans cloud, plafond persistant, résumé agrégé et plan borné",async()=>{
 const db=new DatabaseSync(":memory:");try{
 const settings=new Map(),get=(k,d=null)=>settings.get(k)??d,set=(k,v)=>settings.set(k,v);
 const calls=[],deps={get,set,cloudCredentials:()=>({key:"fake",model:"gpt-test"}),day:()=>"2026-01-01",localChat:async()=>({text:'{"ids":[1]}',input:24,output:4}),fetcher:async(url,init)=>{calls.push({url,body:JSON.parse(init.body)});return Response.json({output:[{content:[{type:"output_text",text:'{"familyId":2,"draftLimit":999}'}]}],usage:{input_tokens:50,output_tokens:8}});}};
 const engine=inferenceService(db,deps),rows=[{job,profile,analysis:analyze(job,profile.cv)}],perf={applied:0,responded:0,interviews:0,due:0};
 assert.equal(engine.settings().mode,"rules");assert.equal((await engine.refine(job,profile)).provider,"Règles locales");assert.equal(calls.length,0);
 engine.configure({mode:"local",localLimit:1});assert.match((await engine.refine(job,profile)).provider,/Ollama/);
 assert.match((await engine.refine(job,profile)).provider,/cache/);await assert.rejects(engine.refine({...job,title:job.title+" (autre)"},profile),/Plafond/);assert.equal(calls.length,0);assert.equal(await engine.supervise(rows,perf,{maxDrafts:3}),null);
 assert.throws(()=>engine.configure({mode:"hybrid",strategy:true}),/Autorise/);
 engine.configure({mode:"hybrid",strategy:true,confirm:true});const plan=await engine.supervise(rows,perf,{maxDrafts:3});assert.equal(plan.focus,job.category);assert.equal(plan.draftLimit,3);
 assert.equal(calls.length,1);const payload=JSON.stringify(calls[0].body);for(const str of [job.company,job.description,profile.label,profile.cv])assert.ok(!payload.includes(str));
 assert.equal(calls[0].body.max_output_tokens,200);
 const restarted=inferenceService(db,deps);assert.equal(await restarted.supervise(rows,perf,{maxDrafts:3}),null);await assert.rejects(restarted.refine(job,profile),/Plafond/);
 assert.equal(restarted.status().stats.find(x=>x.provider==="OpenAI").inputTokens,50);assert.equal(restarted.status().stats.find(x=>x.provider==="Ollama").outputTokens,4);
 assert.equal(parseStrategy('{"familyId":999,"draftLimit":-1}',strategyInput(rows,perf,{maxDrafts:3})).focus,null);
 }finally{db.close();}
});
test("Panne locale : cycle continue avec brouillons déterministes sans transfert cloud",async()=>{
 const db=new DatabaseSync(":memory:");try{
 const m=new Map(),get=(k,d=null)=>m.get(k)??d,set=(k,v)=>m.set(k,v);let cloudCalls=0;
 const inference=inferenceService(db,{get,set,cloudCredentials:()=>({key:"fake"}),localChat:async()=>{throw Error("absent");},fetcher:async()=>{cloudCalls++;throw Error("unexpected");}});
 inference.configure({mode:"local",localLimit:2});
 const engine=agentEngine(db,{get,set,allJobs:()=>[job],jobById:()=>job,profiles:{all:()=>[profile],active:()=>profile,requireProfile:()=>profile},certifications:certificationRepository(db),inference,hunt:async()=>({results:[]}),saveVersion:()=>"",aiAvailable:()=>true});
 engine.configure({minScore:20});assert.throws(()=>engine.configure({cloudReview:true,cloudConsent:true}),/interdit/);
 const run=await engine.run("daily");assert.equal(run.result.drafts.created,1);assert.equal(run.result.local.failed,1);assert.equal(run.result.cloud.attempted,0);assert.equal(cloudCalls,0);assert.equal(engine.status().pending,1);
 }finally{db.close();}
});
test("Critères : expérience explicite, seuil salarial, contrat, télétravail et inconnues",()=>{
 assert.equal(experienceYears({experience:"2 à 5 ans"}),2);
 assert.equal(experienceYears({description:"Equipe depuis 15 ans. Exige 4 ans d’expérience."}),4);
 assert.equal(experienceYears({description:"Projet de 3 ans. Salaire 40000."}),null);
 const q={maxExperience:3,minSalary:35000,contract:"CDI",remote:true},j={experience:"0-2 ans",salary:"38-45k€/an",contract:"CDI",remote:"hybride"};
 assert.equal(filterOffer(j,q).pass,true);assert.equal(filterOffer({...j,experience:"5 ans"},q).pass,false);
 assert.equal(filterOffer({...j,remote:"sans télétravail"},q).pass,false);assert.equal(filterOffer({...j,salary:"30k€/an"},q).pass,false);
 assert.equal(filterOffer({},q).unknown.length,4);assert.equal(filterOffer({},q).pass,true);assert.equal(filterOffer({}, {...q,strictUnknown:true}).pass,false);
});
test("Greenhouse et Lever : domaines fixes, résultats normalisés, critères et panne partielle",async()=>{
 const boards=boardSettings("greenhouse:demo:Entreprise A\nlever-eu:demo:Entreprise B");
 assert.throws(()=>boardSettings("greenhouse:../evil:Entreprise"));
 const fetcher=async(url)=>{const u=new URL(url);if(u.host==="boards-api.greenhouse.io")return Response.json({jobs:[{id:1,title:"SQL",location:{name:"Paris, France"},content:"3 ans d'expérience",absolute_url:"https://example.invalid/offer"}]});throw Error("network");};
 const q={keywords:"SQL",location:"Paris",days:14,maxExperience:3,pages:1};
 const a=await searchBoard(boards[0],q,{fetcher});assert.equal(a.results[0].source,"Greenhouse · Entreprise A");assert.equal(a.results[0].published,"");
 const r=await searchSources({boards,query:q,fetcher});assert.equal(r.results.length,1);assert.equal(r.sources.length,2);assert.ok(r.sources[1].error);
 const r2=await searchSources({boards:[boards[0]],query:{...q,maxExperience:1},fetcher});assert.equal(r2.rejected,1);
});
test("Gmail : liste et corps multipart, séparation des identifiants, pas de pièces jointes",async()=>{
 const row={id:"m1",snippet:"Entretien",internalDate:"1760000000000",labelIds:["UNREAD"],payload:{headers:[{name:"Subject",value:"Invitation"},{name:"From",value:"Test <test@example.invalid>"}]}};
 const r=await gmailInbox(async url=>url.startsWith("/messages?")?{messages:[{id:"m1"}],nextPageToken:"next"}:row,"test@example.invalid");
 assert.equal(r.messages[0].provider,"gmail");assert.equal(r.messages[0].subject,"Invitation");assert.equal(r.messages[0].isRead,false);assert.equal(r.truncated,true);
 const enc=x=>Buffer.from(x).toString("base64url"),b=gmailBody({parts:[{mimeType:"text/plain",body:{data:enc("Bonjour")}},{mimeType:"text/html",body:{data:enc('<a href="https://example.invalid">Voir</a>')}},{mimeType:"text/plain",filename:"pièce.txt",body:{data:enc("SECRET ATTACHMENT")}}]});
 assert.equal(b.text,"");assert.equal(b.linkText,"");assert.equal(b.security.state,"quarantine");assert.equal(gmailBody({mimeType:"text/plain",body:{data:enc("Bonjour")}}).text,"Bonjour");
});
test("Gmail OAuth : PKCE, state, lecture seule et déconnexion isolée",async()=>{
 const data=new Map(),get=(k,d=null)=>data.get(k)??d,set=(k,v)=>data.set(k,v),cleared=[],persisted=[],calls=[];
 const service=gmailService({get,set,secrets:get,storeSecret:set,origin:"http://localhost:4375",persist:x=>persisted.push(...x),clear:x=>cleared.push(x),fetcher:async(url,init)=>{calls.push({url,init});return Response.json(url.endsWith("/token")?{access_token:"access",refresh_token:"refresh",expires_in:3600}:url.endsWith("/profile")?{emailAddress:"candidate@example.invalid"}:{messages:[]});}});
 service.configure({clientId:"test.apps.googleusercontent.com",clientSecret:"test-secret",auto:true});
 const u=new URL(service.connect().url);assert.equal(u.origin,"https://accounts.google.com");assert.equal(u.searchParams.get("scope"),"https://www.googleapis.com/auth/gmail.readonly");assert.equal(u.searchParams.get("code_challenge_method"),"S256");
 await assert.rejects(service.callback(new URLSearchParams({state:"wrong",code:"code"})),/expirée/);assert.equal(calls.length,0);
 const u2=new URL(service.connect().url);await service.callback(new URLSearchParams({state:u2.searchParams.get("state"),code:"code"}));assert.equal(service.status().connected,true);assert.ok(!JSON.stringify(service.status()).includes("test-secret"));assert.equal(calls[0].init.body.get("grant_type"),"authorization_code");
 await service.sync();service.disconnect();assert.equal(service.status().connected,false);assert.ok(cleared.every(x=>x==="gmail"));
 await assert.rejects(service.sync(),/Connecte Gmail/);
});
test("IMAP : TLS, 50 derniers, lecture seule, nettoyage",async()=>{
 let opts,locked,logged=false,released=false,range;
 const r=await imapInbox({provider:"yahoo",user:"test@example.invalid",password:"secret"},{clientFactory:o=>{opts=o;return {mailbox:{exists:75,uidValidity:42n},async connect(){},async getMailboxLock(name,options){locked={name,options};return {release(){released=true;}};},async *fetch(r){range=r;yield {uid:12,envelope:{subject:"Candidature",from:[{address:"sender@example.invalid"}]},flags:new Set(),internalDate:new Date("2026-01-01"),source:Buffer.from("Message")};},async logout(){logged=true;}};},parse:async()=>({text:"Bonjour"})});
 assert.equal(opts.host,"imap.mail.yahoo.com");assert.equal(opts.port,993);assert.equal(opts.secure,true);assert.equal(opts.tls.rejectUnauthorized,true);assert.equal(locked.options.readOnly,true);assert.equal(range,"26:*");assert.equal(r.messages[0].provider,"imap");assert.equal(r.messages[0].preview,"Bonjour");assert.equal(r.truncated,true);assert.ok(logged&&released);
 await assert.rejects(imapInbox({provider:"localhost"},{}),/non pris en charge/);
});
