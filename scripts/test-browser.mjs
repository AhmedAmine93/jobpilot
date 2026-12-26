// Offline browser smoke test. All requests are fulfilled from synthetic HTML;
// production navigation never uses this fixture launch or bypasses its sandbox.
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {openPublicSite,searchBrowser} from "../lib/browser-search.mjs";
import {publicationCollector} from "../server/modules/watch/publications.mjs";
const {chromium}=await import("playwright");
const host="https://www.hellowork.com",jobPath="/fr-fr/emplois/123456.html",secondJob="/fr-fr/emplois/123457.html";
const job={ "@type":"JobPosting",title:"Support SQL fictif",hiringOrganization:{name:"Société fictive"},description:"Support SQL, 2 ans d'expérience.",jobLocation:{address:{addressLocality:"Paris",addressCountry:"FR"}},datePosted:new Date().toISOString(),url:host+jobPath};
const pages={
 "/robots.txt":{body:"User-agent: *\nAllow: /",contentType:"text/plain; charset=utf-8"},
 "/fr-fr/emploi/recherche.html":{body:'<html lang="fr"><head><title>Offres de test</title></head><body><a href="'+jobPath+'">Offre fictive</a><a href="'+secondJob+'">Autre annonce fictive</a><img src="https://example.invalid/blocked.png"></body></html>',contentType:"text/html; charset=utf-8"},
 [jobPath]:{body:'<html lang="fr"><head><title>Fiche fictive</title><script type="application/ld+json">'+JSON.stringify(job)+'</script></head><body>Support SQL fictif</body></html>',contentType:"text/html; charset=utf-8"},
 [secondJob]:{body:'<html lang="fr"><head><title>Deuxième fiche</title></head><body><main><h1>DBA SQL fictif</h1><dl><dt>Entreprise</dt><dd>Autre société fictive</dd><dt>Lieu</dt><dd>Paris</dd><dt>Contrat</dt><dd>CDI</dd></dl><h2>Description du poste</h2><p>Administration SQL, 3 ans d’expérience.</p></main></body></html>',contentType:"text/html; charset=utf-8"}
};
const html=body=>({body:'<html lang="fr"><head><meta charset="utf-8"><title>Page fictive</title></head><body>'+body+'</body></html>',contentType:"text/html; charset=utf-8"});
const text=body=>({body,contentType:"text/plain; charset=utf-8"}),posting=t=>'<script type="application/ld+json">'+JSON.stringify({"@type":"JobPosting",title:t,description:"<p>Oracle SQL</p>",datePosted:"2026-12-01"})+'</script><h1>'+t+'</h1>';
const social="https://mastodon.social",career="https://carrieres.example.org",closed="https://ferme.example.org";
const sites={[host]:pages,
 [social]:{"/robots.txt":text("User-agent: *\nDisallow: /interact/"),"/tags/supportsql":html('<article><a href="/@societe/1"><time datetime="2026-12-19T10:00:00Z">hier</time></a><span>Nom Personne Fictive</span><div class="status__content">Nous recrutons : support SQL. rh@example.org</div></article><article><div class="status__content">Sans lien ni date</div></article>')},
 [career]:{"/robots.txt":text(""),"/jobs":html('<a href="/jobs/1">Offre 1</a><a href="/jobs/prive">Offre 2</a><a href="https://autre.example.org/jobs/9">Autre site</a>'),"/jobs/1":html(posting("Support SQL")),"/jobs/prive":html("<h1>Connexion requise</h1>")},
 [closed]:{"/robots.txt":text("User-agent: *\nDisallow: /")}};
const visited=[];
let real;
const launch=async()=>{
 // The explicit executable path is only for a local offline test runner.
 const executablePath=process.env.JOBPILOT_BROWSER_TEST_EXECUTABLE;
 real=await chromium.launch({headless:true,...(executablePath?{executablePath}:{}),chromiumSandbox:false});
 return {close:()=>real.close(),newContext:async opts=>{
  const ctx=await real.newContext(opts);
  return {routeWebSocket:(...args)=>ctx.routeWebSocket(...args),newPage:()=>ctx.newPage(),
   route:(pattern,handler)=>ctx.route(pattern,route=>handler({
    request:()=>route.request(),abort:()=>route.abort(),
    // No network access in this test: substitute only known fixture pages.
    fetch:async()=>{const u=new URL(route.request().url()),fixture=sites[u.origin]?.[u.pathname];assert.ok(fixture,"Unexpected network request");visited.push(u.pathname);return {status:()=>200,fixture,dispose:async()=>{}};},
    fulfill:({response})=>route.fulfill({status:200,...response.fixture})
   }))};
 }};
};
try{
 const r=await searchBrowser("hellowork",{keywords:"SQL",location:"Paris",days:7,pages:1},{launch,wait:async()=>{}});
 assert.equal(r.results.length,2);assert.equal(r.results[0].company,"Société fictive");assert.equal(r.results[1].company,"Autre société fictive");
 assert.deepEqual(visited,["/robots.txt","/fr-fr/emploi/recherche.html",jobPath,secondJob]);
 await real.close();
 // Publications publiques et pages carrières, lues par le même navigateur.
 const db=new DatabaseSync(":memory:"),saved=[],events=[];
 const collector=publicationCollector(db,{external:true,activity:{emit:type=>events.push(type)},resolve:async()=>["93.184.216.34"],
  watcher:{list:()=>({settings:{keywords:"Support SQL"}}),capture:(_profile,item)=>{saved.push(item);return {};}},
  open:async(...args)=>openPublicSite(args[0],{...args[1],launch,wait:async()=>{}})});
 collector.add("p1",{platform:"mastodon",auto:false,authorized:true});
 collector.add("p1",{platform:"careers",url:career+"/jobs",company:"Société fictive",auto:false,authorized:true});
 collector.add("p1",{platform:"careers",url:closed+"/jobs",company:"Site fermé",auto:false,authorized:true});
 visited.length=0;assert.deepEqual(await collector.collect("p1"),{collected:2,sources:3});
 assert.deepEqual(saved.map(x=>x.url),[social+"/@societe/1",career+"/jobs/1"]);
 assert.equal(saved[0].text,"Nous recrutons : support SQL. [adresse masquée]");assert.match(saved[1].text,/Nous recrutons : Support SQL\nOracle SQL/);
 assert.deepEqual(collector.list("p1").map(x=>x.lastState),["ok","acces-refuse","acces-refuse"]);
 assert.ok(!visited.includes("/jobs/9"));assert.deepEqual(events,["watcher.publications.collected"]);
 console.log("Chromium : publications et page carrières lues, page à connexion et robots.txt respectés.");
 console.log("Chromium : navigation et extraction JSON-LD/HTML sur 4 pages fictives réussies, zéro accès réseau.");
}finally{await real?.close().catch(()=>{});}
