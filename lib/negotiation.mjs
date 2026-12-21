import {randomUUID,createHash} from "node:crypto";
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const own=(o,k)=>Object.hasOwn(o,k),hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
export const OFFER_CONTRACTS=["","CDI","CDD","Intérim","Alternance","Stage","Freelance","Autre"];
export const OFFER_PERIODS=["","annual","monthly","hourly","day"];
export const OFFER_STATES=["À étudier","En négociation","Archivée"];
const SOURCE=["Non précisée","Orale déclarée","Écrite déclarée"];
const WEEKEND=["","oui","non"];
const text=(v,max,label,required=false)=>{if(typeof v!=="string"||v.length>max||required&&!v.trim())fail(label+" invalide.");return v.trim();};
const num=(v,min,max,label,integer=false)=>{if(v===null||v===undefined)return null;if(!Number.isFinite(v)||v<min||v>max||integer&&!Number.isInteger(v))fail(label+" invalide.");return Math.round(v*100)/100;};
const pick=(v,values,label)=>{if(!values.includes(v))fail(label+" invalide.");return v;};
const object=(o,keys)=>{if(!o||typeof o!=="object"||Array.isArray(o)||Object.keys(o).some(k=>!keys.includes(k)))fail("Champ non autorisé.");};
const validDate=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const date=(v,label)=>{if(v==="")return "";if(!validDate(v))fail(label+" invalide.");return v;};
const DAY=86400000,todayAt=ms=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(ms));
export const DEFAULT_TERMS=Object.freeze({title:"",company:"",location:"",contract:"",source:"Non précisée",receivedDate:"",deadline:"",period:"",amount:null,paidMonths:null,annualPaidHours:null,billableDays:null,guaranteedBonus:null,variableTarget:null,hoursWeek:null,remoteDays:null,commuteMinutes:null,weekend:"",benefits:"",notes:"",status:"À étudier"});
const RULES=[
 {id:"salaryMin",label:"Fixe annuel brut (€)",direction:"min",kind:"salary",max:2000000},
 {id:"dayMin",label:"TJM HT (€)",direction:"min",kind:"freelance",max:100000},
 {id:"maxHours",label:"Heures / semaine",direction:"max",max:100},
 {id:"minRemote",label:"Jours télétravail / semaine",direction:"min",max:7},
 {id:"maxCommute",label:"Trajet aller (minutes)",direction:"max",max:1440},
 {id:"contract",label:"Contrat souhaité",direction:"equal"},
 {id:"noWeekends",label:"Week-ends libres",direction:"equal"}
];
const emptyWeights=Object.freeze(Object.fromEntries(RULES.map(r=>[r.id,1])));
export const DEFAULT_PREFERENCES=Object.freeze({salaryMin:null,dayMin:null,maxHours:null,minRemote:null,maxCommute:null,contract:"",noWeekends:false,targetSalary:null,targetDay:null,weights:emptyWeights});
export function validatedTerms(b,asOf=todayAt(Date.now())){
 object(b,Object.keys(DEFAULT_TERMS));const v={...DEFAULT_TERMS,...b};
 const o={title:text(v.title,300,"Poste",true),company:text(v.company,200,"Entreprise",true),location:text(v.location,200,"Lieu"),contract:pick(v.contract,OFFER_CONTRACTS,"Contrat"),source:pick(v.source,SOURCE,"Source déclarée"),receivedDate:date(v.receivedDate,"Date de réception"),deadline:date(v.deadline,"Échéance"),period:pick(v.period,OFFER_PERIODS,"Unité de rémunération"),amount:num(v.amount,0.01,2000000,"Montant"),paidMonths:num(v.paidMonths,1,24,"Mois payés annuels",true),annualPaidHours:num(v.annualPaidHours,1,10000,"Heures rémunérées annuelles"),billableDays:num(v.billableDays,1,366,"Jours facturables annuels",true),guaranteedBonus:num(v.guaranteedBonus,0,2000000,"Bonus garanti annuel"),variableTarget:num(v.variableTarget,0,2000000,"Variable cible annuel"),hoursWeek:num(v.hoursWeek,0.5,100,"Heures hebdomadaires"),remoteDays:num(v.remoteDays,0,7,"Jours de télétravail"),commuteMinutes:num(v.commuteMinutes,0,1440,"Trajet aller"),weekend:pick(v.weekend,WEEKEND,"Travail le week-end"),benefits:text(v.benefits,2500,"Avantages"),notes:text(v.notes,4000,"Notes"),status:pick(v.status,OFFER_STATES,"Statut")};
 if(o.receivedDate&&o.receivedDate>asOf)fail("Date de réception future.");
 if(o.receivedDate&&o.deadline&&o.deadline<o.receivedDate)fail("Échéance antérieure à la réception.");
 if(!o.period&&o.amount!==null)fail("Choisis l’unité de rémunération.");
 if(o.period==="day"&&o.contract!=="Freelance"||o.contract==="Freelance"&&o.period&&o.period!=="day")fail("Le tarif journalier HT est réservé aux missions freelance.");
 if(o.period!=="monthly"&&o.paidMonths!==null||o.period!=="hourly"&&o.annualPaidHours!==null||o.period!=="day"&&o.billableDays!==null)fail("Hypothèse d’annualisation incompatible avec l’unité.");
 if(o.contract==="Freelance"&&(o.guaranteedBonus!==null||o.variableTarget!==null))fail("Ne mélange pas bonus salarié et chiffre d’affaires freelance.");
 return o;
}
export function validatedPreferences(b){
 object(b,Object.keys(DEFAULT_PREFERENCES));const p={...DEFAULT_PREFERENCES,...b};object(p.weights,RULES.map(r=>r.id));
 const weights={...emptyWeights};for(const r of RULES)if(own(p.weights,r.id)){const n=num(p.weights[r.id],1,5,"Importance "+r.label,true);if(n===null)fail("Importance requise.");weights[r.id]=n;}
 if(typeof p.noWeekends!=="boolean")fail("Préférence week-end invalide.");
 const out={salaryMin:num(p.salaryMin,0,2000000,"Minimum annuel"),dayMin:num(p.dayMin,0,100000,"TJM minimum"),maxHours:num(p.maxHours,0.5,100,"Heures maximales"),minRemote:num(p.minRemote,0,7,"Télétravail minimum"),maxCommute:num(p.maxCommute,0,1440,"Trajet maximum"),contract:pick(p.contract,OFFER_CONTRACTS,"Contrat souhaité"),noWeekends:p.noWeekends,targetSalary:num(p.targetSalary,0.01,2000000,"Cible salariale"),targetDay:num(p.targetDay,0.01,100000,"TJM cible"),weights};
 if(out.salaryMin!==null&&out.targetSalary!==null&&out.targetSalary<out.salaryMin||out.dayMin!==null&&out.targetDay!==null&&out.targetDay<out.dayMin)fail("La cible de négociation ne peut pas être inférieure au minimum.");
 return out;
}
const round=v=>Math.round(v*100)/100;
export function compensation(t){
 const regime=t.contract==="Freelance"||t.period==="day"?"freelance":t.period||t.contract&&t.contract!=="Autre"?"salary":"unknown";
 let fixedAnnual=null,turnover=null,dayRate=null,reason="";
 if(regime==="freelance"){dayRate=t.period==="day"?t.amount:null;if(dayRate!==null&&t.billableDays!==null)turnover=round(dayRate*t.billableDays);else reason="TJM ou nombre de jours facturables non renseigné.";}
 else if(regime==="salary"&&t.amount!==null){
  if(t.period==="annual")fixedAnnual=t.amount;
  else if(t.period==="monthly"&&t.paidMonths!==null)fixedAnnual=round(t.amount*t.paidMonths);
  else if(t.period==="hourly"&&t.annualPaidHours!==null)fixedAnnual=round(t.amount*t.annualPaidHours);
  else reason="Mois payés ou heures rémunérées annuelles à préciser.";
 }else reason="Rémunération fixe inconnue.";
 const guaranteedAnnual=fixedAnnual!==null&&t.guaranteedBonus!==null?round(fixedAnnual+t.guaranteedBonus):null;
 return {regime,fixedAnnual,guaranteedAnnual,guaranteedBonus:t.guaranteedBonus,variableTarget:t.variableTarget,dayRate,turnover,reason};
}
export function compareTerms(t,p){
 const c=compensation(t),actual={salaryMin:c.fixedAnnual,dayMin:c.dayRate,maxHours:t.hoursWeek,minRemote:t.remoteDays,maxCommute:t.commuteMinutes,contract:t.contract||null,noWeekends:t.weekend?t.weekend==="non":null},rows=[];
 let total=0,known=0,met=0,unknown=0;
 for(const r of RULES){
  const wanted=p[r.id];if(wanted===null||wanted===""||wanted===false)continue;
  if(r.kind&&c.regime!=="unknown"&&r.kind!==c.regime)continue;
  const a=actual[r.id],weight=p.weights[r.id];let state="unknown";total+=weight;
  if(a===null||a===undefined){unknown+=weight;}else{known+=weight;const ok=r.direction==="min"?a>=wanted:r.direction==="max"?a<=wanted:a===wanted;state=ok?"met":"unmet";if(ok)met+=weight;}
  rows.push({id:r.id,label:r.label,wanted,actual:a??null,weight,state,direction:r.direction});
 }
 return {compensation:c,criteria:rows,totalWeight:total,knownWeight:known,metWeight:met,coverage:total?round(100*known/total):null,minScore:total?round(100*met/total):null,maxScore:total?round(100*(met+unknown)/total):null,exactScore:total&&known===total?round(100*met/total):null,comparableGroup:c.regime};
}
const euros=n=>new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR",maximumFractionDigits:2}).format(n);
export function negotiationText(t,p){
 const result=compareTerms(t,p),c=result.compensation,questions=[];
 if(c.regime==="freelance"){
  if(p.targetDay!==null&&(c.dayRate===null||c.dayRate<p.targetDay))questions.push("Serait-il possible d’échanger sur un tarif journalier de "+euros(p.targetDay)+" HT ?");
  else if(c.dayRate===null)questions.push("Pouvez-vous me confirmer le tarif journalier HT ?");
  else if(p.dayMin!==null&&c.dayRate<p.dayMin)questions.push("Pourrions-nous discuter du tarif journalier HT proposé ?");
  if(t.billableDays===null)questions.push("Quel volume de jours facturables est envisagé, sans présumer d’un volume garanti ?");
 }else if(c.regime==="unknown"){questions.push("Pourriez-vous confirmer le type de contrat et le mode de rémunération envisagés ?");}
 else{
  if(p.targetSalary!==null&&(c.fixedAnnual===null||c.fixedAnnual<p.targetSalary))questions.push("Serait-il possible d’échanger sur un fixe annuel brut de "+euros(p.targetSalary)+" ?");
  if(c.fixedAnnual!==null&&p.salaryMin!==null&&c.fixedAnnual<p.salaryMin&&p.targetSalary===null)questions.push("Pourrions-nous discuter du fixe annuel brut proposé ?");
  if(c.fixedAnnual===null)questions.push("Pouvez-vous préciser la rémunération fixe brute, son unité et les éventuels mois ou heures rémunérés annuellement ?");
  if(t.guaranteedBonus===null||t.variableTarget===null)questions.push("Pourriez-vous distinguer le fixe, les primes garanties et le variable éventuel, avec leurs conditions de versement ?");
 }
 for(const r of result.criteria.filter(x=>x.state!=="met")){
  if(r.id==="maxHours")questions.push("Pourrions-nous confirmer une charge de travail d’au plus "+r.wanted+" heures par semaine ?");
  if(r.id==="minRemote")questions.push("Est-il envisageable de prévoir "+r.wanted+" jour(s) de télétravail par semaine ?");
  if(r.id==="maxCommute")questions.push("Pourriez-vous préciser le site de travail et les déplacements attendus ?");
  if(r.id==="contract")questions.push("Le type de contrat "+r.wanted+" est-il envisageable ? ");
  if(r.id==="noWeekends")questions.push("Pourriez-vous confirmer si le travail le week-end est prévu ?");
 }
 if(!t.benefits)questions.push("Pourriez-vous préciser les avantages et les conditions associées ?");
 if(!t.deadline)questions.push("Quelle est l’échéance envisagée pour revenir vers vous ?");
 if(!questions.length)questions.push("Pourriez-vous me transmettre un récapitulatif écrit des conditions évoquées ?");
 const body="Bonjour,\n\nMerci pour nos échanges au sujet du poste "+t.title+". Avant de prendre ma décision, je souhaiterais confirmer ou discuter les points suivants :\n\n"+questions.map(q=>"– "+q.trim()).join("\n")+"\n\nJe reste disponible pour en discuter et vous remercie pour votre retour.\n\nCordialement,";
 return {subject:"Échange sur les conditions — "+t.title,body,questions,comparison:result,note:"Brouillon local à relire. Aucune acceptation, signature ou transmission."};
}
export function negotiationRepository(db,{profiles,jobById,activity=null,clock=()=>Date.now()}){
 db.exec(`CREATE TABLE IF NOT EXISTS negotiation_offers(id TEXT NOT NULL,profile_id TEXT NOT NULL,revision INTEGER NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(id,revision));
 CREATE INDEX IF NOT EXISTS negotiation_offers_profile ON negotiation_offers(profile_id,id,revision DESC);
 CREATE TABLE IF NOT EXISTS negotiation_preferences(profile_id TEXT NOT NULL,revision INTEGER NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(profile_id,revision));
 CREATE TABLE IF NOT EXISTS negotiation_drafts(id TEXT PRIMARY KEY,profile_id TEXT NOT NULL,offer_id TEXT NOT NULL,fingerprint TEXT NOT NULL,payload TEXT NOT NULL,created_at TEXT NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS negotiation_drafts_unique ON negotiation_drafts(profile_id,offer_id,fingerprint);`);
 const now=()=>new Date(clock()).toISOString(),today=()=>todayAt(clock());
 const tx=fn=>{db.exec("SAVEPOINT negotiation_change");try{const r=fn();db.exec("RELEASE negotiation_change");return r;}catch(e){db.exec("ROLLBACK TO negotiation_change; RELEASE negotiation_change");throw e;}};
 const emit=(type,p,id,dedup)=>activity?.emit(type,{profileId:p,actor:"negotiation",entityKind:"proposal",entityId:id,dedup});
 const latestPrefs=id=>{const r=db.prepare("SELECT revision,payload FROM negotiation_preferences WHERE profile_id=? ORDER BY revision DESC LIMIT 1").get(id);return r?{revision:r.revision,criteria:JSON.parse(r.payload)}:{revision:0,criteria:structuredClone(DEFAULT_PREFERENCES)};};
 const latestOffers=profileId=>db.prepare("SELECT o.payload FROM negotiation_offers o WHERE o.profile_id=? AND o.revision=(SELECT MAX(n.revision) FROM negotiation_offers n WHERE n.id=o.id AND n.profile_id=o.profile_id) ORDER BY o.created_at DESC,o.id").all(profileId).map(r=>JSON.parse(r.payload));
 function requireOffer(profileId,id){if(typeof id!=="string"||!id||id.length>100)fail("Proposition invalide.");const r=db.prepare("SELECT payload FROM negotiation_offers WHERE profile_id=? AND id=? ORDER BY revision DESC LIMIT 1").get(profileId,id);if(!r)fail("Proposition introuvable pour ce profil.",404);return JSON.parse(r.payload);}
 const present=(o,prefs)=>({...o,comparison:compareTerms(o.terms,prefs.criteria),deadlinePassed:!!o.terms.deadline&&o.terms.deadline<today()});
 const draftRows=(p,id)=>db.prepare("SELECT payload FROM negotiation_drafts WHERE profile_id=? AND offer_id=? ORDER BY created_at DESC,rowid DESC").all(p,id).map(r=>JSON.parse(r.payload));
 function list(profileId){const p=profiles.requireProfile(profileId),prefs=latestPrefs(p.id);return {profileId:p.id,profileLabel:p.label,profileVersion:p.version,preferences:prefs,offers:latestOffers(p.id).map(o=>present(o,prefs))};}
 function version(id,profileId,revision){if(!Number.isInteger(revision)||revision<1)fail("Révision invalide.");const r=db.prepare("SELECT payload FROM negotiation_offers WHERE profile_id=? AND id=? AND revision=?").get(profileId,id,revision);if(!r)fail("Révision introuvable.",404);return JSON.parse(r.payload);}
 function get(profileId,id){const p=profiles.requireProfile(profileId),o=requireOffer(p.id,id),prefs=latestPrefs(p.id);
  return {...present(o,prefs),profileVersion:p.version,preferencesRevision:prefs.revision,history:db.prepare("SELECT revision,created_at FROM negotiation_offers WHERE profile_id=? AND id=? ORDER BY revision DESC").all(p.id,id),drafts:draftRows(p.id,id).map(d=>({...d,stale:d.offerRevision!==o.revision||d.preferencesRevision!==prefs.revision||d.profileVersion!==p.version}))};
 }
 function savePreferences(profileId,b){object(b,["profileId","expectedProfileVersion","expectedRevision","criteria"]);const p=profiles.requireProfile(profileId),old=latestPrefs(p.id);
  if(p.version!==b.expectedProfileVersion||old.revision!==b.expectedRevision)fail("Profil ou critères modifiés : recharge-les.",409);
  const criteria=validatedPreferences(b.criteria);
  if(hash(criteria)===hash(old.criteria))return old;
  if(old.revision>=100)fail("Limite de 100 révisions de critères par profil.",429);
  return tx(()=>{db.prepare("INSERT INTO negotiation_preferences VALUES(?,?,?,?)").run(p.id,old.revision+1,JSON.stringify(criteria),now());emit("negotiation.preferences.saved",p.id,p.id,String(old.revision+1));return latestPrefs(p.id);});
 }
 function create(profileId,b){object(b,["profileId","expectedProfileVersion","jobId","terms"]);const p=profiles.requireProfile(profileId);
  if(p.version!==b.expectedProfileVersion)fail("Profil modifié : recharge-le.",409);
  if(latestOffers(p.id).length>=100)fail("Limite de 100 propositions par profil.",429);
  const jid=b.jobId??"";if(typeof jid!=="string"||jid.length>300)fail("Offre associée invalide.");const j=jid?jobById(jid):null;if(jid&&!j)fail("Annonce introuvable.",404);
  const terms=validatedTerms(b.terms,today()),o={id:randomUUID(),profileId:p.id,jobId:j?.id??null,jobTitle:j?.title??null,jobCompany:j?.company??null,revision:1,terms,createdAt:now(),updatedAt:now()};
  return tx(()=>{db.prepare("INSERT INTO negotiation_offers VALUES(?,?,?,?,?)").run(o.id,p.id,1,JSON.stringify(o),o.updatedAt);emit("negotiation.proposal.recorded",p.id,o.id,"1");return get(p.id,o.id);});
 }
 function update(profileId,id,b){object(b,["expectedRevision","terms"]);const p=profiles.requireProfile(profileId),o=requireOffer(p.id,id);if(o.revision!==b.expectedRevision)fail("Proposition modifiée : recharge-la.",409);const terms=validatedTerms(b.terms,today());
  if(hash(terms)===hash(o.terms))return get(p.id,id);if(o.revision>=30)fail("Limite de 30 révisions par proposition.",429);const next={...o,terms,revision:o.revision+1,updatedAt:now()};
  return tx(()=>{db.prepare("INSERT INTO negotiation_offers VALUES(?,?,?,?,?)").run(id,p.id,next.revision,JSON.stringify(next),next.updatedAt);emit("negotiation.proposal.updated",p.id,id,String(next.revision));return get(p.id,id);});
 }
 function prepare(profileId,id,b){object(b,["expectedRevision","expectedPreferencesRevision","expectedProfileVersion","confirm"]);const p=profiles.requireProfile(profileId),o=requireOffer(p.id,id),prefs=latestPrefs(p.id);
  if(b.confirm!==true)fail("Confirme la préparation locale du brouillon.");if(o.terms.status==="Archivée")fail("Proposition archivée.",409);
  if(o.revision!==b.expectedRevision||prefs.revision!==b.expectedPreferencesRevision||p.version!==b.expectedProfileVersion)fail("Proposition, critères ou profil modifiés : recharge-les.",409);
  const fingerprint=hash([o.revision,prefs.revision,p.version]),old=db.prepare("SELECT payload FROM negotiation_drafts WHERE profile_id=? AND offer_id=? AND fingerprint=?").get(p.id,id,fingerprint);if(old)return JSON.parse(old.payload);
  if(draftRows(p.id,id).length>=30)fail("Limite de 30 brouillons par proposition.",429);
  const d={id:randomUUID(),profileId:p.id,offerId:id,offerRevision:o.revision,preferencesRevision:prefs.revision,profileVersion:p.version,createdAt:now(),...negotiationText(o.terms,prefs.criteria)};
  return tx(()=>{db.prepare("INSERT INTO negotiation_drafts VALUES(?,?,?,?,?,?)").run(d.id,p.id,id,fingerprint,JSON.stringify(d),d.createdAt);emit("negotiation.draft.prepared",p.id,id,d.id);return d;});
 }
 function reminders(){const rows=db.prepare("SELECT o.payload FROM negotiation_offers o WHERE o.revision=(SELECT MAX(n.revision) FROM negotiation_offers n WHERE n.id=o.id AND n.profile_id=o.profile_id)").all(),t=today();
  for(const row of rows){const o=JSON.parse(row.payload);if(o.terms.status==="Archivée"||!o.terms.deadline)continue;const days=(Date.parse(o.terms.deadline)-Date.parse(t))/DAY;if(days<0||days>2)continue;emit("negotiation.deadline.due",o.profileId,o.id,o.terms.deadline+":"+(days===0?"today":"soon"));}
 }
 return {list,get,version,savePreferences,create,update,prepare,reminders,backup:()=>({offers:db.prepare("SELECT * FROM negotiation_offers ORDER BY created_at,id,revision").all(),preferences:db.prepare("SELECT * FROM negotiation_preferences ORDER BY profile_id,revision").all(),drafts:db.prepare("SELECT * FROM negotiation_drafts ORDER BY created_at,id").all()})};
}
