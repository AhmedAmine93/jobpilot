import test from "node:test";
import assert from "node:assert/strict";
import {browserSettings,robotsPolicy,extractBrowserJob,browserDetailLinks,searchBrowser} from "../lib/browser-search.mjs";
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
function fixture({robots="User-agent: *\nAllow: /",doc=detail,detailStatus=200}={}){
 let current="",closed=false;const visited=[],handlers={};
 const reply=(status,body="")=>({status:()=>status,ok:()=>status>=200&&status<300,text:async()=>body});
 const launch=async()=>({newContext:async options=>{assert.equal(options.serviceWorkers,"block");return {routeWebSocket:async (_,fn)=>{handlers.ws=fn;},route:async (_,fn)=>{handlers.route=fn;},newPage:async()=>({goto:async u=>{visited.push(u);current=u;return u.endsWith("/robots.txt")?reply(200,robots):u===url?reply(detailStatus):reply(200);},url:()=>current,evaluate:async()=>current===url?doc:listing})};},close:async()=>{closed=true;}});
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
