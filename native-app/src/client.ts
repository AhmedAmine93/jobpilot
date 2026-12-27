import * as SecureStore from 'expo-secure-store';
export type Connection={origin:string,session:string};
export type EventItem={id:string;sequence:number;summary:string;occurredAt:string;severity:string;entityKind?:string;entityId?:string};
export type Feed={events:EventItem[];cursor:number;latest:number;hasMore:boolean;readThrough:number;unread:number};
const KEY='jobpilot.connection.v1',CURSOR='jobpilot.cursor.v1';
// Lisible seulement téléphone déverrouillé, sur ce téléphone : ni sauvegarde iCloud ou Google, ni transfert vers un autre.
const VAULT:SecureStore.SecureStoreOptions={keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY};
// Une session refusée par le PC (expirée ou révoquée) efface aussitôt ce que le téléphone gardait.
let ended:()=>void=()=>{};
export function onSessionEnded(action:()=>void){ended=action;return()=>{if(ended===action)ended=()=>{};};}
// Le coffre est asynchrone : sérialiser vérification, révocation, association et curseur.
let pendingVault:Promise<void>=Promise.resolve();
function withVault<T>(action:()=>Promise<T>):Promise<T>{
 const result=pendingVault.then(action);
 pendingVault=result.then(()=>{},()=>{});
 return result;
}
async function storedConnection():Promise<Connection|null>{
 const s=await SecureStore.getItemAsync(KEY,VAULT);if(!s)return null;
 try{const c=JSON.parse(s) as Connection;if(typeof c.session==='string'&&c.session)return {origin:privateOrigin(c.origin),session:c.session};}catch{}
 return null;
}
async function erase(){
 await SecureStore.deleteItemAsync(KEY,VAULT);
 await SecureStore.deleteItemAsync(CURSOR,VAULT);
}
async function sameConnection(expected:Connection){
 const current=await storedConnection();
 return current?.origin===expected.origin&&current?.session===expected.session;
}
function revokeIfCurrent(expected:Connection){
 return withVault(async()=>{
  if(!await sameConnection(expected))return;
  await erase();ended();
 });
}

export function privateOrigin(value:string){
 const u=new URL(value.trim());const h=u.hostname;
 const v=h.split('.').map(Number),ipv4=v.length===4&&v.every(n=>Number.isInteger(n)&&n>=0&&n<=255);
 const allowed=ipv4?(v[0]===10||v[0]===127||v[0]===192&&v[1]===168||v[0]===172&&v[1]>=16&&v[1]<=31||v[0]===100&&v[1]>=64&&v[1]<=127):h.endsWith('.local')||h.endsWith('.home.arpa')||h.endsWith('.ts.net')||h==='localhost';
 if(!allowed||u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.hash||u.search)throw Error('Adresse HTTPS privée ou VPN requise.');
 return u.origin;
}
// Vérifier l'URL complète avant de transmettre le code d'association.
export function pairFromQR(value:string):{origin:string;secret:string}{
 const u=new URL(value.trim());
 const match=/^#pair=([A-Za-z0-9_-]{43})$/.exec(u.hash);
 if(!match)throw Error('QR invalide.');
 u.hash='';
 return {origin:privateOrigin(u.href),secret:match[1]};
}
export async function call<T>(origin:string,path:string,session?:string,method='GET',data?:unknown):Promise<T>{
 const host=privateOrigin(origin);if(!path.startsWith('/api/v1/')||path.includes('..'))throw Error('Route invalide.');
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 try{
 const response=await fetch(host+path,{method,headers:{'Content-Type':'application/json','X-Jobpilot-Mobile':'1','X-Jobpilot-Native':'1',Origin:host,...(session?{Authorization:'Bearer '+session}:{})},body:data===undefined?undefined:JSON.stringify(data),signal:controller.signal,redirect:'error'});
 if(response.status===401&&session)await revokeIfCurrent({origin:host,session});
 if(!response.ok&&response.status!==202){const e=Object.assign(Error(response.status===401&&session?'Session expirée ou révoquée. Associe de nouveau ce téléphone.':'Requête refusée ('+response.status+').'),{status:response.status});throw e;}
 return await response.json() as T;
 }catch(e){
  if(method!=='GET'&&!(typeof e==='object'&&e!==null&&'status' in e))
   throw Error('Résultat inconnu : le PC a peut-être reçu la demande. Vérifie son état avant de réessayer ; aucune action métier n’est rejouée automatiquement.');
  throw e;
 }finally{clearTimeout(timer);}
}
export function restore():Promise<Connection|null>{
 return withVault(async()=>{const c=await storedConnection();if(!c)await erase();return c;});
}
export function remember(c:Connection,now=Date.now()){
 return withVault(async()=>{
  const origin=privateOrigin(c.origin);
  if(!c.session)throw Error('Session non fournie.');
  await SecureStore.deleteItemAsync(CURSOR,VAULT);
  await SecureStore.setItemAsync(KEY,JSON.stringify({origin,session:c.session,renewed:now}),VAULT);
 });
}
export function forget(){return withVault(erase);}
export function cursor(expected:Connection):Promise<number|null>{
 return withVault(async()=>{
  if(!await sameConnection(expected))return null;
  const c=await SecureStore.getItemAsync(CURSOR,VAULT);
  if(c===null||!/^\d+$/.test(c))return null;
  const n=Number(c);
  return Number.isSafeInteger(n)&&n>=0?n:null;
 });
}
export function saveCursor(value:number,expected:Connection):Promise<boolean>{
 return withVault(async()=>{
  if(!Number.isSafeInteger(value)||value<0||!await sameConnection(expected))return false;
  await SecureStore.setItemAsync(CURSOR,String(value),VAULT);
  return true;
 });
}

// L'appel réseau reste hors du verrou : une révocation ou une nouvelle association
// peut prendre la main pendant l'attente. Ne remplacer que le jeton encore courant.
export async function rotateSession(expected:Connection,now=Date.now()):Promise<Connection>{
 if(!await withVault(()=>sameConnection(expected)))throw Error('La session a changé.');
 const result=await call<{session?:string}>(expected.origin,'/api/v1/session/rotate',expected.session,'POST',{});
 if(typeof result?.session!=='string'||!result.session.trim()||result.session===expected.session)
  throw Error('Renouvellement non confirmé. Vérifie la session sur le PC.');
 const next={origin:privateOrigin(expected.origin),session:result.session};
 return withVault(async()=>{
  if(!await sameConnection(expected))throw Error('La session a changé.');
  await SecureStore.setItemAsync(KEY,JSON.stringify({...next,renewed:now}),VAULT);
  return next;
 });
}
// Comme le compagnon web : le secret change une fois par jour, juste après une synchronisation réussie, quand le
// réseau vient de prouver qu'il marche. Une réponse perdue oblige à réassocier : après un refus, attendre une heure.
const DAY=86_400_000,RETRY=3_600_000;
let nextTry=0;
export async function rotateDaily(expected:Connection,now=Date.now()):Promise<Connection|null>{
 const due=now>=nextTry&&await withVault(async()=>{
  if(!await sameConnection(expected))return false;
  const {renewed}=JSON.parse(await SecureStore.getItemAsync(KEY,VAULT)??'{}') as {renewed?:number};
  return !(typeof renewed==='number'&&renewed<=now&&now-renewed<DAY);
 });
 if(!due)return null;
 nextTry=now+RETRY;
 return rotateSession(expected,now);
}
