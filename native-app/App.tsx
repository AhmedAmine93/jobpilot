import RoomScreen from "./src/RoomScreen";
import {WatcherScreen} from './src/WatcherScreen';
import React,{useEffect,useRef,useState} from 'react';
import {Alert,AppState,Button,ScrollView,Text,TextInput,View,StyleSheet,Platform} from 'react-native';
import {CameraView,useCameraPermissions} from 'expo-camera';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import {call,cursor,rotateSession,rotateDaily,remember,restore,forget,saveCursor,onSessionEnded,privateOrigin,pairFromQR,Connection,EventItem,Feed} from './src/client';
import {expired,troubleOf,type Trouble} from './src/contact';
type Pair={requestId:string;claim:string;comparison:string;expiresAt:string};
type Device={device:{scopes:string[]};profileLabel:string};
type Draft={id:string;title:string;company:string;digest:string;text:string;stale:boolean};
type Review={approvalId:string;digest:string;decision:string;text:string;expiresAt:string};
// Sans contact depuis quinze minutes, les informations quittent l'écran et la mémoire ; la session reste.
const message=(e:unknown)=>e instanceof Error?e.message:'Erreur de connexion';
export default function App(){
 const [connection,setConnection]=useState<Connection|null>(null),[origin,setOrigin]=useState(''),[secret,setSecret]=useState(''),[pair,setPair]=useState<Pair|null>(null),[device,setDevice]=useState<Device|null>(null),[events,setEvents]=useState<EventItem[]>([]),[tab,setTab]=useState('activity'),[data,setData]=useState<any>(null),[draft,setDraft]=useState<Draft|null>(null),[review,setReview]=useState<Review|null>(null),[text,setText]=useState(''),[error,setError]=useState(''),[last,setLast]=useState(''),[unread,setUnread]=useState(0),[busy,setBusy]=useState(false),[scan,setScan]=useState(false);
 const [camera,requestCamera]=useCameraPermissions();const lock=useRef(false),epoch=useRef(0);
 useEffect(()=>{restore().then(setConnection).catch(e=>setError(message(e)));},[]);
 const synced=useRef(0),cut=useRef(false),[trouble,setTrouble]=useState<Trouble>('');
 function clearScreen(){epoch.current++;synced.current=0;setDevice(null);setEvents([]);setData(null);setDraft(null);setReview(null);setText('');setLast('');setUnread(0);setTab('activity');setTrouble('');cut.current=false;}
 useEffect(()=>onSessionEnded(()=>{clearScreen();setPair(null);setConnection(null);}),[]);
 const run=async(fn:()=>Promise<void>,raise=false)=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await fn();}catch(e){setError(message(e));if(raise)throw e;}finally{lock.current=false;setBusy(false);}};
 async function api<T>(path:string,method='GET',body?:unknown){if(!connection)throw Error('Association requise');const generation=epoch.current;const result=await call<T>(connection.origin,path,connection.session,method,body);if(generation!==epoch.current)throw Object.assign(Error('La session a changé.'),{status:401});return result;}
 async function refresh(){
  if(!connection)return;const generation=epoch.current;
  const d=await api<Device>('/api/v1/session');let after=await cursor(connection),all:EventItem[]=[];let feed:Feed;
  if(!events.length&&after!==null){const recent=await api<Feed>("/api/v1/events?limit=100");all.push(...recent.events);if(after>recent.latest)after=null;}
  // Initial view includes last 60; every later sync advances a persisted cursor.
  for(let n=0;n<10;n++){feed=await api<Feed>('/api/v1/events?limit=100'+(after===null?'':'&after='+after));if(!Number.isSafeInteger(feed.cursor)||feed.cursor<0)throw Error('Curseur de synchronisation invalide.');all.push(...feed.events);after=feed.cursor;if(!feed.hasMore)break;}
  if(generation!==epoch.current||!await saveCursor(after??0,connection)||generation!==epoch.current)return;
  setDevice(d);setUnread(feed!.unread);setEvents(old=>[...new Map([...old,...all].map(x=>[x.id,x])).values()].sort((a,b)=>a.sequence-b.sequence).slice(-200));setLast(new Date().toLocaleString('fr-FR'));
  synced.current=Date.now();setTrouble('');
  // Après une coupure, l'onglet ouvert est relu : ce qui a changé sur le PC remplace l'affichage.
  if(cut.current){cut.current=false;setReview(null);if(!draft&&!['activity','room','watcher'].includes(tab))setData(await api('/api/v1/'+tab));}
  // Un refus n'empêche rien : la session actuelle reste valable et la prochaine tentative attend une heure.
  const next=await rotateDaily(connection).catch(()=>null);
  if(next&&generation===epoch.current){epoch.current++;setConnection(next);}
 }
 async function sync(){
  // L'échéance d'abord : ni une réponse en attente ni le retour au premier plan ne la retardent.
  if(expired(synced.current)){clearScreen();cut.current=true;setTrouble('offline');}
  if(lock.current||AppState.currentState!=='active')return;
  const generation=epoch.current;
  try{await run(refresh,true);}catch(e){
   if(generation!==epoch.current||(e as {status?:number}).status===401)return;
   cut.current=true;setTrouble(troubleOf((e as {status?:number}).status));
  }
 }
 const latest=useRef(sync);latest.current=sync;
 useEffect(()=>{if(!connection)return;const go=()=>{void latest.current();};go();const id=setInterval(go,30000),back=AppState.addEventListener('change',s=>{if(s==='active')go();});return()=>{clearInterval(id);back.remove();};},[connection]);
 async function pairRequest(){const h=privateOrigin(origin);const p=await call<Pair>(h,'/api/v1/pair/request',undefined,'POST',{secret:secret.trim(),deviceLabel:Platform.OS+' JobPilot'});setPair(p);setSecret('');setOrigin(h);}
 async function pairClaim(){if(!pair)return;const r=await call<{pending?:boolean;session?:string}>(origin,'/api/v1/pair/claim',undefined,'POST',{requestId:pair.requestId,claim:pair.claim});if(r.pending){setError('Confirme le code sur le PC, puis réessaie.');return;}if(!r.session)throw Error('Session non fournie.');const c={origin,session:r.session};await remember(c);setPair(null);setConnection(c);}
 async function openTab(t:string){setTab(t);setData(null);setDraft(null);setReview(null);if(t==='activity')await refresh();else if(t!=='room'&&t!=='watcher')setData(await api('/api/v1/'+t));}
 async function openDraft(id:string){const d=await api<Draft>('/api/v1/approvals/'+encodeURIComponent(id));setDraft(d);setText(d.text);setReview(null);}
 async function prepare(decision:string){if(!draft)return;setReview(await api<Review>('/api/v1/approvals/'+draft.id+'/prepare','POST',{decision,text:decision==='approve'?text:'',draftDigest:draft.digest,confirm:true}));}
 async function execute(){if(!draft||!review)return;await api('/api/v1/approvals/'+draft.id+'/execute','POST',{...review,confirm:true});setDraft(null);setReview(null);await openTab('approvals');}
 async function push(){const status=await api<{available:boolean}>('/api/v1/native-push');if(!status.available)throw Error('Relais désactivé sur le PC.');const projectId=Constants.easConfig?.projectId;if(!projectId)throw Error('Projet EAS et certificats de push à configurer avant utilisation.');
  if(Platform.OS==='android')await Notifications.setNotificationChannelAsync('default',{name:'Activité JobPilot',importance:Notifications.AndroidImportance.DEFAULT});
  const p=await Notifications.requestPermissionsAsync();if(p.status!=='granted')throw Error('Notifications non autorisées.');
  const token=(await Notifications.getExpoPushTokenAsync({projectId})).data;await api('/api/v1/native-push','POST',{confirm:true,token});setError('Relais autorisé. Aucune livraison vérifiée.');
 }
 async function renew(){
  if(!connection)return;
  const generation=epoch.current;
  const next=await rotateSession(connection);
  if(generation!==epoch.current)return;
  epoch.current++;
  setConnection(next);
  setError('Session renouvelée.');
 }
 async function logout(){try{await api('/api/v1/logout','POST',{});}catch{Alert.alert('Session locale effacée','Si le PC est inaccessible, révoque aussi cet appareil dans JobPilot sur le PC.');}await forget();clearScreen();setConnection(null);setPair(null);}
 const item=(t:string,i:number)=><Text key={i} style={styles.item}>{t}</Text>;
 return <ScrollView contentContainerStyle={styles.root} keyboardShouldPersistTaps="handled">
 <Text style={styles.title}>JobPilot</Text>
 {!!error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
 {!connection?<><Text style={styles.heading}>Associer un appareil</Text><Text>Active le HTTPS privé dans JobPilot sur le PC. Compare le code avant de confirmer l’appareil.</Text>
 {scan?<CameraView style={{height:260}} barcodeScannerSettings={{barcodeTypes:['qr']}} onBarcodeScanned={({data})=>{try{const parsed=pairFromQR(data);setOrigin(parsed.origin);setSecret(parsed.secret);setScan(false);}catch(e){setError(message(e));setScan(false);}}}/>:<Button title="Scanner le QR" onPress={()=>run(async()=>{if(camera?.granted||(await requestCamera()).granted)setScan(true);else throw Error('Caméra refusée. Utilise le code manuel.');})}/>}
 {!pair?<><TextInput accessibilityLabel="Adresse HTTPS" style={styles.input} placeholder="https://pc.local:4376" autoCapitalize="none" value={origin} onChangeText={setOrigin}/><TextInput accessibilityLabel="Code temporaire" style={styles.input} secureTextEntry autoCapitalize="none" value={secret} onChangeText={setSecret}/><Button title="Demander l’association" disabled={busy} onPress={()=>run(pairRequest)}/></>:<><Text style={styles.title}>{pair.comparison}</Text><Text>Compare ce code sur le PC. Expire : {new Date(pair.expiresAt).toLocaleTimeString()}</Text><Button title="PC confirmé : connecter" disabled={busy} onPress={()=>run(pairClaim)}/><Button title="Annuler" onPress={()=>setPair(null)}/></>}</>:
 <><Text>{device?.profileLabel||'Connexion en attente'} · {last?'Dernière sync : '+last:'Aucune synchronisation'}</Text>
 {trouble==='limited'&&<Text accessibilityRole="alert" style={styles.error}>Connecté · synchronisation limitée par le PC. Les informations sont peut-être obsolètes ; réessaie plus tard.</Text>}
 {trouble==='refused'&&<Text accessibilityRole="alert" style={styles.error}>Accès refusé par le PC. La session n’est pas révoquée : vérifie l’adresse et les autorisations de cet appareil sur le PC.</Text>}
 {!!trouble&&!!last&&<Text style={styles.error}>Sans contact pendant quinze minutes, tout est effacé de ce téléphone, y compris un texte non enregistré.</Text>}
 {trouble==='offline'&&<Text accessibilityRole="alert" style={styles.error}>{last?'Hors ligne : ces informations sont peut-être obsolètes. Aucune action n’est enregistrée sans le PC.':'PC inaccessible. Aucune donnée n’est gardée sur ce téléphone ; la connexion reprend seule.'}</Text>}
 <View style={styles.nav}>{[['activity','Activité'],['career','Carrière'],['profile','Profil'],['approvals','CV à valider'],['applications','Dossiers'],['learning','Formation'],['interviews','Entretiens'],['negotiation','Propositions'],['watcher','Guetteur'],['room','Salle des agents']].filter(([k])=>k==='activity'||device?.device.scopes.includes(k==='interviews'?'interview':k==='room'?'control':k)).map(([k,l])=><Button key={k} title={l} disabled={busy} onPress={()=>run(()=>openTab(k))}/>)}</View>
 {tab==='room'&&device?.device.scopes.includes('control')&&connection?<RoomScreen connection={connection}/>:
 tab==='watcher'&&device?.device.scopes.includes('watcher')&&connection?<WatcherScreen connection={connection}/>:
 tab==='activity'?<><Text style={styles.heading}>Activité · {unread} non lues</Text><Button title="Actualiser" disabled={busy} onPress={()=>run(refresh)}/><Button title="Marquer les événements visibles comme lus" disabled={busy||!events.length} onPress={()=>run(async()=>{await api('/api/v1/events/read','POST',{through:events[events.length-1].sequence});await refresh();})}/>{[...events].reverse().map(e=><View key={e.id} style={styles.item}><Text>{e.summary}</Text><Text>{new Date(e.occurredAt).toLocaleString()}</Text>{e.entityKind==='job'&&device?.device.scopes.includes('career')&&<Button title="Consulter le suivi" onPress={()=>run(()=>openTab('career'))}/>}</View>)}</>:
 tab==='career'&&data?<><Text style={styles.heading}>Offres liées au profil</Text>{(data.jobs||[]).map((j:any,i:number)=>item(j.title+' · '+j.company+' · '+j.location,i))}<Text style={styles.heading}>Messages</Text>{(data.mails||[]).map((m:any,i:number)=>item(m.subject+' · '+m.category,i))}<Text style={styles.heading}>Versions du CV</Text>{(data.versions||[]).map((v:any,i:number)=>item(v.label,i))}<Text style={styles.heading}>Échéances</Text>{(data.blocks||[]).map((b:any,i:number)=>item(b.label+' · '+b.start,i))}</>:
 tab==='profile'&&data?<><Text style={styles.heading}>{data.label} · révision {data.version}</Text><Text>Profil professionnel (lecture native, édition dans le compagnon web).</Text><Text selectable>{JSON.stringify(data.candidate,null,2)}</Text></>:
 tab==='approvals'?<><Text style={styles.heading}>CV à valider</Text>{(data?.drafts||[]).map((d:Draft)=><Button key={d.id} title={d.title+' · '+d.company} disabled={busy} onPress={()=>run(()=>openDraft(d.id))}/>)}{draft&&<><Text>{draft.title} · {draft.company}{draft.stale?' · obsolète':''}</Text><TextInput accessibilityLabel="Texte du CV" style={[styles.input,{minHeight:180}]} multiline editable={!review} value={text} onChangeText={setText}/><Button title="Préparer la validation locale" disabled={busy||draft.stale||!!review} onPress={()=>run(()=>prepare('approve'))}/><Button title="Préparer le refus" disabled={busy||draft.stale||!!review} onPress={()=>run(()=>prepare('discard'))}/>{review&&<><Text>Décision : {review.decision}. Aucun envoi externe.</Text><Text selectable>{review.text}</Text><Button title="Confirmer cette décision exacte" disabled={busy} onPress={()=>run(execute)}/><Button title="Annuler" onPress={()=>setReview(null)}/></>}</>}</>:
 data?<><Text style={styles.heading}>Consultation</Text><Text selectable>{JSON.stringify(data,null,2)}</Text></>:null}
 <Text style={styles.heading}>Notifications et compte</Text><Button title="Renouveler la session" disabled={busy} onPress={()=>run(renew)}/><Button title="Autoriser les notifications génériques (Expo)" disabled={busy} onPress={()=>Alert.alert('Relais facultatif','Le jeton de notification est transmis au relais Expo. Aucun détail de candidature dans le push.',[{text:'Annuler'},{text:'Autoriser',onPress:()=>run(push)}])}/><Button title="Désactiver les notifications" disabled={busy} onPress={()=>run(async()=>{await api('/api/v1/native-push','DELETE',{confirm:true});})}/><Button title="Dissocier et effacer la session" disabled={busy} onPress={()=>run(logout)}/></>}
 </ScrollView>;
}
const styles=StyleSheet.create({root:{padding:20,paddingTop:52,gap:12,backgroundColor:'#f6f7fa'},title:{fontSize:28,fontWeight:'700'},heading:{fontSize:19,fontWeight:'600',marginTop:8},input:{backgroundColor:'#fff',borderColor:'#a0aec0',borderWidth:1,borderRadius:8,padding:12},item:{backgroundColor:'#fff',padding:12,borderRadius:8},nav:{flexDirection:'row',flexWrap:'wrap',gap:6},error:{color:'#9b2020',fontWeight:'600'}});
