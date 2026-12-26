import {DEFAULT_TERMS,validatedPreferences,compareTerms} from "../lib/negotiation.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_NOTIFICATIONS} from "../lib/notifications.mjs";
import {hardwareInfo} from "../lib/hardware.mjs";
import {AGENTS,agentSettings} from "../lib/agents.mjs";
import {CERT_CATALOG,scoreCertifications} from "../lib/certifications.mjs";

test("interface : veille, CV, messagerie, agents et certifications se rendent sans erreur",async()=>{
 const nodes=new Map(),events={};const node=id=>{if(!nodes.has(id))nodes.set(id,{innerHTML:"",textContent:"",classList:{add(){},remove(){},toggle(){}},addEventListener(){},replaceChildren(...children){this.innerHTML=children.map(c=>c.html).join("");}});return nodes.get(id);};
 // Pas de vrai arbre ici : le nettoyage du HTML est vérifié dans un navigateur (scripts/test-parcours.mjs).
 globalThis.DOMParser=class{parseFromString(html){return {body:{querySelectorAll:()=>[],childNodes:[{html}]}};}};
 const profile={id:"principal",version:1,name:"Démo",label:"CV SQL fictif",cv:"CV fictif",family:"Bases de données",hasText:true},second={id:"other",name:"Démo",label:"CV QA fictif",family:"QA / Test / DevOps",hasText:true};
 const watch={id:"principale",label:"SQL fictif",configured:false,keywords:"",location:"",pages:1,days:14,intervalHours:24,auto:false};
 const bootstrap={profile,profiles:[profile,second],jobs:[{id:"fixture",title:"Offre fictive",company:"Entreprise fictive",category:"Bases de données",status:"À étudier",location:"Ville fictive",index:60}],csrf:"test",watch:{...watch,presets:[watch,{...watch,id:"other-watch",label:"QA fictif",keywords:"QA",auto:true}]},outlook:{accountType:"consumers",connected:false},gmail:{configured:false},imap:{configured:false},imapProviders:["yahoo","orange"],inference:{settings:{mode:"local",model:"qwen2.5:1.5b",localLimit:3,context:2048,strategy:false},stats:[]},ai:{configured:false,model:"test"},versions:[{id:"test-version",job_id:"fixture",label:"CV enregistré",profile_label:"CV SQL fictif",created:"2026-01-01"}],events:[],metadata:{importedRows:0,duplicates:0}};
 globalThis.document={querySelector:node,querySelectorAll:()=>[],addEventListener:(name,fn)=>{events[name]=fn;}};
 globalThis.location={hash:"#watch",port:"4375"};
 globalThis.confirm=()=>true;globalThis.window={addEventListener:(name,fn)=>{events[name]=fn;},scrollTo(){}};
 const draft={id:"draft-fixture",jobId:"fixture",profileId:"principal",profileLabel:"CV SQL fictif",title:"Offre fictive",company:"Entreprise fictive",index:60,created:"2026-01-01",status:"à vérifier",label:"Brouillon fictif",text:"CV fictif",engine:"Règles locales",evidence:["SQL"],advice:["Relire"],aiProposal:"Une proposition IA",hasAI:true};
 const agentData={agents:AGENTS,settings:agentSettings(),cloud:{used:0,available:false},drafts:[draft],pending:1,logs:[],ranking:null};
 const certData=scoreCertifications(CERT_CATALOG.map(c=>({...c,status:"À évaluer",progress:0,costEur:null,plannedDate:"",obtainedDate:"",expiryDate:"",notes:"",priceCheckedOn:""})),bootstrap.jobs,profile);
 const session={id:"interview-fixture",profileId:"principal",profileLabel:"CV SQL fictif",family:"Bases de données",mode:"mixte",revision:1,status:"active",questionCount:1,answered:0,quiz:{correct:0,answered:0,total:0},job:{title:"Offre fictive",company:"Entreprise fictive"},questions:[{id:"q1",kind:"scenario",family:"Bases de données",prompt:"Question entretien fictive",why:["SQL"],rubric:["Analyser","Vérifier"]}],answers:[]};
 const negTerms={...DEFAULT_TERMS,title:"Proposition fictive",company:"Entreprise fictive",contract:"CDI",period:"annual",amount:36000},negPrefs=validatedPreferences({salaryMin:35000}),negOffer={id:"prop-ui",profileId:"principal",profileVersion:1,preferencesRevision:1,revision:1,terms:negTerms,comparison:compareTerms(negTerms,negPrefs),drafts:[],history:[{revision:1}]};
 globalThis.fetch=async (url,opts)=>Response.json(url.startsWith("/api/negotiation/offers/prop-ui?")?negOffer:url.startsWith("/api/negotiation?")?{profileId:"principal",profileLabel:"CV fictif",profileVersion:1,preferences:{revision:1,criteria:negPrefs},offers:[negOffer]}:url.startsWith("/api/interviews/interview-fixture/answer")?{...session,revision:2,status:"completed",answered:1,reviewAt:"2026-12-22T10:00:00Z",reviewItems:1,answers:[{questionId:"q1",kind:"scenario",value:"Réponse fictive",covered:[],missing:["Vérifier"],example:"Piste fictive",note:"Retour indicatif"}]}:url.startsWith("/api/interviews/interview-fixture?")?session:url.startsWith("/api/interviews?")?{profileId:"principal",profileVersion:1,sessions:[{...session,createdAt:"2026-12-21T10:00:00Z"}]}:url==="/api/interviews"?session:url==="/api/bootstrap"?bootstrap:url==="/api/hardware"?{...hardwareInfo(),selected:"custom"}:url==="/api/activity"?{events:[{sequence:1,summary:"Offre détectée",actor:"hunter",occurred_at:"2026-01-01",severity:"success",entity_kind:"job",entity_id:"fixture",read:false}],unread:1,latest:1}:url==="/api/mobile/status"?{enabled:false,pending:[],devices:[],profiles:[{id:"principal",label:"CV fictif"}]}:url==="/api/queue"?{tasks:[{id:"fixture",role:"cv",state:"queued",attempt:1,trigger:"manual",created_at:"2026-01-01"}],counts:{queued:1},paused:false}:url==="/api/notifications"?{preferences:DEFAULT_NOTIFICATIONS,items:[],types:[{id:"offer.discovered",label:"Offre détectée"}],unread:0,deferred:0}:url==="/api/calendar"?{sources:[{id:"google",enabled:false,connected:false}],snapshots:[],blocks:[]}:url==="/api/replies"?{drafts:[]}:url==="/api/agents/status"?agentData:url.startsWith("/api/agents/drafts/")?draft:url.startsWith("/api/certifications")?certData:url.startsWith("/api/analysis/")?{index:60,matched:["SQL"],gaps:[],evidence:["SQL"],advice:["Test"],cv:"Brouillon fictif",letter:{subject:"Candidature",body:"Bonjour"},followup:{subject:"Relance",body:"Bonjour"},profileId:"principal",profileLabel:"CV SQL fictif",profileOptions:[{...profile,index:60,matched:1,gaps:0},{...second,index:20,matched:0,gaps:1}]}:{messages:[]});
 const fetchBase=globalThis.fetch;let availabilityCalls=0;
 globalThis.fetch=async (url,opts)=>{
  if(url==="/api/diagnostics")return Response.json({ready:true,checkedAt:"2026-12-22T05:00:00Z",checks:[{id:"SQLite",ok:true,required:true,detail:"Moteur intégré",action:""},{id:"Ollama",ok:false,required:false,detail:"Non détecté",action:"Utiliser le moteur de règles."}]});
  if(url==="/api/jobs/availability/check"){availabilityCalls++;assert.deepEqual(JSON.parse(opts.body),{ids:["fixture"],confirm:true});const report={checkedAt:"2026-12-21T12:00:00Z",summary:"unknown",availability:"Non confirmée",checks:[{source:"Source fictive",state:"unknown",reason:"Référence non vérifiable."}]};Object.assign(bootstrap.jobs[0],{availability:report.availability,health:{...report,history:[{checkedAt:report.checkedAt,availability:report.availability}]}});return Response.json({results:[{id:"fixture",title:"Offre fictive",availability:report.availability,report}]});}
  return fetchBase(url,opts);
 };
 await import("../public/app.mjs");
 // Les écrans sont chargés à la demande : attendre le rendu attendu.
 const rendered=async label=>{for(let i=0;i<200&&!node("#content").innerHTML.includes(label);i++)await new Promise(r=>setTimeout(r,5));};
 await rendered("Recherche France Travail, Adzuna");
 assert.match(node("#content").innerHTML,/Recherche France Travail, Adzuna/);
 assert.match(node("#content").innerHTML,/Agent navigateur local/);assert.match(node("#content").innerHTML,/browser-apis/);
 assert.match(node("#content").innerHTML,/watch-auto/);assert.match(node("#content").innerHTML,/watch-exp/);assert.match(node("#content").innerHTML,/watch-boards/);assert.match(node("#content").innerHTML,/Surveillance périodique des annonces/);assert.match(node("#content").innerHTML,/availability-enabled/);
 assert.match(node("#content").innerHTML,/QA fictif/);
 for(const [page,label] of [["pipeline","Dossiers de candidature"],["candidate","Profil professionnel"],["activity","Activité &amp; notifications"],["mobile","Compagnon mobile"],["queue","File des agents"],["notifications","Heures silencieuses"],["calendar","Disponibilités &amp; agenda"],["replies","Réponses aux recruteurs"],["cv","Télécharger PDF"],["mail","Synchroniser Gmail"],["settings","Gmail · lecture OAuth"],["agents","Moteur des agents"],["certifications","Mon plan de formation"],["interviews","Nouvelle séance"],["negotiation","Mes critères de décision"]]){
  location.hash="#"+page;events.hashchange();await rendered(label);assert.ok(node("#content").innerHTML.includes(label),page);
 }
 location.hash="#cv";events.hashchange();await rendered("CV QA fictif");assert.match(node("#content").innerHTML,/CV QA fictif/);
 const click=async(dataset)=>events.click({target:{closest:selector=>selector==="[data-action]"?{dataset}:null},preventDefault(){}});
 await click({action:"go-settings"});assert.match(node("#content").innerHTML,/État des services/);
 await click({action:"run-diagnostics"});assert.match(node("#content").innerHTML,/Moteur intégré/);assert.match(node("#content").innerHTML,/Utiliser le moteur de règles/);
 await click({action:"go-jobs"});

 await click({action:"open-job",id:"fixture"});assert.match(node("#dialog").innerHTML,/Vérifier la disponibilité/);await click({action:"check-availability",id:"fixture"});assert.equal(availabilityCalls,1);assert.match(node("#dialog").innerHTML,/Référence non vérifiable/);
 await click({action:"job-tab",tab:"cv"});assert.match(node("#dialog").innerHTML,/Profil source/);assert.match(node("#dialog").innerHTML,/CV QA fictif/);
 await click({action:"job-tab",tab:"apply"});assert.match(node("#dialog").innerHTML,/CV enregistré à joindre/);assert.match(node("#dialog").innerHTML,/test-version/);assert.match(node("#dialog").innerHTML,/Dossier de candidature versionné/);
 await click({action:"dossier-start",id:"fixture"});assert.match(node("#dialog").innerHTML,/Préparer le dossier/);
 await click({action:"go-agents"});assert.match(node("#content").innerHTML,/Proposition IA disponible/);assert.match(node("#content").innerHTML,/Configuration du PC/);
 await click({action:"agent-draft",id:"draft-fixture"});assert.match(node("#dialog").innerHTML,/Proposition OpenAI séparée/);
 await click({action:"go-interviews",id:"fixture"});assert.match(node("#content").innerHTML,/Nouvelle séance/);
 await click({action:"interview-open",id:"interview-fixture"});assert.match(node("#content").innerHTML,/Question entretien fictive/);
 node("#interview-text").value="Réponse fictive";await click({action:"interview-answer",id:"q1"});assert.match(node("#content").innerHTML,/Bilan de la séance/);assert.match(node("#content").innerHTML,/Piste fictive/);
 await click({action:"go-negotiation",id:"fixture"});assert.match(node("#content").innerHTML,/Conditions déclarées/);assert.match(node("#content").innerHTML,/Offre fictive/);
 await click({action:"neg-back"});await click({action:"neg-open",id:"prop-ui"});assert.match(node("#content").innerHTML,/Préparer un brouillon local/);assert.match(node("#content").innerHTML,/Compatibilité : 100/);
 await click({action:"go-certifications"});assert.match(node("#content").innerHTML,/ISTQB Certified Tester/);
 await click({action:"cert-edit",id:"itil-foundation"});assert.match(node("#dialog").innerHTML,/Prix|Coût total vérifié/);assert.match(node("#dialog").innerHTML,/Enregistrer le suivi/);
});

