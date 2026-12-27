// Essais fonctionnels hors suite. Aucun connecteur, aucune génération distante.
import {proposal} from "../../../lib/applications.mjs";
import {skillInCv} from "../../../public/core.mjs";
import {inspectDossier} from "../../../lib/quality-gate.mjs";
const job={id:"j1",title:"Support N2",company:"Entreprise fictive",description:"SQL et Python"};
const profile=cv=>({id:"p1",version:1,label:"Test",name:"Camille Test",cv:"Camille Test\nSQL\n"+cv});
let total=0,ko=0;
function check(id,ok,result){
 total++; if(!ok)ko++;
 console.log(ok?"OK":"ECART",id,JSON.stringify(result));
}
for(const phrase of ["Je compte apprendre Python après mon recrutement.","Python figure sur ma liste de choses à apprendre.","Aucun de mes projets ne faisait appel à Python.","La formation Python a été annulée.","Je n’ai encore jamais travaillé avec Python.","Je n’ai pas eu l’occasion d’utiliser Python.","Ma collègue développe en Python, je travaille en SQL.","Le poste que je vise nécessite Python.","I hope to study Python next year.","I have yet to learn Python.","Python training was cancelled.","J’utilise Python chaque jour."]){
 const p=profile(phrase),s=proposal(job,p,null,"2026-12-27");
 const fields=[s.cv.split("\n").find(t=>t.startsWith("En lien avec"))||"",s.body,s.answers.find(q=>q.id==="skills")?.answer||""];
 const flags=fields.map(t=>t.includes("Python"));
 if(phrase.startsWith("Ma collègue")) console.log("Contrôle source tierce", inspectDossier({dossier:{},snapshot:s,job,profile:p,clock:()=>Date.UTC(2026,11,27)}).findings.map(f=>f.code));
 check("A01 "+phrase,flags.every(v=>v===(phrase==="J’utilise Python chaque jour.")),[skillInCv(p.cv,"Python").state,...flags]);
}
for(const phrase of ["Je développe en Python.","Pour répondre à votre offre, je maîtrise Python.","Votre annonce demande Python et je l’utilise tous les jours.","La pratique de Python fait partie de mes compétences.","I build tools in Python.","Votre annonce exige Python."]){
 for(const field of ["body","skills","custom"]){
  const p=profile(""),snapshot=proposal(job,p,null,"2026-12-27");
  if(field==="body")snapshot.body+="\n"+phrase;
  if(field==="skills")snapshot.answers.find(q=>q.id==="skills").answer=phrase;
  if(field==="custom")snapshot.customQuestions=[{question:"Quelles technologies utilisez-vous ?",answer:phrase,required:true}];
  const {findings}=inspectDossier({dossier:{},snapshot,job,profile:p,clock:()=>Date.UTC(2026,11,27)});
  const blocked=findings.some(f=>f.code==="unsupported-skill"&&f.severity==="critical");
  check("A08 "+field+" "+phrase,blocked===(phrase!=="Votre annonce exige Python."),findings.map(f=>[f.code,f.severity]));
 }
}
console.log({total,ko});if(ko)process.exitCode=1;
