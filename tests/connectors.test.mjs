import test from "node:test";
import assert from "node:assert/strict";
import {watchSettings,mapAdzuna,searchAdzuna,offerLinks} from "../lib/watch.mjs";
import {graphUrl,graphRequest,inboxPages} from "../lib/outlook.mjs";
import {createCvPdf} from "../lib/cv-pdf.mjs";
const example={id:"fake-1",title:"DBA SQL",company:{display_name:"Entreprise démo"},location:{display_name:"Ville fictive"},description:"<b>SQL</b> &amp; Oracle",redirect_url:"https://example.invalid/annonce",created:"2026-01-01",contract_type:"permanent",salary_min:35000,salary_max:40000,salary_is_predicted:1};
test("veille : paramètres bornés, catégories et salaires déclarés",()=>{
 assert.equal(watchSettings({pages:999,days:99,intervalHours:1}).pages,2);
 assert.equal(watchSettings({pages:999,days:99,intervalHours:1}).days,30);
 assert.equal(mapAdzuna(example).category,"Bases de données");
 assert.equal(mapAdzuna(example).salary,"");
 assert.match(mapAdzuna({...example,salary_is_predicted:0}).salary,/35000–40000/);
 assert.equal(mapAdzuna(example).description,"SQL & Oracle");
 assert.equal(mapAdzuna({...example,redirect_url:"javascript:bad()"}),null);
});
test("veille : recherche et pagination simulées, sans fuite de clés en cas d'erreur",async()=>{
 let calls=0;
 const result=await searchAdzuna({appId:"fixture-id",appKey:"fixture-secret"},{keywords:"SQL",location:"Paris",pages:2},{fetcher:async url=>{
  calls++;assert.equal(url.hostname,"api.adzuna.com");assert.equal(url.searchParams.get("what"),"SQL");assert.equal(url.searchParams.get("where"),"Paris");
  return Response.json({count:34,results:calls===1?Array.from({length:20},(_,i)=>({...example,id:"fake-"+i})): [example,{...example,id:"fake-20"}]});
 }});
 assert.equal(calls,2);assert.equal(result.results.length,21);assert.equal(result.total,34);
 await assert.rejects(searchAdzuna({appId:"fixture-id",appKey:"fixture-secret"},{keywords:"SQL"},{fetcher:async()=>{throw Error("fixture-secret");}}),e=>!e.message.includes("fixture-secret"));
});
test("alertes : filtre les hôtes usurpés et les liens non directs",()=>{
 const links=offerLinks("https://www.linkedin.com/jobs/view/123?utm_source=alert https://www.linkedin.com.evil.invalid/jobs/view/123 https://www.hellowork.com/fr-fr/emplois/123.html https://www.indeed.com/viewjob?jk=abc https://x.invalid/jobs/123 https://www.linkedin.com/jobs/view/123");
 assert.deepEqual(links,["https://www.linkedin.com/jobs/view/123","https://www.hellowork.com/fr-fr/emplois/123.html","https://www.indeed.com/viewjob?jk=abc"]);
});
test("Outlook : pagination bornée, lien externe refusé, doublons ignorés",async()=>{
 let calls=0;
 const data=await inboxPages(async endpoint=>{
  calls++;assert.match(graphUrl(endpoint),/^https:\/\/graph\.microsoft\.com\/v1\.0\//);
  return {data:{value:[{id:"duplicate"},{id:"fake"+calls}],"@odata.nextLink":"https://graph.microsoft.com/v1.0/me/messages?$skiptoken=fake"+calls}};
 },{maxPages:3});
 assert.equal(data.pages,3);assert.equal(data.messages.length,4);assert.equal(data.truncated,true);
 await assert.rejects(inboxPages(async()=>({data:{value:[],"@odata.nextLink":"https://example.invalid/steal"}})),/non autorisé/);
});
test("Outlook : relance GET après 401/429 mais jamais POST",async()=>{
 let calls=0,refreshes=0,pauses=0;
 const fake={token:async()=>"access",refresh:async()=>{refreshes++;return "new-access";},sleep:async()=>{pauses++;},fetcher:async(url,opts)=>{
  calls++;assert.equal(opts.redirect,"error");assert.match(opts.headers.Prefer,/ImmutableId/);if(calls===1)return new Response("",{status:401});if(calls===2){assert.equal(opts.headers.Authorization,"Bearer new-access");return new Response("",{status:429,headers:{"Retry-After":"1"}});}return Response.json({ok:true});
 }};
 const r=await graphRequest("/me",{},fake);assert.equal(r.data.ok,true);assert.equal(calls,3);assert.equal(refreshes,1);assert.equal(pauses,1);
 calls=0;await assert.rejects(graphRequest("/me/sendMail",{method:"POST"},fake),/401/);assert.equal(calls,1);assert.equal(refreshes,1);
});
test("PDF : texte sélectionnable, accents, pagination, xref valide et caractères rejetés sans perte",()=>{
 const pdf=createCvPdf("Candidat démonstration\nEXPÉRIENCE\n"+Array.from({length:120},(_,i)=>"Ligne "+i+" — création d’API, SQL, (projet) et qualité.").join("\n"));
 const s=pdf.toString("ascii");assert.ok(s.startsWith("%PDF-1.4"));assert.match(s,/\/BaseFont \/Helvetica/);assert.match(s,/d\\351monstration/);assert.match(s,/\/Count [2-9]/);assert.ok(s.includes("Ligne 119"));
 const pos=Number(s.match(/startxref\n(\d+)/)[1]);assert.equal(s.slice(pos,pos+4),"xref");
 const refs=s.slice(pos).match(/\d{10} 00000 n/g);for(let i=0;i<refs.length;i++){const offset=Number(refs[i].slice(0,10));assert.ok(s.slice(offset).startsWith((i+1)+" 0 obj"));}
 assert.throws(()=>createCvPdf(""),/caractères/);assert.throws(()=>createCvPdf("CV Ω"),/ne prend pas en charge/);
});
