import test from "node:test";
import assert from "node:assert/strict";
import {offerIndex,canonicalJobUrl,sourcesOf,mergeSources,boardReference} from "../lib/job-identity.mjs";
import {searchSources,searchBoard} from "../lib/sources.mjs";
import {franceTravailClient} from "../lib/france-travail.mjs";
import {checkBoardReference,verificationPlan,verifyJobAvailability,verificationContext,applyVerification,observeSearchResult,summarizeChecks} from "../lib/offer-health.mjs";
import {rankCandidates} from "../lib/agents.mjs";
import {agentContext} from "../lib/agent-contracts.mjs";
const now=Date.parse("2026-12-21T12:00:00Z");
const base={title:"DBA SQL",company:"Entreprise fictive",location:"Paris",description:"Maintenance fictive et optimisation SQL",category:"Bases de données",status:"À étudier",availability:"À revérifier"};
const a={...base,id:"a",source:"Source A",sourceId:"FAKE_A",url:"https://example.invalid/job/a"};
const b={...base,id:"b",source:"Source A",sourceId:"FAKE_B",url:"https://example.invalid/job/b"};
const lever={provider:"lever-eu",slug:"fixture",company:"Entreprise fictive"};
const gh={provider:"greenhouse",slug:"fixture-gh",company:"Entreprise fictive"};
const boardJob=(board,id="post_1")=>({...base,source:(board.provider==="greenhouse"?"Greenhouse":"Lever")+" · "+board.company,sourceId:board.slug+":"+id,providerRef:{provider:board.provider,board:board.slug,externalId:id},url:"https://example.invalid/job/"+id});
const ft={...base,source:"France Travail",sourceId:"FAKE_1",url:"https://candidat.francetravail.fr/offres/recherche/detail/FAKE_1"};
test("Identité conservatrice : URL générique et fragments, pas de fusion titre seul",()=>{
 assert.equal(canonicalJobUrl("https://example.invalid/jobs?utm_source=fixture"),"");
 assert.equal(canonicalJobUrl("https://example.invalid/"),"");
 assert.equal(canonicalJobUrl("https://example.invalid/search?q=sql"),"");
 assert.equal(canonicalJobUrl("https://example.invalid/jobs?gh_jid=123&utm_source=x"),"https://example.invalid/jobs?gh_jid=123");
 assert.notEqual(canonicalJobUrl("https://example.invalid/careers#job1"),canonicalJobUrl("https://example.invalid/careers#job2"));
 const i=offerIndex([a,b]);assert.equal(i.find({...b,id:undefined,url:a.url}),b);
 assert.equal(i.find({...b,id:undefined,sourceId:"FAKE_C",url:a.url}),null);
 const noLink={title:"DBA",company:"Entreprise fictive",location:"Paris"};assert.equal(offerIndex([noLink]).find({...noLink}),null);
 const exact={...noLink,description:"Description fictive suffisamment détaillée."};assert.equal(offerIndex([exact]).find({...exact}),exact);
});
test("Identités ATS stables sur renommage, Lever global et EU distincts",()=>{
 const eu=boardJob(lever),global=boardJob({...lever,provider:"lever"});
 const renamed=boardJob({...lever,company:"Nom fictif modifié"});
 assert.equal(offerIndex([eu]).find({...renamed,url:"https://example.invalid/job/moved"}),eu);
 assert.equal(offerIndex([eu]).find(global),null);
 assert.equal(boardReference({provider:"lever",board:"../evil",externalId:"abc"},"../evil:abc"),null);
 assert.equal(boardReference({provider:"greenhouse",board:"gh",externalId:"x"},"gh:x"),null);
 const legacy={...eu};delete legacy.providerRef;
 assert.equal(offerIndex([legacy]).find(eu),legacy);
 assert.deepEqual(mergeSources(legacy,eu)[0].providerRef,eu.providerRef);
});
test("Pont ambigu : aucune fusion implicite de deux suivis existants",async()=>{
 const x={...a,id:undefined,source:"Source C",sourceId:"FAKE_C",url:a.url,sources:[{source:"Source D",sourceId:"FAKE_D",url:b.url}]};
 // Distinct candidate source namespaces, same links, two existing rows.
 const i=offerIndex([a,b]);assert.equal(i.inspect(x).ambiguous,true);assert.equal(i.inspect(x).candidateCount,2);assert.equal(i.find(x),null);
 const r=await searchSources({franceTravail:{search:async()=>({results:[a,b,x],total:3})},query:{keywords:"SQL",days:7}});
 assert.equal(r.results.length,2);assert.equal(r.conflicts,1);assert.equal(r.conflictDetails[0].candidateCount,2);
});
const leverPosting=(id)=>({id,text:"DBA SQL",categories:{location:"Paris",commitment:"Full-time"},hostedUrl:"https://example.invalid/jobs/"+id,descriptionPlain:"Maintenance SQL",createdAt:Date.now()-86400000}); // hier : la recherche porte sur sept jours réels
test("Pagination Lever EU bornée, skip exact, références structurées, erreur partielle",async()=>{
 let urls=[];
 const fetcher=async(url,init)=>{const u=new URL(url);urls.push(u);assert.equal(init.redirect,"error");assert.equal(u.hostname,"api.eu.lever.co");return u.searchParams.has("skip")?Response.json([leverPosting("101")]):Response.json(Array.from({length:100},(_,i)=>leverPosting(String(i))));};
 const q={keywords:"SQL",days:7,pages:3},r=await searchBoard(lever,q,{fetcher});
 assert.equal(r.results.length,101);assert.equal(r.limited,false);assert.equal(urls.length,2);assert.equal(urls[1].searchParams.get("skip"),"100");assert.equal(r.results[0].providerRef.provider,"lever-eu");
 const partial=await searchBoard(lever,q,{fetcher:async(url)=>new URL(url).searchParams.has("skip")?new Response(null,{status:429}):Response.json(Array.from({length:100},(_,i)=>leverPosting(String(i))))});
 assert.equal(partial.results.length,100);assert.equal(partial.limited,true);assert.match(partial.partialError,/429/);
 const paused=new Map();let totalCalls=0;
 const aggregate=await searchSources({boards:[lever,{...lever,slug:"second-fixture"}],franceTravail:{search:async()=>({results:[],total:0})},query:q,providerPause:paused,fetcher:async()=>{totalCalls++;return new Response(null,{status:429,headers:{"Retry-After":"120"}});}});
 assert.equal(totalCalls,1);assert.equal(aggregate.sources[2].status,429);assert.ok(paused.get("lever-eu")>Date.now());
 const repeated=await searchBoard(lever,q,{fetcher:async()=>Response.json(Array.from({length:100},(_,i)=>leverPosting(String(i))))});
 assert.equal(repeated.results.length,100);assert.equal(repeated.limited,true);assert.match(repeated.partialError,/répétée/);
});
test("Greenhouse : première publication explicite sans substituer actualisation",async()=>{
 const r=await searchBoard(gh,{keywords:"SQL",days:7,pages:3},{fetcher:async()=>Response.json({jobs:[{id:12,title:"DBA SQL",location:{name:"Paris"},absolute_url:"https://example.invalid/job/12",content:"SQL",first_published:new Date(Date.now()-86400000).toISOString(),updated_at:"2030-01-01"},{id:13,title:"DBA SQL",location:{name:"Paris"},absolute_url:"https://example.invalid/job/13",content:"SQL",updated_at:"2030-01-01"}]})});
 assert.equal(r.results.length,2);assert.ok(r.results[0].published.startsWith("20"));assert.equal(r.results[1].published,"");assert.equal(r.results[0].sourceId,"fixture-gh:12");
});
test("Vérification ATS : identifiant exact et hôtes fixes, aucun accès au lien importé",async()=>{
 const j={...boardJob(lever),url:"http://127.0.0.1:1234/private"};let n=0;
 const r=await verifyJobAvailability(j,{boards:[lever],clock:()=>now,fetcher:async(url,init)=>{n++;assert.equal(url,"https://api.eu.lever.co/v0/postings/fixture/post_1");assert.equal(init.method,"GET");assert.equal(init.redirect,"error");assert.ok(!init.headers.Authorization);return Response.json({id:"post_1",text:"DBA SQL"});}});
 assert.equal(n,1);assert.equal(r.availability,"Consultable");assert.equal(r.checkedAt,new Date(now).toISOString());
 const disabled=await verifyJobAvailability(j,{boards:[],fetcher:()=>{throw Error("Interdit");}});assert.equal(disabled.summary,"unknown");
 const legacy={...boardJob(lever)};delete legacy.providerRef;
 assert.equal(verificationPlan(legacy,[lever])[0].allowed,true);
 assert.equal(verificationPlan(legacy,[lever,{...lever,provider:"lever"}])[0].allowed,false);
});
test("Retrait présumé, échéance explicite, erreurs réseau et fausses réponses positives",async()=>{
 const ref=boardJob(gh,"123").providerRef;
 const check=fn=>checkBoardReference(ref,{clock:()=>now,fetcher:fn});
 for(const status of [404,410])assert.equal((await check(async()=>new Response(null,{status}))).state,"missing");
 for(const status of [401,403,429,500,502])assert.equal((await check(async()=>new Response(null,{status}))).state,"unknown");
 assert.equal((await check(async()=>Response.json({id:999,title:"Autre"}))).state,"unknown");
 assert.equal((await check(async()=>new Response("HTML"))).state,"unknown");
 assert.equal((await check(async()=>{throw Error("fixture secret");})).state,"unknown");
 const passed=await check(async()=>Response.json({id:123,title:"DBA",application_deadline:"2026-12-20T23:59:00Z"}));
 assert.equal(passed.state,"deadline");assert.equal(summarizeChecks([passed]).availability,"Date limite dépassée");
 assert.equal((await check(async()=>Response.json({id:123,title:"DBA",application_deadline:"2026-02-31T12:00:00Z"}))).state,"published");
 assert.equal(summarizeChecks([{state:"missing"}]).availability,"Retirée présumée");
 assert.equal(summarizeChecks([{state:"missing"},{state:"unknown"}]).availability,"Non confirmée");
 assert.equal(summarizeChecks([{state:"missing"},{state:"published"}]).availability,"Consultable");
});
test("Références mixtes : une source non couverte empêche de conclure à un retrait global",async()=>{
 const j={...boardJob(lever),sources:[{source:"Autre portail",url:"https://example.invalid/autre"}]};
 let calls=0;const r=await verifyJobAvailability(j,{boards:[lever],clock:()=>now,fetcher:async()=>{calls++;return new Response(null,{status:404});}});
 assert.equal(calls,1);assert.equal(r.checks.length,2);assert.equal(r.availability,"Non confirmée");
 const none=await verifyJobAvailability({...base,url:"http://localhost:1234/secret",source:"Import local"},{fetcher:async()=>{throw Error("aucun accès");}});
 assert.equal(none.summary,"unknown");
});
test("Budget de vérification, cache de référence, quotas et pause entre lots",async()=>{
 const ctx=verificationContext(1),job=boardJob(lever),opts={boards:[lever],clock:()=>now,context:ctx};let calls=0;
 const fetcher=async()=>{calls++;return new Response(null,{status:429,headers:{"Retry-After":"120"}});};
 const a=await verifyJobAvailability(job,{...opts,fetcher});assert.equal(a.summary,"unknown");assert.equal(ctx.remaining,0);assert.equal(ctx.pauseUntil.get("lever-eu"),now+120000);
 await verifyJobAvailability(job,{...opts,fetcher});assert.equal(calls,1);
 const next=verificationContext(2,ctx.pauseUntil);
 const b=await verifyJobAvailability(boardJob(lever,"post_2"),{...opts,context:next,fetcher});assert.equal(b.summary,"unknown");assert.equal(calls,1);assert.equal(next.remaining,2);
 const empty=await verifyJobAvailability(boardJob(gh,"123"),{boards:[gh],context:verificationContext(0),fetcher});assert.equal(empty.summary,"unknown");assert.equal(calls,1);
});
test("France Travail : contrôle direct, jeton renouvelé, aucune expiration sur panne ou 204",async()=>{
 let auth=0,detail=0;
 const client=franceTravailClient({credentials:()=>({clientId:"fixture-id",clientSecret:"fixture-secret"}),clock:()=>now,fetcher:async(url,init)=>{
  const u=new URL(url);assert.equal(init.redirect,"error");
  if(u.hostname==="entreprise.francetravail.fr"){auth++;return Response.json({access_token:"fixture-token-"+auth,expires_in:3600});}
  assert.equal(u.hostname,"api.francetravail.io");assert.equal(u.pathname,"/partenaire/offresdemploi/v2/offres/FAKE_1");assert.equal(init.headers.Authorization,"Bearer fixture-token-"+auth);
  detail++;if(detail===1)return new Response(null,{status:401});if(detail===2)return Response.json({id:"FAKE_1",intitule:"DBA"});if(detail===3)return new Response(null,{status:404});return new Response(null,{status:204});
 }});
 assert.equal((await verifyJobAvailability(ft,{franceTravail:client,clock:()=>now})).summary,"published");assert.equal(auth,2);
 assert.equal((await client.checkOffer("FAKE_1")).state,"missing");assert.equal((await client.checkOffer("FAKE_1")).state,"unknown");
 await assert.rejects(client.checkOffer("../evil"),{status:400});assert.equal(detail,4);
});
test("Persistance logique : statut candidat, preuves et notes intacts, nouvelle observation prudente",()=>{
 const j={...a,notes:"Note fictive",status:"Entretien",appliedAt:"2026-12-20",nextAction:"2026-12-23",cvVersion:"v1"};
 let updated=applyVerification(j,{summary:"missing",availability:"Retirée présumée",checkedAt:new Date(now).toISOString(),checks:[]});
 assert.equal(updated.status,j.status);assert.equal(updated.notes,j.notes);assert.equal(updated.appliedAt,j.appliedAt);assert.equal(updated.cvVersion,j.cvVersion);assert.equal(updated.nextAction,j.nextAction);
 for(let i=0;i<30;i++)updated=applyVerification(updated,{summary:"missing",availability:"Retirée présumée",checkedAt:new Date(now+i*1000).toISOString(),checks:[]});
 assert.equal(updated.health.history.length,20);
 const seen=observeSearchResult(updated,a,new Date(now+100000).toISOString());
 assert.equal(seen.availability,"À revérifier");assert.equal(seen.health.summary,"missing");assert.equal(seen.status,"Entretien");
 const p={id:"principal",label:"CV fictif",cv:"Compétences SQL Oracle",family:"Bases de données"};
 assert.equal(rankCandidates([{...base,id:"closed",availability:"Retirée présumée"},{...base,id:"open",availability:"À revérifier"}],[p]).length,1);
 const ctx=agentContext("hunter",{checkAvailability:()=>1,send:()=>2});assert.equal(ctx.call("checkAvailability"),1);assert.throws(()=>ctx.call("send"),{status:403});
});
