import test from "node:test";
import assert from "node:assert/strict";
import {runInNewContext} from "node:vm";
import {readBrowserDocument} from "../lib/browser-dom.mjs";
const elem=(tag,txt="",attrs={},map={})=>({
 tagName:tag,innerText:txt,textContent:txt,getAttribute:k=>attrs[k]??null,getClientRects:()=>[{}],
 querySelectorAll:k=>map[k]||[],querySelector:k=>(map[k]||[])[0]||null,children:[]
});
const read=doc=>JSON.parse(JSON.stringify(runInNewContext("("+readBrowserDocument.toString()+")()",{document:doc})));
const doc=(map)=>Object.assign(elem("DOCUMENT","",{},map),{title:"Offre fictive",body:elem("BODY","Texte fictif")});
test("lecteur DOM : une fiche microdata explicite et un lien de pagination",()=>{
 const org=elem("DIV","",{}, {'[itemprop~="name"]':[elem("META","",{content:"Entreprise fictive"})]});
 const addr=elem("DIV","",{}, {'[itemprop~="addressLocality"]':[elem("SPAN","Saint-Denis")],'[itemprop~="postalCode"]':[elem("SPAN","93200")],'[itemprop~="addressCountry"]':[elem("META","",{content:"FR"})]});
 const location=elem("DIV","",{}, {'[itemprop~="address"]':[addr]});
 const root=elem("ARTICLE","",{itemtype:"https://schema.org/JobPosting"},{'[itemprop~="title"]':[elem("H1","Support SQL fictif")],'[itemprop~="description"]':[elem("P","Description de test SQL")],'[itemprop~="hiringOrganization"]':[org],'[itemprop~="jobLocation"]':[location]});
 const next=Object.assign(elem("A","Page suivante",{rel:"next"}),{href:"https://candidat.francetravail.fr/offres/recherche?motsCles=SQL&page=2"});
 const map={"[itemscope][itemtype]":[root],"a[href],link[rel~=\"next\"]":[next]};
 const d=read(doc(map));assert.equal(d.domKind,"microdata");assert.equal(d.domJob.hiringOrganization.name,"Entreprise fictive");assert.equal(d.domJob.jobLocation[0].address.postalCode,"93200");assert.equal(d.next,next.href);
 assert.equal(read(doc({...map,"[itemscope][itemtype]":[root,root]})).ambiguous,true);
});
test("lecteur DOM : champs visibles et libellés, absence ou conflit refuse l'extraction",()=>{
 const dt=elem("DT","Entreprise :"),dd=elem("DD","Entreprise fictive");dt.nextElementSibling=dd;
 const title=elem("H1","Support SQL fictif"),heading=elem("H2","Description du poste"),p=elem("P","Maintenance SQL");heading.nextElementSibling=p;
 const main=elem("MAIN","",{},{"h1":[title],"dt":[dt],"h2,h3":[heading]});
 const map={'main,[role="main"]':[main]};
 const r=read(doc(map));assert.equal(r.domKind,"labelled");assert.equal(r.domJob.description,"Maintenance SQL");assert.equal(r.domJob.hiringOrganization.name,"Entreprise fictive");
 dt.nextElementSibling=null;assert.equal(read(doc(map)).domJob,null);
 dt.nextElementSibling=dd;
 const dt2=elem("DT","Employeur");dt2.nextElementSibling=elem("DD","Autre entreprise fictive");const conflict=elem("MAIN","",{},{"h1":[title],"dt":[dt,dt2],"h2,h3":[heading]});
 assert.equal(read(doc({'main,[role="main"]':[conflict]})).domJob,null);
});
