import { DatabaseSync } from 'node:sqlite';
import { assistantRepository,assistantTurns } from '../../../lib/assistant.mjs';
import { searchBoard, searchSources } from '../../../lib/sources.mjs';
import { fetchPublicPage } from '../../../lib/public-feeds.mjs';
import { careersUrl } from '../../../lib/career-sites.mjs';
import { mobilePairing } from '../../../lib/mobile-pairing.mjs';
import { recruiterWatch } from '../../../lib/recruiter-watch.mjs';
import { voiceService } from '../../../lib/voice.mjs';
let failures=0;
const print=(name,got,expected)=>{const pass=JSON.stringify(got)===JSON.stringify(expected); if(!pass)failures++;console.log(JSON.stringify({name,got,expected,pass}));};
const scope='fictif';
{
 const db=new DatabaseSync(':memory:'),repo=assistantRepository(db),c=repo.create(scope);
 const done=[],stream=[];
 const turns=assistantTurns(repo,{facts:async()=>({candidatures_envoyees:0,offres:3}),act:async(p,a)=>{done.push(a.name);return {result:'action fictive'}},say:()=>({text:'Réponse locale.',sources:[],suggestions:[],links:[]}),engine:async()=>({code:'ready'}),model:async(_,{onText})=>{const s='Ton dossier est désormais chez le recruteur. ';onText(s);return {text:s,provider:'Ollama fictif'}},nameOf:()=> 'Camille'});
 const reply=await turns.turn(scope,c.id,{text:"Explique-moi ce que signifie arrêt d'urgence."},{onText:s=>stream.push(s)});
 print('actions effectivement appelées',done,[]);
 print('fausse affirmation passée dans flux',stream.some(s=>s.includes('chez le recruteur')),false);
 print('fausse affirmation conservée',repo.messages(c.id).some(m=>m.author==='reporting'&&m.text.includes('chez le recruteur')),false);
 // Double acceptation simultanée: le verrou est posé après await act.
 let acts=0,unblock;
 const gate=new Promise(r=>unblock=r);
 const racing=assistantTurns(repo,{facts:async()=>({}),act:async()=>{acts++;await gate;return {result:'action fictive'}},say:()=>({}),engine:async()=>({code:'rules'}),nameOf:()=> 'Camille'});
 const message=repo.add(c.id,'reporting','Proposition',{suggestions:[{name:'agent.lancer',args:{role:'hunter'}}]});
 const a=racing.accept(scope,message.id,{confirm:true,index:0}),b=racing.accept(scope,message.id,{confirm:true,index:0});
 unblock();await Promise.allSettled([a,b]);print('double validation concurrente',acts,1);
 db.close();
}
{
 for(const header of [null,'Mon, 01 Jan 2001 00:00:00 GMT','999999999999999999999']){
  try{await searchBoard({provider:'greenhouse',slug:'fictive',company:'Fictive'},{keywords:'sql',days:30},{fetcher:async()=>new Response('',{status:429,headers:header===null?{}:{'Retry-After':header}})});}
  catch(e){print('board '+header,Number.isFinite(e.retryAt)&&e.retryAt-Date.now()<=7*86400000,true);}
 }
 try{await searchSources({boards:[{provider:'greenhouse',slug:'fictive',company:'Fictive'}],query:{keywords:'sql'},fetcher:async()=>new Response('',{status:429,headers:{'Retry-After':'999999999999999999999'}})});}
 catch(e){print('board délai absurde converti en report',e.code,'deferred');console.log('exception',e.name,e.message);}
}
{
 let requests=0;
 try{await fetchPublicPage(new URL('https://carriere.example.com/jobs'),{resolve:async()=>['127.0.0.1'],request:()=>{requests++;throw Error('interdit')}});}catch{}
 print('résolution privée refusée avant connexion',requests,0);
 for(const domain of ['linkedin.com','indeed.fr','hellowork.com','welcometothejungle.com','apec.fr']){
  let refused=false;try{careersUrl('https://'+domain+'/jobs')}catch(e){refused=e.status===403}print('source manuelle '+domain,refused,true);
 }
}
{
 const db=new DatabaseSync(':memory:');
 const p=mobilePairing(db);
 const invite=p.invite({profileId:scope,scopes:['activity','control'],confirm:true});
 const request=p.request({secret:invite.secret,deviceLabel:'Téléphone fictif'});
 p.confirm({id:request.requestId,comparison:request.comparison,confirm:true});
 const {session}=p.claim({requestId:request.requestId,claim:request.claim});
 const restarted=mobilePairing(db);
 print('anciens droits après redémarrage',restarted.authenticate(session).scopes,['activity','control']);
 db.close();
 const v=voiceService({dir:'/nonexistent',get:()=>({enabled:false}),set:()=>{},installed:()=>false});
 try{await v.hear('AAAA')}catch(e){print('son sans accord',e.status,403)}
}

{
 const db=new DatabaseSync(':memory:');let now=Date.parse('2026-12-30T00:00:00Z'),calls=0;
 const r=recruiterWatch(db,{seal:JSON.stringify,unseal:JSON.parse,clock:()=>now,fetchFeed:async()=>{calls++;throw Object.assign(Error('Refus fictif'),{status:403})}});
 r.addFeed(scope,{url:'https://publications.example.com/feed.xml',company:'Fictive',auto:true,confirmAuthorized:true});
 const first=await r.collect(scope,true);
 print('Guetteur : premier refus',first.report[0].state,'refused');
 now+=6*3600000+1;
 print('Guetteur : refus non levé par utilisateur, relance planifiée',r.due(scope),false);
 await r.collect(scope,true);
 print('Guetteur : aucune nouvelle sortie après refus',calls,1);
 db.close();
}
console.log("ECHECS",failures); if(failures)process.exitCode=1;
