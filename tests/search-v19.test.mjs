import test from "node:test";
import assert from "node:assert/strict";
import {franceTravailClient,mapFranceTravail} from "../lib/france-travail.mjs";
import {annualSalary,experienceYears,filterOffer} from "../lib/criteria.mjs";
import {offerIndex,canonicalJobUrl,mergeSources} from "../lib/job-identity.mjs";
import {searchSources} from "../lib/sources.mjs";

const now=Date.now(),date=new Date(now-86400000).toISOString();
const fixture=(id="FAKE_1")=>({id,intitule:"DBA SQL",entreprise:{nom:"Société fictive"},lieuTravail:{libelle:"Paris",codePostal:"75001",commune:"75056"},dateCreation:date,dateActualisation:"2030-01-01",description:"Maintenance de démonstration",experienceLibelle:"18 mois",typeContrat:"CDI",typeContratLibelle:"Contrat à durée indéterminée",salaire:{libelle:"Mensuel de 3000,00 Euros sur 12 mois"},competences:[{libelle:"SQL"},{libelle:"Oracle"}],origineOffre:{urlOrigine:"https://example.invalid/offre/1"}});
const credentials=()=>({clientId:"fixture-ft-client",clientSecret:"fixture-ft-secret"});
const token=(value="fixture-token")=>Response.json({access_token:value,expires_in:3600});
test("France Travail : mapping des faits, publication distincte de l'actualisation et provenance",()=>{
 const j=mapFranceTravail(fixture());
 assert.equal(j.source,"France Travail");assert.equal(j.sourceId,"FAKE_1");assert.equal(j.category,"Bases de données");
 assert.equal(j.published,date);assert.equal(j.skills,"SQL, Oracle");assert.equal(j.experience,"18 mois");
 assert.equal(j.url,"https://candidat.francetravail.fr/offres/recherche/detail/FAKE_1");assert.equal(j.sources.length,2);
 assert.equal(annualSalary(j),36000);assert.equal(experienceYears(j),1.5);
 assert.equal(mapFranceTravail({...fixture(),id:"../../evil"}),null);
 assert.equal(mapFranceTravail({...fixture(),entreprise:{},experienceLibelle:"",experienceExige:"D"}).experience,"Débutant accepté");
});
test("France Travail : OAuth, pagination bornée, cache et région IDF",async()=>{
 let auth=0,search=0;const api=franceTravailClient({credentials,fetcher:async(url,init)=>{
  const u=new URL(url);assert.equal(init.redirect,"error");
  if(u.hostname==="entreprise.francetravail.fr"){
   auth++;assert.equal(init.method,"POST");assert.equal(u.searchParams.get("realm"),"/partenaire");
   assert.equal(init.body.get("grant_type"),"client_credentials");assert.equal(init.body.get("client_secret"),"fixture-ft-secret");assert.equal(init.body.get("scope"),"api_offresdemploiv2 o2dsoffre");
   return token();
  }
  search++;assert.equal(u.hostname,"api.francetravail.io");assert.equal(u.pathname,"/partenaire/offresdemploi/v2/offres/search");
  assert.equal(u.searchParams.get("region"),"11");assert.equal(u.searchParams.get("publieeDepuis"),"7");assert.equal(u.searchParams.get("motsCles"),"SQL");
  assert.equal(init.headers.Authorization,"Bearer fixture-token");assert.ok(!u.toString().includes("fixture-ft-secret"));
  const range=u.searchParams.get("range");assert.ok(["0-49","50-99"].includes(range));
  return range==="0-49"?Response.json({resultats:Array.from({length:50},(_,i)=>fixture("FAKE_"+i))},{status:206,headers:{"Content-Range":"offres 0-49/51"}}):Response.json({resultats:[fixture("FAKE_50")]},{status:200,headers:{"Content-Range":"offres 50-50/51"}});
 }});
 const q={keywords:"SQL",location:"Île-de-France",days:7,pages:2};
 const r=await api.search(q);assert.equal(r.total,51);assert.equal(r.results.length,51);assert.equal(r.limited,false);
 await api.search({...q,pages:1});assert.equal(auth,1);assert.equal(search,3);
 api.clear();await api.search({...q,pages:1});assert.equal(auth,2);
});
test("France Travail : renouvellement unique après 401, 204, quota sans répétition, pas de fuite",async()=>{
 let auth=0,queries=0;
 const api=franceTravailClient({credentials,fetcher:async(url,init)=>{
  if(new URL(url).hostname==="entreprise.francetravail.fr")return token("fixture-token-"+(++auth));
  queries++;if(queries===1)return new Response("secret",{status:401});
  assert.equal(init.headers.Authorization,"Bearer fixture-token-2");return new Response(null,{status:204});
 }});
 assert.deepEqual(await api.search({keywords:"SQL"}),{results:[],total:0,limited:false});assert.equal(auth,2);assert.equal(queries,2);
 let n=0;const quota=franceTravailClient({credentials,fetcher:async(url)=>new URL(url).hostname==="entreprise.francetravail.fr"?token():(n++,new Response("fixture-ft-secret",{status:429}))});
 await assert.rejects(quota.search({keywords:"SQL",pages:2}),e=>e.status===429&&!e.message.includes("fixture-ft-secret"));assert.equal(n,1);
 await assert.rejects(quota.search({keywords:"SQL"}),/pause/);assert.equal(n,1);
 const broken=franceTravailClient({credentials,fetcher:async()=>{throw Error("fixture-ft-secret");}});
 await assert.rejects(broken.search({keywords:"SQL"}),e=>!e.message.includes("fixture-ft-secret"));
});
test("France Travail : ville filtrée localement et couverture partielle explicite",async()=>{
 const api=franceTravailClient({credentials,fetcher:async(url)=>{
  const u=new URL(url);
  if(u.hostname==="entreprise.francetravail.fr")return token();
  assert.ok(!u.searchParams.has("region"));assert.ok(!u.searchParams.has("departement"));
  return Response.json({resultats:[fixture(),{...fixture("FAKE_2"),lieuTravail:{libelle:"Lyon"}}]});
 }});
 const r=await api.search({keywords:"SQL",location:"Paris"});assert.equal(r.results.length,1);assert.equal(r.total,2);assert.equal(r.limited,true);
});
test("Critères explicables : salaire mensuel, durée en mois, date, refus télétravail et inconnues",()=>{
 const j={experience:"18 mois",salary:"Mensuel de 3000,00 Euros sur 13 mois",contract:"CDI",remote:"hybride",published:date};
 const q={maxExperience:2,minSalary:38000,contract:"CDI",days:7,remote:true,strictUnknown:true};
 const r=filterOffer(j,q,now);assert.equal(r.pass,true);assert.equal(r.trace.length,5);assert.ok(r.trace.every(x=>x.status==="matched"));
 assert.equal(annualSalary(j),39000);assert.equal(annualSalary({salary:"Horaire de 25 Euros"}),null);
 assert.equal(annualSalary({salary:"38–45k€/an"}),38000);assert.equal(annualSalary({salary:"TJM 500 €"}),null);
 assert.equal(filterOffer({...j,published:"2020-01-01"},q,now).pass,false);
 assert.equal(filterOffer({...j,published:""},q,now).pass,false);assert.equal(filterOffer({...j,published:""},{...q,strictUnknown:false},now).pass,true);
 assert.equal(filterOffer({...j,remote:"Télétravail non autorisé"},q,now).pass,false);
 assert.equal(filterOffer({...j,experience:"30 mois"},q,now).pass,false);
});
test("Identité : suivi stable, paramètres publicitaires ignorés, distincts IDs conservés",()=>{
 const a={title:"DBA",company:"Entreprise fictive",location:"Paris",description:"SQL",source:"France Travail",sourceId:"FAKE_A",url:"https://example.invalid/jobs/abc?utm_source=x&jk=123"};
 const b={...a,sourceId:"FAKE_B",url:"https://example.invalid/jobs/def?jk=456"};
 const c={...a,source:"Autre source",sourceId:"FIXTURE_C",url:"https://example.invalid/jobs/abc?jk=123&trk=y"};
 const index=offerIndex([a,b]);assert.equal(index.find(c),a);assert.equal(index.find({...b,url:"https://example.invalid/jobs/other"}),b);
 assert.equal(index.find({...b,sourceId:"FAKE_D",url:"https://example.invalid/jobs/def?jk=999"}),null);
 assert.equal(mergeSources(a,c).length,2);
 assert.equal(canonicalJobUrl("https://example.invalid/jobs/abc?utm_source=x&jk=123"),"https://example.invalid/jobs/abc?jk=123");
});
test("Recherche multisource : filtre avant dédoublonnage, provenance et erreurs partielles",async()=>{
 const a=mapFranceTravail(fixture()),good={...a,experience:"2 ans"},bad={...a,experience:"5 ans",source:"Autre source",sourceId:"bad"};
 const r=await searchSources({franceTravail:{search:async()=>({results:[bad,good,{...good,source:"Site partenaire",sourceId:"partner"}],total:3})},boards:[{provider:"greenhouse",slug:"fixture",company:"Société fictive"}],query:{keywords:"SQL",maxExperience:3,days:7},fetcher:async()=>{throw Error("mock failure");}});
 assert.equal(r.rejected,1);assert.equal(r.results.length,1);assert.equal(r.duplicates,1);assert.ok(r.results[0].sources.some(x=>x.source==="Site partenaire"));assert.ok(r.sources[1].error);
});
