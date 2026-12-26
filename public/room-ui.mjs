// Shared desktop and companion UI; all server content enters the DOM as text.
const node=(tag,cls="",value="")=>{const e=document.createElement(tag);if(cls)e.className=cls;if(value!=="")e.textContent=value;return e;};
const labels={working:"En travail",queued:"En attente",paused:"En pause (file)",idle:"Au repos"};
const colors=["violet","cyan","amber","rose","green"];
const names={analyses:"CV analysés",prepared:"CV préparés",submissions:"Références transmises / déclarées",handoffs:"Échanges internes"};
const localDate=t=>new Date(t).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit",second:"2-digit"});
function avatar(role,index){
 const a=node("div","jr-avatar "+colors[index%colors.length]);a.dataset.role=role;a.setAttribute("aria-hidden","true");
 a.append(node("span","jr-hair"),node("span","jr-face"),node("span","jr-eye jr-eye-a"),node("span","jr-eye jr-eye-b"),node("span","jr-mouth"),node("span","jr-shirt"),node("span","jr-headset"));
 return a;
}
const reportLabels={offers:"Offres enregistrées",analyzedOffers:"Offres analysées",analyses:"CV analysés",prepared:"CV préparés",preparedApplications:"Références préparées",approvedApplications:"Références approuvées",attemptedApplications:"Tentatives",accepted:"Acceptations fournisseur",declared:"Déclarations candidat",submissions:"Références transmises ou déclarées",uncertainApplications:"Envois incertains",interviews:"Entretiens potentiels",potentialOffers:"Propositions potentielles",recordedProposals:"Propositions déclarées (non vérifiées)",potentialRejections:"Refus potentiels",mails:"Contacts potentiels",completedRuns:"Cycles terminés",failedRuns:"Cycles en échec",queuedTasks:"Tâches mises en file",completedTasks:"Tâches terminées",failedTasks:"Tâches en échec",resolvedCvReviews:'Décisions CV enregistrées (sans verdict)',interruptedRuns:'Cycles interrompus',startedTasks:'Tâches prises en charge',interruptedTasks:'Tâches interrompues',canceledTasks:'Tâches annulées',deferredTasks:'Tâches reportées'};
// Web/companion validation uses the same bounded contract as the native client.
export function validateWebReport(report, expected){
 const invalid=()=>{throw Error("Rapport invalide ou hors périmètre.");};
 const count=n=>Number.isSafeInteger(n)&&n>=0;
 const iso=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
 if(!report||report.schemaVersion!==1||!expected||["from","to","actor","category"].some(k=>report[k]!==expected[k])||typeof report.timezone!=="string"||!report.timezone||report.timezone.length>100||!iso(report.asOf)||report.lastEventAt!==null&&(!iso(report.lastEventAt)||report.lastEventAt>report.asOf)||!count(report.omittedEvents)||!count(report.unclassifiedEvents))invalid();
 const metrics={};
 for(const key of Object.keys(reportLabels)){
  const m=report.metrics?.[key];
  if(!m||!count(m.count)||!Array.isArray(m.evidence)||m.evidence.length>10||m.evidence.length>m.count||m.evidenceTruncated!==(m.count>m.evidence.length))invalid();
  const evidence=m.evidence.map(e=>{if(!e||typeof e.eventId!=="string"||!/^[A-Za-z0-9._:-]{1,100}$/.test(e.eventId)||!iso(e.at)||e.at>report.asOf)invalid();return {eventId:e.eventId,at:e.at};});
  if(new Set(evidence.map(e=>e.eventId)).size!==evidence.length)invalid();
  metrics[key]={count:m.count,evidence,evidenceTruncated:m.evidenceTruncated};
 }
 return {from:report.from,to:report.to,actor:report.actor,category:report.category,timezone:report.timezone,asOf:report.asOf,lastEventAt:report.lastEventAt,omittedEvents:report.omittedEvents,unclassifiedEvents:report.unclassifiedEvents,metrics};
}
// Export only the validated presentation contract; no source payload or session data.
export function reportCsv(report){
 const cell=value=>{let s=String(value??"");if(/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
 const header=["Indicateur","Nombre","Début","Fin","Fuseau","Agent","Métier","Calcul UTC","Dernière preuve UTC","Événements invalides exclus","Non rattachables exclus","Preuves (échantillon)","Échantillon tronqué","Limites"];
 const limits="Acceptation fournisseur ≠ livraison ; signaux et propositions déclarées non confirmés ; verdicts historiques indisponibles ; métier du catalogue actuel ; compteurs distincts par référence non additionnables.";
 const rows=[header,...Object.entries(reportLabels).map(([key,label])=>{const m=report.metrics[key];return [label,m.count,report.from,report.to,report.timezone,report.actor??"Tous",report.category??"Tous",report.asOf,report.lastEventAt??"",report.omittedEvents,report.unclassifiedEvents,m.evidence.map(e=>e.at+" "+e.eventId).join(" | "),m.evidenceTruncated?"Oui":"Non",limits];})];
 return "\uFEFF"+rows.map(row=>row.map(cell).join(";")).join("\r\n")+"\r\n";
}
export function mountRoom(root,{api,notify=()=>{},active=()=>true}){
 let data=null,working=false,disposed=false,speaking="",listening="",recognizer=null,cameraStream=null,selected="reporting",voiceUtterance=null,lastRoster="",lastFeed="",lastMeeting="",lastMeetingId=null,lastGoals="",lastCommands="",initialized=false,reportEpoch=0;
 root.className="jr-room";
 const header=node("header","jr-header"),heading=node("div"),status=node("span","jr-live","Connexion au PC…");
 heading.append(node("div","jr-eyebrow","JOBPILOT / ESPACE COLLABORATIF"),node("h1","","Salle des agents"),node("p","","Observe les événements, les transmissions et les réunions de ton équipe locale."));
 header.append(heading,status);
 const overview=node("section","jr-overview");overview.setAttribute("aria-label","État de l’équipe");const goals=node("div","jr-goals"),goalForm=node("form","jr-goal-form");
 const goalInputs={};for(const [k,l] of Object.entries(names)){const f=node("label","jr-field",l),input=node("input");input.type="number";input.min="0";input.max=k==="handoffs"?"200":"100";input.required=true;f.append(input);goalInputs[k]=input;goalForm.append(f);}
 const save=node("button","jr-button","Enregistrer les objectifs");save.type="submit";goalForm.append(save);
 const left=node("section","jr-panel"),roster=node("div","jr-roster"),leftTitle=node("h2","","Équipe en direct");
 const select=node("select","jr-select");select.setAttribute("aria-label","Agent à contacter");
 const all=node("button","jr-button","Convoquer toute l’équipe"),one=node("button","jr-button jr-secondary","Convoquer cet agent"),meetingBox=node("div","jr-meeting"),goalDetails=node("details","jr-settings");goalDetails.append(node("summary","","Configurer les objectifs quotidiens"),goalForm);
 const video=node("video","jr-self-video");video.autoplay=true;video.muted=true;video.playsInline=true;video.setAttribute("aria-label","Aperçu caméra local");
 const meetingControls=node("div","jr-meeting-controls");meetingControls.append(one,all);left.append(leftTitle,roster,select,meetingControls,meetingBox);
 const chat=node("section","jr-panel jr-chat"),feed=node("div","jr-feed"),notice=node("div","jr-note","Les échanges internes sont des transmissions d’événements vérifiés, pas des conversations inventées."),messageStatus=node("div","jr-feedback");messageStatus.setAttribute("role","status");
 const commandList=node("div","jr-commands"),form=node("form","jr-composer"),input=node("input");input.maxLength=240;input.placeholder="Ex. rapport";input.setAttribute("aria-label","Message à l’agent");const send=node("button","jr-button","Envoyer");send.type="submit";form.append(input,send);
 const feedLabel=node("h2","","Messagerie d’équipe");feed.setAttribute("role","log");feed.setAttribute("aria-live","polite");feed.setAttribute("aria-label","Messages récents");
 chat.append(feedLabel,notice,feed,commandList,form,messageStatus);
 const reportBox=node("details","jr-settings"),reportForm=node("form","jr-goal-form"),reportResult=node("div","jr-note");
 reportBox.hidden=true;reportResult.setAttribute("role","status");
 const reportFrom=node("input"),reportTo=node("input"),reportActor=node("select","jr-select"),reportCategory=node("select","jr-select");
 reportFrom.type=reportTo.type="date";reportFrom.required=reportTo.required=true;
 for(const [label,control] of [["Du",reportFrom],["Au",reportTo],["Agent",reportActor],["Métier",reportCategory]]){const field=node("label","jr-field",label);field.append(control);reportForm.append(field);}
 const reportSubmit=node("button","jr-button","Générer le rapport");reportSubmit.type="submit";reportForm.append(reportSubmit);reportBox.append(node("summary","","Rapport d’activité filtré"),reportForm,reportResult);

 function clearReport(){reportEpoch++;reportResult.replaceChildren();}
 function renderReport(report){
  reportResult.replaceChildren(node("p","","Rapport du "+report.from+" au "+report.to+" · "+report.timezone+" · calculé "+report.asOf));
  reportResult.append(node("p","","Agent : "+(report.actor?displayName(report.actor):"Tous")+" · Métier : "+(report.category||"Tous")));
  if(report.lastEventAt)reportResult.append(node("p","","Dernière preuve : "+report.lastEventAt));else reportResult.append(node("p","","Aucun événement exploitable dans ce périmètre."));
  if(report.category)reportResult.append(node("p","","Métier du catalogue actuel. "+report.unclassifiedEvents+" événement(s) non rattachable(s) exclu(s)."));
  if(report.omittedEvents)reportResult.append(node("p","",report.omittedEvents+" événement(s) invalide(s) exclu(s)."));
  const grid=node("div","jr-goals");
  for(const [key,label] of Object.entries(reportLabels)){
   const metric=report.metrics[key];if(!metric)continue;
   const card=node("article","jr-metric");card.append(node("span","",label),node("strong","",String(metric.count)));
   if(metric.evidence.length){const details=node("details");details.style.overflowWrap="anywhere";details.append(node("summary","","Preuves journal ("+metric.evidence.length+(metric.evidenceTruncated?" · échantillon":"")+")"));for(const e of metric.evidence)details.append(node("p","",e.at+" · "+e.eventId));card.append(details);}
   grid.append(card);
  }
  const exportButton=node("button","jr-button jr-secondary","Exporter le rapport CSV");
  exportButton.type="button";const epoch=reportEpoch;
  exportButton.onclick=()=>{if(!alive()||document.hidden||epoch!==reportEpoch||!exportButton.isConnected)return;
   let url;try{url=URL.createObjectURL(new Blob([reportCsv(report)],{type:"text/csv;charset=utf-8"}));const a=node("a");a.href=url;a.download="jobpilot-rapport-"+report.from+"-"+report.to+".csv";document.body.append(a);try{a.click();}finally{a.remove();}setTimeout(()=>URL.revokeObjectURL(url),1000);}catch{if(url)URL.revokeObjectURL(url);messageStatus.textContent="Export indisponible sur cet appareil.";}
  };
  reportResult.append(grid,exportButton,node("p","","Les acceptations ne prouvent pas la livraison. Les propositions, entretiens et refus détectés restent potentiels. Verdicts de compatibilité et résultats confirmés non disponibles."));
 }
 const observationsBox=node("section","jr-note");observationsBox.hidden=true;
 function renderObservations(d){
  observationsBox.replaceChildren();observationsBox.hidden=true;
  const o=d.observations;if(document.hidden||!o||o.day!==d.day||!Array.isArray(o.items)||!o.items.length)return;
  const valid=o.items.filter(x=>x&&Number.isSafeInteger(x.count)&&x.count>0&&typeof x.label==="string"&&x.label.length<=180).slice(0,9);
  if(!valid.length)return;
  observationsBox.hidden=false;observationsBox.append(node("strong","","Points à vérifier aujourd’hui"),...valid.map(x=>node("p","",x.count+" · "+x.label)),node("p","","Constats du journal, pas un état de résolution. Calcul UTC : "+o.asOf));
 }
 const split=node("div","jr-grid");split.append(left,chat);root.replaceChildren(header,overview,goals,goalDetails,observationsBox,reportBox,split);
 const alive=()=>!disposed&&root.isConnected&&active();
 const displayName=r=>r==="candidate"?"Vous":data?.agents.find(a=>a.role===r)?.label||r;
 function showError(e){if(alive())messageStatus.textContent=e.message||String(e);}
 function setSpeaking(r){speaking=r;if(alive()){renderRoster(true);renderMeeting();}}
 function setListening(r){listening=r;if(alive()){renderRoster(true);renderMeeting();}}
 function speak(m){
  if(recognizer)return showError(Error("Termine la dictée avant la lecture."));
  if(!globalThis.speechSynthesis||!globalThis.SpeechSynthesisUtterance)return showError(Error("Synthèse vocale locale indisponible sur cet appareil."));
  const voices=speechSynthesis.getVoices().filter(v=>v.localService&&v.lang.toLowerCase().startsWith("fr"));
  if(!voices.length)return showError(Error("Aucune voix française locale installée. Le texte reste disponible."));
  speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(m.text);u.voice=voices[(data.agents.findIndex(a=>a.role===m.sender)+voices.length)%voices.length];u.lang=u.voice.lang;voiceUtterance=u;u.onstart=()=>{if(voiceUtterance===u)setSpeaking(m.sender);};u.onend=u.onerror=()=>{if(voiceUtterance===u){voiceUtterance=null;setSpeaking("");}};speechSynthesis.speak(u);
 }
 function renderRoster(force=false){
  const key=JSON.stringify([data.agents,data.meeting?.participants,selected,speaking,listening]);if(!force&&key===lastRoster)return;lastRoster=key;
  roster.replaceChildren(...data.agents.map((a,i)=>{
   const tile=node("button","jr-agent"+(a.role===selected?" jr-selected":"")+(a.role===speaking?" jr-speaking":"")+(a.role===listening?" jr-listening":""));tile.type="button";tile.dataset.state=a.state;tile.setAttribute("aria-pressed",String(a.role===selected));tile.title=a.last?.text||"Aucune activité enregistrée";
   const art=avatar(a.role,i);tile.append(art,node("strong","",a.label),node("span","jr-agent-state "+a.state,a.role===speaking?"Parle":a.role===listening?"Écoute (dictée)":labels[a.state]||a.state));
   if(a.last?.text)tile.append(node("span","jr-last-event",a.last.text));
   if(data.meeting?.participants.includes(a.role))tile.append(node("span","jr-in-meeting","En réunion"));
   tile.addEventListener("click",()=>choose(a.role));return tile;
  }));
 }
 function choose(role){selected=role;select.value=role;renderRoster(true);renderCommands();input.focus();}
 function renderCommands(){const commands=data?.commands[selected]||[],key=selected+JSON.stringify(commands);if(key===lastCommands)return;lastCommands=key;commandList.replaceChildren(...commands.slice(0,9).map(c=>{const b=node("button","jr-chip",c);b.type="button";b.onclick=()=>{input.value=c;input.focus();};return b;}));input.placeholder="Message à "+displayName(selected);}
 function renderMeeting(){
  const m=data.meeting,key=JSON.stringify([m,speaking,listening,!!cameraStream]);if(key===lastMeeting)return;lastMeeting=key;
  meetingBox.replaceChildren();
  if(!m){if(lastMeetingId)stopMedia();lastMeetingId=null;meetingBox.append(node("p","jr-note","Aucune réunion active. Convoque un agent ou toute l’équipe."));return;}
  lastMeetingId=m.id;meetingBox.append(node("h3","","Réunion avec Reporting"),node("p","jr-note","Participants : "+m.participants.map(displayName).join(", ")));const stage=node("div","jr-stage");
  for(const role of m.participants){const a=data.agents.find(x=>x.role===role);const tile=node("div","jr-stage-tile"+(role===speaking?" jr-speaking":"")+(role===listening?" jr-listening":""));tile.append(avatar(role,data.agents.indexOf(a)),node("strong","",displayName(role)));stage.append(tile);}meetingBox.append(stage);
  const close=node("button","jr-button jr-danger","Clôturer la réunion");close.type="button";close.onclick=()=>{stopMedia();renderRoster(true);renderMeeting();mutate("close",{id:m.id});};const media=node("div","jr-meeting-controls"),mic=node("button","jr-button jr-secondary",recognizer?"Arrêter la dictée":"Parler (dictée locale)"),cam=node("button","jr-button jr-secondary",cameraStream?"Couper ma caméra":"Activer ma caméra (aperçu local)");mic.type=cam.type="button";mic.onclick=()=>dictate();cam.onclick=()=>toggleCamera();media.append(mic,cam);meetingBox.append(media);if(cameraStream)meetingBox.append(video);
  meetingBox.append(close,node("p","jr-note","Avatars et voix locales si disponibles. La caméra reste un aperçu sur cet appareil, sans analyse ni transmission. Vérifie la dictée avant envoi."));
 }
 function stopMedia(){
  const r=recognizer;recognizer=null;listening="";if(r)try{r.abort();}catch{}
  if(cameraStream){for(const t of cameraStream.getTracks())t.stop();cameraStream=null;video.srcObject=null;}
  if(voiceUtterance&&globalThis.speechSynthesis){voiceUtterance=null;speaking="";speechSynthesis.cancel();}
 }
 async function toggleCamera(){
  if(cameraStream){for(const t of cameraStream.getTracks())t.stop();cameraStream=null;video.srcObject=null;renderMeeting();return;}
  if(!data?.meeting||!navigator.mediaDevices?.getUserMedia)return showError(Error("Caméra locale indisponible."));
  if(cameraOpening)return;cameraOpening=true;const id=data.meeting.id;
  try{const stream=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:320},height:{ideal:240}},audio:false});
   if(!alive()||document.hidden||data.meeting?.id!==id){for(const t of stream.getTracks())t.stop();return;}cameraStream=stream;video.srcObject=stream;renderMeeting();
  }catch{showError(Error("Caméra non autorisée ou indisponible."));}finally{cameraOpening=false;}
 }
 let cameraOpening=false,dictationOpening=false;
 async function dictate(){
  if(recognizer){try{recognizer.stop();}catch{}return;}
  if(dictationOpening||!data?.meeting||!data.meeting.participants.includes(selected))return showError(Error("Sélectionne un participant à la réunion."));
  const C=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition;
  if(!C||typeof C.available!=="function")return showError(Error("Dictée locale non disponible : utilise la messagerie."));
  dictationOpening=true;const id=data.meeting.id,role=selected;
  try{
   const r=new C();if(!("processLocally" in r))throw Error("Dictée locale non garantie.");
   r.processLocally=true;r.lang="fr-FR";r.interimResults=false;r.continuous=false;
   const available=await C.available({langs:["fr-FR"],processLocally:true});
   if(available!=="available")throw Error("Le modèle français local n'est pas installé. Aucun téléchargement ni service distant automatique.");
   if(!alive()||document.hidden||data.meeting?.id!==id)return;
   if(voiceUtterance&&globalThis.speechSynthesis){voiceUtterance=null;speechSynthesis.cancel();setSpeaking("");}
   recognizer=r;setListening(role);
   r.onresult=e=>{if(alive()&&recognizer===r&&data.meeting?.id===id){choose(role);const spoken=String(e.results[0][0].transcript||"");if(spoken.length>240){messageStatus.textContent="Dictée trop longue : formule une demande courte.";return;}input.value=spoken;messageStatus.textContent="Dictée locale : vérifie le texte puis envoie-le.";}};
   r.onend=()=>{if(recognizer===r){recognizer=null;setListening("");}};
   r.onerror=()=>{if(recognizer===r){recognizer=null;setListening("");showError(Error("Dictée locale impossible. Aucun basculement distant."));}};
   r.start();
  }catch(e){recognizer=null;setListening("");showError(e);}finally{dictationOpening=false;}
 }
 function renderFeed(){
  const key=JSON.stringify(data.messages);if(key===lastFeed)return;lastFeed=key;const atBottom=feed.scrollHeight-feed.scrollTop-feed.clientHeight<70;
  const items=data.messages.map(m=>{
   const line=node("article","jr-message "+(m.sender==="candidate"?"mine":"")+(m.kind==="handoff"?" handoff":""));
   const top=node("div","jr-message-meta");top.append(node("strong","",displayName(m.sender)+(m.recipient!=="candidate"?" → "+displayName(m.recipient):"")),node("time","",localDate(m.occurred_at)));
   line.append(top,node("p","",m.text));if(m.kind==="handoff")line.append(node("small","",m.received_at?"Reçue à "+localDate(m.received_at)+" · aucune exécution déclenchée":"Transmission déposée · en attente de lecture"));
   if(m.meeting_id)line.append(node("small","","Réunion"));
   if(m.kind==="answer"){const b=node("button","jr-chip","Écouter");b.type="button";b.onclick=()=>speak(m);line.append(b);}
   return line;
  });feed.replaceChildren(...(items.length?items:[node("p","jr-note","Aucun échange pour le moment. Les nouvelles activités apparaîtront ici.")]));if(atBottom||!initialized)feed.scrollTop=feed.scrollHeight;
 }
 function renderGoals(){const key=JSON.stringify([data.goals,data.progress]);if(key===lastGoals)return;lastGoals=key;
  goals.replaceChildren(...Object.entries(names).map(([k,l])=>{const c=node("article","jr-metric"),current=data.progress[k]||0,target=data.goals[k],p=node("progress");p.max=Math.max(target,1);p.value=Math.min(current,p.max);c.append(node("span","",l),node("strong","",current+" / "+target),p);return c;}));
  if(!initialized||!goalForm.contains(document.activeElement)&&!goalForm.dataset.dirty)for(const k of Object.keys(goalInputs))goalInputs[k].value=String(data.goals[k]);
 }
 function render(d){data=d;renderObservations(d);const counts=Object.entries(labels).map(([key,label])=>{const item=node("div","jr-overview-item "+key);item.append(node("strong","",String(d.agents.filter(a=>a.state===key).length)),node("span","",label));return item;});overview.replaceChildren(...counts);if(!initialized){select.replaceChildren(...d.agents.map(a=>{const o=node("option","",a.label);o.value=a.role;return o;}));select.value=selected;}
  reportBox.hidden=!d.reportOptions;if(reportBox.hidden)clearReport();
  if(d.reportOptions){reportFrom.max=reportTo.max=d.day;if(!reportFrom.value)reportFrom.value=d.day;if(!reportTo.value)reportTo.value=d.day;
   if(!reportActor.options.length){const option=(label,value)=>{const o=node("option","",label);o.value=value;return o;};reportActor.replaceChildren(option("Tous",""),...d.reportOptions.actors.map(x=>option(displayName(x),x)));reportCategory.replaceChildren(option("Tous",""),...d.reportOptions.categories.map(x=>option(x,x)));}}
  status.textContent=(d.paused?"File suspendue":"Connecté · "+localDate(new Date()))+" · "+d.timezone+(d.distributed?.leased?" · "+d.distributed.leased+" worker(s) attribué(s)":"");status.classList.add("connected");renderRoster();renderMeeting();renderFeed();renderGoals();renderCommands();initialized=true;
 }
 async function refresh(){if(working||!alive()||document.hidden)return;working=true;try{const d=await api("room");if(alive())render(d);}catch(e){if(alive()){status.textContent="PC inaccessible · données non actualisées";status.classList.remove("connected");observationsBox.hidden=true;observationsBox.replaceChildren();clearReport();showError(e);}}finally{working=false;}}
 async function mutate(op,payload){if(!alive())return;if(working){messageStatus.textContent="Actualisation en cours, réessaie dans un instant.";return;}working=true;const filtered=op==="ask"&&Boolean(payload.filters),epoch=reportEpoch;if(filtered)reportResult.replaceChildren(node("p","","Calcul du rapport…"));try{const r=await api("room/"+op,"POST",payload);if(!alive())return;
  if(op==="ask"&&!r.accepted){if(filtered&&epoch===reportEpoch)clearReport();messageStatus.textContent=r.message+" (0 appel IA)";return;}if(op==="ask"){if(filtered){if(epoch===reportEpoch&&!document.hidden)renderReport(validateWebReport(r.report,payload.filters));}else input.value="";}if(op==="goals"){delete goalForm.dataset.dirty;lastGoals="";}messageStatus.textContent=op==="ask"?"Réponse enregistrée · 0 appel IA":op==="goals"?"Objectifs enregistrés.":"Réunion mise à jour.";const d=await api("room");if(alive())render(d);
 }catch(e){if(filtered&&alive()){clearReport();if(!document.hidden)reportResult.replaceChildren(node("p","","Rapport non disponible. Réessaie après actualisation."));}else if(alive())clearReport();showError(e);}finally{working=false;}}
 select.onchange=()=>choose(select.value);goalForm.addEventListener("input",()=>goalForm.dataset.dirty="true");goalForm.onsubmit=e=>{e.preventDefault();mutate("goals",Object.fromEntries(Object.entries(goalInputs).map(([k,v])=>[k,v.valueAsNumber])));};
 one.onclick=()=>mutate("convene",{roles:[selected]});all.onclick=()=>{if(data)mutate("convene",{roles:data.agents.map(a=>a.role)});};
 form.onsubmit=e=>{e.preventDefault();if(!input.value.trim())return;const payload={role:selected,message:input.value};if(data?.meeting?.participants.includes(selected))payload.meetingId=data.meeting.id;mutate("ask",payload);};
 reportForm.onsubmit=e=>{e.preventDefault();const filters={from:reportFrom.value,to:reportTo.value,actor:reportActor.value||null,category:reportCategory.value||null};const payload={role:"reporting",message:"rapport",filters};if(data?.meeting)payload.meetingId=data.meeting.id;mutate("ask",payload);};
 const timer=setInterval(()=>{if(!alive()){dispose();return;}refresh();},2500);
 function hidden(){if(document.hidden){observationsBox.hidden=true;observationsBox.replaceChildren();clearReport();stopMedia();if(alive()&&data){renderRoster(true);renderMeeting();}}}
 document.addEventListener("visibilitychange",hidden);
 function dispose(){observationsBox.hidden=true;observationsBox.replaceChildren();clearReport();disposed=true;clearInterval(timer);document.removeEventListener("visibilitychange",hidden);stopMedia();}
 refresh();return dispose;
}
