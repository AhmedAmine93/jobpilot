// Shared native-client contract for the Reporting-only room request.
// No dependency, storage, network access or model invocation in this module.
export type ReportOptions={actors:string[];categories:string[];maxDays:number};
export type ReportFilters={from:string;to:string;actor:string|null;category:string|null};
export type Evidence={eventId:string;at:string};
export type Metric={count:number;evidence:Evidence[];evidenceTruncated:boolean};
export const metricLabels={
 offers:'Offres enregistrées',analyzedOffers:'Offres analysées',analyses:'CV analysés',prepared:'CV préparés',
 preparedApplications:'Références préparées',approvedApplications:'Références approuvées',attemptedApplications:'Tentatives',
 accepted:'Acceptations fournisseur',declared:'Déclarations candidat',submissions:'Références transmises ou déclarées',
 uncertainApplications:'Envois incertains',interviews:'Entretiens potentiels',potentialOffers:'Propositions potentielles',recordedProposals:'Propositions déclarées (non vérifiées)',
 potentialRejections:'Refus potentiels',mails:'Contacts potentiels',completedRuns:'Cycles terminés',failedRuns:'Cycles en échec',
 queuedTasks:'Tâches mises en file',completedTasks:'Tâches terminées',failedTasks:'Tâches en échec',
 resolvedCvReviews:'Décisions CV enregistrées (sans verdict)',interruptedRuns:'Cycles interrompus',startedTasks:'Tâches prises en charge',interruptedTasks:'Tâches interrompues',canceledTasks:'Tâches annulées',deferredTasks:'Tâches reportées'
} as const;
export type MetricKey=keyof typeof metricLabels;
export type Report={from:string;to:string;timezone:string;actor:string|null;category:string|null;asOf:string;lastEventAt:string|null;omittedEvents:number;unclassifiedEvents:number;metrics:Record<MetricKey,Metric>};
type ReportRequest={role:'reporting';message:'rapport';filters:ReportFilters;meetingId?:string};
const fail=(message:string):never=>{throw Error(message);};
const dateKey=(s:string):number=>{
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return fail('Date attendue : AAAA-MM-JJ.');
 const d=new Date(s+'T00:00:00.000Z');
 if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==s)return fail('Date invalide.');
 return d.getTime();
};
export function buildReportRequest(filters:ReportFilters,options:ReportOptions,today:string,meetingId?:string):ReportRequest{
 const a=dateKey(filters.from),b=dateKey(filters.to),end=dateKey(today);
 if(!Number.isSafeInteger(options.maxDays)||options.maxDays<1||options.maxDays>31||a>b||b>end||b-a>(options.maxDays-1)*86400000)return fail('Période de 1 à 31 jours, sans date future.');
 if(filters.actor!==null&&!options.actors.includes(filters.actor))return fail('Agent non disponible.');
 if(filters.category!==null&&!options.categories.includes(filters.category))return fail('Métier non disponible.');
 // Only explicit allowlisted fields can leave the client.
 const payload:ReportRequest={role:'reporting',message:'rapport',filters:{from:filters.from,to:filters.to,actor:filters.actor,category:filters.category}};
 if(meetingId)payload.meetingId=meetingId;
 return payload;
}
const record=(v:unknown):Record<string,unknown>=>{
 if(!v||typeof v!=='object'||Array.isArray(v))return fail('Rapport invalide.');
 return v as Record<string,unknown>;
};
const nonneg=(v:unknown):number=>{
 if(typeof v!=='number'||!Number.isSafeInteger(v)||v<0)return fail('Compteur invalide.');
 return v;
};
const iso=(v:unknown):string=>{
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v))return fail('Horodatage invalide.');
 const d=new Date(v);if(!Number.isFinite(d.getTime())||d.toISOString()!==v)return fail('Horodatage invalide.');
 return v;
};
export function parseReport(value:unknown,expected:ReportFilters):Report{
 const data=record(value);
 if(data.schemaVersion!==1||data.from!==expected.from||data.to!==expected.to||data.actor!==expected.actor||data.category!==expected.category)return fail('Le rapport ne correspond pas au périmètre demandé.');
 if(typeof data.timezone!=='string'||data.timezone.length<1||data.timezone.length>100)return fail('Fuseau invalide.');
 const asOf=iso(data.asOf),lastEventAt=data.lastEventAt===null?null:iso(data.lastEventAt);
 if(lastEventAt&&lastEventAt>asOf)return fail('Fraîcheur du rapport invalide.');
 const source=record(data.metrics),metrics={} as Record<MetricKey,Metric>;
 for(const key of Object.keys(metricLabels) as MetricKey[]){
  const raw=record(source[key]),count=nonneg(raw.count);
  if(!Array.isArray(raw.evidence)||raw.evidence.length>10||raw.evidence.length>count||typeof raw.evidenceTruncated!=='boolean'||raw.evidenceTruncated!==(count>raw.evidence.length))return fail('Preuves invalides.');
  const evidence=raw.evidence.map(item=>{
   const e=record(item);
   if(typeof e.eventId!=='string'||!/^[A-Za-z0-9._:-]{1,100}$/.test(e.eventId))return fail('Référence de preuve invalide.');
   const at=iso(e.at);if(at>asOf)return fail('Preuve future.');
   return {eventId:e.eventId,at};
  });
  if(new Set(evidence.map(e=>e.eventId)).size!==evidence.length)return fail('Preuve dupliquée.');
  metrics[key]={count,evidence,evidenceTruncated:raw.evidenceTruncated};
 }
 return {from:expected.from,to:expected.to,actor:expected.actor,category:expected.category,timezone:data.timezone,asOf,lastEventAt,omittedEvents:nonneg(data.omittedEvents),unclassifiedEvents:nonneg(data.unclassifiedEvents),metrics};
}

// Text-only CSV, offered to the operating system share sheet on explicit action.
export function reportCsv(report:Report):string{
 const cell=(value:unknown)=>{let s=String(value??"");if(/^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
 const header=["Indicateur","Nombre","Début","Fin","Fuseau","Agent","Métier","Calcul UTC","Dernière preuve UTC","Événements invalides exclus","Non rattachables exclus","Preuves (échantillon)","Échantillon tronqué","Limites"];
 const limits="Acceptation fournisseur ≠ livraison ; signaux et propositions déclarées non confirmés ; verdicts historiques indisponibles ; métier du catalogue actuel ; compteurs distincts par référence non additionnables.";
 const rows=[header,...Object.entries(metricLabels).map(([key,label])=>{const m=report.metrics[key as MetricKey];return [label,m.count,report.from,report.to,report.timezone,report.actor??"Tous",report.category??"Tous",report.asOf,report.lastEventAt??"",report.omittedEvents,report.unclassifiedEvents,m.evidence.map(e=>e.at+" "+e.eventId).join(" | "),m.evidenceTruncated?"Oui":"Non",limits];})];
 return "\uFEFF"+rows.map(row=>row.map(cell).join(";")).join("\r\n")+"\r\n";
}
