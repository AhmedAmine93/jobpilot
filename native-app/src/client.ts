import * as SecureStore from 'expo-secure-store';
export type Connection={origin:string,session:string};
export type EventItem={id:string;sequence:number;summary:string;occurredAt:string;severity:string;entityKind?:string;entityId?:string};
export type Feed={events:EventItem[];cursor:number;latest:number;hasMore:boolean;readThrough:number;unread:number};
const KEY='jobpilot.connection.v1',CURSOR='jobpilot.cursor.v1';
export function privateOrigin(value:string){
 const u=new URL(value.trim());const h=u.hostname;
 const v=h.split('.').map(Number),ipv4=v.length===4&&v.every(n=>Number.isInteger(n)&&n>=0&&n<=255);
 const allowed=ipv4?(v[0]===10||v[0]===127||v[0]===192&&v[1]===168||v[0]===172&&v[1]>=16&&v[1]<=31||v[0]===100&&v[1]>=64&&v[1]<=127):h.endsWith('.local')||h.endsWith('.ts.net')||h==='localhost';
 if(!allowed||u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.hash||u.search)throw Error('Adresse HTTPS privée ou VPN requise.');
 return u.origin;
}
export async function call<T>(origin:string,path:string,session?:string,method='GET',data?:unknown):Promise<T>{
 const host=privateOrigin(origin);if(!path.startsWith('/api/v1/')||path.includes('..'))throw Error('Route invalide.');
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 try{
 const response=await fetch(host+path,{method,headers:{'Content-Type':'application/json','X-Jobpilot-Mobile':'1','X-Jobpilot-Native':'1',Origin:host,...(session?{Authorization:'Bearer '+session}:{})},body:data===undefined?undefined:JSON.stringify(data),signal:controller.signal,redirect:'error'});
 if(!response.ok&&response.status!==202){const e=Object.assign(Error('Requête refusée ('+response.status+').'),{status:response.status});throw e;}
 return await response.json() as T;
 }finally{clearTimeout(timer);}
}
export async function restore(){const s=await SecureStore.getItemAsync(KEY);return s?JSON.parse(s) as Connection:null;}
export async function remember(c:Connection){await SecureStore.setItemAsync(KEY,JSON.stringify(c));await SecureStore.deleteItemAsync(CURSOR);}
export async function forget(){await SecureStore.deleteItemAsync(KEY);await SecureStore.deleteItemAsync(CURSOR);}
export async function cursor(){const c=await SecureStore.getItemAsync(CURSOR);return c?Number(c):null;}
export async function saveCursor(value:number){await SecureStore.setItemAsync(CURSOR,String(value));}
