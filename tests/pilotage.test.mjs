import test from "node:test";
import assert from "node:assert/strict";
import {setImmediate as tick} from "node:timers/promises";
import {onboardingInput,alertQueue,alertDecision,trackingReport,trackingCsv,localBenchmark,benchmarkPreset} from "../lib/pilotage.mjs";
import {emptyCandidate,validatedCandidate,candidateSkillEvidence} from "../lib/candidate-profile.mjs";
import {buildLearningPlan} from "../lib/learning.mjs";
import {contextualHelp,pilotagePage} from "../public/pilotage-pages.mjs";
const profile={id:"p",version:2,label:"Exemple",name:"Exemple",headline:"",location:"",cv:"SQL",candidate:emptyCandidate()};
test("Onboarding : sélection explicite, révision, profil et champs contrôlés ; aucun secret",()=>{
 const b={...profile,profileId:"p",expectedVersion:2,confirm:true,mode:"rules",key:"fictif"};
 assert.deepEqual(onboardingInput(b,profile),{label:"Exemple",name:"Exemple",headline:"",location:""});
 assert.throws(()=>onboardingInput({...b,expectedVersion:1},profile),{status:409});
 assert.throws(()=>onboardingInput({...b,mode:"cloud"},profile),{status:400});
});
test("Alertes Outlook/Gmail/IMAP : liens reconnus, provenance, date, dédoublonnage et qualification réversible",()=>{
 const u="https://www.hellowork.com/fr-fr/emplois/123456789.html";
 const mails=["gmail","outlook","imap"].map(provider=>({provider,subject:"Alerte d’offres",security:{version:1,state:"plain",flags:[]},received:"2026-01-01",preview:u+"?utm_source=x https://example.invalid/evil"}));
 const rows=alertQueue(mails);assert.equal(rows.length,1);assert.equal(rows[0].occurrences,3);assert.equal(rows[0].url,u);
 const id=rows[0].id,d=alertDecision(rows,{},{id,status:"qualified"});assert.equal(alertQueue(mails,d)[0].status,"qualified");
 assert.deepEqual(alertDecision(rows,d,{id,status:"pending"}),{});assert.throws(()=>alertDecision(rows,d,{id:"invalid",status:"qualified"}));
});
test("Objectif de couverture configurable et écart honnête entre source et profil",()=>{
 const c=emptyCandidate();c.target.coverageGoal=100;c.skills=[{id:"s",name:"Docker",level:3}];
 const q={...profile,candidate:validatedCandidate(c)};
 const job={title:"SQL Docker",skills:"SQL, Docker",description:"SQL Docker"};
 assert.equal(candidateSkillEvidence(q,job).coverageAssessment.state,"review-evidence");
 assert.equal(candidateSkillEvidence(profile,job).coverageAssessment.state,"missing");
 assert.equal(candidateSkillEvidence({...profile,cv:"SQL Docker"},job).coverageAssessment.state,"met");
 assert.throws(()=>validatedCandidate({...c,target:{coverageGoal:101}}),{status:400});
});
test("Suivi : filtres combinés, rattachement versions, conversion, délais, motifs et CSV sans formule",()=>{
 const jobs=[{id:"a",title:"=SUM(1)",company:"Exemple",category:"QA",status:"Entretien",appliedAt:"2026-01-01",interview:"2026-01-05",cvVersion:"v"},{id:"b",company:"Exemple",category:"QA",status:"Refus",appliedAt:"2026-01-02",applicationChannel:"portail",outcomeReason:"Déclaré"},{id:"c",company:"Autre",category:"QA",status:"À étudier"}];
 const dossiers=[{jobId:"a",profileId:"p",approvedVersionId:"v",proof:{channel:"outlook"}}];
 const v=[{id:"v",profile_id:"p"}],r=trackingReport(jobs,dossiers,v);
 assert.equal(r.totals.submitted,2);assert.equal(r.totals.interviewRate,50);assert.equal(r.totals.medianDays,4);assert.equal(r.totals.smallSample,true);
 assert.equal(r.reasons[0].count,1);assert.equal(trackingReport(jobs,dossiers,v,{category:"QA",channel:"outlook",company:"Exemple",version:"v",status:"Entretien",profile:"p",from:"2026-01-01",to:"2026-01-02"}).rows.length,1);
 assert.match(trackingCsv(r.rows),/"'=SUM\(1\)"/);assert.equal(r.byMonth.length,1);
});
test("Benchmark synthétique : refus implicite, bornes, annulation et recommandation ajustable",async()=>{
 const b=localBenchmark();assert.throws(()=>b.start({}));assert.throws(()=>b.start({confirm:true,count:4001}));
 b.start({confirm:true,count:4000});assert.throws(()=>b.start({confirm:true,count:100}),{status:409});b.stop();await tick();await tick();assert.equal(b.status().state,"cancelled");
 b.start({confirm:true,count:100});for(let i=0;i<100&&b.status().state==="running";i++)await tick();
 const r=b.status();assert.equal(r.state,"done");assert.equal(r.completed,100);assert.ok(r.peakRssMiB>0);assert.ok(r.msPerAnalysis>=0);
 assert.equal(benchmarkPreset({recommended:"balanced"},{state:"done",completed:100,msPerAnalysis:9,extraRssMiB:0}),"light");
});
test("Formation : une annonce seule ne déclenche pas une formation sans objectif explicite",()=>{
 const c={id:"c",name:"Cours fictif",skills:["Docker"],aliases:[],family:"Développement",status:"À évaluer",costEur:10,priceCheckedOn:"2026-01-01",estimatedHours:1,durationCheckedOn:"2026-01-01"};
 const result=buildLearningPlan([c],[{id:"1",title:"Docker",description:"Docker"}],profile,{budgetEur:100,hoursPerWeek:5,weeks:2,focus:""},"2026-01-02");
 assert.equal(result.steps.length,0);assert.ok(result.verification.some(x=>x.blockers.some(y=>y.includes("Échantillon insuffisant"))));
});
test("Écran d'aide contextuelle et page de pilotage accessibles",()=>{
 const esc=s=>String(s??"").replaceAll("<","&lt;"),panel=(t,b)=>t+b,action=(t,a)=>t+a;
 const html=pilotagePage({state:{data:{profile},pilotage:{onboarded:false,alerts:[],tracking:trackingReport([],[],[]),hardware:{runtime:{browser:false},presets:{},gpu:"Non détecté"},benchmark:{state:"idle"}}},esc,action,panel,pageHead:panel,notice:esc});
 for(const v of ["Démarrer JobPilot","Checklist","Alertes emploi reçues","Exporter les résultats CSV","Lancer le benchmark"])assert.ok(html.includes(v));
 assert.match(contextualHelp("agents",esc),/règles gratuites/);
});
