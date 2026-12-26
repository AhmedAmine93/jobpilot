import {DEFAULT_TERMS,validatedPreferences,compareTerms} from "../lib/negotiation.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {emptyCandidate} from "../lib/candidate-profile.mjs";

class Element{
 constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.attrs={};this.listeners={};this.value="";this.checked=false;this.hidden=false;this.dataset={};this.isConnected=true;this.classList={add(){},remove(){}};}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;}
 setAttribute(k,v){this.attrs[k]=v;if(k==="value")this.value=v;}
 addEventListener(k,f){this.listeners[k]=f;}
 set textContent(v){this.children=[String(v)];}
 get textContent(){return this.children.map(x=>typeof x==="string"?x:x.textContent).join("");}
 focus(){}
 contains(e){return this.walk().includes(e);}
 async click(){await (this.listeners.click||this.onclick)?.({currentTarget:this});}
 walk(){return [this,...this.children.flatMap(x=>typeof x==="string"?[]:x.walk())];}
}
test("JP-085 compagnon : écrans activité, suivi, profil, agents et compte sur DOM simulé",async()=>{
 const nodes=new Map(),node=id=>{if(!nodes.has(id))nodes.set(id,new Element("div"));return nodes.get(id);},interval=globalThis.setInterval;
 globalThis.setInterval=()=>0;
 globalThis.document={getElementById:node,createElement:t=>new Element(t),createTextNode:t=>String(t),addEventListener(){},removeEventListener(){},hidden:false};
 globalThis.window={scrollTo(){}};globalThis.confirm=()=>true;
 Object.defineProperty(globalThis,"navigator",{configurable:true,value:{}});
 let version=1,candidate=emptyCandidate(),approved=false,packetApproved=false,learnProgress=0,interviewAnswered=false,sent=false;
 const intSession=()=>({id:"int-ui",profileId:"principal",profileLabel:"Profil fictif",family:"Bases de données",mode:"mixte",revision:interviewAnswered?2:1,questionCount:1,answered:interviewAnswered?1:0,status:interviewAnswered?"completed":"active",quiz:{correct:0,answered:0,total:0},questions:[{id:"q-ui",kind:"scenario",family:"Bases de données",prompt:"Scénario fictif",why:["SQL"],rubric:["Diagnostic"]}],answers:interviewAnswered?[{questionId:"q-ui",kind:"scenario",value:"Réponse test",covered:[],missing:["Diagnostic"],example:"Correction fictive",note:"Indicatif"}]:[],reviewItems:1,reviewAt:"2026-12-22T10:00:00Z"});
 const learn=()=>({revision:1,profileId:"principal",plan:{profileLabel:"Profil fictif",totals:{budgetEur:0,hours:4,verificationCount:0},steps:[{id:"cert-ui",name:"Formation fictive",kind:"Attestation de formation",price:{amount:0},duration:{hours:4},startWeek:1,endWeek:1,reasons:["Objectif SQL"]}]},progress:[{id:"cert-ui",status:"En cours",progress:learnProgress,progressRevision:1}]});
 const d={id:"device-fixture",label:"Téléphone fictif",profileId:"principal",scopes:["activity","career","profile","control","approvals","applications","learning","interview","negotiation","watcher"],expiresAt:"2026-12-28T10:00:00Z"};
 const profile=()=>({id:"principal",label:"Profil de test",version,candidate:structuredClone(candidate)});
 globalThis.fetch=async (url,opts)=>{
  if(url==="/api/v1/session")return Response.json({device:d,profileLabel:"Profil de test"});
  if(url.startsWith("/api/v1/events?"))return Response.json({events:[{sequence:1,id:"e1",summary:"Offre détectée",actor:"hunter",severity:"info",occurredAt:"2026-12-21T10:00:00Z",read:false}],cursor:1,latest:1,readThrough:0,unread:1,hasMore:false});
  if(url==="/api/v1/alerts")return Response.json({unread:1,items:[{id:"e1",type:"offer.discovered",entityKind:"job",entityId:"j1",summary:"Offre détectée",severity:"info",readyAt:"2026-12-21T10:00:00Z",mode:"all"},{id:"e2",type:"cv.review.requested",entityKind:"draft",entityId:"draft-ui",summary:"CV à relire",severity:"warning",readyAt:"2026-12-21T10:00:00Z",mode:"all"}]});
  if(url==="/api/v1/career")return Response.json({counts:{jobs:1,applications:0},jobs:[{title:"Offre fictive",company:"Entreprise fictive",status:"À étudier",availability:"Retirée présumée",availabilityCheckedAt:"2026-12-21T12:00:00Z"}],mails:[],versions:[],blocks:[]});
  if(url==="/api/v1/profile"&&opts.method==="PATCH"){const b=JSON.parse(opts.body);assert.equal(b.expectedVersion,version);candidate=b.candidate;version++;return Response.json(profile());}
  if(url==="/api/v1/profile")return Response.json(profile());
  if(url==="/api/v1/push")return Response.json({available:false,reason:"Push désactivé",subscribed:false});
  if(url==="/api/v1/approvals")return Response.json({drafts:approved?[]:[{id:"draft-ui",title:"Offre fictive",company:"Entreprise fictive",created:"2026-12-21T11:00:00Z"}]});
  if(url==="/api/v1/approvals/draft-ui")return Response.json({id:"draft-ui",title:"Offre fictive",company:"Entreprise fictive",digest:"digest",text:"CV fictif",aiProposal:"",evidence:[],advice:[],stale:false});
  if(url==="/api/v1/approvals/draft-ui/prepare"){const b=JSON.parse(opts.body);assert.equal(b.text,"CV fictif relu");return Response.json({approvalId:"a",decision:"approve",digest:"fixed",text:b.text,expiresAt:"2026-12-21T11:05:00Z"});}
  if(url==="/api/v1/approvals/draft-ui/execute"){const b=JSON.parse(opts.body);assert.equal(b.text,"CV fictif relu");assert.equal(b.digest,"fixed");approved=true;return Response.json({state:"saved",versionId:"v1"});}
  const packet={id:"packet-ui",title:"Dossier fictif",company:"Entreprise fictive",revision:1,state:packetApproved?"approved":"draft",digest:"packet-digest",stale:false,snapshot:{profile:{label:"Profil de test"},cv:"CV du dossier fictif",recipient:"recruteur@example.invalid",subject:"Candidature fictive",body:"Lettre fictive",answers:[{question:"Disponibilité",answer:"",source:"À renseigner",required:false}],customQuestions:[]}};
  if(url==="/api/v1/applications")return Response.json({dossiers:[packet]});
  if(url==="/api/v1/applications/packet-ui")return Response.json(packet);
  if(url==="/api/v1/applications/packet-ui/approve"){const b=JSON.parse(opts.body);assert.deepEqual(b,{confirm:true,factsReviewed:true,expectedRevision:1,digest:"packet-digest"});packetApproved=true;return Response.json({...packet,state:"approved"});}
  const negTerms={...DEFAULT_TERMS,title:"Proposition fictive",company:"Entreprise fictive",contract:"CDI",period:"annual",amount:36000},negOffer={id:"prop-ui",revision:1,terms:negTerms,comparison:compareTerms(negTerms,validatedPreferences({salaryMin:35000})),drafts:[{subject:"Brouillon fictif",body:"Message non envoyé",note:"Brouillon local",stale:false}]};
  if(url==="/api/v1/negotiation")return Response.json({offers:[negOffer]});
  if(url==="/api/v1/negotiation/prop-ui")return Response.json(negOffer);
  if(url==="/api/v1/interviews")return Response.json({sessions:[intSession()]});
  if(url==="/api/v1/interviews/int-ui")return Response.json(intSession());
  if(url==="/api/v1/interviews/int-ui/answer"){assert.deepEqual(JSON.parse(opts.body),{expectedRevision:1,questionId:"q-ui",value:"Réponse test"});interviewAnswered=true;return Response.json(intSession());}
  if(url==="/api/v1/watcher")return Response.json({publications:[{id:"p-ui",state:"lead",company:"Société piste",text:"Nous recrutons",url:"https://example.org/1"}],contacts:[{id:"c-ui",company:"Société contact",role:"Recruteuse",channel:"email",blocked:false}],outreach:sent?[{id:"o-ui",company:"Société contact",state:"accepted",outcome:null,updated:"2026-12-21T10:00:00Z"}]:[],canSend:true});
  if(url==="/api/v1/watcher/draft/c-ui")return Response.json({channel:"email",destination:"rh@example.invalid",subject:"Bonjour",body:"Texte proposé",accounts:[{id:"a-ui",label:"Compte fictif"}],versions:[],profileVersion:1});
  if(url==="/api/v1/watcher/prepare/c-ui"){assert.deepEqual(JSON.parse(opts.body),{accountId:"a-ui",subject:"Bonjour",body:"Texte relu",versionId:null,profileVersion:1,confirm:true});return Response.json({id:"o-ui",digest:"fixe",expiresAt:"2026-12-21T10:05:00Z",preview:{from:"moi@example.invalid",to:"rh@example.invalid",subject:"Bonjour",body:"Texte relu",withCv:false}});}
  if(url==="/api/v1/watcher/execute/o-ui"){assert.deepEqual(JSON.parse(opts.body),{digest:"fixe",confirm:true});sent=true;return Response.json({state:"accepted"});}
  if(url==="/api/v1/learning")return Response.json(learn());
  if(url==="/api/v1/learning/cert-ui/progress"){const b=JSON.parse(opts.body);assert.deepEqual(b,{expectedPlanRevision:1,expectedRevision:1,progress:65});learnProgress=b.progress;return Response.json(learn());}
  if(url==="/api/v1/room")return Response.json({day:"2026-12-23",timezone:"Europe/Paris",paused:false,progress:{analyses:2,prepared:1,submissions:0,handoffs:1},goals:{analyses:10,prepared:10,submissions:10,handoffs:60},agents:[{role:"reporting",label:"Reporting",state:"idle"},{role:"analyst",label:"Analyste",state:"queued"}],commands:{reporting:["rapport"],analyst:["état des analyses"]},meeting:null,messages:[{seq:1,kind:"handoff",sender:"reporting",recipient:"analyst",text:"Transmission fictive",occurred_at:"2026-12-23T09:00:00Z"}]});
  if(url==="/api/v1/agents")return Response.json({counts:{queued:1},tasks:[{id:"t1",role:"analyst",state:"queued",attempt:1,createdAt:"2026-12-21T10:00:00Z"}],paused:false});
  return Response.json({error:"Non prévu"},{status:404});
 };
 const click=async(root,label)=>{const b=node(root).walk().find(e=>e.tagName==="BUTTON"&&e.textContent.includes(label));assert.ok(b,label);await b.click();};
 try{
  await import("../mobile/app.mjs");await new Promise(r=>setImmediate(r));
  assert.match(node("main").textContent,/Ton suivi en direct/);assert.match(node("main").textContent,/Offre détectée/);
  // JP-085 : une alerte mène à l'élément qu'elle annonce.
  await click("main","Voir le suivi");assert.match(node("main").textContent,/Suivi des candidatures/);await click("nav","Accueil");
  await click("main","Relire le CV");assert.match(node("main").textContent,/Entreprise fictive/);await click("nav","Accueil");
  await click("nav","Offres");assert.match(node("main").textContent,/Offre fictive/);assert.match(node("main").textContent,/Retirée présumée/);
  await click("nav","Profil");assert.match(node("main").textContent,/Compétences/);assert.match(node("main").textContent,/Diplômes/);
  await click("main","Ajouter");
  const field=node("main").walk().find(e=>e.tagName==="LABEL"&&e.textContent==="Nom");assert.ok(field);
  const input=field.walk().find(e=>e.tagName==="INPUT");input.value="SQL";input.listeners.input();
  await click("main","Enregistrer le profil");assert.equal(candidate.skills[0].name,"SQL");assert.equal(version,2);
  await click("nav","CV");assert.match(node("main").textContent,/Brouillons en attente/);
  await click("main","Relire");assert.match(node("main").textContent,/Brouillon de CV/);
  const area=node("main").walk().find(e=>e.tagName==="TEXTAREA");assert.ok(area);area.value="CV fictif relu";area.listeners.input();
  await click("main","Préparer la validation");assert.match(node("main").textContent,/CV fictif relu/);
  await click("main","Confirmer définitivement");assert.equal(approved,true);assert.match(node("main").textContent,/Aucun brouillon/);
  await click("nav","Guetteur");assert.match(node("main").textContent,/Société piste · Recrute/);
  await click("main","Écrire");const letter=node("main").walk().find(e=>e.tagName==="TEXTAREA");assert.equal(letter.value,"Texte proposé");letter.value="Texte relu";
  await click("main","Relire avant envoi");assert.match(node("main").textContent,/Relis avant d’envoyer/);assert.match(node("main").textContent,/Texte relu/);assert.equal(sent,false);
  await click("main","Envoyer ce message");assert.equal(sent,true);assert.match(node("main").textContent,/Acceptée par la messagerie/);
  await click("nav","Dossiers");assert.match(node("main").textContent,/Dossiers de candidature/);
  await click("main","Ouvrir");assert.match(node("main").textContent,/CV du dossier fictif/);
  const check=node("main").walk().find(e=>e.tagName==="INPUT"&&e.attrs.type==="checkbox");assert.ok(check);check.checked=true;
  await click("main","Valider le dossier");assert.equal(packetApproved,true);assert.match(node("main").textContent,/Validé localement/);
  await click("nav","Formation");assert.match(node("main").textContent,/Formation fictive/);const progress=node("main").walk().find(e=>e.tagName==="INPUT"&&e.attrs.type==="number");progress.value="65";await click("main","Enregistrer la progression");assert.equal(learnProgress,65);
  await click("nav","Entretiens");assert.match(node("main").textContent,/Mes entraînements/);
  await click("main","Reprendre");assert.match(node("main").textContent,/Scénario fictif/);
  node("main").walk().find(x=>x.tagName==="TEXTAREA").value="Réponse test";await click("main","Enregistrer et voir le retour");assert.equal(interviewAnswered,true);assert.match(node("main").textContent,/Séance terminée/);
  await click("nav","Propositions");assert.match(node("main").textContent,/Proposition fictive/);await click("main","Ouvrir");assert.match(node("main").textContent,/Fixe annuel brut/);assert.match(node("main").textContent,/Message non envoyé/);
  await click("nav","Agents");assert.match(node("main").textContent,/File active/);assert.match(node("main").textContent,/Analyse des offres/);
  await click("nav","Chat");await new Promise(r=>setImmediate(r));assert.match(node("main").textContent,/Salle des agents/);assert.match(node("main").textContent,/Transmission fictive/);assert.match(node("main").textContent,/2 \/ 10/);
  await click("nav","Compte");assert.match(node("main").textContent,/Appareil associé/);assert.match(node("main").textContent,/Déconnecter et révoquer/);assert.match(node("main").textContent,/Notifications push/);
 }finally{globalThis.setInterval=interval;}
});
