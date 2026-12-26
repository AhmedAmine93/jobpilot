// Offline browser smoke test. All requests are fulfilled from synthetic HTML;
// production navigation never uses this fixture launch or bypasses its sandbox.
import assert from "node:assert/strict";
import {searchBrowser} from "../lib/browser-search.mjs";
const {chromium}=await import("playwright");
const host="https://www.hellowork.com",jobPath="/fr-fr/emplois/123456.html",secondJob="/fr-fr/emplois/123457.html";
const job={ "@type":"JobPosting",title:"Support SQL fictif",hiringOrganization:{name:"Société fictive"},description:"Support SQL, 2 ans d'expérience.",jobLocation:{address:{addressLocality:"Paris",addressCountry:"FR"}},datePosted:new Date().toISOString(),url:host+jobPath};
const pages={
 "/robots.txt":{body:"User-agent: *\nAllow: /",contentType:"text/plain; charset=utf-8"},
 "/fr-fr/emploi/recherche.html":{body:'<html lang="fr"><head><title>Offres de test</title></head><body><a href="'+jobPath+'">Offre fictive</a><a href="'+secondJob+'">Autre annonce fictive</a><img src="https://example.invalid/blocked.png"></body></html>',contentType:"text/html; charset=utf-8"},
 [jobPath]:{body:'<html lang="fr"><head><title>Fiche fictive</title><script type="application/ld+json">'+JSON.stringify(job)+'</script></head><body>Support SQL fictif</body></html>',contentType:"text/html; charset=utf-8"},
 [secondJob]:{body:'<html lang="fr"><head><title>Deuxième fiche</title></head><body><main><h1>DBA SQL fictif</h1><dl><dt>Entreprise</dt><dd>Autre société fictive</dd><dt>Lieu</dt><dd>Paris</dd><dt>Contrat</dt><dd>CDI</dd></dl><h2>Description du poste</h2><p>Administration SQL, 3 ans d’expérience.</p></main></body></html>',contentType:"text/html; charset=utf-8"}
};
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
    fetch:async()=>{const u=new URL(route.request().url()),fixture=u.origin===host&&pages[u.pathname];assert.ok(fixture,"Unexpected network request");visited.push(u.pathname);return {status:()=>200,fixture,dispose:async()=>{}};},
    fulfill:({response})=>route.fulfill({status:200,...response.fixture})
   }))};
 }};
};
try{
 const r=await searchBrowser("hellowork",{keywords:"SQL",location:"Paris",days:7,pages:1},{launch,wait:async()=>{}});
 assert.equal(r.results.length,2);assert.equal(r.results[0].company,"Société fictive");assert.equal(r.results[1].company,"Autre société fictive");
 assert.deepEqual(visited,["/robots.txt","/fr-fr/emploi/recherche.html",jobPath,secondJob]);
 console.log("Chromium : navigation et extraction JSON-LD/HTML sur 4 pages fictives réussies, zéro accès réseau.");
}finally{await real?.close().catch(()=>{});}
