import React,{useEffect,useState} from 'react';
import {Button,Text,TextInput,View,StyleSheet,Share} from 'react-native';
import {buildReportRequest,reportCsv,metricLabels,MetricKey,Report,ReportFilters,ReportOptions} from './reporting';

type Props={day:string;options:ReportOptions;meetingId?:string;online:boolean;busy:boolean;report:Report|null;submit:(request:ReturnType<typeof buildReportRequest>,filters:ReportFilters)=>void;name:(role:string)=>string};
export default function ReportPanel({day,options,meetingId,online,busy,report,submit,name}:Props){
 const [open,setOpen]=useState(false),[from,setFrom]=useState(day),[to,setTo]=useState(day),[actor,setActor]=useState<string|null>(null),[category,setCategory]=useState<string|null>(null),[picker,setPicker]=useState<'actor'|'category'|null>(null),[evidence,setEvidence]=useState<MetricKey|null>(null),[error,setError]=useState('');
 useEffect(()=>{if(actor&&!options.actors.includes(actor))setActor(null);if(category&&!options.categories.includes(category))setCategory(null);},[options,actor,category]);
 const run=()=>{try{const filters={from,to,actor,category};const request=buildReportRequest(filters,options,day,meetingId);setError('');setEvidence(null);submit(request,filters);}catch(e){setError(e instanceof Error?e.message:'Rapport refusé.');}};
 return <View style={s.panel}>
  <Button title={open?'Masquer le rapport':'Rapport d’activité filtré'} onPress={()=>setOpen(!open)}/>
  {open&&<>
   <Text style={s.note}>Période civile de 1 à {options.maxDays} jours. Calcul local, aucun appel IA.</Text>
   <View style={s.row}>
    <View style={s.field}><Text style={s.label}>Du</Text><TextInput accessibilityLabel="Début du rapport AAAA-MM-JJ" autoCapitalize="none" maxLength={10} value={from} onChangeText={setFrom} style={s.input}/></View>
    <View style={s.field}><Text style={s.label}>Au</Text><TextInput accessibilityLabel="Fin du rapport AAAA-MM-JJ" autoCapitalize="none" maxLength={10} value={to} onChangeText={setTo} style={s.input}/></View>
   </View>
   <Button title={'Agent : '+(actor?name(actor):'Tous')} onPress={()=>setPicker(picker==='actor'?null:'actor')}/>
   {picker==='actor'&&<View style={s.choices}><Button title="Tous les agents" onPress={()=>{setActor(null);setPicker(null);}}/>{options.actors.map(x=><Button key={x} title={name(x)} onPress={()=>{setActor(x);setPicker(null);}}/>)}</View>}
   <Button title={'Métier : '+(category||'Tous')} onPress={()=>setPicker(picker==='category'?null:'category')}/>
   {picker==='category'&&<View style={s.choices}><Button title="Tous les métiers" onPress={()=>{setCategory(null);setPicker(null);}}/>{options.categories.map(x=><Button key={x} title={x} onPress={()=>{setCategory(x);setPicker(null);}}/>)}</View>}
   <Button title="Générer le rapport" disabled={busy||!online} onPress={run}/>
   {!online&&<Text style={s.note}>PC hors ligne : génération indisponible.</Text>}
   {!!error&&<Text accessibilityRole="alert" style={s.error}>{error}</Text>}
   {report&&<>
    <Text style={s.label}>{report.from} → {report.to} · {report.timezone}</Text>
    <Text style={s.note}>{report.actor?name(report.actor):'Tous agents'} · {report.category||'Tous métiers'} · calculé {report.asOf}</Text>
    <Text style={s.note}>{report.lastEventAt?'Dernière preuve : '+report.lastEventAt:'Aucun événement exploitable.'}</Text>
    {report.category&&<Text style={s.note}>Métier du catalogue actuel. {report.unclassifiedEvents} événement(s) non rattachable(s) exclu(s).</Text>}
    {report.omittedEvents>0&&<Text style={s.note}>{report.omittedEvents} événement(s) invalide(s) exclu(s).</Text>}
    <View style={s.row}>{(Object.keys(metricLabels) as MetricKey[]).map(key=>{const m=report.metrics[key];return <View key={key} style={s.metric}><Text style={s.note}>{metricLabels[key]}</Text><Text style={s.number}>{m.count}</Text>{m.evidence.length>0&&<Button title={evidence===key?'Masquer les preuves':'Preuves ('+m.evidence.length+(m.evidenceTruncated?'+':'')+')'} onPress={()=>setEvidence(evidence===key?null:key)}/>}</View>;})}</View>
    {evidence&&<View style={s.panel}><Text style={s.label}>{metricLabels[evidence]} — références du journal</Text>{report.metrics[evidence].evidence.map(e=><Text selectable key={e.eventId} style={s.note}>{e.at+' · '+e.eventId}</Text>)}</View>}
    <Button title="Partager le rapport CSV (texte)" disabled={!online||busy} onPress={()=>{if(!online||busy)return;Share.share({message:reportCsv(report),title:"Rapport JobPilot"}).catch(()=>setError("Partage indisponible."));}}/>
    <Text style={s.note}>Acceptation fournisseur ≠ livraison. Les propositions, entretiens et refus détectés restent potentiels. Verdicts de compatibilité et résultats confirmés non disponibles.</Text>
   </>}
  </>}
 </View>;
}
const s=StyleSheet.create({panel:{padding:10,backgroundColor:'#26344b',gap:8,borderRadius:9},row:{flexDirection:'row',flexWrap:'wrap',gap:6},choices:{gap:4},field:{width:'48%',gap:4},input:{backgroundColor:'#1c2a40',color:'#f0f3ff',borderColor:'#52637e',borderWidth:1,borderRadius:8,padding:10},metric:{width:'48%',backgroundColor:'#1c2a40',padding:8,borderRadius:8,gap:4},note:{color:'#b8c5da',fontSize:12},label:{color:'#eef3ff',fontSize:13},number:{color:'#eef3ff',fontSize:21,fontWeight:'700'},error:{color:'#ffb4a9',fontSize:12}});
