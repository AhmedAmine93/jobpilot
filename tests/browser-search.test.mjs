import test from "node:test";
import assert from "node:assert/strict";
import {browserSettings,robotsPolicy,extractBrowserJob,browserDetailLinks,searchBrowser,nextBrowserPage,browserLocationMatches} from "../lib/browser-search.mjs";
import {searchSources} from "../lib/sources.mjs";
const query={keywords:"SQL",location:"Paris",days:7,pages:2};
const url="https://www.hellowork.com/fr-fr/emplois/123456.html";
const searchUrl="https://www.hellowork.com/fr-fr/emploi/recherche.html?k=SQL&l=Paris";
const listing={title:"Offres fictives",body:"Liste",links:[url,url+"?tracking=x","https://evil.invalid/fr-fr/emplois/123456.html"],next:"",jsonld:[]};
const schema={"@type":"JobPosting",title:"Support SQL fictif",hiringOrganization:{name:"Entreprise fictive"},jobLocation:{address:{addressLocality:"Paris",addressCountry:"FR"}},description:"Support SQL, 2 ans d'expérience.",datePosted:new Date().toISOString(),employmentType:"CDI",baseSalary:{currency:"EUR",value:{minValue:35000,maxValue:40000,unitText:"YEAR"}},url};
const detail={title:"Annonce fictive",body:"Description",links:[],next:"",jsonld:[JSON.stringify(schema)]};
test("navigation : consentement, catalogue fixe, pas de configuration d'URL arbitraire",()=>{
 assert.throws(()=>browserSettings({sites:["https://127.0.0.1"],includeApis:false,authorized:true}));
 assert.throws(()=>browserSettings({sites:["hellowork"],includeApis:false}));
 assert.throws(()=>browserSettings({sites:["hellowork","hellowork"],includeApis:false,authorized:true}));
 assert.deepEqual(browserSettings({sites:["hellowork"],includeApis:false,authorized:true}),{sites:["hellowork"],includeApis:false});
 assert.deepEqual(browserDetailLinks("hellowork",listing.links),[url]);
 assert.deepEqual(browserDetailLinks("hellowork",["http://www.hellowork.com/fr-fr/emplois/123.html","https://www.hellowork.com.evil.invalid/fr-fr/emplois/123.html","https://user@www.hellowork.com/fr-fr/emplois/123.html","https://www.hellowork.com/admin"]),[]);
});
test("robots : refus prioritaire et autorisations spécifiques, délai minimal",()=>{
 const p=robotsPolicy("User-agent: *\nDisallow: /fr-fr/emplois/\nAllow: /fr-fr/emplois/123456.html$\n\nUser-agent: JobPilot\nCrawl-delay: 2");
 assert.equal(p.allows(new URL(url)),true);assert.equal(p.allows(new URL(url+"?a=1")),false);
 assert.equal(p.allows(new URL("https://www.hellowork.com/fr-fr/emplois/99.html")),false);assert.equal(p.delay,2000);
});
test("extraction JobPosting : données explicites, filtres et aucun contenu inventé",()=>{
 const j=extractBrowserJob("hellowork",url,detail,query);
 assert.equal(j.company,schema.hiringOrganization.name);assert.equal(j.contract,"CDI");assert.equal(j.salary,"35000–40000 €/an");assert.equal(j.source,"HelloWork · Navigateur");
 assert.equal(extractBrowserJob("hellowork",url,detail,{...query,location:"Lille"}),null);
 assert.equal(extractBrowserJob("hellowork",url,{...detail,jsonld:[]},query),null);
 assert.equal(extractBrowserJob("hellowork",url,{...detail,jsonld:[JSON.stringify({...schema,hiringOrganization:{}})]},query),null);
 assert.equal(extractBrowserJob("hellowork",url,{...detail,jsonld:[JSON.stringify([schema,schema])]},query),null);
 assert.equal(extractBrowserJob("hellowork",url,{...detail,jsonld:[JSON.stringify({...schema,validThrough:"2020-01-01"})]},query),null);
});
function fixture({robots="User-agent: *\nAllow: /",doc=detail,detailStatus=200,list=listing,secondStatus=200}={}){
 let current="",closed=false;const visited=[],handlers={};
 const reply=(status,body="")=>({status:()=>status,ok:()=>status>=200&&status<300,text:async()=>body});
 const launch=async()=>({newContext:async options=>{assert.equal(options.serviceWorkers,"block");return {routeWebSocket:async (_,fn)=>{handlers.ws=fn;},route:async (_,fn)=>{handlers.route=fn;},newPage:async()=>({goto:async u=>{visited.push(u);current=u;return u.endsWith("/robots.txt")?reply(200,robots):u===url?reply(detailStatus):u.includes("page=2")?reply(secondStatus):reply(200);},url:()=>current,evaluate:async()=>current===url?doc:list})};},close:async()=>{closed=true;}});
 return {launch,visited,handlers,closed:()=>closed};
}
test("agent : ouvre la recherche puis une fiche, referme le navigateur",async()=>{
 const f=fixture(),r=await searchBrowser("hellowork",query,{launch:f.launch,wait:async()=>{}});
 assert.deepEqual(f.visited,["https://www.hellowork.com/robots.txt",searchUrl,url]);
 assert.equal(r.results.length,1);assert.equal(f.closed(),true);
 for(const [u,method] of [["https://127.0.0.1/admin","GET"],[url,"POST"]]){
  let blocked=false;await f.handlers.route({request:()=>({url:()=>u,method:()=>method,resourceType:()=>"document",isNavigationRequest:()=>true}),abort:async()=>{blocked=true;}});assert.equal(blocked,true);
 }
});
test("agent : arrêt sans contournement sur robots, contrôle d'accès ou quota",async()=>{
 for(const options of [{robots:"User-agent: *\nDisallow: /"},{doc:{...detail,body:"Vérifiez que vous êtes humain"}},{detailStatus:429}]){
  const f=fixture(options);await assert.rejects(searchBrowser("hellowork",query,{launch:f.launch,wait:async()=>{}}),e=>[403,429].includes(e.status));assert.equal(f.closed(),true);
 }
});
test("pipeline : navigateur seul, mêmes filtres et déduplication que les sources existantes",async()=>{
 const j=extractBrowserJob("hellowork",url,detail,query);let calls=0;
 const r=await searchSources({browserSites:["hellowork"],query:{...query,maxExperience:3,minSalary:32000,contract:"CDI"},browserSearch:async()=>{calls++;return {results:[j,j],total:2};},fetcher:()=>{throw Error("API non autorisée");}});
 assert.equal(calls,1);assert.equal(r.results.length,1);assert.equal(r.duplicates,1);assert.equal(r.sources[0].name,"HelloWork · Navigateur");
 const excluded=await searchSources({browserSites:["hellowork"],query:{...query,maxExperience:1},browserSearch:async()=>({results:[j],total:1})});assert.equal(excluded.rejected,1);
});


test("fallback HTML explicite : pas de création à partir d'une source ambiguë",()=>{
 const dom={...detail,jsonld:[],domKind:"labelled",domJob:{...schema,baseSalary:undefined,salaryText:"35 000 € brut par an",experienceText:"2 ans"}};
 const j=extractBrowserJob("hellowork",url,dom,query);assert.equal(j.company,schema.hiringOrganization.name);assert.equal(j.salary,"35 000 € brut par an");assert.equal(j.experience,"2 ans");
 assert.equal(extractBrowserJob("hellowork",url,{...dom,ambiguous:true},query),null);
 assert.equal(extractBrowserJob("hellowork",url,{...dom,domJob:{...dom.domJob,hiringOrganization:{name:""}}},query),null);
 assert.equal(extractBrowserJob("hellowork",url,{...dom,domKind:"unverified"},query),null);
});
test("localisation francilienne : région, codes postaux, limites et pays explicitement étrangers",()=>{
 const j={...schema,jobLocation:{address:{addressLocality:"Saint-Denis",postalCode:"93200",addressCountry:"FR"}}};
 assert.ok(extractBrowserJob("hellowork",url,{...detail,jsonld:[JSON.stringify(j)]},{...query,location:"Île-de-France"}));
 assert.equal(browserLocationMatches([{label:"Saint-Denis 93200",country:"FR"}],"IDF"),true);
 assert.equal(browserLocationMatches([{label:"Parisot",country:"FR"}],"Paris"),false);
 assert.equal(browserLocationMatches([{label:"Paris",country:"US"}],"IDF"),false);
 assert.equal(browserLocationMatches([{label:"Lyon",country:""}],"France"),true);
 assert.equal(browserLocationMatches([{label:"Berlin",country:""}],"France"),false);
});
test("pagination : navigation explicite, critères immuables, pas de suivi opaque ni de boucle",()=>{
 const next=searchUrl+"&page=2";
 assert.equal(nextBrowserPage("hellowork",searchUrl,searchUrl,next).href,next);
 for(const link of [searchUrl,next+"&page=3",next+"&redirect=https://example.invalid",next.replace("k=SQL","k=RH"),next.replace("l=Paris",""),next.replace("page=2","page=9999"),next.replace("www.hellowork.com","evil.invalid")]){
  assert.equal(nextBrowserPage("hellowork",searchUrl,searchUrl,link),null,link);
 }
 assert.equal(nextBrowserPage("hellowork",searchUrl,next,next),null);
});
test("agent : deuxième page en erreur, premières fiches préservées, budget observé",async()=>{
 const f=fixture({list:{...listing,next:searchUrl+"&page=2"},secondStatus:429});
 const r=await searchBrowser("hellowork",query,{launch:f.launch,wait:async()=>{}});
 assert.deepEqual(f.visited,["https://www.hellowork.com/robots.txt",searchUrl,url,searchUrl+"&page=2"]);
 assert.equal(r.results.length,1);assert.ok(r.retryAt>Date.now());assert.ok(r.partialError);
 assert.deepEqual(r.diagnostics,{pages:1,links:1,details:1,skipped:0,parsed:1,pagination:"followed"});assert.equal(f.closed(),true);
});
test("agent : évènements par site, blocage indépendant et décompte des pages",async()=>{
 const j=extractBrowserJob("hellowork",url,detail,query),events=[],pause=new Map();
 const diagnostics={pages:1,links:2,details:2,skipped:1,parsed:1,pagination:"unavailable"};
 const options={browserSites:["hellowork","wttj","francetravail"],query,onBrowserEvent:(id,phase)=>events.push([id,phase]),providerPause:pause,browserSearch:async id=>{
  if(id==="wttj")throw Object.assign(Error("Contrôle d'accès"),{status:403});
  if(id==="francetravail")throw Object.assign(Error("Navigateur indisponible"),{status:503});
  return {results:[j],total:1,diagnostics,partialError:"1 fiche écartée"};
 }};
 const r=await searchSources(options);
 assert.deepEqual(events,[["hellowork","started"],["hellowork","partial"],["wttj","started"],["wttj","blocked"],["francetravail","started"],["francetravail","failed"]]);
 assert.deepEqual(r.sources[0].diagnostics,diagnostics);assert.ok(pause.get("browser:wttj")>Date.now());
 events.length=0;await searchSources(options);assert.ok(!events.some(([id,phase])=>id==="wttj"&&phase==="started"));
 await assert.rejects(searchSources({...options,browserSites:["francetravail"]}),e=>e.sources?.length===1&&e.sources[0].status===503);
});
