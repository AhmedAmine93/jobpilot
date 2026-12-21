import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {profileRepository} from "../lib/profiles.mjs";
import {activityRepository} from "../lib/activity.mjs";
import {agentContext} from "../lib/agent-contracts.mjs";
import {DEFAULT_TERMS,validatedTerms,validatedPreferences,compensation,compareTerms,negotiationText,negotiationRepository} from "../lib/negotiation.mjs";
const job={id:"job-fixture",title:"Poste fictif",company:"Entreprise fictive",status:"Entretien"};
const base={...DEFAULT_TERMS,title:job.title,company:job.company,contract:"CDI",period:"monthly",amount:3000,paidMonths:13,guaranteedBonus:0,hoursWeek:35,remoteDays:2,commuteMinutes:30,weekend:"non",receivedDate:"2026-12-20",deadline:"2026-12-23"};
const terms=x=>validatedTerms({...base,...x},"2026-12-21");
const pref=x=>validatedPreferences(x);
function setup(){let t=Date.parse("2026-12-21T12:00:00Z");const db=new DatabaseSync(":memory:"),settings=new Map(),profiles=profileRepository(db,{get:(k,d)=>settings.get(k)??d,set:(k,v)=>settings.set(k,v),dataDir:"/tmp"}),activity=activityRepository(db),repo=negotiationRepository(db,{profiles,jobById:id=>id===job.id?job:null,activity,clock:()=>t});return {db,profiles,activity,repo,tick:days=>t+=days*86400000};}
const input={expectedProfileVersion:1,jobId:job.id,terms:base};
const prepareArgs=o=>({expectedRevision:o.revision,expectedProfileVersion:o.profileVersion,expectedPreferencesRevision:o.preferencesRevision,confirm:true});
test("Salaire brut : mensualité et 13e mois explicites, primes et variable séparés",()=>{
 const c=compensation(terms({variableTarget:4000}));assert.equal(c.fixedAnnual,39000);assert.equal(c.guaranteedAnnual,39000);assert.equal(c.variableTarget,4000);
 assert.equal(compensation(terms({guaranteedBonus:null})).guaranteedAnnual,null);
 assert.equal(compensation(terms({paidMonths:null})).fixedAnnual,null);
 assert.equal(compensation(terms({period:"hourly",amount:20,paidMonths:null,annualPaidHours:1600})).fixedAnnual,32000);
 assert.equal(compensation(terms({period:"hourly",amount:20,paidMonths:null})).fixedAnnual,null);
});
test("Freelance : TJM et chiffre d’affaires HT estimé ne sont jamais traités comme un salaire",()=>{
 const t=terms({contract:"Freelance",period:"day",amount:350,paidMonths:null,billableDays:180,guaranteedBonus:null}),p=pref({salaryMin:45000,dayMin:300});
 const c=compareTerms(t,p);assert.equal(c.compensation.turnover,63000);assert.equal(c.compensation.fixedAnnual,null);assert.equal(c.comparableGroup,"freelance");assert.deepEqual(c.criteria.map(r=>r.id),["dayMin"]);assert.equal(c.exactScore,100);
 assert.equal(compensation({...t,billableDays:null}).turnover,null);
});
test("Validation des montants, unités, dates, poids et champs inattendus",()=>{
 for(const patch of [{amount:-5},{period:"day"},{paidMonths:12.5},{annualPaidHours:10},{receivedDate:"2026-12-22"},{deadline:"2026-02-31"},{deadline:"2026-12-19"},{unexpected:"x"},{title:""},{remoteDays:8},{contract:"Freelance",period:"day",paidMonths:null,guaranteedBonus:200}])assert.throws(()=>terms(patch),{status:400});
 for(const p of [{salaryMin:40000,targetSalary:35000},{weights:{salaryMin:0}},{weights:{unexpected:2}},{maxHours:101},{noWeekends:"true"}])assert.throws(()=>pref(p),{status:400});
});
test("Score pondéré : intervalle et couverture des données inconnues, zéro explicite",()=>{
 const c=compareTerms(terms({remoteDays:null}),pref({salaryMin:40000,maxHours:35,minRemote:2,weights:{salaryMin:3,maxHours:2,minRemote:2}}));
 assert.equal(c.minScore,28.57);assert.equal(c.maxScore,57.14);assert.equal(c.coverage,71.43);assert.equal(c.exactScore,null);assert.deepEqual(c.criteria.map(x=>x.state),["unmet","met","unknown"]);
 assert.equal(compareTerms(terms({remoteDays:0}),pref({minRemote:0})).exactScore,100);assert.equal(compareTerms(terms({}),pref({})).minScore,null);
 assert.equal(compareTerms(terms({contract:"",period:"",amount:null,paidMonths:null}),pref({salaryMin:30000,dayMin:200})).coverage,0);
});
test("Brouillon neutre : cible explicite uniquement, inconnues demandées, pas d’acceptation",()=>{
 const t=terms({paidMonths:null,benefits:"",deadline:""}),d=negotiationText(t,pref({salaryMin:37001,targetSalary:42002,noWeekends:true}));
 assert.match(d.body,/42[^0-9]*002/);assert.doesNotMatch(d.body,/37[^0-9]*001/);assert.match(d.body,/mois ou heures/);assert.match(d.note,/Aucune acceptation/);assert.doesNotMatch(d.body,/J’accepte/);
 const u=negotiationText(terms({contract:"",period:"",amount:null,paidMonths:null}),pref({targetSalary:42002}));assert.match(u.body,/type de contrat/);assert.doesNotMatch(u.body,/42[^0-9]*002/);
});
test("Propositions et préférences versionnées : isolation, historique et sauvegarde",()=>{
 const {db,repo,profiles,activity}=setup();const other=profiles.create({label:"Autre fictif",activate:false});
 assert.throws(()=>repo.create("principal",{...input,expectedProfileVersion:0}),{status:409});
 const o=repo.create("principal",input);assert.equal(o.revision,1);assert.equal(o.jobId,job.id);
 const p=repo.savePreferences("principal",{expectedProfileVersion:1,expectedRevision:0,criteria:{maxHours:35}});assert.equal(p.revision,1);
 assert.equal(repo.list(other.id).offers.length,0);assert.equal(repo.list(other.id).preferences.revision,0);assert.throws(()=>repo.get(other.id,o.id),{status:404});assert.throws(()=>repo.version(o.id,other.id,1),{status:404});
 const v=repo.update("principal",o.id,{expectedRevision:1,terms:{...base,amount:3200}});assert.equal(v.revision,2);assert.equal(repo.version(o.id,"principal",1).terms.amount,3000);assert.throws(()=>repo.update("principal",o.id,{expectedRevision:1,terms:base}),{status:409});
 assert.equal(repo.backup().offers.length,2);assert.equal(activity.list({profileId:"principal",eventType:"negotiation.proposal.recorded"}).events.length,1);assert.equal(job.status,"Entretien");db.close();
});
test("Brouillons idempotents, consentement et invalidation après changements de contexte",()=>{
 const {db,repo,profiles}=setup();let o=repo.create("principal",input),a=prepareArgs(o);
 assert.throws(()=>repo.prepare("principal",o.id,{...a,confirm:false}),{status:400});assert.throws(()=>repo.prepare("principal",o.id,{...a,send:true}),{status:400});
 const d=repo.prepare("principal",o.id,a);assert.equal(repo.prepare("principal",o.id,a).id,d.id);
 repo.savePreferences("principal",{expectedProfileVersion:1,expectedRevision:0,criteria:{targetSalary:40000}});
 assert.equal(repo.get("principal",o.id).drafts[0].stale,true);assert.throws(()=>repo.prepare("principal",o.id,a),{status:409});
 o=repo.get("principal",o.id);const d2=repo.prepare("principal",o.id,prepareArgs(o));assert.notEqual(d.id,d2.id);
 profiles.update("principal",{expectedVersion:1,headline:"Titre fictif"});assert.ok(repo.get("principal",o.id).drafts.every(x=>x.stale));o=repo.update("principal",o.id,{expectedRevision:1,terms:{...base,status:"Archivée"}});assert.throws(()=>repo.prepare("principal",o.id,prepareArgs(o)),{status:409});db.close();
});
test("Rappels d’échéance dédupliqués à J-2 et J0 sans action externe",()=>{
 const {db,repo,activity,tick}=setup(),o=repo.create("principal",input);repo.reminders();repo.reminders();tick(1);repo.reminders();tick(1);repo.reminders();repo.reminders();tick(1);repo.reminders();
 assert.equal(activity.list({profileId:"principal",eventType:"negotiation.deadline.due"}).events.length,2);assert.equal(repo.get("principal",o.id).deadlinePassed,true);db.close();
});
test("Agent négociation limité à comparer et préparer, interdit d’envoyer ou accepter",()=>{
 const c=agentContext("negotiation",{compareOffers:()=>1,prepareNegotiation:()=>2,send:()=>3,accept:()=>4});assert.equal(c.call("compareOffers"),1);assert.equal(c.call("prepareNegotiation"),2);assert.throws(()=>c.call("send"),{status:403});assert.throws(()=>c.call("accept"),{status:403});
});
