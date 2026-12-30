import {mountRoom} from "../public/room-ui.mjs";
import {watcherScreen} from "./watcher.mjs";
import {teamScreen} from "./team.mjs";
import {reportingScreen} from "./reporting.mjs";
const $=id=>document.getElementById(id),main=$("main"),nav=$("nav"),connection=$("connection");
const state={device:null,profileLabel:"",view:"activity",events:[],cursor:null,latest:0,unread:0,hasMore:false,alerts:{unread:0,items:[]},career:null,queue:null,profile:null,dirty:false,push:null,applications:[],application:null,learning:null,interviews:null,interviewSession:null,negotiation:null,proposal:null,approvals:[],command:null,timeline:null,team:null,reporting:null,incidents:null,incident:null,draft:null,draftText:"",prepared:null,online:false,rateLimited:false,waiting:false,lastSync:null,epoch:0};
let roomDispose=null;
let pair=null,pairTimer=null,polling=false,messageTimer=null;
// Le fragment n'est jamais envoyé au serveur ; effacer le code de l'URL avant tout appel réseau.
function readPairFragment(){
 const loc=globalThis.location,hist=globalThis.history;
 if(!loc?.hash?.startsWith("#pair=")||!hist?.replaceState)return null;
 const match=/^#pair=([A-Za-z0-9_-]{43})$/.exec(loc.hash);
 try{hist.replaceState(hist.state,"",loc.pathname+loc.search);}catch{return null;}
 return match?.[1]??null;
}
let scannedInvite=readPairFragment(),pairInput=null;
globalThis.addEventListener?.("hashchange",()=>{
 const code=readPairFragment();
 if(!code||state.device||pair)return;
 if(pairInput){pairInput.value=code;scannedInvite=null;}else scannedInvite=code;
});
const roles={hunter:"Recherche d’offres",availability:"Surveillance des annonces",analyst:"Analyse des offres",cv:"Adaptation des CV",mail:"Analyse des mails",skills:"Compétences & certifications",performance:"Analyse des résultats",daily:"Orchestrateur",candidate:"Candidat",connector:"Connecteur",system:"Système",calendar:"Agenda",reply:"Réponses",application:"Dossiers de candidature",interview:"Interview Coach",negotiation:"Négociation",quality:"Contrôle Qualité",antifraud:"Anti-arnaque",reporting:"Reporting",security:"Cybersécurité",watcher:"Guetteur",predictive:"Prédiction",maintenance:"Maintenance",diagnostic:"Diagnostic",documentation:"Documentation"};
const taskLabels={queued:"En attente",running:"En cours",succeeded:"Terminée",failed:"Échec",interrupted:"Interrompue",canceled:"Annulée"};
const scopes={activity:"Activité",career:"Offres & suivi",profile:"Profil",control:"Agents",approvals:"Validation des CV",applications:"Validation locale des dossiers",learning:"Suivi de la formation",interview:"Entraînement aux entretiens",negotiation:"Propositions en lecture seule",watcher:"Guetteur : relire et envoyer",team:"Équipe : démarrer, régler et suspendre les agents",assistant:"Reporting : discuter, appeler, lancer des agents"};
const date=v=>v?new Date(v).toLocaleString("fr-FR",{dateStyle:"medium",timeStyle:"short"}):"—";
function el(tag,props={},...children){const e=document.createElement(tag);for(const [k,v] of Object.entries(props)){if(k==="class")e.className=v;else if(k.startsWith("on")&&typeof v==="function")e.addEventListener(k.slice(2),v);else if(k==="hidden"||k==="disabled"||k==="checked")e[k]=!!v;else if(v!==null&&v!==undefined)e.setAttribute(k,String(v));}for(const c of children.flat(Infinity))if(c!==null&&c!==undefined)e.append(typeof c==="object"?c:document.createTextNode(String(c)));return e;}
const card=(...c)=>el("section",{class:"card"},c),txt=(v,cls="")=>el("p",{class:cls},v),pill=(v,cls="")=>el("span",{class:"pill "+cls},v),actions=(...c)=>el("div",{class:"actions"},c),heading=(v,desc)=>el("div",{},el("h1",{},v),txt(desc,"muted"));
function message(v){$("message").textContent=v;$("message").hidden=false;clearTimeout(messageTimer);messageTimer=setTimeout(()=>$("message").hidden=true,5000);}
function status(online){state.rateLimited=false;state.online=online;if(online)state.lastSync=new Date().toISOString();connection.textContent=online?"Connecté · "+new Date(state.lastSync).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"}):"Hors ligne"+(state.lastSync?" · "+new Date(state.lastSync).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"}):"");
 // Des informations affichées sans le PC sont signalées comme telles, jamais présentées comme à jour.
 const stale=$("stale");if(stale){stale.hidden=online||!state.device;stale.textContent=stale.hidden?"":"Hors ligne : informations du "+date(state.lastSync)+", peut-être obsolètes. Aucune action n’est enregistrée sans le PC."+eraseNote();}}
function limited(){state.online=true;state.rateLimited=true;connection.textContent="Connecté · synchronisation limitée";const stale=$("stale");if(stale){stale.hidden=!state.device;stale.textContent=stale.hidden?"":"Limite de requêtes du PC : informations du "+date(state.lastSync)+", peut-être obsolètes. Réessaie plus tard."+eraseNote();}}
// Le PC répond, mais refuse cet appareil ou cette adresse : ni une coupure, ni une session révoquée.
function refused(){status(false);connection.textContent="Accès refusé par le PC";const stale=$("stale");if(stale&&!stale.hidden)stale.textContent="Le PC refuse l’accès de cet appareil : informations du "+date(state.lastSync)+", peut-être obsolètes. Aucune action n’est enregistrée."+eraseNote();}
function clearPrivate(){state.rateLimited=false;scannedInvite=null;pairInput=null;if($("stale"))$("stale").hidden=true;roomDispose?.();roomDispose=null;state.epoch++;Object.assign(state,{device:null,profileLabel:"",events:[],cursor:null,latest:0,unread:0,hasMore:false,alerts:{unread:0,items:[]},career:null,queue:null,profile:null,dirty:false,push:null,applications:[],application:null,learning:null,interviews:null,interviewSession:null,negotiation:null,proposal:null,approvals:[],draft:null,draftText:"",prepared:null,reporting:null,incidents:null,incident:null,watcher:null,team:null,command:null,timeline:null,lastSync:null});nav.replaceChildren();nav.hidden=true;pair=null;clearTimeout(pairTimer);$("message").hidden=true;talk?.clear();}
async function api(url,method="GET",payload,limit=15000){
 const writing=method!=="GET",epoch=state.epoch;
 const changed=()=>Object.assign(Error("Session modifiée. Reviens à la connexion actuelle."),{status:409});
 if(writing&&state.device&&!state.online&&!talk?.calling())throw away("PC inaccessible (hors ligne). Aucune action envoyée ; attends la synchronisation.");
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),limit);
 try{
  const r=await fetch("/api/v1/"+url,{method,credentials:"same-origin",cache:"no-store",redirect:"error",signal:controller.signal,headers:writing?{"Content-Type":"application/json","X-Jobpilot-Mobile":"1"}:{},...(payload===undefined?{}:{body:JSON.stringify(payload)})});
  if(epoch!==state.epoch)throw changed();
  // Une révocation doit s'appliquer même si un proxy renvoie autre chose que du JSON.
  if(r.status===401&&state.device){
   clearPrivate();status(false);renderPair("Ta session a expiré ou a été révoquée. Associe de nouveau cet appareil.");
   throw Object.assign(Error("Session expirée ou révoquée."),{status:401});
  }
  let v;try{v=await r.json();}catch(e){if(r.ok||controller.signal.aborted)throw e;v={};}
  if(epoch!==state.epoch)throw changed();
  if(r.status===429)limited();
  if(!r.ok)throw Object.assign(Error(v?.error||"Requête non aboutie ("+r.status+")."),{status:r.status});
  status(true);return v;
 }catch(e){
  if(e?.status)throw e;
  if(epoch!==state.epoch)throw changed();
  status(false);
  throw away(writing?"PC inaccessible. Résultat inconnu : le PC a peut-être reçu la demande. Vérifie son état avant de réessayer ; aucune action métier n’est rejouée automatiquement.":"PC inaccessible. Aucune action hors ligne n’est enregistrée.");
 }finally{clearTimeout(timer);}
}
// Coupure du réseau, pas un refus : l'appel en cours s'en sert pour se reprendre seul.
function away(text){return Object.assign(Error(text),{offline:true});}
/** Réponse lue au fil de l'eau. Fermer `signal` arrête le calcul sur le PC. */
async function stream(url,payload,signal){
 let r;try{r=await fetch("/api/v1/"+url,{method:"POST",credentials:"same-origin",cache:"no-store",redirect:"error",signal,headers:{"Content-Type":"application/json","X-Jobpilot-Mobile":"1"},body:JSON.stringify(payload)});}
 catch(e){if(signal?.aborted)throw e;status(false);throw away("PC inaccessible. Vérifie la conversation avant de recommencer.");}
 if(!r.ok||!r.body){const v=await r.json().catch(()=>({}));throw Object.assign(Error(v.error||"Requête non aboutie ("+r.status+")."),{status:r.status});}
 status(true);return r.body;
}
function button(label,fn,cls=""){return el("button",{class:cls,type:"button",onclick:async e=>{const b=e.currentTarget;b.disabled=true;try{await fn();}catch(err){message(err.message);}finally{b.disabled=false;}}},label);}
function field(label,input){return el("label",{class:"field"},label,input);}
function renderPair(note=""){
 nav.hidden=true;connection.textContent="Non associé";const name=el("input",{maxlength:80,autocomplete:"off",placeholder:"Mon téléphone"}),secret=el("input",{maxlength:43,autocomplete:"off",autocapitalize:"none",spellcheck:"false",type:"password",placeholder:"Code temporaire transmis par le PC"});
 pairInput=secret;
 if(scannedInvite){secret.value=scannedInvite;scannedInvite=null;}
 const start=button("Demander l’association",async()=>{if(!name.value.trim())throw Error("Renseigne un nom pour cet appareil.");const r=await api("pair/request","POST",{deviceLabel:name.value,secret:secret.value.trim()});secret.value="";pairInput=null;scannedInvite=null;pair={...r,localDeadline:Date.now()+5*60000};renderWaiting();scheduleClaim();},"primary");
 main.replaceChildren(heading("Ton espace carrière","Associe cet appareil à ton installation JobPilot."),card(el("h2",{},"Connexion sécurisée"),txt("Sur le PC, ouvre Compagnon mobile et crée une invitation. Scanne le QR avec l’appareil photo ou saisis le code temporaire ici."),field("Nom de l’appareil",name),field("Code d’invitation",secret),start,note?txt(note,"warning"):null),card(txt("Le code expire après cinq minutes. Le PC doit confirmer le code de comparaison. Aucune clé IA ni aucun mot de passe de messagerie ne quitte le PC.","muted")));
}
function renderWaiting(){main.replaceChildren(heading("Confirme sur le PC","Vérifie que le même code est affiché sur les deux appareils."),card(el("h2",{},"Code de comparaison"),el("div",{class:"comparison"},pair.comparison),txt("Dans JobPilot sur le PC, saisis ce code pour autoriser l’appareil. L’association se terminera ici automatiquement."),txt("Valide jusqu’au "+date(pair.expiresAt),"muted"),button("Annuler",()=>{pair=null;clearTimeout(pairTimer);renderPair();},"danger")));}
function scheduleClaim(){clearTimeout(pairTimer);pairTimer=setTimeout(async()=>{if(!pair)return;if(Date.now()>=pair.localDeadline){pair=null;return renderPair("Invitation expirée. Demande une nouvelle invitation sur le PC.");}
 const current=pair;try{const r=await api("pair/claim","POST",{requestId:current.requestId,claim:current.claim});if(pair!==current)return;if(r.pending)return scheduleClaim();pair=null;await startSession();message("Téléphone associé à « "+state.profileLabel+" ».");}catch(e){if(pair!==current)return;if(e.status===401){pair=null;renderPair(e.message);}else if(e.status===429||!e.status){scheduleClaim();}else{pair=null;renderPair(e.message);}}},3000);}
function stat(n,label){return el("div",{class:"stat"},el("strong",{},String(n)),el("span",{},label));}
function row(title,sub,extra=null,cls=""){return el("div",{class:"row "+cls},el("div",{},el("strong",{},title),txt(sub,"muted")),extra);}
// Reporting s'ouvre en entier avec son propre droit ; un ancien appareil garde les questions simples.
const may=s=>state.device.scopes.includes(s);
const scopeOf=id=>id==="reporting"?may("assistant")?"assistant":"control":["room","incidents"].includes(id)?"control":id;
function renderNav(){
 nav.hidden=false;const items=[["activity","◈","Accueil"],["career","⌕","Offres"],["team","⬡","Équipe"],["control","◉","Agents"],["room","✉","Chat"],["profile","◉","Profil"],["approvals","✓","CV"],["applications","▣","Dossiers"],["learning","◇","Formation"],["interview","◆","Entretiens"],["negotiation","€","Propositions"],["watcher","◎","Guetteur"],["reporting","▥","Reporting"],["incidents","⚠","Incidents"],["account","⚙","Compte"]];
 const tab=([id,symbol,label],action=()=>{state.more=false;return navigate(id);})=>{const b=button(label,action);b.replaceChildren(el("span",{class:"nav-symbol","aria-hidden":"true"},symbol),label);return b;};
 const entry=item=>{const b=tab(item);if(item[0]===state.view)b.setAttribute("aria-current","page");return b;};
 const allowed=items.filter(([id])=>id==="account"||state.device.scopes.includes(scopeOf(id)));
 const main4=["activity","career",may("team")?"team":"control",may("assistant")?"reporting":"room"],rest=allowed.filter(([id])=>!main4.includes(id));
 const sheet=el("div",{class:"nav-sheet",id:"nav-sheet"},rest.map(entry));sheet.hidden=!state.more;
 const more=tab(["more","⊞","Plus"],()=>{state.more=!state.more;renderNav();});more.setAttribute("aria-expanded",String(!!state.more));more.setAttribute("aria-controls","nav-sheet");
 if(rest.some(([id])=>id===state.view))more.setAttribute("aria-current","page");
 nav.replaceChildren(sheet,...main4.map(id=>allowed.find(x=>x[0]===id)).filter(Boolean).map(entry),more);
}
// Le secret de session est renouvelé une fois par jour ; l'ancien cesse aussitôt de fonctionner.
async function rotateSession(){let last=0;try{last=Number(localStorage.getItem("jobpilot-rotated"))||0;}catch{return;}if(Date.now()-last<86400000)return;await api("session/rotate","POST",{});try{localStorage.setItem("jobpilot-rotated",String(Date.now()));}catch{}}
async function startSession(){const r=await api("session");scannedInvite=null;pairInput=null;await rotateSession();state.device=r.device;state.profileLabel=r.profileLabel;state.view="activity";state.cursor=null;state.events=[];state.epoch++;state.alerts={unread:0,items:[]};renderNav();await refreshActivity(true);render();}
async function refreshActivity(initial=false){
 const epoch=state.epoch;let cursor=state.cursor,feed=state.events.slice(),last;
 for(let page=0;page<4;page++){const q=(cursor===null?"limit=60":"after="+cursor+"&limit=100"),r=await api("events?"+q);if(epoch!==state.epoch)return;
  const seen=new Set(feed.map(e=>e.id));for(const e of r.events)if(!seen.has(e.id))feed.push(e);feed=feed.map(e=>({...e,read:e.sequence<=r.readThrough})).slice(-300);cursor=Math.max(cursor??0,r.cursor);last=r;if(!r.hasMore)break;}
 const a=await api("alerts");if(epoch!==state.epoch)return;
 if(!initial&&a.unread>state.alerts.unread)message("Nouvelle activité JobPilot. Consulte tes alertes.");
 Object.assign(state,{events:feed,cursor,latest:last.latest,unread:last.unread,hasMore:last.hasMore,alerts:a});
}
// D'une alerte ou d'une ligne du journal vers l'écran qui montre l'élément, si cet appareil a le droit de le voir.
const TARGETS=[[/^cv\./,"approvals","Voir les CV"],[/^(application\.dossier|application\.submission|quality)\./,"applications","Voir les dossiers"],[/^interview\.practice\./,"interview","Voir l’entraînement"],[/^(offer|search|application|mail|reply|interview|calendar)\./,"career","Voir le suivi"],[/^negotiation\./,"negotiation","Voir les propositions"],[/^(learning|certification)\./,"learning","Voir la formation"],[/^watcher\./,"watcher","Voir le Guetteur"],[/^incident\./,"incidents","Voir l’incident"],[/^reporting\./,"reporting","Voir Reporting"],[/^(team|search\.browser|task|agent)\./,"team","Voir l’équipe"],[/^(task|queue|agent|emergency)\./,"control","Voir la file"],[/^profile\./,"profile","Voir le profil"]];
function openFrom(x){
 const found=TARGETS.find(([type,view])=>type.test(x.type||"")&&may(scopeOf(view)));
 if(!found)return null;
 if(x.type==="cv.review.requested"&&x.entityKind==="draft")return button("Relire le CV",()=>openDraft(x.entityId));
 if(x.entityKind==="incident"&&x.entityId)return button(found[2],async()=>{await navigate("incidents");state.incident=await api("incidents/"+encodeURIComponent(x.entityId));render();});
 return button(found[2],()=>navigate(found[1]));
}
function activityPage(){
 const a=state.alerts,e=state.events.slice().reverse();
 const hero=el("section",{class:"card hero"},el("div",{class:"hero-orb","aria-hidden":"true"}),el("h1",{},"Ton suivi en direct"),txt(state.profileLabel),el("small",{},"Dernière synchronisation : "+date(state.lastSync)),el("div",{class:"aurora-mobile-summary"},el("div",{},el("strong",{},String(state.unread)),el("span",{},"Événements non lus")),el("div",{},el("strong",{},String(a.unread??0)),el("span",{},"Alertes non lues"))),actions(may("team")?button("L’équipe",()=>navigate("team"),"primary"):may("control")?button("Agents",()=>navigate("control"),"primary"):null,may("assistant")?button("Parler à Reporting",()=>navigate("reporting"),"primary"):null,state.device.scopes.includes("career")?button("Suivi",()=>navigate("career")):null));
 const alertCard=card(el("h2",{},"Alertes disponibles"),a.items.length?a.items.map(x=>row(x.summary,date(x.readyAt),el("div",{},pill(x.mode==="digest"?"Résumé":"Alerte",x.severity),openFrom(x)))):txt("Aucune alerte en attente.","muted"),a.items.length?actions(button("Marquer les alertes comme lues",async()=>{state.alerts=await api("alerts/read","POST",{ids:a.items.map(x=>x.id)});render();},"primary")):null);
 const journal=card(el("h2",{},"Journal des agents"),txt("Les événements sont enregistrés sur le PC. Les heures silencieuses s’appliquent aux alertes, pas au journal.","muted"),e.length?e.map(x=>row(x.summary,(roles[x.actor]||x.actor)+" · "+date(x.occurredAt),openFrom(x)||pill(x.read?"Lu":"Nouveau",x.severity),x.read?"":"event-unread")):txt("Aucune activité enregistrée.","muted"),actions(button("Actualiser",async()=>{await refreshActivity();render();}),button("Marquer le journal comme lu",async()=>{await api("events/read","POST",{through:state.cursor??0});await refreshActivity();render();}),button("Rejouer depuis le début",async()=>{state.events=[];state.cursor=0;await refreshActivity();render();})),state.hasMore?txt("Rattrapage en cours. Actualise pour récupérer la suite.","muted"):null);
 main.replaceChildren(hero,el("div",{class:"summary"},stat(a.unread,"Alertes non lues"),stat(state.unread,"Événements non lus")),alertCard,journal);
}
function careerPage(){
 const c=state.career;if(!c)return main.replaceChildren(heading("Suivi","Actualise pour récupérer les données du PC."),button("Actualiser",()=>navigate("career")));
 const list=(items,renderRow,empty)=>items?.length?items.map(renderRow):txt(empty,"muted");
 main.replaceChildren(heading("Suivi des candidatures","Les données affichées sont les derniers éléments enregistrés sur ton PC."),el("div",{class:"summary"},stat(c.counts.jobs,"Offres"),stat(c.counts.applications,"Candidatures suivies"),stat(c.mails?.length??0,"Mails récents"),stat(c.blocks?.filter(x=>x.kind==="interview").length??0,"Entretiens affichés")),
 card(el("h2",{},"Offres récentes"),list(c.jobs,x=>row(x.title,x.company+" · "+(x.location||"Lieu non précisé")+(x.availability?" · "+x.availability:"")+(x.availabilityCheckedAt?" · Vérifiée "+date(x.availabilityCheckedAt):""),pill(x.status)),"Aucune offre.")),
 card(el("h2",{},"Derniers mails classés"),list(c.mails,x=>row(x.subject||"Message",date(x.received),pill(x.category)),"Aucun mail de recrutement."),txt("Contenu et pièces jointes restent sur le PC.","muted")),
 card(el("h2",{},"CV enregistrés"),list(c.versions,x=>row(x.label,date(x.created)), "Aucun CV adapté enregistré pour ce profil.")),
 card(el("h2",{},"Agenda local"),list(c.blocks,x=>row(x.label,date(x.start)+" – "+date(x.end),pill(x.kind==="interview"?"Entretien":"Occupé")),"Aucun créneau à afficher.")),button("Actualiser",()=>navigate("career")));
}
const levels=["Aucune pratique","Notions","Pratique assistée","Autonome","Avancé","Expert"];
const qualStates=["visée","en cours","obtenue","expirée"];
function editField(label,obj,key,{type="text",max=180,options=null,number=false,nullable=false}={}){
 let input;if(options){input=el("select",{},options.map(([v,l])=>el("option",{value:v},l)));input.value=obj[key]??"";}else{input=el("input",{type,maxlength:type==="text"?max:null,min:number?0:null});input.value=obj[key]??"";}
 input.addEventListener("input",()=>{obj[key]=number?(input.value===""&&nullable?null:Number(input.value)):input.value;state.dirty=true;});return field(label,input);
}
function editCheck(label,obj,key){const x=el("input",{type:"checkbox",checked:obj[key]});x.addEventListener("change",()=>{obj[key]=x.checked;state.dirty=true;});return el("label",{class:"checkbox"},x,label);}
function skillLinks(item,skills){
 const d=el("details",{},el("summary",{},"Compétences associées"));for(const s of skills){const x=el("input",{type:"checkbox",checked:item.skillIds.includes(s.id)});x.addEventListener("change",()=>{item.skillIds=x.checked?[...new Set([...item.skillIds,s.id])]:item.skillIds.filter(id=>id!==s.id);state.dirty=true;});d.append(el("label",{class:"checkbox"},x,s.name||"Compétence sans nom"));}
 if(!skills.length)d.append(txt("Ajoute d’abord des compétences.","muted"));return d;
}
function profilePage(){
 if(!state.profile)return main.replaceChildren(heading("Profil professionnel","Charge ton profil depuis le PC."),button("Charger",()=>navigate("profile")));
 const p=state.profile,c=p.candidate;
 const add=(arr,f)=>button("Ajouter",()=>{arr.push({id:crypto.randomUUID(),...f});state.dirty=true;render();},"primary");
 const remove=(arr,item,isSkill=false)=>button("Retirer",()=>{if(!confirm("Retirer cet élément du brouillon local ?"))return;arr.splice(arr.indexOf(item),1);if(isSkill)for(const x of [...c.experiences,...c.degrees,...c.certifications])x.skillIds=x.skillIds.filter(id=>id!==item.id);state.dirty=true;render();},"danger");
 const skills=card(el("h2",{},"Compétences"),txt("Niveaux déclarés : de 0 à 5. N’ajoute que des compétences réelles.","muted"),c.skills.map(s=>el("div",{class:"profile-row"},editField("Nom",s,"name",{max:100}),editField("Niveau",s,"level",{options:[["","Inconnu"],...levels.map((x,i)=>[String(i),i+" · "+x])],number:true,nullable:true}),remove(c.skills,s,true))),add(c.skills,{name:"",level:null}));
 const ex=card(el("h2",{},"Expériences"),c.experiences.map(x=>el("div",{class:"profile-row"},editField("Intitulé",x,"title",{max:150}),editField("Organisation",x,"organization",{max:150}),editField("Début",x,"start",{type:"date"}),editField("Fin (vide si en cours)",x,"end",{type:"date"}),editField("Description",x,"description",{max:1500}),skillLinks(x,c.skills),remove(c.experiences,x))),add(c.experiences,{title:"",organization:"",start:"",end:"",description:"",skillIds:[]}));
 const qualifications=(title,arr)=>card(el("h2",{},title),arr.map(x=>el("div",{class:"profile-row"},editField("Intitulé",x,"title"),editField("Organisme",x,"organization",{max:150}),editField("Statut",x,"status",{options:qualStates.map(s=>[s,s])}),editField("Date d’obtention (si obtenue)",x,"obtained",{type:"date"}),editField("Expiration (facultative)",x,"expiry",{type:"date"}),skillLinks(x,c.skills),remove(arr,x))),add(arr,{title:"",organization:"",status:"visée",obtained:"",expiry:"",skillIds:[]}));
 const t=c.target;t.coverageGoal??=90;const target=card(el("h2",{},"Critères de recherche"),editField("Métiers / mots-clés",t,"keywords"),editField("Localisation",t,"location",{max:150}),editField("Ancienneté maximale de l’offre (jours)",t,"days",{type:"number",number:true}),editField("Expérience maximale (années)",t,"maxExperience",{type:"number",number:true,nullable:true}),editField("Salaire annuel minimum (€)",t,"minSalary",{type:"number",number:true,nullable:true}),editField("Contrat",t,"contract",{options:[["","Tous"],...["CDI","CDD","Alternance","Stage","Intérim","Freelance"].map(s=>[s,s])]}),editField("Objectif de couverture CV (%)",t,"coverageGoal",{type:"number",number:true}),editCheck("Télétravail",t,"remote"),editCheck("Exclure les critères inconnus",t,"strictUnknown"));
 const saveProfile=async()=>{if(!state.online)throw Error("PC inaccessible : aucun enregistrement hors ligne.");if(!confirm("Enregistrer ces changements sur le PC ?"))return;try{const r=await api("profile","PATCH",{expectedVersion:p.version,candidate:c});state.profile=r;state.dirty=false;render();message("Profil enregistré sur le PC.");}catch(e){if(e.status===409)message("Conflit de version : tes modifications restent à l’écran. Recharge uniquement si tu acceptes de les perdre.");throw e;}};
 main.replaceChildren(heading(p.label,"Profil version "+p.version+" · Les agents lisent ces informations."),card(txt("Enregistre les faits exacts. Un conflit de version n’écrase jamais le profil du PC.","muted"),actions(button("Enregistrer le profil",saveProfile,"primary"),button("Recharger depuis le PC",async()=>{if(state.dirty&&!confirm("Abandonner les modifications non enregistrées ?"))return;state.profile=await api("profile");state.dirty=false;render();}))),skills,ex,qualifications("Diplômes",c.degrees),qualifications("Certifications",c.certifications),target,button("Enregistrer le profil",saveProfile,"primary"));
}
const traceLabels={waiting:"Attend ton accord",refused:"Refusée",suspended:"Suspendue",resumed:"Reprise",deferred:"Reportée",stopping:"Arrêt demandé",uncertain:"Résultat inconnu",declared:"Déclarée par toi"};
function agentsPage(){
 const q=state.queue;if(!q)return main.replaceChildren(heading("Agents","Récupère l’état de la file du PC."),button("Actualiser",()=>navigate("control")));
 main.replaceChildren(heading("Agents locaux","Les agents tournent sur le PC, pas sur ton téléphone."),el("div",{class:"summary"},stat(q.counts.queued||0,"En attente"),stat(q.counts.running||0,"En cours")),
 card(el("h2",{},q.paused?"File suspendue":"File active"),txt("La suspension garde les tâches en attente. La tâche en cours finit son travail local, sans nouvelle sortie réseau.","muted"),actions(button(q.paused?"Reprendre":"Suspendre",async()=>{if(!confirm(q.paused?"Reprendre la file sur le PC ?":"Suspendre les nouvelles exécutions ?"))return;await api("agents/pause","POST",{confirm:true,paused:!q.paused});await navigate("control");},"primary"),button("Actualiser",()=>navigate("control")))),
 card(el("h2",{},"Arrêt d’urgence"),txt("Bloque les envois et les sorties réseau du PC, arrête la tâche en cours et suspend la file. Un message déjà parti ne peut pas être rappelé. La reprise se fait sur le PC.","muted"),actions(button("Tout arrêter",async()=>{if(!confirm("Bloquer tous les envois maintenant ?"))return;const r=await api("emergency","POST",{confirm:true});message(r.notice);await navigate("control");},"danger"))),
 card(el("h2",{},"Lancer un agent local"),txt("Seuls les quatre agents déterministes suivants sont autorisés depuis ce compagnon. La veille externe et les reformulations restent sur le PC.","muted"),actions(...["analyst","mail","skills","performance"].map(role=>button(roles[role],async()=>{if(!confirm("Ajouter cette tâche locale à la file ?"))return;await api("agents/run","POST",{role,confirm:true});await navigate("control");})))),
 ...(q.hardware?[card(el("h2",{},"Puissance du PC"),txt(q.hardware.availableGiB+" Gio disponibles · "+q.hardware.cores+" cœurs · "+q.hardware.selected,"muted"),txt("Le changement remet les agents en mode règles sans OpenAI ni téléchargement.","muted"),actions(...Object.entries(q.hardware.presets).map(([preset,h])=>button(h.label,async()=>{if(!confirm("Appliquer "+h.label+" sur le PC et désactiver les appels IA automatiques ?"))return;await api("agents/hardware","POST",{preset,confirm:true});await navigate("control");}))))]:[]),
 ...(state.command?[card(el("h2",{},"État réel des agents"),txt("Appels payants aujourd’hui : "+state.command.ai.filter(x=>x.paid).reduce((n,x)=>n+x.calls,0)+" · incidents ouverts : "+state.command.openIncidents,"muted"),state.command.agents.filter(a=>a.proof||a.task).map(a=>row(a.label,a.done24h+" réussie(s), "+a.failed24h+" en échec sur 24 h · preuve il y a "+(a.proof?a.proof.ageMinutes+" min":"—"),pill({working:"En travail",queued:"En attente",paused:"En pause",idle:"Au repos"}[a.state]))))]:[]),
 ...(state.command?.running?[card(el("h2",{},"Tâche en cours"),row(roles[state.command.running.role]||state.command.running.role,"Depuis "+date(state.command.running.since),pill(state.command.running.stopRequestedAt?"Arrêt demandé":"En cours")))]:[]),
 ...(state.timeline?.events.length?[card(el("h2",{},"Chronologie"),txt("Lecture seule, à la date de la dernière actualisation. Le détail des étapes est sur le PC.","muted"),state.timeline.events.filter(e=>e.kind!=="step"||e.decision==="refused").slice(-20).reverse().map(e=>row(roles[e.role]||e.role,date(e.at),pill(traceLabels[e.state]||taskLabels[e.state]||e.state))))]:[]),
 card(el("h2",{},"Tâches récentes"),q.tasks.length?q.tasks.map(t=>row(roles[t.role]||t.role,date(t.createdAt)+" · tentative "+t.attempt,pill(taskLabels[t.state]||t.state))):txt("Aucune tâche.","muted")));
}
const deliveryLabels={sending:"En cours",accepted:"Acceptée par le service push (livraison non vérifiée)",retry:"Service occupé : nouvelle tentative prévue",failed:"Envoi refusé",uncertain:"Envoi non confirmé",expired:"Abonnement expiré",canceled:"Désactivé"};
function pushSupported(){return typeof globalThis.Notification!=="undefined"&&"serviceWorker" in navigator&&typeof window.PushManager!=="undefined";}
function base64Key(s){const raw=atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"="));return Uint8Array.from(raw,c=>c.charCodeAt(0));}
async function enablePush(){
 if(!state.push?.available||!pushSupported())throw Error("Push indisponible sur ce navigateur ou ce PC.");
 // Permission must be requested inside the user's direct click handler.
 const allowed=await Notification.requestPermission();if(allowed!=="granted")throw Error("Notifications non autorisées. Le journal reste disponible.");
 const reg=await navigator.serviceWorker.ready,key=base64Key(state.push.publicKey);
 let sub=await reg.pushManager.getSubscription(),created=false;
 if(sub){const existing=sub.options.applicationServerKey;if(!existing||Array.from(new Uint8Array(existing)).join(",")!==Array.from(key).join(",")){if(!confirm("Remplacer l’abonnement push de ce navigateur par celui de ce PC ?"))return;await sub.unsubscribe();sub=null;}}
 if(!sub){sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});created=true;}
 try{state.push=await api("push/subscribe","POST",{confirm:true,subscription:sub.toJSON()});render();message("Notifications push autorisées. Le PC doit rester actif.");}catch(e){if(created)await sub.unsubscribe().catch(()=>{});throw e;}
}
async function disablePush(){
 if(!confirm("Désactiver les notifications push de cet appareil ?"))return;
 state.push=await api("push","DELETE",{confirm:true});
 if("serviceWorker"in navigator){try{const reg=await navigator.serviceWorker.ready,sub=await reg.pushManager.getSubscription();if(sub)await sub.unsubscribe();}catch{}}
 render();message("Push désactivé sur le PC.");
}
function pushPanel(){
 const p=state.push;
 if(!p)return card(el("h2",{},"Notifications push"),txt("État non chargé.","muted"),button("Actualiser",()=>navigate("account")));
 return card(el("h2",{},"Notifications push"),pill(p.subscribed?"Abonné":"Non abonné"),txt(p.available?"Recevoir une alerte générique même lorsque le compagnon est fermé, si le navigateur, le système et le service push le permettent.":"Push non disponible : "+(p.reason||"configuration manquante"),"muted"),
 p.last?txt("Dernier résultat : "+(deliveryLabels[p.last.state]||p.last.state)+" · "+date(p.last.at),"muted"):null,
 p.subscribed?actions(button("Désactiver les notifications",disablePush,"danger")):p.available&&pushSupported()?actions(button("Autoriser les notifications",enablePush,"primary")):txt("Sur iPhone, installe d’abord le compagnon sur l’écran d’accueil. Utilise un navigateur compatible et une origine HTTPS de confiance.","muted"),
 txt("Aucune offre, aucun CV ni message de recruteur dans les alertes. Le journal sur le PC reste la référence.","muted"));
}
async function openDraft(id){state.draft=await api("approvals/"+encodeURIComponent(id));state.draftText=state.draft.text;state.prepared=null;state.view="approvals";render();}
async function refreshApprovals(){state.approvals=(await api("approvals")).drafts;state.draft=null;state.draftText="";state.prepared=null;}
async function prepareDecision(decision){
 if(state.draft.stale)throw Error("Brouillon obsolète. Régénère-le sur le PC.");
 const b={confirm:true,decision,draftDigest:state.draft.digest,...(decision==="approve"?{text:state.draftText}:{})};
 state.prepared=await api("approvals/"+encodeURIComponent(state.draft.id)+"/prepare","POST",b);render();
}
function approvalsPage(){
 const d=state.draft,a=state.prepared;
 if(a&&d){main.replaceChildren(heading("Confirmer la décision",d.company+" · "+d.title),card(el("h2",{},a.decision==="approve"?"Enregistrer une version CV":"Écarter le brouillon"),txt("Vérifie le résultat exact. Aucun mail ne sera envoyé et aucune candidature ne sera déposée."),a.decision==="approve"?el("pre",{class:"cv-review"},a.text):txt("Le brouillon sera écarté ; le CV source reste inchangé."),txt("Autorisation valable jusqu’au "+date(a.expiresAt),"muted"),actions(button("Confirmer définitivement",async()=>{if(!confirm("Confirmer cette décision locale ?"))return;const r=await api("approvals/"+encodeURIComponent(d.id)+"/execute","POST",{confirm:true,approvalId:a.approvalId,decision:a.decision,digest:a.digest,...(a.decision==="approve"?{text:a.text}:{})});await refreshApprovals();render();message(r.state==="saved"?"Version du CV enregistrée sur le PC.":"Brouillon écarté.");},"primary"),button("Retour au brouillon",()=>{state.prepared=null;render();}))));return;}
 if(d){const text=el("textarea",{maxlength:60000,rows:18,"aria-label":"Texte du CV adapté"});text.value=state.draftText;text.addEventListener("input",()=>{state.draftText=text.value;});
  main.replaceChildren(heading(d.title,d.company),card(el("h2",{},"Brouillon de CV"),d.stale?txt("Le profil ou l’offre a changé : régénère le brouillon sur le PC.","warning"):txt("Relis et vérifie les faits avant d'enregistrer une version. Le CV source n’est pas écrasé.","muted"),field("CV à relire et modifier",text),d.aiProposal?actions(button("Charger la proposition IA",()=>{if(!confirm("Remplacer le texte de travail par la proposition IA à vérifier ?"))return;state.draftText=d.aiProposal;render();})):null,d.evidence.length?el("details",{},el("summary",{},"Éléments d’appui"),d.evidence.map(x=>txt(String(x),"muted"))):null,d.advice.length?el("details",{},el("summary",{},"Points à vérifier"),d.advice.map(x=>txt(String(x),"muted"))):null,actions(d.stale?null:button("Préparer la validation",()=>prepareDecision("approve"),"primary"),d.stale?null:button("Écarter",()=>prepareDecision("discard"),"danger"),button("Retour aux brouillons",async()=>{if(!confirm("Quitter sans enregistrer le texte de travail ?"))return;await refreshApprovals();render();}))));return;}
 main.replaceChildren(heading("CV à valider","Consulte les brouillons générés pour le profil associé. Aucun envoi externe."),card(el("h2",{},"Brouillons en attente"),state.approvals.length?state.approvals.map(x=>row(x.title,x.company+" · "+date(x.created),button("Relire",()=>openDraft(x.id),"primary"))):txt("Aucun brouillon à vérifier pour ce profil.","muted"),actions(button("Actualiser",async()=>{await refreshApprovals();render();}))));
}
async function openApplication(id){
 const epoch=state.epoch,d=await api("applications/"+encodeURIComponent(id));
 if(epoch!==state.epoch||!state.device)return;state.application=d;state.view="applications";render();
}
function applicationsPage(){
 const d=state.application;
 if(!d)return main.replaceChildren(heading("Dossiers de candidature","Relis les dossiers de ton profil et valide une révision locale. Aucun envoi externe depuis le téléphone."),card(el("h2",{},"Dossiers"),state.applications.length?state.applications.map(x=>row(x.title,x.company+" · Révision "+x.revision,button("Ouvrir",()=>openApplication(x.id),"primary"))):txt("Aucun dossier pour ce profil.","muted")),button("Actualiser",()=>navigate("applications")));
 const s=d.snapshot,checked=el("input",{type:"checkbox","aria-label":"J’ai vérifié tous les faits"});
 const labels={draft:"À vérifier",approved:"Validé localement",accepted:"Accepté par Outlook",recorded:"Dépôt déclaré",uncertain:"Envoi incertain",sending:"Envoi en cours"};
 main.replaceChildren(...[heading(d.title,d.company),card(el("h2",{},"Révision "+d.revision),pill(labels[d.state]||d.state),d.stale?txt("Le profil ou l’offre a changé : régénère le dossier sur le PC.","warning"):null,txt("Profil : "+s.profile.label),txt("Destinataire proposé : "+(s.recipient||"Non renseigné")+". Aucun envoi ici.","muted")),card(el("h2",{},"CV exact"),el("pre",{class:"cv-review"},s.cv)),card(el("h2",{},"Lettre et objet"),txt(s.subject),el("pre",{class:"cv-review"},s.body)),card(el("h2",{},"Réponses aux formulaires"),[...s.answers,...s.customQuestions].map(q=>row(q.question,(q.answer||"Non renseignée")+(q.required?" (obligatoire)":"") ,pill(q.source||"Saisie")))),d.proof?card(el("h2",{},"État du dépôt"),txt(d.proof.reference)):null,
 d.state==="draft"&&!d.stale?card(el("h2",{},"Valider cette révision"),el("label",{class:"field"},checked," J’ai vérifié l’exactitude du CV, de la lettre et des réponses."),button("Valider le dossier",async()=>{if(!checked.checked)throw Error("Coche la vérification des faits.");if(!confirm("Confirmer cette révision exacte ? Aucun mail ne sera envoyé."))return;const epoch=state.epoch,res=await api("applications/"+encodeURIComponent(d.id)+"/approve","POST",{confirm:true,factsReviewed:true,expectedRevision:d.revision,digest:d.digest});if(epoch!==state.epoch)return;state.application=res;render();message("Dossier validé localement.");},"primary")):null,button("Retour aux dossiers",()=>navigate("applications"))].filter(Boolean));
}
async function openInterview(id){
 const epoch=state.epoch,s=await api("interviews/"+encodeURIComponent(id));
 if(epoch!==state.epoch||state.view!=="interview")return;state.interviewSession=s;render();
}
function interviewPage(){
 const s=state.interviewSession,data=state.interviews||{};
 if(!s){const list=(data.sessions||[]).map(x=>row(x.job?.title||x.family,x.answered+"/"+x.questionCount+" réponses · Quiz "+x.quiz.correct+"/"+x.quiz.answered,button(x.status==="completed"?"Bilan":"Reprendre",()=>openInterview(x.id))));
  main.replaceChildren(heading("Entretiens","Séances du profil associé"),card(txt("Crée tes séances sur le PC. Entraîne-toi ici : réponses et corrections restent sur ton installation.","muted"),button("Actualiser",()=>navigate("interview"))),card(el("h2",{},"Mes entraînements"),list.length?list:txt("Aucune séance enregistrée.","muted")));return;
 }
 const next=s.questions.find(q=>!s.answers.some(a=>a.questionId===q.id)),last=s.answers.at(-1),qLast=last&&s.questions.find(q=>q.id===last.questionId);
 const feedback=last?card(el("h2",{},"Retour sur ta réponse"),txt(qLast.prompt),last.kind==="quiz"?txt((last.correct?"Bonne réponse":"À revoir")+" · "+qLast.options[last.correctIndex]):txt(last.value),last.kind==="quiz"?txt(last.explanation,"muted"):el("div",{},txt("Repères mentionnés : "+(last.covered.join(", ")||"aucun"),"muted"),txt("À relire : "+(last.missing.join(", ")||"aucun repère manquant"),"muted"),txt(last.example),txt(last.note,"muted"))):null;
 let exercise;
 if(next){
  const input=next.kind==="quiz"?el("select",{},el("option",{value:""},"Choisir une réponse"),next.options.map((x,i)=>el("option",{value:i},x))):el("textarea",{maxlength:5000,rows:6,placeholder:"Rédige ta réponse"});
  const save=button("Enregistrer et voir le retour",async()=>{if(!input.value.trim())throw Error("Renseigne ta réponse.");if(!confirm("Enregistrer cette réponse ?"))return;
   const epoch=state.epoch,v=await api("interviews/"+encodeURIComponent(s.id)+"/answer","POST",{expectedRevision:s.revision,questionId:next.id,value:next.kind==="quiz"?Number(input.value):input.value});
   if(epoch===state.epoch&&state.view==="interview"){state.interviewSession=v;render();}},"primary");
  exercise=card(el("h2",{},next.kind==="quiz"?"Quiz":"Mise en situation"),txt(next.prompt),txt(next.why.join(" · "),"muted"),next.kind==="scenario"?el("ul",{},next.rubric.map(x=>el("li",{},x))):null,field("Ta réponse",input),save);
 }else exercise=card(el("h2",{},"Séance terminée"),txt(s.reviewItems+" point(s) à revoir · Révision : "+date(s.reviewAt)),txt("Crée une nouvelle séance de révision sur le PC.","muted"));
 const nodes=[heading("Entretiens",s.job?s.job.title+" · "+s.job.company:s.family),card(el("div",{class:"stats"},stat(s.answered+"/"+s.questionCount,"Réponses"),stat(s.quiz.correct+"/"+s.quiz.answered,"Quiz corrects")),s.stale?txt(s.staleReasons.join(" "),"warning"):null,actions(button("Mes séances",async()=>{state.interviewSession=null;await navigate("interview");}),button("Actualiser",()=>openInterview(s.id)))),feedback,exercise].filter(Boolean);
 main.replaceChildren(...nodes);
}
function learningPage(){
 const r=state.learning||{},p=r.plan;
 const refresh=button("Actualiser",async()=>{const epoch=state.epoch,next=await api("learning");if(epoch===state.epoch&&state.view==="learning"){state.learning=next;render();}});
 if(!p){main.replaceChildren(heading("Formation","Plan de progression du profil associé"),card(txt("Aucun plan enregistré. Calcule et confirme ton plan sur le PC.","muted"),refresh));return;}
 const steps=p.steps.map(s=>{
  const t=r.progress.find(x=>x.id===s.id),n=el("input",{type:"number",min:0,max:100,step:1,value:t?.progress??0});
  const save=button("Enregistrer la progression",async()=>{const epoch=state.epoch,value=Number(n.value);if(n.value===""||!Number.isInteger(value)||value<0||value>100)throw Error("Progression : 0 à 100 %.");
   const next=await api("learning/"+encodeURIComponent(s.id)+"/progress","PATCH",{expectedPlanRevision:r.revision,expectedRevision:t.progressRevision,progress:value});
   if(epoch===state.epoch&&state.view==="learning"){state.learning=next;render();message("Progression enregistrée sur le PC.");}},"primary");
  return card(el("h2",{},s.name),txt(s.kind+" · "+s.price.amount+" € · "+s.duration.hours+" h"),txt("Semaines "+s.startWeek+"–"+s.endWeek+" · "+(t?.status||"À évaluer"),"muted"),txt(s.reasons.join(" "),"muted"),t&&!["Obtenue","Écartée"].includes(t.status)?field("Progression (%)",n):null,t&&!["Obtenue","Écartée"].includes(t.status)?save:null);
 });
 main.replaceChildren(heading("Formation",p.profileLabel+" · plan "+r.revision),card(el("div",{class:"stats"},stat(p.totals.budgetEur+" €","Budget prévu"),stat(p.totals.hours+" h","Temps prévu"),stat(p.steps.length,"Étapes")),r.stale?txt("Plan à recalculer sur le PC : "+r.staleReasons.join(" "),"warning"):null,txt(p.totals.verificationCount+" programme(s) à vérifier sur le PC. Les achats, inscriptions et déclarations d’obtention restent manuels.","muted"),refresh),...(steps.length?steps:[card(txt("Aucune étape chiffrée.","muted"))]));
}
const proposalValue=v=>v==null||v===""?"Non renseigné":typeof v==="boolean"?(v?"Oui":"Non"):String(v);
const proposalMoney=v=>v==null?"Non renseigné":new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR",maximumFractionDigits:2}).format(v);
const proposalScore=c=>c.minScore===null?"Aucun critère applicable":c.exactScore!==null?c.exactScore+" %":c.minScore+"–"+c.maxScore+" %";
async function openProposal(id){const epoch=state.epoch,r=await api("negotiation/"+encodeURIComponent(id));if(epoch!==state.epoch||state.view!=="negotiation")return;state.proposal=r;render();}
function negotiationPage(){
 const o=state.proposal,data=state.negotiation||{};
 if(!o){main.replaceChildren(heading("Propositions","Conditions déclarées par ton profil"),card(txt("Lecture seule. Enregistre ou modifie les propositions et prépare les brouillons sur le PC.","muted"),button("Actualiser",()=>navigate("negotiation"))),card(el("h2",{},"Mes propositions"),data.offers?.length?data.offers.map(x=>row(x.terms.title,x.terms.company+" · "+proposalScore(x.comparison)+(x.terms.deadline?" · Échéance "+x.terms.deadline:"")+(x.deadlinePassed?" (dépassée)":""),button("Ouvrir",()=>openProposal(x.id)))):txt("Aucune proposition enregistrée.","muted")));return;}
 const t=o.terms,c=o.comparison,p=c.compensation;
 const conditions=[["Contrat",t.contract],["Source",t.source],["Statut",t.status],["Lieu",t.location],["Échéance",t.deadline],...(p.regime==="freelance"?[["TJM HT",proposalMoney(p.dayRate)],["CA annuel HT estimé, pas un salaire",proposalMoney(p.turnover)]]:[["Fixe annuel brut",proposalMoney(p.fixedAnnual)],["Total annuel garanti brut",proposalMoney(p.guaranteedAnnual)],["Variable cible",proposalMoney(p.variableTarget)]]),["Heures / semaine",t.hoursWeek],["Télétravail (jours)",t.remoteDays],["Trajet aller (minutes)",t.commuteMinutes],["Travail le week-end",t.weekend],["Avantages",t.benefits],["Notes",t.notes]];
 main.replaceChildren(heading(t.title,t.company+" · Révision "+o.revision),card(txt("Conditions déclaratives. Aucun envoi ni acceptation depuis l’application.","muted"),o.deadlinePassed?txt("Échéance dépassée.","warning"):null,actions(button("Mes propositions",()=>navigate("negotiation")),button("Actualiser",()=>openProposal(o.id)))),card(el("h2",{},"Conditions"),conditions.map(([k,v])=>row(k,proposalValue(v)))),card(el("h2",{},"Compatibilité avec tes critères"),txt(proposalScore(c)),txt("Couverture : "+(c.coverage==null?"—":c.coverage+" %"),"muted"),c.criteria.map(r=>row(r.label,"Souhait : "+proposalValue(r.wanted)+" · Réel : "+proposalValue(r.actual),pill({met:"Respecté",unmet:"Non respecté",unknown:"Inconnu"}[r.state])))),card(el("h2",{},"Brouillons locaux non envoyés"),o.drafts?.length?o.drafts.map(d=>el("div",{},txt(d.subject),d.stale?txt("Brouillon obsolète","warning"):null,el("pre",{class:"cv-review"},d.body),txt(d.note,"muted"))):txt("Aucun brouillon. Prépare-le sur le PC.","muted")));
}
function accountPage(){const d=state.device;main.replaceChildren(heading("Appareil associé",d.label),card(el("h2",{},"Permissions"),d.scopes.map(s=>row(scopes[s]||s,"Accordée depuis le PC")),txt("Expiration : "+date(d.expiresAt),"muted"),txt("Pour modifier les permissions, révoque puis associe de nouveau l’appareil sur le PC.","muted")),pushPanel(),card(el("h2",{},"Confidentialité"),txt("Le compagnon ne conserve aucun CV, mail, profil ou journal dans le stockage applicatif. Les informations affichées sont effacées à la déconnexion, et après quinze minutes sans contact avec le PC, y compris un texte non enregistré. Hors ligne, aucune action n’est rejouée."),txt("Pour installer : utilise le menu du navigateur et l’option d’ajout à l’écran d’accueil lorsqu’elle est proposée. Les builds natifs ne sont pas inclus."),button("Déconnecter et révoquer",async()=>{if(!confirm("Révoquer la session de cet appareil ?"))return;await api("logout","POST",{});clearPrivate();renderPair("Appareil révoqué.");},"danger")));}
function roomPage(){const root=el("div");main.replaceChildren(root);const epoch=state.epoch;roomDispose=mountRoom(root,{api,active:()=>state.epoch===epoch&&state.view==="room"});}
function reportingPage(){
 if(may("assistant"))return speak().page();
 const input=el("input",{maxlength:240,autocomplete:"off",placeholder:"Ex. Candidatures cette semaine"});
 const send=async text=>{if(!text.trim())return;await api("reporting/ask","POST",{message:text});await navigate("reporting");};
 main.replaceChildren(heading("Reporting","Questions et réponses sur les données de ton PC."),card(txt("Pour discuter librement et appeler, révoque puis associe de nouveau ce téléphone en cochant « Reporting » sur le PC.","muted")),...state.reporting.turns.slice(-20).map(t=>card(el("strong",{},t.message),txt(t.answer.text),...t.answer.facts.map(f=>txt(f.type+" — "+f.text,"muted")),t.answer.options.length?actions(...t.answer.options.map(o=>button(o,()=>send(o)))):null,el("small",{},date(t.at)))),card(el("label",{class:"field"},"Ta question",input),actions(button("Envoyer",()=>send(input.value),"primary"),button("Bilan",()=>send("Bilan")))));
}
function incidentsPage(){
 const d=state.incident;
 if(!d)return main.replaceChildren(heading("Incidents","Le plan correctif et la reprise se décident sur le PC."),card(state.incidents.incidents.length?state.incidents.incidents.map(i=>row(i.label,i.title+" · "+i.company,button(i.state==="open"?"Ouvrir":"Relire",async()=>{state.incident=await api("incidents/"+encodeURIComponent(i.id));render();}))):txt("Aucun incident.","muted")));
 const text=el("textarea",{maxlength:1000,rows:3});
 main.replaceChildren(heading(d.label,d.title+" · "+d.company),card(txt(d.minutes,"minutes")),...(d.state==="open"?[card(el("label",{class:"field"},"Ta remarque pour la réunion",text),actions(button("Consigner",async()=>{state.incident=await api("incidents/"+encodeURIComponent(d.id)+"/say","POST",{expectedVersion:d.version,text:text.value});render();},"primary")))]:[]),actions(button("Retour",()=>navigate("incidents"))));
}
function render(){if(!state.device)return;roomDispose?.();roomDispose=null;renderNav();({activity:activityPage,career:careerPage,profile:profilePage,approvals:approvalsPage,applications:applicationsPage,learning:learningPage,interview:interviewPage,negotiation:negotiationPage,control:agentsPage,room:roomPage,reporting:reportingPage,incidents:incidentsPage,watcher:()=>watcherView(state.watcher),team:()=>teamView(state.team),account:accountPage}[state.view]||activityPage)();}
const watcherView=watcherScreen({api,ui:{el,card,txt,pill,actions,heading,row,button,field,date,message},reload:()=>navigate("watcher"),show:(...parts)=>main.replaceChildren(...parts)});
const kit={el,card,txt,pill,actions,heading,row,button,field,date,message},put=(...parts)=>main.replaceChildren(...parts.filter(Boolean));
let teamPage=null,talk=null;
const teamView=data=>(teamPage??=teamScreen({api,ui:kit,reload:()=>refreshTeam(),show:put}))(data);
const speak=()=>talk??=reportingScreen({api,stream,ui:kit,show:put,redraw:()=>{if(state.device&&state.view==="reporting")render();},openView:view=>navigate(view)});
async function readTeam(){const [team,browser,executions]=await Promise.all([api("team"),api("browser"),api("executions")]);return {team,browser,executions};}
/** Relit l'équipe sans revenir en haut, ni couper un choix en cours. */
async function refreshTeam(){const epoch=state.epoch,next=await readTeam();if(epoch!==state.epoch||state.view!=="team")return;state.team=next;const y=window.scrollY;render();window.scrollTo(0,y);}
async function navigate(view){
 if(!state.device||view!=="account"&&!state.device.scopes.includes(scopeOf(view)))return;
 if(state.view==="profile"&&view!=="profile"&&state.dirty&&!confirm("Quitter le profil sans enregistrer ?"))return;
 if(state.view==="profile"&&view!=="profile"){state.profile=null;state.dirty=false;}
 if(state.view==="approvals"&&view!=="approvals"&&state.draft){if(!confirm("Quitter le brouillon sans enregistrer ?"))return;state.draft=null;state.draftText="";state.prepared=null;}
 if(state.view==="applications"&&view!=="applications")state.application=null;
 if(state.view==="learning"&&view!=="learning")state.learning=null;
 if(state.view==="interview"&&view!=="interview"){state.interviews=null;state.interviewSession=null;}
 if(state.view==="negotiation"&&view!=="negotiation"){state.negotiation=null;state.proposal=null;}
 const epoch=state.epoch;
 if(view==="negotiation"){const r=await api("negotiation");if(epoch!==state.epoch||!state.device)return;state.negotiation=r;state.proposal=null;}
 if(view==="interview"){const r=await api("interviews");if(epoch!==state.epoch||!state.device)return;state.interviews=r;}
 if(view==="learning"){const r=await api("learning");if(epoch!==state.epoch||!state.device)return;state.learning=r;}
 if(view==="watcher"){const r=await api("watcher");if(epoch!==state.epoch||!state.device)return;state.watcher=r;}
 if(view==="reporting"){if(may("assistant"))await speak().load();else{const r=await api("reporting");if(epoch!==state.epoch||!state.device)return;state.reporting=r;}if(epoch!==state.epoch||!state.device)return;}
 if(view==="team"){const r=await readTeam();if(epoch!==state.epoch||!state.device)return;state.team=r;}
 if(view==="incidents"){const r=await api("incidents");if(epoch!==state.epoch||!state.device)return;state.incidents=r;state.incident=null;}
 if(view==="activity")await refreshActivity();if(view==="account")state.push=await api("push");if(view==="approvals")await refreshApprovals();if(view==="applications"){const packets=await api("applications");if(epoch!==state.epoch||!state.device)return;state.applications=packets.dossiers;state.application=null;}if(view==="career")state.career=await api("career");if(view==="control"){state.queue=await api("agents");state.command=await api("command").catch(()=>null);state.timeline=await api("command/timeline?limit=60").catch(()=>null);}if(view==="profile"&&!state.profile){state.profile=await api("profile");state.dirty=false;}
 if(epoch!==state.epoch||!state.device)return;state.view=view;render();window.scrollTo(0,0);
}
// Reporting demande un appel : montré une fois, pendant quinze minutes au plus.
const rung=new Set();
async function ring(){
 const x=may("assistant")&&state.alerts.items.find(a=>a.type==="reporting.call.requested"&&!rung.has(a.id)&&Date.now()-Date.parse(a.occurredAt)<15*60000);
 if(!x)return;rung.add(x.id);await speak().prepare();
 talk.ring(x,async a=>{state.alerts=await api("alerts/read","POST",{ids:[a.id]});});
}
// Au-delà, toutes les données privées quittent l'écran et la mémoire, texte non enregistré compris ; la session reste.
const OFFLINE_LIMIT=15*60_000;
const unsaved=()=>state.dirty||!!state.draft||state.view==="reporting"&&!!talk?.busy();
function eraseNote(){return state.lastSync?" Sans contact, tout est effacé de ce téléphone à "+new Date(Date.parse(state.lastSync)+OFFLINE_LIMIT).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"})+", y compris un texte non enregistré.":"";}
/** Applique l'échéance sans attendre une réponse du PC ni le retour au premier plan. */
function expire(){
 const age=state.device&&state.lastSync?Date.now()-Date.parse(state.lastSync):0;
 if(age<OFFLINE_LIMIT&&age>-60_000)return; // une horloge reculée ne prolonge pas l'affichage
 const lost=unsaved();clearPrivate();
 state.notice="Informations effacées de l’écran après quinze minutes sans contact."+(lost?" Ton texte non enregistré a été effacé aussi.":"");
 waitPage();
}
// Le PC compte ses requêtes par minute : insister après une limite ou un refus ne ferait que la prolonger.
const RETRY_AFTER=60_000;
const WAITS={
 429:["Connecté · synchronisation limitée","Le PC limite les demandes","Trop de demandes en peu de temps. Nouvel essai automatique dans une minute."],
 403:["Accès refusé par le PC","Le PC refuse l’accès","Ouvre exactement l’adresse affichée sur le PC, dans Compagnon mobile, ou vérifie les autorisations de cet appareil. La session n’est pas révoquée."],
 offline:["Hors ligne","PC inaccessible","Vérifie que le PC est allumé, que JobPilot est lancé et que le Wi-Fi local ou le VPN privé est connecté."]
};
function waitPage(e){
 const known=WAITS[e?.status],[label,title,help]=known||WAITS.offline;
 if(state.device)clearPrivate(); // ouverture interrompue : pas de session à moitié chargée
 state.waiting=true;state.retryAt=known?Date.now()+RETRY_AFTER:0;nav.hidden=true;connection.textContent=label;
 main.replaceChildren(heading(title,state.notice||help),card(state.notice?txt(help):null,txt("Aucune donnée n’est gardée sur ce téléphone et aucune action n’est mise en attente. La connexion reprend seule dès que le PC l’accepte."),actions(button("Réessayer",resume,"primary"))));
}
let resumeFlight=null;
function resume(){
 if(resumeFlight)return resumeFlight;
 resumeFlight=(async()=>{try{await startSession();}catch(e){if(e.status!==401){waitPage(e);throw e;}renderPair();}state.waiting=false;state.notice="";})().finally(()=>{resumeFlight=null;});
 return resumeFlight;
}
// Après une coupure, l'écran est relu : ce qui a changé sur le PC remplace ce qui était affiché.
async function reread(){
 if(unsaved()){state.prepared=null;render();return message("Connexion rétablie. Ton texte non enregistré est gardé ; le PC refusera un enregistrement sur une version dépassée.");}
 state.profile=null;await navigate(state.view);message("Connexion rétablie, informations relues sur le PC.");
}
async function poll(){
 expire();
 if(polling||document.hidden||!state.device&&Date.now()<state.retryAt)return;
 polling=true;const epoch=state.epoch;
 try{
  if(!state.device){if(state.waiting)await resume();return;}
  const cut=!state.online||state.rateLimited;await api("session");if(epoch!==state.epoch)return;
  if(cut)return await reread();
  await refreshActivity();if(epoch!==state.epoch)return;
  if(state.view==="activity")render();
  if(state.view==="team"&&document.activeElement?.tagName!=="SELECT")await refreshTeam();
  await ring();
 }catch(e){
  // HTTP 5xx/rejets de lecture et coupures réseau rendent tous la vue obsolète ; l'échéance est vue au prochain passage.
  if(!state.device||epoch!==state.epoch||e.status===429)return;
  if(e.status===403)refused();else status(false);
 }finally{polling=false;}
}
if("serviceWorker"in navigator)navigator.serviceWorker.register("/sw.js").catch(()=>{});
resume().catch(()=>{});
setInterval(poll,5000);document.addEventListener("visibilitychange",()=>{if(!document.hidden)poll();});
// Thème clair/sombre mémorisé sur l'appareil, sans donnée personnelle.
const themeButton=$("theme");
const storedTheme=()=>{try{return localStorage.getItem("jobpilot-theme");}catch{return null;}};
document.body?.classList.toggle("dark",storedTheme()==="dark");
themeButton.addEventListener("click",()=>{const dark=document.body.classList.toggle("dark");try{localStorage.setItem("jobpilot-theme",dark?"dark":"light");}catch{}});
