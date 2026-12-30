import { DatabaseSync } from 'node:sqlite';
import { taskQueue } from '../../../lib/task-queue.mjs';
import { Deferred,retryAfter } from '../../../lib/deferral.mjs';
const scope={profileId:'fictif',version:1};
const base={snapshot:()=>scope,current:()=>scope};
let failures=0;
const print=(name,got,expected)=>{const pass=JSON.stringify(got)===JSON.stringify(expected); if(!pass)failures++;console.log(JSON.stringify({name,got,expected,pass}));};
let release;
{
 const db=new DatabaseSync(':memory:');
 const q=taskQueue(db,{...base,run:()=>new Promise(r=>release=r)});
 const t=q.enqueue('analyst',{},'team').task;
 const active=q.execute(t.id);
 q.cancel(t.id,'fictif');
 release({id:'simulated',kind:'analyst',status:'terminé',result:{}});
 const out=await active;
 print('arrêt demandé puis retour normal',out.task.state,'canceled');
 db.close();
}
{
 const db=new DatabaseSync(':memory:');
 let finish;
 const q=taskQueue(db,{...base,run:()=>new Promise(r=>finish=r)});
 const t=q.enqueue('analyst',{},'team').task;
 const active=q.execute(t.id);
 q.cancel(t.id,'fictif');
 // Snapshot d'un crash après écriture du stop, avant la fin du calcul.
 const snapshot=new DatabaseSync(':memory:');
 const cols=db.prepare('PRAGMA table_info(career_tasks)').all().map(r=>r.name);
 const row=db.prepare('SELECT * FROM career_tasks WHERE id=?').get(t.id);
 snapshot.exec(db.prepare("SELECT sql FROM sqlite_master WHERE name='career_tasks'").get().sql);
 snapshot.prepare('INSERT INTO career_tasks('+cols.join(',')+') VALUES('+cols.map(()=>'?').join(',')+')').run(...cols.map(c=>row[c]));
 const recovered=taskQueue(snapshot,{...base,run:async()=>({})});
 print('crash après arrêt demandé : nouvelles tâches',recovered.status().counts.queued??0,0);
 finish({id:'simulated',kind:'analyst',status:'terminé',result:{}});
 await active; db.close(); snapshot.close();
}
{
 const db=new DatabaseSync(':memory:');let ran=0;
 const q=taskQueue(db,{...base,run:async()=>{ran++;return {id:'simulated',kind:'analyst',status:'terminé',result:{}}}});
 const t=q.enqueue('analyst').task;
 q.setProfilePaused('fictif',true);
 await q.execute(t.id);
 print('exécution explicite pendant pause du profil',ran,0);
 db.close();
}
{
 const now=Date.parse('2026-12-30T00:00:00Z');
 for(const [header,expected] of [[null,3600000],['Mon, 01 Jan 2001 00:00:00 GMT',60000],['999999999999999999999',604800000],['garbage',3600000],['0',60000]]) print('Retry-After '+header,retryAfter(header,{now})-now,expected);
 const db=new DatabaseSync(':memory:'); let t=now,ran=0;
 const q=taskQueue(db,{...base,clock:()=>new Date(t),run:async()=>{ran++;if(ran===1)throw new Deferred('test',{until:t+60000,source:'fictive'}); return {id:'simulated',kind:'analyst',status:'terminé',result:{}}}});
 const job=q.enqueue('analyst').task;
 print('report',(await q.execute(job.id)).task.view.state,'deferred');
 print('avant échéance',await q.execute(job.id),null);
 t+=60001; print('après échéance',(await q.execute(job.id)).task.state,'succeeded');
 print('nombre tentatives',q.status().tasks[0].attempt,1);db.close();
}

console.log("ECHECS",failures); if(failures)process.exitCode=1;
