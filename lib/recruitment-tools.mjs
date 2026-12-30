import {AFFIRMED,normalize,extractSkills,analyze,makeCV,safeUrl,skillInCv,CATEGORIES} from "../public/core.mjs";
const fail=message=>{throw Object.assign(Error(message),{status:400});};
// Registre des sources, conditions lues le 26/12/2026. `automatic` dit si JobPilot peut lire la source lui-même ;
// un essai vérifie que ce champ correspond au code. Une clause change : relire `terms`, puis mettre à jour `checked`.
const CHECKED="2026-12-26",MANUAL=["alertes reçues par mail","import manuel"];
const source=(name,url,automatic,methods,status,terms="",clause="")=>Object.freeze({name,url,automatic,methods,status,terms,clause,checked:terms?CHECKED:null});
export const SOURCE_REGISTRY=Object.freeze([
 source("France Travail","https://www.francetravail.fr/",true,["API officielle sur autorisation","navigateur sur accord",...MANUAL],"API à préférer ; essai réel non fait","https://www.francetravail.fr/informations/informations-legales-et-conditio/conditions-generales-dutilisatio.html","§ 3.2 : offres réutilisables par l’API sous licence. Rien sur la lecture automatisée du site."),
 source("Adzuna","https://www.adzuna.fr/",true,["API avec ta clé","import manuel"],"Permis pour une recherche personnelle ; essai réel non fait","https://developer.adzuna.com/docs/terms_of_service","Usage permis : recherche d’emploi personnelle. Usage commercial : accord écrit."),
 source("Greenhouse / Lever","https://www.greenhouse.com/",true,["API publique du tableau d’une entreprise","import manuel"],"Tableaux publiés par l’employeur ; essai réel non fait","https://developers.greenhouse.io/job-board.html","Lecture publique prévue pour les pages carrières, sans clé ; documentation connue par citation, à relire sur place."),
 source("Annuaire public des entreprises","https://annuaire-entreprises.data.gouv.fr/",true,["API publique de l’État"],"Cabinets de recrutement seulement ; essai réel non fait"),
 source("Pages carrières d’une entreprise","",true,["navigateur sur accord, une adresse à la fois","import manuel"],"À toi de vérifier que le site l’autorise ; robots.txt toujours respecté"),
 source("HelloWork","https://www.hellowork.com/",false,MANUAL,"Lecture automatisée interdite : retirée","https://www.blogdumoderateur.com/cgu/","Conditions de la société HELLOWORK, qui nomment hellowork.com (art. 1) : extraction par logiciel interdite sans licence écrite (art. 8.2)."),
 source("Welcome to the Jungle","https://www.welcometothejungle.com/",false,MANUAL,"Lecture automatisée interdite : retirée","https://www.welcometothejungle.com/en/pages/terms","§ 10, version du 27/04/2026 : robots, scripts et extensions interdits."),
 source("Indeed","https://fr.indeed.com/",false,MANUAL,"Lecture et candidature automatisées interdites : retirées","https://fr.indeed.com/legal?hl=fr_FR","A § 3.5 et D § 21, version du 01/04/2026 : robots et outils d’IA interdits sans accord écrit."),
 source("LinkedIn","https://www.linkedin.com/jobs/",false,MANUAL,"Robots et extensions interdits : ouverture par toi seulement","https://www.linkedin.com/help/linkedin/answer/a1341387","Conditions d’utilisation, § 8.2 : ni robot, ni extension qui lit ou agit à ta place."),
 source("APEC","https://www.apec.fr/",false,MANUAL,"Conditions de lecture automatisée non trouvées : non activée"),
 source("Mastodon","https://joinmastodon.org/",false,["lien ouvert par toi","import manuel"],"Suspendue : conditions propres à chaque serveur, à relire","https://blog.joinmastodon.org/2026/07/announcing-new-terms-of-service-for-our-servers/","mastodon.social interdisait les outils automatiques depuis le 01/07/2025 ; nouvelles conditions du 31/08/2026 non relues.")
]);
const MUST=/obligatoire|requis|exig[eé]|indispensable|mandatory|required/i;
// « non requis », « pas obligatoire », « not required » : l'inverse d'une exigence.
const NOT_MUST=/(?:\bnon|\bpas|\bnot|\bni|n[’']est pas)\s+(?:\p{L}+\s+)?(?:obligatoire|requis|exig[eé]|indispensable|mandatory|required)/iu;
const STATES={declared:()=>"reconnu dans le CV",suggested:words=>"suggéré par « "+words+" », à confirmer",reserved:()=>"cité avec réserve, à confirmer",unclear:()=>"cité sans affirmation claire, à confirmer",wished:()=>"souhaité dans le CV, pas acquis",denied:()=>"nié dans le CV",others:()=>"cité pour une autre personne, pas pour toi",absent:()=>"à confirmer / écart"};
export function requirements(job,profile){
 const a=analyze(job,profile.cv||""),segments=String(job.description||"").split(/[\n.;]+/).filter(Boolean).slice(0,200);
 const skills=a.wanted.map(skill=>{
  const matches=segments.filter(s=>extractSkills(s).includes(skill)||(" "+normalize(s)+" ").includes(" "+normalize(skill)+" "));
  const must=matches.filter(s=>MUST.test(s)&&!NOT_MUST.test(s)),preferred=matches.filter(s=>/souhait[eé]|appr[eé]ci[eé]|un plus|preferred|nice.to.have/i.test(s));
  const said=skillInCv(profile.cv||"",skill);
  // Une ligne qui nie la compétence, la souhaite ou parle de notions n'en est pas une preuve.
  const evidence=!AFFIRMED.includes(said.state)?[]:String(profile.cv||"").split(/\r?\n/).filter(s=>(extractSkills(s).includes(skill)||(" "+normalize(s)+" ").includes(" "+normalize(skill)+" "))&&AFFIRMED.includes(skillInCv(s,skill).state)).slice(0,3);
  return {skill,importance:must.length&&preferred.length?"ambigu":must.length?"obligatoire déclaré":preferred.length?"souhaité":"non précisé",state:STATES[said.state](said.words),source:matches[0]?.trim().slice(0,350)||"",cvEvidence:evidence};
 });
 return {skills,requiredGaps:skills.filter(s=>s.importance==="obligatoire déclaré"&&s.state!=="reconnu dans le CV"),note:"Heuristique textuelle : une mention n’est pas une preuve de niveau, et l’absence n’est pas une absence de compétence."};
}
export function factualDraft(job,profile){
 const r=requirements(job,profile);
 const evidence=r.skills.filter(s=>s.cvEvidence.length).flatMap(s=>s.cvEvidence.map(line=>({claim:line,source:"CV source",skill:s.skill})));
 return {draft:makeCV(job,profile.cv||""),facts:[...new Map(evidence.map(e=>[e.claim,e])).values()].slice(0,30),unconfirmed:r.skills.filter(s=>!s.cvEvidence.length).map(s=>s.skill),profileVersion:profile.version,notes:"Ne pas ajouter les écarts aux compétences acquises ; toute modification humaine doit être vérifiée."};
}
export function spontaneousDraft(input,profile){
 const company=String(input.company||"").trim().slice(0,150),role=String(input.role||"").trim().slice(0,150),contact=String(input.contact||"").trim(),reason=String(input.reason||"").trim().slice(0,600),url=safeUrl(input.url);
 if(!company||!role||!reason||contact.length>250||contact&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact))fail("Entreprise, métier, raison de la prise de contact et adresse valide si fournie.");
 const sample=String(profile.cv||"").split(/\r?\n/).filter(s=>s.trim().length>30&&s.length<250).slice(0,2).join("\n");
 return {company,role,contact,url: url||"",reason,subject:"Candidature spontanée – "+role,body:"Bonjour,\n\nJe souhaite vous proposer ma candidature pour des missions de "+role+".\n\n"+(sample?sample+"\n\n":"")+"Je serais heureux d’échanger sur vos besoins et de vous transmettre mon CV.\n\nCordialement,\n"+profile.name,profileVersion:profile.version,note:"Brouillon individuel à relire. Aucun envoi ni collecte d’adresses."};
}
const groups=[
 ["Support / SI",["ITSM / RUN","ITIL","RCA","SLA / KPI","ServiceNow","Jira","Réseaux","Cybersécurité"]],
 ["Bases de données",["Oracle","SQL","PL/SQL","PostgreSQL","MongoDB","Redis"]],
 ["Développement",["JavaScript","TypeScript","Node.js","React","Angular","Java","Python","API REST"]],
 ["QA / Test / DevOps",["Recette / tests","Selenium","Cypress","Playwright","Docker","Kubernetes","Git / CI-CD","Linux"]],
 ["Data / BI",["Power BI","ETL / migration","Kafka","Airflow","Spark","Qualité des données","IA / ML","LLM / agents"]],
 ["Hôtellerie / restauration",["PMS / hôtellerie","Gouvernance hôtelière","HACCP","Relation client"]],
 ["Finance / gestion",["Comptabilité","Contrôle de gestion","Excel","Paiements"]],
 ["Logistique / transport",["Gestion des stocks","Préparation de commandes","CACES"]],
 ["RH / administration",["Administration RH","Paie","RGPD"]],
 ["Industrie / BTP",["Maintenance industrielle","QHSE","GMAO","SST"]],
 ["Commerce / vente",["Vente","CRM","Marketing digital"]],
 ["Autres métiers",["Anglais","Allemand","Espagnol","Management","Gestion de projet"]]
];
export function skillReference(query=""){const q=normalize(query);return groups.flatMap(([family,skills])=>skills.map(name=>({name,family,aliases:extractSkills(name)}))).filter(s=>!q||normalize(s.name).includes(q)||s.aliases.some(a=>normalize(a).includes(q))).slice(0,80);}
