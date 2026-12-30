import {skillInCv} from '../../../public/core.mjs';
import {evidenceInput} from '../../../lib/inference.mjs';
import {proposal} from '../../../lib/applications.mjs';
import {openPublicSite} from '../../../lib/browser-search.mjs';
let failures=0;
const print=(name,got,expected)=>{const pass=JSON.stringify(got)===JSON.stringify(expected); if(!pass)failures++;console.log(JSON.stringify({name,got,expected,pass}));};
const job={id:'f',title:'Support SQL',company:'Fictive',description:'SQL et Python exigés'};
for(const phrase of [
 'Notre prestataire externe développe en Python ; je supervise les bases SQL.',
 'Le fournisseur maintient les scripts Python, je traite les incidents SQL.',
 'Les ingénieurs de l’autre service programment en Python ; mes tâches portent sur SQL.',
 'Ma responsable maîtrise Python, je dépanne SQL.',
 'Python est utilisé par le sous-traitant, je travaille sur SQL.'
]){
 const p={id:'f',version:1,name:'Camille Test',label:'Fictif',cv:phrase};
 const r=proposal(job,p,null,'2026-12-30');
 const fields=[r.cv.split('\n').find(l=>l.startsWith('En lien avec'))??'',r.body,r.answers.find(q=>q.id==='skills')?.answer??''];
 print('F1 '+phrase,{declared:skillInCv(p.cv,'Python').state==='declared',assertion:fields.some(f=>/Python/.test(f))},{declared:false,assertion:false});
}
for(const [phrase,secret] of [
 ['Administration SQL en production, joignable au +33 (0)6 12 34 56 78','12 34 56 78'],
 ['Administration SQL en production, domicile 7 impasse des Érables','impasse des Érables'],
 ['Administration SQL en production, identifiant fictif 123-45-6789','123-45-6789'],
 ['Administration SQL pendant deux ans, ambition : apprendre Python','apprendre Python']
]){
 const p={id:'f',version:1,name:'Camille Test',label:'Fictif',cv:phrase};
 const r=evidenceInput(job,p);
 print('F2 '+phrase,JSON.stringify(r.evidence).includes(secret),false);
 console.log('evidence',JSON.stringify(r.evidence));
}
{
 const origin='https://carrieres.example.com';let handler,current='',fetched=0,aborted=0,fulfilled=0;
 const reply=(status,body='')=>({status:()=>status,ok:()=>status===200,text:async()=>body,dispose:async()=>{}});
 const launch=async()=>({newContext:async()=>({routeWebSocket:async()=>{},route:async(_,f)=>handler=f,newPage:async()=>({goto:async u=>{current=u;return reply(200,'User-agent: *\nAllow: /')},url:()=>current})}),close:async()=>{}});
 const site=await openPublicSite(origin,{permit:v=>{const u=new URL(v);return u.origin===origin?u:null},launch,wait:async()=>{}});
 for(const location of ['http://127.0.0.1:4375/api/bootstrap','https://www.linkedin.com/jobs']){
  await handler({request:()=>({url:()=>origin+'/redirect',method:()=> 'GET',resourceType:()=> 'script',isNavigationRequest:()=>false}),fetch:async opts=>{fetched++;print('pas de suivi automatique',opts.maxRedirects,0);return {...reply(302),headers:()=>({location})}},abort:async()=>aborted++,fulfill:async()=>fulfilled++});
 }
 print('redirections bloquées',{fetched,aborted,fulfilled},{fetched:2,aborted:2,fulfilled:0});await site.close();
}

console.log("ECHECS",failures); if(failures)process.exitCode=1;
