import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {CERT_CATALOG,certificationRepository,ownership} from "../lib/certifications.mjs";
import {buildLearningPlan,costEvidence,durationEvidence,learningRepository} from "../lib/learning.mjs";
import {profileRepository} from "../lib/profiles.mjs";
const today="2026-12-21",clock=()=>Date.parse(today+"T12:00:00Z");
const base={budgetEur:100,hoursPerWeek:5,weeks:2,family:"",focus:"SQL, Redis"};
const fixture=(id,skills,cost=20,hours=5,more={})=>({id,name:"Qualification "+id,issuer:"Organisme fictif",url:"https://example.invalid/"+id,kind:"Certification",family:"Bases de données",skills,aliases:[],status:"À évaluer",progress:0,costEur:cost,priceCheckedOn:today,estimatedHours:hours,requiresCheck:false,...more});
const profile={id:"principal",version:1,label:"Profil fictif",cv:"Expérience professionnelle",candidate:{skills:[],certifications:[]}};
const jobs=[{id:"f1",category:"Bases de données",title:"SQL Redis",description:"SQL et Redis",status:"À étudier"}];
function setup(){const db=new DatabaseSync(":memory:"),settings=new Map(),profiles=profileRepository(db,{get:(k,d)=>settings.get(k)??d,set:(k,v)=>settings.set(k,v),dataDir:"/tmp"}),certifications=certificationRepository(db,{clock}),currentJobs=jobs.slice(),events=[],seen=new Set(),activity={emit:(type,data)=>{const key=JSON.stringify([type,data.profileId,data.entityId,data.dedup]);if(!seen.has(key)){seen.add(key);events.push({type,...data});}}},learning=learningRepository(db,{certifications,profiles,allJobs:()=>currentJobs,activity,clock});return {db,profiles,certifications,learning,currentJobs,events};}
test("Catalogue 36 programmes multi-métiers, identifiants uniques et sources officielles",()=>{
 assert.equal(CERT_CATALOG.length,36);assert.equal(new Set(CERT_CATALOG.map(c=>c.id)).size,36);
 assert.ok(new Set(CERT_CATALOG.map(c=>c.family)).size>=7);assert.ok(CERT_CATALOG.some(c=>c.kind==="Titre professionnel"));assert.ok(CERT_CATALOG.every(c=>c.url.startsWith("https://")&&c.checkedOn));
});
test("Coûts : gratuit confirmé distinct d'inconnu, devises, coûts partiels, dates périmées",()=>{
 assert.equal(costEvidence(fixture("a",["SQL"],0),today).amount,0);
 assert.equal(costEvidence({costEur:null},today).amount,null);
 assert.equal(costEvidence({costEur:5,priceCheckedOn:"2026-01-01"},today).state,"stale");
 assert.equal(costEvidence({publicPrice:{amount:50,currency:"USD",coversTotal:true},checkedOn:today},today).state,"other_currency");
 assert.equal(costEvidence({publicPrice:{amount:0,currency:"EUR"},checkedOn:today},today).state,"partial");
 assert.equal(durationEvidence({officialHours:20,checkedOn:"2026-01-01"},today).hours,null);
});
test("Plan : budget cumulatif, temps, dédoublonnage des compétences et vérifications",()=>{
 const catalog=[fixture("a",["SQL"],30,5),fixture("b",["SQL"],35,5),fixture("c",["Redis"],30,5),fixture("d",["SQL","Redis"],null,1),fixture("e",["Redis"],5,1,{requiresCheck:true})];
 const p=buildLearningPlan(catalog,jobs,profile,base,today);
 assert.deepEqual(p.steps.map(s=>s.id),["a","c"]);assert.equal(p.totals.budgetEur,60);assert.equal(p.totals.hours,10);assert.equal(p.steps[1].startWeek,2);assert.equal(p.steps[1].endWeek,2);
 assert.equal(p.verification.length,2);assert.equal(p.deferred[0].id,"b");assert.equal(buildLearningPlan(catalog,jobs,profile,{...base,budgetEur:29},today).steps.length,0);
 assert.equal(buildLearningPlan(catalog,jobs,profile,{...base,hoursPerWeek:4,weeks:1},today).steps.length,0);
});
test("Les mots du CV ne prouvent pas la détention d'une certification ; expiration explicite",()=>{
 const a=fixture("a",["SQL"]),q={...profile,cv:a.name};
 assert.equal(ownership(a,q,today).state,"not_declared");
 const obtained={title:a.name,organization:a.issuer,status:"obtenue",obtained:"2026-01-01",expiry:"2026-12-20"};
 assert.equal(ownership(a,{...q,candidate:{certifications:[obtained]}},today).state,"expired");
 assert.equal(ownership(a,{...q,candidate:{certifications:[{...obtained,expiry:"2027-01-01"}]}},today).state,"held");
});
test("Migration du suivi historique vers le profil principal seulement, progression isolée et révisions",()=>{
 const db=new DatabaseSync(":memory:");db.exec("CREATE TABLE certifications(id TEXT PRIMARY KEY,payload TEXT NOT NULL)");
 db.prepare("INSERT INTO certifications VALUES(?,?)").run("oracle-sql",JSON.stringify({id:"oracle-sql",progress:40,status:"En cours"}));
 let c=certificationRepository(db,{clock});assert.equal(c.requireCert("oracle-sql","principal").progress,40);assert.equal(c.requireCert("oracle-sql","f2").progress,0);
 c.update("oracle-sql",{progress:55,expectedRevision:1},"principal");
 assert.throws(()=>c.update("oracle-sql",{progress:65,expectedRevision:1},"principal"),{status:409});
 c=certificationRepository(db,{clock});assert.equal(c.requireCert("oracle-sql","principal").progress,55);assert.equal(c.requireCert("oracle-sql","f2").progress,0);
 db.close();
});
test("Plan versionné : aperçu lié au profil, données et digest, plan distinct pour chaque profil",()=>{
 const {db,profiles,certifications,learning,currentJobs}=setup();
 certifications.update("oracle-sql",{costEur:20,priceCheckedOn:today,estimatedHours:4,requirementsConfirmed:true},"principal");
 const q={...base,expectedProfileVersion:1},p=learning.preview("principal",q);
 assert.ok(p.steps.some(x=>x.id==="oracle-sql"));
 assert.throws(()=>learning.save("principal",{...q,expectedRevision:0,digest:"0".repeat(64),confirm:true}),{status:409});
 const r=learning.save("principal",{...q,expectedRevision:0,digest:p.digest,confirm:true});assert.equal(r.revision,1);assert.equal(r.stale,false);
 const other=profiles.create({label:"Autre fictif",activate:false});assert.equal(learning.get(other.id).plan,null);
 assert.throws(()=>learning.save("principal",{...q,expectedRevision:0,digest:p.digest,confirm:true}),{status:409});
 currentJobs.push({...jobs[0],id:"f2"});assert.equal(learning.get("principal").stale,true);
 assert.equal(learning.historical("principal",1).plan.digest,p.digest);db.close();
});
test("Progression mobile : révision et programme exacts, aucun statut obtenu ni modification hors scope",()=>{
 const {db,certifications,learning}=setup();
 const c=certifications.update("oracle-sql",{costEur:20,priceCheckedOn:today,estimatedHours:4,requirementsConfirmed:true},"principal");
 const q={...base,expectedProfileVersion:1},p=learning.preview("principal",q);
 learning.save("principal",{...q,expectedRevision:0,digest:p.digest,confirm:true});
 const b={expectedPlanRevision:1,expectedRevision:c.progressRevision,progress:50};
 assert.throws(()=>learning.mobileProgress("principal","oracle-sql",{...b,status:"Obtenue"}),{status:400});
 assert.throws(()=>learning.mobileProgress("principal","oracle-sql",{...b,expectedPlanRevision:0}),{status:409});
 assert.throws(()=>learning.mobileProgress("principal","istqb-ctfl",b),{status:404});
 const v=learning.mobileProgress("principal","oracle-sql",b);assert.equal(v.progress.find(x=>x.id==="oracle-sql").progress,50);
 assert.throws(()=>learning.mobileProgress("principal","oracle-sql",b),{status:409});db.close();
});
test("Obtention déclarée : confirmation explicite, idempotence, aucune compétence inventée",()=>{
 const {db,certifications,learning,profiles}=setup();
 const c=certifications.update("oracle-sql",{status:"Obtenue",obtainedDate:today},"principal"),q={confirm:true,expectedProfileVersion:1,expectedRevision:c.progressRevision};
 assert.throws(()=>learning.declare("principal","oracle-sql",{...q,confirm:false}),{status:409});
 const r=learning.declare("principal","oracle-sql",q);assert.equal(r.candidate.certifications.length,1);assert.equal(r.candidate.skills.length,0);assert.equal(r.version,2);
 assert.equal(learning.declare("principal","oracle-sql",{...q,expectedProfileVersion:2}).already,true);assert.equal(profiles.active().version,2);db.close();
});
test("Rappels d'examens : seuil une semaine/un jour et déduplication par profil et date",()=>{
 const {db,certifications,learning,events}=setup();
 certifications.update("oracle-sql",{status:"Examen planifié",plannedDate:"2026-12-27"},"principal");
 certifications.update("istqb-ctfl",{status:"Examen planifié",plannedDate:"2026-12-22"},"principal");
 learning.reminders();learning.reminders();assert.deepEqual(events.map(x=>x.type).sort(),["learning.exam.soon","learning.exam.week"]);db.close();
});
