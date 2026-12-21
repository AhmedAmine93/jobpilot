const LEVELS=["Aucune pratique","Notions","Pratique assistée","Autonome","Avancé","Expert"];
const QUALS=["visée","en cours","obtenue","expirée"];
const GROUPS=[["skills","Compétences"],["experiences","Expériences"],["degrees","Diplômes"],["certifications","Certifications"]];
const emptyCandidate=()=>({skills:[],experiences:[],degrees:[],certifications:[],target:{keywords:"",location:"",days:14,maxExperience:null,minSalary:null,contract:"",remote:false,strictUnknown:false}});
export function foundationPages({state,esc,action,pageHead,panel,notice,empty,options}){
 const field=(label,content)=>'<label class="field"><span>'+esc(label)+'</span>'+content+'</label>';
 const input=(key,val,type="text",extra="")=>'<input data-field="'+key+'" type="'+type+'" value="'+esc(val??"")+'" '+extra+'>';
 const select=(key,values,selected)=>'<select data-field="'+key+'">'+values.map(([value,label])=>'<option value="'+esc(value)+'" '+(String(value)===String(selected??"")?"selected":"")+'>'+esc(label)+'</option>').join("")+'</select>';
 const links=(row,skills)=>'<div class="field"><span>Compétences associées</span><div class="profile-skill-links">'+(skills.length?skills.map(s=>'<label class="check"><input type="checkbox" data-link="'+esc(s.id)+'" '+(row.skillIds?.includes(s.id)?"checked":"")+'> '+esc(s.name||"Compétence sans nom")+'</label>').join(""):'<p class="hint">Ajoute d’abord une compétence.</p>')+'</div></div>';
 function rowHTML(group,row,c){
  const remove=action("Retirer","candidate-remove","small-btn danger",'data-group="'+group+'" data-id="'+esc(row.id)+'"');
  const content=group==="skills"?'<div class="split">'+field("Compétence",input("name",row.name,"text","maxlength=100"))+field("Niveau",select("level",[["","Non renseigné"],...LEVELS.map((n,i)=>[i,i+" — "+n])],row.level))+'</div>':
   '<div class="split">'+field("Intitulé",input("title",row.title,"text","maxlength=180"))+field("Organisme / employeur",input("organization",row.organization,"text","maxlength=150"))+'</div>'+
   (group==="experiences"?'<div class="split">'+field("Début",input("start",row.start,"date"))+field("Fin (vide si en cours)",input("end",row.end,"date"))+'</div>'+field("Missions / réalisations",'<textarea data-field="description" maxlength="1500">'+esc(row.description)+'</textarea>'):
   '<div class="split">'+field("Statut",select("status",QUALS.map(q=>[q,q]),row.status))+field("Date d’obtention",input("obtained",row.obtained,"date"))+'</div>'+field("Expiration (facultative)",input("expiry",row.expiry,"date")))+links(row,c.skills);
  return '<div class="candidate-row stack" data-group="'+group+'" data-row-id="'+esc(row.id)+'"><div class="actions candidate-remove">'+remove+'</div>'+content+'</div>';
 }
 function candidatePage(){
  const p=state.data.profile,c=state.candidateDraft||p.candidate||emptyCandidate(),t=c.target;
  return pageHead("Profil professionnel","Définis les métiers ciblés, compétences et preuves du profil CV actif.",action("CV & documents","candidate-cv")+action("Enregistrer le profil","candidate-save","primary"))+
   notice("Profil actif : "+p.label+" · version "+(state.candidateVersion??p.version??1)+". Les données sont déclaratives et restent séparées du CV source. Les qualifications visées ne sont pas des qualifications obtenues.")+
   panel("Critères de recherche",'<div class="panel-body stack" id="candidate-target"><div class="split">'+field("Métiers / mots-clés",input("keywords",t.keywords,"text","maxlength=180"))+field("Lieu / zone",input("location",t.location,"text","maxlength=150"))+'</div><div class="split">'+field("Expérience maximale demandée (ans)",input("maxExperience",t.maxExperience,"number","min=0 max=50"))+field("Rémunération minimale annuelle brute (€)",input("minSalary",t.minSalary,"number","min=0 max=500000"))+'</div><div class="split">'+field("Contrat",select("contract",[["","Tous"],...["CDI","CDD","Alternance","Stage","Intérim","Freelance"].map(x=>[x,x])],t.contract))+field("Ancienneté max (jours)",input("days",t.days,"number","min=1 max=30"))+'</div><label class="check"><input type="checkbox" data-field="remote" '+(t.remote?"checked":"")+'> Télétravail requis</label><label class="check"><input type="checkbox" data-field="strictUnknown" '+(t.strictUnknown?"checked":"")+'> Exclure les offres aux critères non renseignés</label><p class="hint">L’analyste applique expérience, rémunération, contrat et télétravail. Enregistre le profil puis crée une recherche à partir de ces critères pour transmettre uniquement les mots-clés et la zone aux sources.</p>'+action("Créer une veille depuis le profil enregistré","candidate-search")+'</div>')+
   GROUPS.map(([key,title])=>panel(title,'<div class="panel-body stack">'+(c[key].length?c[key].map(r=>rowHTML(key,r,c)).join(""):'<p class="hint">Aucun élément renseigné.</p>')+action("+ Ajouter","candidate-add","small-btn",'data-group="'+key+'"')+'</div>',key==="skills"?action("Actualiser les associations","candidate-links","small-btn"):"")).join("")+
   '<div class="actions">'+action("Enregistrer le profil","candidate-save","primary")+'</div>';
 }
 function collectCandidate(){
  const read=node=>Object.fromEntries([...node.querySelectorAll("[data-field]")].map(e=>[e.dataset.field,e.type==="checkbox"?e.checked:e.value]));
  const c=emptyCandidate(),t=read(document.querySelector("#candidate-target"));
  c.target={...t,days:Number(t.days),maxExperience:t.maxExperience===""?null:Number(t.maxExperience),minSalary:t.minSalary===""?null:Number(t.minSalary)};
  for(const node of document.querySelectorAll(".candidate-row")){
   const group=node.dataset.group,row={id:node.dataset.rowId,...read(node)};
   if(group==="skills")row.level=row.level===""?null:Number(row.level);else row.skillIds=[...node.querySelectorAll("[data-link]:checked")].map(e=>e.dataset.link);
   c[group].push(row);
  }
  return c;
 }
 function newRow(group){const id=crypto.randomUUID();return group==="skills"?{id,name:"",level:null}:group==="experiences"?{id,title:"",organization:"",start:"",end:"",description:"",skillIds:[]}:{id,title:"",organization:"",status:"visée",obtained:"",expiry:"",skillIds:[]};}
 function activityPage(){
  const a=state.activity||{events:[],unread:0,latest:0},f=state.activityFilters||{},types=state.notifications?.types||[];
  return pageHead("Activité & notifications","Journal local des étapes des agents, des offres et de la messagerie.",action("Actualiser","activity-refresh")+action("Tout marquer comme lu","activity-read","primary"))+
   notice(a.unread+" événement(s) non lu(s). Les messages sont des détections, une candidature déclarée n’est pas une preuve de dépôt. Actualisation automatique lorsque JobPilot est ouvert ; push Android/iOS à venir.")+
   panel("Filtres du journal",'<div class="panel-body stack"><div class="split">'+field("Agent",'<select id="activity-actor">'+[["","Tous"],...["hunter","analyst","cv","mail","skills","performance","daily","candidate","connector","system","reply","calendar","application"].map(x=>[x,x])].map(([v,l])=>'<option value="'+esc(v)+'" '+(v===(f.actor||"")?"selected":"")+'>'+esc(l)+'</option>').join("")+'</select>')+field("Type",'<select id="activity-type"><option value="">Tous</option>'+types.map(t=>'<option value="'+esc(t.id)+'" '+(t.id===f.type?"selected":"")+'>'+esc(t.label)+'</option>').join("")+'</select>')+'</div>'+field("Offre / candidature (événements directement liés)",'<select id="activity-entity"><option value="">Toutes</option>'+(state.data.jobs||[]).map(j=>'<option value="'+esc(j.id)+'" '+(f.entityId===j.id?"selected":"")+'>'+esc(j.company+" — "+j.title)+'</option>').join("")+'</select>')+action("Appliquer","activity-filter")+'</div>')+
   panel("Derniers événements",a.events?.length?'<div class="panel-body stack">'+[...a.events].reverse().map(e=>'<div class="activity-item '+(!e.read?"unread":"")+'"><span class="activity-dot '+esc(e.severity)+'"></span><div><strong>'+esc(e.summary)+'</strong><p class="small">'+esc(e.actor)+' · '+esc(new Date(e.occurred_at).toLocaleString("fr-FR"))+'</p>'+(!e.read?'<span class="pill blue">Non lu</span>':"")+'</div><div class="actions">'+(e.entity_kind==="job"&&state.data.jobs.some(j=>j.id===e.entity_id)?action("Ouvrir l’offre","open-job","small-btn",'data-id="'+esc(e.entity_id)+'"'):e.entity_kind==="draft"?action("Ouvrir le brouillon","agent-draft","small-btn",'data-id="'+esc(e.entity_id)+'"'):e.entity_kind==="mail"?action("Messagerie","go-mail","small-btn"):e.entity_kind==="reply"?action("Ouvrir la réponse","reply-open","small-btn",'data-id="'+esc(e.entity_id)+'"'):e.entity_kind==="task"?action("File des agents","go-queue","small-btn"):"")+'</div></div>').join("")+'</div>':empty("Aucune activité","Les nouveaux événements seront conservés ici."))+
   '<p class="hint">60 événements récents. L’historique complet est conservé dans la sauvegarde locale.</p>';
 }
 function hardwarePanel(){
  const h=state.hardware;if(!h?.presets)return "";
  return panel("Configuration du PC",'<div class="panel-body stack"><div class="chips"><span class="pill">'+esc(h.platform)+' / '+esc(h.arch)+'</span><span class="pill">'+h.cores+' cœurs logiques</span><span class="pill">'+h.totalGiB+' Gio RAM</span><span class="pill">'+h.availableGiB+' Gio disponibles</span>'+(h.diskFreeGiB!=null?'<span class="pill">'+h.diskFreeGiB+' Gio disque libre</span>':"")+'</div><p class="hint">Suggestion : '+esc(h.presets[h.recommended]?.label)+'. GPU non détecté. '+esc(h.note)+'</p><div class="field"><label>Préréglage</label><select id="hw-preset">'+Object.entries(h.presets).map(([k,p])=>'<option value="'+esc(k)+'" '+(h.selected===k?"selected":"")+'>'+esc(p.label+" — "+p.modelHint)+'</option>').join("")+'<option value="custom" '+(h.selected==="custom"?"selected":"")+'>Personnalisé</option></select></div><p class="hint">Les préréglages sélectionnent les règles locales, le contexte et les limites de traitement ; aucun téléchargement ni appel IA payant. Tu peux ensuite choisir Ollama ou le mode hybride manuellement.</p>'+action("Appliquer le préréglage","hardware-preset","primary")+'</div>');
 }
 return {candidatePage,collectCandidate,newRow,activityPage,hardwarePanel};
}
