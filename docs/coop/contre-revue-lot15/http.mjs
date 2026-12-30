import {startServer} from '../../../tests/helpers/server.mjs';
import assert from 'node:assert/strict';
const s=await startServer();
try{
 const before=(await s.call('GET','/api/emergency')).data;
 const c=await s.call('POST','/api/assistant/conversations',{body:{}});
 const r=await s.call('POST','/api/assistant/conversations/'+c.data.id+'/messages',{body:{text:"Explique-moi ce que signifie arrêt d'urgence."}});
 const after=(await s.call('GET','/api/emergency')).data;
 console.log(JSON.stringify({before,after,status:r.status,stream:r.text}));
 assert.equal(after.active,before.active,'Une question ne doit pas déclencher l’arrêt global.');
}finally{await s.stop()}
